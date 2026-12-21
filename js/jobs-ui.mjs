import {
  JOBS, GENERAL, WORLDS, KINDS, SLOTS, RANK_LEVELS, STEP, STEP_XP, STAT_STEP, HABIT_STEP,
  weekday, weekdayOf, jobById, dateKey, shiftDate, mondayOf, yearOf, nextMonth, md,
  round, percent, rateText, durationText, dateList, validDate, jobStats
} from './jobs-stats.mjs';

// アイコンは 24 × 24 の共通座標で描く。
const LINES = {
  plus: 'M12 5v14M5 12h14',
  flag: 'M5 22V4m0 1q4-4 8-1t8-1v10q-4 4-8 1t-8 1',
  sun: 'M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  repeat: 'M20 8h-13a4 4 0 0 0-4 4m13-8 4 4-4 4M4 16h13a4 4 0 0 0 4-4m-13 8-4-4 4-4',
  list: 'M4 6h.2M4 12h.2M4 18h.2M9 6h11M9 12h11M9 18h11',
  pause: 'M9 6v12M15 6v12',
  pencil: 'm15 5 4 4M3 21l5-1L21 7q1-1 0-2l-2-2q-1-1-2 0L4 16Z',
  archive: 'M3 4h18v5H3zM5 9v11h14V9m-9 4h4',
  arrow: 'm9 5 7 7-7 7',
  close: 'M5 5l14 14M5 19 19 5',
  check: 'm5 12 4.5 4.5L19 7',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  calendar: 'M6 5h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V8q0-3 3-3ZM7.5 3v4M16.5 3v4M3 10h18m-12.5 5 2.4 2.4 4.6-4.5',
  compass: 'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM17.2 6.8l-3 7.4-7.4 3 3-7.4Z',
  graph: 'M3 20.5h18M5 17v-5h2v5zM11 17V4h2v13zM17 17V8h2v9z',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6Zm0 0v14',
  paper: 'M5 4q0-2 2-2h7l5 5v13q0 2-2 2H7q-2 0-2-2zM13 2v6h6M8 12h8M8 16h6',
  pulse: 'M1.5 12H6l3.5-9 4.7 18 3.3-9h5',
  flask: 'M9 2h6M10 2v7L4 19q-1 2 2 2h12q3 0 2-2L14 9V2M7.5 14h9M10 17.5h.1',
  stethoscope: 'M6 3H3v5a5.5 5.5 0 0 0 11 0V3h-3M8.5 13.5V16a5.2 5.2 0 0 0 10.4 0v-3M21.5 10.5a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0ZM6 2v2m5-2v2',
  dumbbell: 'M7.5 14 14 7.5m-4 9 6.5-6.5M2 13l3-3 9 9-3 3ZM10 5l3-3 9 9-3 3ZM2.5 17.5l4 4m11-19 4 4',
  flame: 'M12 2q7 6 7 12a7 7 0 1 1-14 0q0-3.5 3-6v4q5-3 4-10ZM12 13q-3 3-3 5a3 3 0 0 0 6 0q0-2-3-5Z',
  heart: 'M12 21C-1 13-1 4 6.8 4Q10 4 12 7q2-3 5.2-3C25 4 25 13 12 21Z',
  home: 'm2 11 10-9 10 9M5 9v12h5v-6h4v6h5V9',
  tuning: 'M6 2v9a6 6 0 0 0 12 0V2M12 17v5M4 3h4M16 3h4',
  wave: 'M2 10v4M6 6v12m4-15v18m4-14v10m4-12v14m4-9v4',
  music: 'M9 17V5l12-3v13M9 9l12-3M9 17.5a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0Zm12-3a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0Z',
  sax: 'M4 3h3q5 0 4 5L9 16a2.5 2.5 0 0 0 5 1l.4-2.5L13 12l8 1-1.5 2-1 2.5Q17 23 11 22q-7-1-5-7l2-7q.5-2-1-2H4M13 8l-1 5',
  piano: 'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM6 4v9h3V4m6 0v9h3V4M7.5 13v7m9-7v7',
  globe: 'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM2 12h20M12 2q-10 10 0 20 10-10 0-20Z',
  library: 'M2 8 12 2l10 6ZM5 11v7M10 11v7M14 11v7M19 11v7M2 21h20',
  leaf: 'M5 19C-2 4 12 8 21 2c1 19-9 20-16 17Zm-3 3L16 9',
  pot: 'M4 10h16v8q0 3-3 3H7q-3 0-3-3ZM2 10h20M1 13h3m16 0h3M5 10q1-5 7-5t7 5M10 3h4',
  moon: 'M20.8 15A9.4 9.4 0 0 1 9 3.2 9.5 9.5 0 1 0 20.8 15ZM17 3v6m-3-3h6'
};
function icon(name, size = 20) {
  const art = name === 'star' ?
    '<path d="M12 0 14.5 9.5 24 12 14.5 14.5 12 24 9.5 14.5 0 12 9.5 9.5Z" fill="currentColor" stroke="none"/>' :
    '<path d="' + LINES[name] + '"/>';
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24"
     fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${art}</svg>`;
}
function crest(size = 24) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 32 32" fill="currentColor">
    <circle cx="16" cy="16" r="11.6" fill="none" stroke="currentColor" stroke-width="1.25"/>
    <path d="M6 6l10 7 10-7-7 10 7 10-10-7-10 7 7-10Z" opacity=".55"/>
    <path d="M16 0l2.7 13.3L32 16l-13.3 2.7L16 32l-2.7-13.3L0 16l13.3-2.7Z"/>
    <circle cx="16" cy="16" r="1.6" fill="var(--base)"/>
  </svg>`;
}

// 独立したスタイルの中に描画し、入力・保存は tracker.html の操作を呼び出す。
export async function mountJobs(host, bridge, exit) {
  const root = host.shadowRoot || host.attachShadow({mode:'open'});
  root.innerHTML = `<link rel="stylesheet" href="./css/jobs.css">
  <div id="case">
    <main id="app" data-view="jobs">
      <div id="worlds" aria-hidden="true"></div>
      <div id="viewport">
        <nav id="tabs" aria-label="ジョブを選択"></nav>
        <div id="scroller" role="region" aria-label="ジョブ一覧と各ジョブの詳細"></div>
        <section id="today" class="subpage" aria-label="今日" hidden></section>
        <section id="stats" class="subpage" aria-label="統計" hidden></section>
        <nav id="tabbar" aria-label="メインメニュー"></nav>
        <div id="notice" role="status" aria-live="polite" aria-atomic="true"></div>
      </div>
      <div id="overlay" hidden>
        <div id="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title"></div>
      </div>
    </main>
    <button id="prev" class="arrow" aria-label="前のジョブ"></button>
    <button id="next" class="arrow" aria-label="次のジョブ"></button>
  </div>
  `;

  // 読み込み前は各ページの幅が0になる。最初の位置合わせはCSSの適用後に行う。
  const style = root.querySelector('link');
  if (!style.sheet) await new Promise((resolve,reject) => {
    style.onload = resolve;
    style.onerror = () => reject(new Error('jobs.css'));
  });

  const $ = (q, scope = root) => scope.querySelector(q);
  const $$ = (q, scope = root) => Array.from(scope.querySelectorAll(q));
  const app = $('#app');
  const scroller = $('#scroller');
  const tabs = $('#tabs');
  const todayPage = $('#today');
  const statsPage = $('#stats');
  const overlay = $('#overlay');
  const dialog = $('#dialog');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const theme = job => ['a','a2','p1','p2','base','glass','ink','wash','spot']
    .filter(key => job[key])
    .map(key => `--${key}:${job[key]}`)
    .join(';');

  let items = [], day, selectedDay, noticeTimer;
  let current = 1;
  let view = 'jobs';
  let findItem, itemLog, entriesFor, tally, thisWeek, progress, guide,
      statRange, statBins, statContext, itemState, calendarDay, statRecords, statTotals, levelWindow;
  function readStats(model) {
    ({findItem, itemLog, entriesFor, tally, thisWeek, progress, guide,
      statRange, statBins, statContext, itemState, calendarDay, statRecords, statTotals, levelWindow} = jobStats(model));
  }
  function imageURL(file) { return './img/jobs/' + file; }

  function notify(text) {
    const el = $('#notice');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => el.classList.remove('show'), 1800);
  }

  function heroFor(j, rank) {
    return rank >= j.unlock ? j.reward : j.hero;
  }

  // 画面上の自由入力は文字として表示する。
  function escapeText(value) {
    return String(value).replace(/[&<>"']/g,c => ({
      '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
    })[c]);
  }
  const stamp = key => key.slice(5).replace('-','/');
  const activeDate = () => view === 'today' ? selectedDay : day;
  function dueLabel(item,key) {
    if (!item.due) return '期限なし';
    const delta = (Date.parse(item.due) - Date.parse(key)) / 86400000;
    if (delta < 0) return `${-delta}日超過`;
    if (delta === 0) return '今日まで';
    return delta <= 3 ? `あと${delta}日` : `${stamp(item.due)}まで`;
  }
  function freqLabel(h) {
    if (h.freq === 'days') return h.days.map(n => weekday[n]).join('・');
    if (h.freq === 'weekly') return `週${h.weekly}回`;
    return '毎日';
  }
  function goalLabel(h) {
    return h.unit === 'check' ? '' : h.target + h.unitLabel;
  }
  function habitLabel(h,key) {
    const log = itemLog(h,key);
    if (log?.frozen && !log.done) return 'まもりの護符';
    if (log?.rest) return '休息日';
    if (!log && h.freq === 'days' && !h.days.includes(weekdayOf(key))) return freqLabel(h);
    const amount = log?.value && !log.done ? `${log.value}/${h.target}${h.unitLabel}` : goalLabel(h);
    const freq = h.freq === 'weekly' ? `${key===day?'今週':'週'} ${thisWeek(h,key)}/${h.weekly}回` : freqLabel(h);
    return [amount, freq, h.note].filter(Boolean).join('　');
  }
  function taskLabel(t,key) {
    if (t.doneOn && t.doneOn <= key) return `${stamp(t.doneOn)} 完了`;
    const n = t.steps.filter(s => s.doneOn && s.doneOn <= key).length;
    const sub = t.steps.length ? `　${n}/${t.steps.length} ステップ` : '';
    return dueLabel(t,key) + sub;
  }
  function itemRow(item,key,progression,inJob=false) {
    const task = item.kind === 'task';
    const habit = item.kind === 'habit';
    const log = itemLog(item,key);
    const completed = task ? !!item.doneOn && item.doneOn <= key : item.avoid ? !!log : !!log?.done;
    const label = task ? taskLabel(item,key) : habit ? habitLabel(item,key) :
      `${SLOTS[item.slot]}${item.avoid ? '　やめたいこと' : ''}`;
    const name = escapeText(item.name);
    const reward = item.avoid ? '' : (habit && inJob ? `Lv ${progression.skills[item.id]}` : `+${item.xp} XP`);
    const remaining = task && item.due && !completed ? (Date.parse(item.due) - Date.parse(key))/86400000 : Infinity;
    const state = completed ? 'marked' : log?.rest ? 'resting' : '';
    const quick = task && (item.steps.length || item.doneOn && item.doneOn !== key);
    const badge = item.avoid ? 'close' : log?.rest ? 'pause' : quick && !completed ? 'arrow' : 'check';
    const action = quick ? 'open' : 'mark';
    const help = item.link === 'reading' || item.link === 'workout' || (item.unit === 'minute' && completed) ?
      '記録を開く' : item.unit === 'count' ? '1回追加' : quick ? '進捗を開く' : item.avoid ? 'やってしまった日を記録' : completed ? '達成を取り消す' : '達成する';
    const part = habit && log && !completed && !log.rest ? Math.min(.99,log.value/item.target) : 0;
    return `
      <div class="activity kind-${item.kind} ${state} ${item.avoid ? 'avoid' : ''}" data-entry="${item.id}">
        <button class="entry-main" data-open="${item.id}" aria-label="${name}、${escapeText(label)}、詳細">
          ${icon(item.glyph,18)}
          <span class="entry-title">
            <b>${name}</b>
            <small class="${remaining < 0 ? 'overdue' : remaining <= 3 ? 'soon' : ''}">${escapeText(label)}</small>
            ${task && inJob ? taskCue(item) : ''}
          </span>
          <em>${reward}</em>
        </button>
        <button class="entry-toggle ${quick ? 'drill' : ''}" data-${action}="${item.id}"
          aria-label="${name}、${help}" ${quick ? '' : `aria-pressed="${completed}"`}>
          <i class="tick" style="--part:${part}turn">${icon(badge,15)}</i>
        </button>
      </div>`;
  }

  // 一覧の中にスクロール枠を作らず、立ち絵から最後の日課までを同じページに置く。
  function refreshSections(j,card,p) {
    const area = $('.skills',card);
    const blocks = Object.entries(KINDS).map(([kind,label]) => {
      const list = entriesFor(j,kind);
      const past = kind === 'task' ? list.filter(t => t.doneOn && t.doneOn < day) : [];
      const renderRow = item => itemRow(item,day,p,true);
      const rows = list.filter(t => !t.doneOn || t.doneOn >= day).map(renderRow).join('') +
        (past.length ? `<details class="past-tasks" ${$('.past-tasks',area)?.open ? 'open' : ''}>
          <summary>完了したタスク　${past.length}件</summary>${past.map(renderRow).join('')}
        </details>` : '');
      const complete = list.filter(item => kind === 'task' ? item.doneOn : itemLog(item,day)?.done).length;
      const eligible = list.filter(i => {
        if (i.avoid || itemLog(i,day)?.rest) return false;
        if (kind !== 'habit' || itemLog(i,day)?.done) return true;
        return i.freq !== 'weekly' && (i.freq !== 'days' || i.days.includes(weekdayOf(day)));
      }).length;
      const count = kind === 'habit' && list.some(i=>i.freq==='weekly') ? `今日 ${complete}件` : eligible ? `${complete} / ${eligible}` : '';
      return `
        <section class="record-block" data-section="${kind}" aria-label="${j.name}の${label}">
          <header class="record-head">
            <h2>${label}</h2>
            <small>${count}</small>
            <button data-add="${j.id}" data-type="${kind}" aria-label="${j.name}に${label}を追加">
              ${icon('plus',17)}追加
            </button>
          </header>
          ${rows || `<button class="nothing" data-add="${j.id}" data-type="${kind}">
            ${icon('plus',17)}最初の${label}を追加</button>`}
        </section>`;
    });
    area.innerHTML = blocks.join('');
  }
  function taskCue(item) {
    if (item.doneOn || !item.steps.length) return '';
    const next = item.steps.find(s => !s.doneOn);
    const n = item.steps.filter(s => s.doneOn).length;
    return `
      <span class="task-progress">
        <span class="small-meter"><i style="width:${100*n/item.steps.length}%"></i></span>
        <span class="step-hint">${next ? `次は　${escapeText(next.name)}` : 'すべてのステップを達成。タップして完了'}</span>
      </span>`;
  }

  function jobSection(j,key) {
    const summary = tally(key,j);
    const weekly = entriesFor(j,'habit',key).filter(i => i.freq === 'weekly');
    const count = summary.total ? `${summary.done} / ${summary.total}` :
      weekly.length === 1 ? `週 ${thisWeek(weekly[0],key)} / ${weekly[0].weekly}回` :
      weekly.length ? '週目標' : '';
    const p = progress(j);
    return `
      <header class="group-top">
        <button class="group-head" data-link="${j.id}" aria-label="${j.name}のジョブへ">
          ${icon(j.badge,18)} <b>${j.name}</b>
          <span>${count}</span>${icon('arrow',13)}
        </button>
        <button data-create="${j.id}" aria-label="${j.name}に項目を追加">${icon('plus',19)}</button>
      </header>
      ${Object.entries(KINDS).map(([kind,label]) => {
        const list = entriesFor(j,kind,key);
        if (!list.length) return '';
        return `<h3 class="section-label">${label}</h3>${list.map(item => itemRow(item,key,p)).join('')}`;
      }).join('')}
      ${!Object.keys(KINDS).some(k => entriesFor(j,k,key).length) ? '<p class="day-empty">この日の予定はありません。</p>' : ''}`;
  }

  function refreshGrowth(j,card,p) {
    $$('.st button',card).forEach((el,k) => {
      const { value,current } = p.stats[k];
      $('b',el).textContent = value;
      $('i',el).style.width = `${current / STAT_STEP * 100}%`;
      el.setAttribute('aria-label',`${j.st[k][0]} ${value}。あと${STAT_STEP-current}ポイント。成長の詳細を見る`);
    });
    const src = heroFor(j,p.ri);
    const portrait = $(`.job-link[data-link="${j.id}"] .portrait`);
    const hero = $('.hero img',card);
    hero.alt = `${j.name}・${p.rank}の立ち絵`;
    if (hero.dataset.costume !== src) {
      hero.dataset.costume = src;
      hero.src = portrait.src = imageURL(src);
    }
    refreshSections(j,card,p);
  }

  function rankSteps(j, ri) {
    const start = clamp(ri - 1, 0, j.R.length - 3);
    return [start + 2, start + 1, start].map(i => `
      <span class="rank-item ${i === ri ? 'current' : i < ri ? 'past' : ''}">
        <i></i>${j.R[i]}${i === ri ? icon('arrow',12) : ''}
      </span>`).join('');
  }
  function jobDetail(j) {
    return `
      <section class="page job" style="${theme(j)}" data-id="${j.id}" aria-label="${j.name}">
        <div class="upper">
          <figure class="hero">
            <img alt="${j.name}の立ち絵" src="${imageURL(j.hero)}" data-costume="${j.hero}">
          </figure>
          <div class="left">
            <div class="name">
              <span class="eyebrow">JOB ${j.no}</span>
              <h1>${j.name}</h1>
              <span class="en">${j.en}</span>
            </div>
            <div class="lv">
              <span class="label">LEVEL ${crest(17)}</span>
              <strong></strong>
              <small></small>
            </div>
            <button class="rank" data-rank="${j.id}"></button>
          </div>
        </div>
        <div class="lower">
          <div class="navi"><b>${icon('star',15)}NAVI</b><span></span></div>
          <div class="exp" role="progressbar" aria-label="レベルの経験値" aria-valuemin="0"
               aria-valuemax="${STEP}"><i></i></div>
          <div class="expl"><span></span><span></span></div>
          <div class="st">${j.st.map(([label, value, glyph], k) =>
            `<button data-growth="${j.id}" data-stat="${k}">
              ${label}<b>${value}</b>${icon(glyph,23)}<span><i></i></span>
            </button>`).join('')}</div>
          <div class="skills"></div>
          <footer class="record-footer">
            <button data-manage="${j.id}">${icon('list',17)}ジョブの割り当て</button>
            <button data-top="${j.id}">上に戻る${icon('arrow',15)}</button>
          </footer>
        </div>
      </section>`;
  }
  function refreshJob(j) {
    const p = progress(j);
    const card = $(`.job[data-id="${j.id}"]`);
    $('.lv strong',card).textContent = p.lv;
    $('.lv small',card).textContent = `NEXT ${p.left} XP`;
    const ranks = $('.rank',card);
    ranks.innerHTML = rankSteps(j, p.ri);
    ranks.setAttribute('aria-label', `現在は${p.rank}。ランク一覧と昇格演出を見る`);
    $('.navi span',card).textContent = guide(j,p);
    $('.exp',card).setAttribute('aria-valuenow',p.xp);
    $('.exp i',card).style.width = `${p.pct * 100}%`;
    $('.exp i',card).style.opacity = p.xp ? 1 : 0;
    $('.expl span',card).innerHTML = `<b>EXP</b>　${p.xp} / ${STEP}`;
    $('.expl span:last-child',card).textContent = j.R[p.ri + 1] ?
      `次のランク　${j.R[p.ri + 1]}  Lv.${RANK_LEVELS[p.ri + 1]}` : `最高ランク　${p.rank}`;
    refreshGrowth(j,card,p);
    const overview = $(`.job-link[data-link="${j.id}"]`);
    $('.job-rank',overview).textContent = p.rank;
    $('.job-level',overview).textContent = p.lv;
    $('.job-ratio',overview).style.width = `${p.pct * 100}%`;

  }

  function overviewPage() {
    return `
      <section class="page overview" style="${theme(GENERAL)}" aria-label="すべてのジョブ">
        <header class="page-title">
          <div><span class="eyebrow">ALL JOBS</span><h1>ぜんぶ</h1></div>
          <button class="mode" data-manage="all">割り当て ${icon('list',16)}</button><div class="sum"><small>合計レベル</small><b id="total-lv"></b></div>
        </header>
        <div class="job-list">
          ${JOBS.map(j => `
            <button class="job-link" data-link="${j.id}" style="${theme(j)}">
              <img class="panorama" src="${imageURL(j.bg)}" alt="">
              <img class="portrait" src="${imageURL(j.hero)}" alt="">
              <span class="link-desc"><b>${j.name}</b><small class="job-rank"></small>
                <span class="small-meter"><i class="job-ratio"></i></span>
              </span>
              <span class="link-lv">LV <b class="job-level"></b></span>
              ${icon('arrow',16)}
            </button>`).join('')}
        </div>
      </section>`;
  }

  function refreshSummary() {
    if (view === 'today') renderDay();
    $('#total-lv').textContent = JOBS.reduce((s,j) => s + progress(j).lv,0);
    if (view === 'stats') renderStats();
  }
  function refreshAll() {
    JOBS.forEach(refreshJob);
    refreshSummary();
  }

  // ランクの確認と、セーブデータに触れない昇格プレビュー。
  let lastFocus;
  function showDialog(j, contents, mode) {
    if (overlay.hidden) lastFocus = root.activeElement;
    $('#notice').classList.remove('show');
    $('#viewport').inert = true;
    $$('.arrow').forEach(b => b.inert = true);
    overlay.style.cssText = theme(j);
    delete dialog.dataset.task;
    dialog.className = mode;
    dialog.innerHTML = `<button class="close" data-dismiss aria-label="閉じる">${icon('close',18)}</button>${contents}`;
    overlay.hidden = false;
    dialog.scrollTop = 0;
    $('.close',dialog).focus({preventScroll:true});
  }
  function dismiss() {
    overlay.hidden = true;
    $('#viewport').inert = false;
    $$('.arrow').forEach(b => b.inert = false);
    if (lastFocus?.isConnected) lastFocus.focus({preventScroll:true});
    else if (lastFocus?.dataset.open || lastFocus?.dataset.mark) {
      const key = lastFocus.dataset.open || lastFocus.dataset.mark;
      const wrap = view === 'today' ? todayPage : scroller;
      $(`[data-open="${key}"]`,wrap)?.focus({preventScroll:true});
    }
    else if (view === 'stats') $('[data-scope-picker]',statsPage)?.focus({preventScroll:true});
    dialog.replaceChildren();
  }
  function showRanks(j) {
    const p = progress(j);
    const need = (RANK_LEVELS[j.unlock] - p.lv) * STEP - p.xp;
    showDialog(j, `
      <div class="eyebrow">JOB ${j.no}</div><h2 id="dialog-title">${j.name}のランク</h2>
      <div class="ladder">${j.R.map((rank,i) => `
        <div class="${p.ri === i ? 'active' : ''}">
          ${i <= p.ri ? crest(21) : icon('star',19)}
          <b>${rank}</b><span>${i === p.ri ? '現在' : i === j.unlock ? '新衣装' : ''}</span> Lv.${RANK_LEVELS[i]}
        </div>`).reverse().join('')}</div>
      <div class="costume-note">${need > 0 ? `${j.R[j.unlock]}の衣装まで あと ${round(need)} XP` : `${j.R[j.unlock]}の衣装を獲得済み`}</div>
      <button class="action" data-preview="${j.id}">${icon('star',15)} 昇格演出を試す</button>
      <p>プレビューではレベルや記録は変わりません。</p>`, 'ranks');
  }
  function showPromotion(j, ri, preview) {
    showDialog(j, `
      <img class="promo-bg"  alt="" src="${imageURL(j.bg)}">
      <div class="burst" aria-hidden="true"></div>
      <img class="promo-hero" src="${imageURL(heroFor(j,ri))}" alt="${j.R[ri]}の立ち絵">
      <div class="promo-label">${crest(30)} RANK UP</div>
      <h2 id="dialog-title">${j.R[ri]}</h2>
      <p>${j.name}　Lv.${RANK_LEVELS[ri]}${preview ? '　・　プレビュー' : ' に昇格しました'}</p>
      <button class="action" data-dismiss>${preview ? 'プレビューを閉じる' : '続ける'}</button>`, 'promotion');
  }

  function todayContent() {
    return `
      <header class="page-title">
        <div><span class="eyebrow">TODAY</span><h1 aria-live="polite">今日</h1></div>
        <button class="mode" data-original="today">通常の今日${icon('arrow',14)}</button>
      </header>
      <div class="day-nav" role="group" aria-label="日付の移動">
        <button data-week-shift="-7" aria-label="7日前へ">${icon('arrow',17)}</button>
        <label class="day-picker">
          ${icon('calendar',16)}<span aria-hidden="true"></span>
          <input type="date" aria-label="記録する日付を選ぶ" required>
        </label>
        <button data-day-home hidden>今日へ</button>
        <button data-week-shift="7" aria-label="7日後へ">${icon('arrow',17)}</button>
      </div>
      <div class="days" role="group" aria-label="7日間の記録">
        ${Array.from({length:7}, () => '<button data-day><small></small><b></b><i></i></button>').join('')}
      </div>
      <div class="daily-total">
        <div><b id="complete"></b><span id="amount"></span></div>
        <span id="reward"></span>
        <div class="small-meter"><i></i></div>
      </div>
      ${JOBS.map(j => `
        <section class="group daily-group" data-group="${j.id}" style="${theme(j)}"></section>`).join('')}
      <p class="storage">週の目標は月曜日から日曜日までの達成回数です。</p>
  `;
  }

  // 今日を右端に7日ずつ区切る。同じ列で日付を選んでも位置が動かない。
  function dayStripEnd(key) {
    return shiftDate(key,(weekdayOf(day) - weekdayOf(key) + 7) % 7);
  }
  function refreshDays() {
    const end = dayStripEnd(selectedDay);
    const start = shiftDate(end,-6);
    const from = start.replaceAll('-','.');
    const to = end.slice(start.slice(0,4) === end.slice(0,4) ? 5 : 0).replaceAll('-','.');
    const picker = $('.day-picker input',todayPage);
    picker.max = day;
    picker.value = selectedDay;
    $('.day-picker span',todayPage).textContent = `${from} – ${to}`;
    $('[data-week-shift="7"]',todayPage).disabled = end === day;
    $('[data-day-home]',todayPage).hidden = selectedDay === day;
    $('#today .eyebrow').textContent = selectedDay === day ? 'TODAY' : 'HISTORY　' + selectedDay.slice(0,4);
    $$('#today .days button').forEach((b,i) => {
      const key = shiftDate(start,i);
      const d = new Date(key + 'T12:00:00');
      const {done:n,total,xp,steps} = tally(key);
      const stamp = `${d.getMonth()+1}月${d.getDate()}日`;
      const label = weekday[d.getDay()];
      const selected = key === selectedDay;
      b.dataset.day = key;
      b.setAttribute('aria-pressed',selected);
      b.setAttribute('aria-label',`${d.getFullYear()}年${stamp} ${label}曜日 ${n}件達成`);
      $('small',b).textContent = key === day ? '今日' : label;
      $('b',b).textContent = d.getDate();
      $('i',b).style.opacity = n || steps ? 1 : 0;
      if (selected) {
        $('#today h1').textContent = key === day ? '今日' : stamp;
        $('#amount').textContent = ` / ${total} 件達成`;
        $('#complete').textContent = n;
        $('#reward').textContent = `+${xp} XP`;
        $('.daily-total i').style.width = `${total ? 100 * n / total : 0}%`;
      }
    });
  }
  function renderDay() {
    for (const j of JOBS) {
      $(`[data-group="${j.id}"]`,todayPage).innerHTML = jobSection(j,selectedDay);
    }
    refreshDays();
  }
  function selectDay(key) {
    if (!validDate(key,day)) return;
    selectedDay = key;
    renderDay();
  }
  todayPage.addEventListener('change', e => {
    if (!e.target.matches('.day-picker input')) return;
    selectDay(e.target.value);
    e.target.value = selectedDay;
  });
  todayPage.addEventListener('click', e => {
    const b = e.target.closest('[data-week-shift], [data-day-home]');
    if (!b) return;
    selectDay(b.hasAttribute('data-day-home') ? day : shiftDate(selectedDay,Number(b.dataset.weekShift)));
    if (b.hidden || b.disabled) $('.days [aria-pressed="true"]',todayPage).focus({preventScroll:true});
  });

  // 期間と絞り込みは閲覧中のみ保持する。
  const periodNames = {week:'週',month:'月',year:'年'};
  const chartNames = {rate:'達成率',xp:'XP',minutes:'時間'};
  const statsUI = {period:'month',anchor:'',scope:'all',metric:'rate'};
  let report;
  const scopeName = c => c.chosen?.name || (c.job ? c.job.name+'の習慣' : 'すべての習慣');
  const statDate = k => `${md(k)}（${weekday[weekdayOf(k)]}）`;
  const dayNames = ['月','火','水','木','金','土','日'];
  const arrow = icon('arrow',16);
  const statSwitch = (names,attr,active,label) => `
    <div class="stat-switch" role="group" aria-label="${label}">
      ${Object.entries(names).map(([k,v]) => `<button data-${attr}="${k}" aria-pressed="${k===active}">${v}</button>`).join('')}
    </div>`;

  function statHead(c,r) {
    const currentPeriod = r.end>=day;
    const now = {week:'今週',month:'今月',year:'今年'}[r.period];
    return `
      <header class="page-title">
        <div><span class="eyebrow">STATISTICS</span><h1>統計</h1></div>
        <button class="mode" data-original="stats">通常の統計${arrow}</button>
      </header>
      <div class="stat-controls">
        ${statSwitch(periodNames,'period',r.period,'集計期間')}
        <button data-scope-picker aria-haspopup="dialog">
          ${icon(c.chosen?.glyph || c.job?.badge || 'grid',17)}
          <span>${escapeText(scopeName(c))}</span>${arrow}
        </button>
      </div>
      <section class="stat-card calendar-card">
        <div class="period-line">
          <button data-shift="-1" aria-label="前の${periodNames[r.period]}" ${r.start<='0001-01-07'?'disabled':''}>${arrow}</button>
          <h2 aria-live="polite">${r.label}</h2>
          ${currentPeriod ? '' : `<button data-now>${now}へ</button>`}
          <button data-shift="1" aria-label="次の${periodNames[r.period]}" ${currentPeriod?'disabled':''}>${arrow}</button>
        </div>
        ${r.period==='year' ? statYear(c,r.start) : statCalendar(c,r)}
        ${statScores(c,r)}
      </section>`;
  }
  function showScope(c) {
    const choice = (id,name,glyph,color,group=false) => `
      <button data-scope="${id}" aria-pressed="${c.scope===id}" class="${group?'job-choice':''}" style="--tint:${color}">
        ${icon(glyph,17)}<span>${escapeText(name)}</span>${c.scope===id?icon('check',17):''}
      </button>`;
    showDialog(GENERAL,`
      <div class="eyebrow">STATISTICS</div>
      <h2 id="dialog-title">集計する習慣</h2>
      ${choice('all','すべての習慣','grid',GENERAL.a,true)}
      ${JOBS.map(j=>choice('job:'+j.id,j.name,j.badge,c.tint(j),true)+
        entriesFor(j,'habit').map(i=>choice('item:'+i.id,i.name,i.glyph,c.color.get(i.id))).join('')).join('')}`,'stat-choices');
  }
  function showStatGuide() {
    showDialog(GENERAL,`
      <div class="eyebrow">STATISTICS</div>
      <h2 id="dialog-title">記録の見方</h2>
      <h3>いまの連続と最長</h3>
      <p>「いま」は今日時点、「最長」は表示期間内です。全体やジョブでは、その日に予定した習慣が全部できた日をつなぎます。休息日や予定のない日は飛ばします。今日がまだでも昨日までの連続は残ります。</p>
      <h3>完了数と成功率</h3>
      <p>完了数は習慣を達成した延べ回数。成功率は判定が済んだ目標のうち達成した割合です。今日の未達、休息日、記録開始前は除きます。週に何回と決めた習慣は、月曜始まりの週を単位に判定します。目標に届く前の今週は保留です。</p>
      <h3>カレンダーとグラフの達成率</h3>
      <p>その日の予定に対する達成件数で、今日の残りの予定も含みます。週に何回と決めた習慣や曜日外の記録は、できた日だけ加えます。日付を押すとその日の内訳を確認できます。</p>
      <h3>獲得XPと時間</h3>
      <p>ジョブXPは育成の経験値とは別に計算します。全体とジョブのXPにはタスク、ステップ、日課とアーカイブ済みの記録も含めます。時間には途中までの分数と連携先で記録した時間を含めます。レベルは期間末の値で、期間中に上がった場合は変化を矢印で示します。</p>`,'stat-guide');
  }
  function statScores(c,r) {
    const m=statRecords(c,r);
    const score=(label,value,unit,glyph)=>`
      <div><small>${icon(glyph,13)}${label}</small><b>${value===null?'—':round(value)}<em>${value===null?'':unit}</em></b></div>`;
    return `
      <div class="score-block">
        ${score('いまの連続',m.currentRun,m.unit,'flame')}
        ${score('期間最長',m.best,m.unit,'flag')}
        ${score('完了数',m.count,'回','check')}
        ${score('成功率',percent(m.ok,m.due),'%','graph')}
      </div>
      <div class="stat-foot"><span>${c.chosen?.freq==='weekly' ?
        `週${c.chosen.weekly}回目標　${m.due ? m.due+'週中 '+m.ok+'週成功':'判定待ち'}` :
        m.due ? `判定済み ${round(m.due)}件中 ${round(m.ok)}件成功` : '判定済みの目標はありません'}</span>
        <button data-stat-guide aria-haspopup="dialog">集計方法 ${icon('arrow',12)}</button></div>`;
  }
  // 達成した習慣は対応色の円弧で、個別の途中記録は目標までの割合で描く。
  function ringPaint(d) {
    if (d.state==='part' && d.paints.length<=1) return `conic-gradient(var(--tint) ${d.fraction}turn,#ffffff22 0)`;
    if (d.paints.length<2) return d.state==='done' ? 'var(--tint)' : '#ffffff24';
    const n = d.paints.length;
    const gap = n<=16 ? .006 : 0;
    return 'conic-gradient('+d.paints.map((color,i)=>
      `${color||'#ffffff22'} ${i/n}turn ${(i+1)/n-gap}turn, transparent ${(i+1)/n-gap}turn ${(i+1)/n}turn`
    ).join(',')+')';
  }
  const statStates = {done:'達成',rest:'休息日',off:'対象外',miss:'未達成',free:'記録なし',part:'途中',future:'予定',slip:'×'};
  function cellLabel(d) {
    return statDate(d.key)+' '+statStates[d.state]+(d.due ? ` ${d.done}/${d.due}件` : '');
  }
  function statCalendar(c,r) {
    const start = mondayOf(r.start);
    const dates = dateList(start,shiftDate(mondayOf(r.end),6));
    let connected = false;
    return `
      <div class="stat-calendar">
        ${dayNames.map(label=>`<small>${label}</small>`).join('')}
        ${dates.map((key,index)=>{
          if (key<r.start || key>r.end) return '<span></span>';
          const d=calendarDay(c,key);
          const join = d.state==='done' && connected && index%7;
          connected=d.state==='done';
          return `<button data-inspect="${key}" aria-label="${cellLabel(d)}" ${key>day?'disabled':''}
            class="${d.state} ${key===day?'now':''} ${join?'join':''}">
            <span style="--ring:${ringPaint(d)}"><b>${Number(key.slice(8))}</b></span>
          </button>`;
        }).join('')}
      </div>
      <div class="stat-key"><span>${c.chosen?'達成':'すべて達成'}</span><span>${c.chosen?'途中':'一部達成'}</span><span>休息日</span></div>`;
  }

  // 年間表示は半年ごとに2段。月名をタップすればその月の大きな日付で選べる。
  function statYear(c,yearKey,item=null) {
    const jan=yearOf(yearKey);
    return `<div class="stat-year">${[0,6].map(offset=>{
      const a = nextMonth(jan,offset);
      const end = shiftDate(nextMonth(a,6),-1);
      const dates = dateList(mondayOf(a),end);
      return `<div class="heat-months">
        ${Array.from({length:6},(_,n)=>{
          const key = nextMonth(a,n);
          return `<button data-month="${key}" ${key>day?'disabled':''}>${n+offset+1}月</button>`;
        }).join('')}
      </div><div class="heat-grid" style="--cols:${Math.ceil(dates.length/7)}">
        ${dates.map(k=>{
          if (k<a) return '<i></i>';
          const d=item ? {key:k,state:itemState(c,item,k)} : calendarDay(c,k);
          const fade = d.state==='part' ? .23+.6*(d.fraction||.45) : 1;
          return `<button data-inspect="${k}" ${k>day?'disabled':''} tabindex="-1" aria-label="${cellLabel(d)}"
            class="${d.state} ${k===day?'now':''}" style="--intensity:${fade}"></button>`;
        }).join('')}
      </div>`;
    }).join('')}
      <p class="report-note">${item?.avoid?'緑は守れた日、赤は×をつけた日です。':'濃いほど多く達成。月名から拡大できます。'}</p>
    </div>`;
  }

  function inspectStatDay(c,k) {
    if (!validDate(k,day)) return;
    const totals = statTotals(c,k,k);
    const stats = [];
    for (const i of c.list) {
      const j=jobById(i.job);
      let text='',color=c.color.get(i.id)||c.tint(j);
      if (i.kind==='task') {
        const steps=i.steps.filter(s=>s.doneOn===k).length;
        if (i.doneOn!==k && !steps) continue;
        text=[steps?steps+'ステップ':'',i.doneOn===k?'完了':''].filter(Boolean).join('・');
      } else {
        const log=itemLog(i,k);
        if (i.archived && !log) continue;
        const s=itemState(c,i,k);
        if (s==='off' || s==='free') continue;
        text=log?.frozen && !log.done ? '護符' : statStates[s];
        if (i.avoid) text=s==='slip'?'×':'守れた';
        if (i.kind==='habit' && i.unit!=='check' && log && !log.rest) {
          text=round(log.value)+i.unitLabel+(log.done?' ✓':' / '+i.target+i.unitLabel);
        }
      }
      stats.push(`<div style="--tint:${color}">${icon(i.glyph,17)}<span>${escapeText(i.name)}</span><b>${text}</b></div>`);
    }
    showDialog(c.job||GENERAL,`
      <div class="eyebrow">${k.slice(0,4)}　/　DAILY LOG</div>
      <h2 id="dialog-title">${statDate(k)}</h2>
      <div class="log-totals">${totals.count}件達成　${durationText(totals.minutes)}　+${round(totals.xp)} XP</div>
      <button class="action" data-log="${k}">この日の記録を開く ${arrow}</button>
      <div class="log-lines">${stats.join('')||'<p>この日の記録はありません。</p>'}</div>`,'stat-log');
  }

  function statGrowth(c,r) {
    const t=statTotals(c,r.start,r.last);
    const jobs=c.job ? [c.job] : JOBS;
    return `
      <section class="stat-card chart">
        <div class="stat-title"><h2>${c.chosen?'習慣の記録':c.job?c.job.name+'の成長':'ジョブ別の成長'}</h2>
          <small>活動 ${t.active}日</small></div>
        <div class="xp-line"><strong>${round(t.xp)} <small>XP</small></strong>
          <span>${c.chosen?.freq==='weekly' && r.period==='week' ?
            `週目標　${thisWeek(c.chosen,r.last)} / ${c.chosen.weekly}回` :
            t.minutes || c.list.some(i=>i.unit==='minute') ? durationText(t.minutes) : t.count+'件達成'}</span></div>
        <div class="job-share">
          ${jobs.filter(j=>t.jobs[j.id].xp>0).map(j=>`<i style="flex:${t.jobs[j.id].xp};background:${c.tint(j)}"></i>`).join('')}
        </div>
        ${!c.chosen ? `<div class="kind-totals">
          <span>タスク <b>${t.tasks}</b>件</span><span>ステップ <b>${t.steps}</b></span>
          <span>習慣 <b>${t.habits}</b>回</span><span>日課 <b>${t.routines}</b>回</span>
        </div>` : ''}
        ${jobs.map(j=>{
          const x=t.jobs[j.id];
          const levels=levelWindow(j,r,x,c.chosen);
          const lv=levels.before===levels.end ? levels.end : levels.before+' → '+levels.end;
          const jobLevel=c.chosen ? levelWindow(j,r,x).end : levels.end;
          const rank=RANK_LEVELS.filter(n=>n<=jobLevel).length-1;
          const detail=x.minutes ? durationText(x.minutes) : '活動 '+x.active+'日';
          const title=c.chosen ? c.chosen.name : j.name;
          return `<div class="job-progress" style="--tint:${c.tint(j)}">
            <button class="profile" data-link="${j.id}" aria-label="${j.name}のジョブを開く">
              <img src="${imageURL(heroFor(j,rank))}" alt="">
            </button>
            <button class="contribution" ${c.job?`data-link="${j.id}"`:`data-scope="job:${j.id}"`}>
              <span><b>${escapeText(title)}</b><small>${x.count}件達成　${detail}</small></span>
              <span>${round(x.xp)} XP<small>Lv.${lv}</small></span>${arrow}
            </button>
          </div>`;
        }).join('')}
        ${!c.job ? '<p class="report-note">名前で絞り込み、顔をタップするとジョブへ</p>' :
          '<button class="stat-reset" data-scope="all">すべての習慣に戻す</button>'}
      </section>`;
  }
  function graphBody() {
    const {bins,selected} = report;
    const metric=statsUI.metric;
    const value=b=>metric==='rate'?percent(b.done,b.due):b[metric];
    const fmt=b=>metric==='rate'?rateText(b.done,b.due):metric==='xp'?round(b.xp)+' XP':durationText(b.minutes);
    const maximum=metric==='rate'?100:Math.max(0,...bins.map(value));
    return `
      <div class="stat-title"><h2>${{week:'日',month:'週',year:'月'}[statsUI.period]}ごとの推移</h2>
        ${statSwitch(chartNames,'metric',metric,'グラフの項目')}</div>
      <div class="scale-chart">
        <div class="y-axis"><span>${metric==='rate'?'100%':maximum ? round(maximum)+(metric==='minutes'?'分':''):'—'}</span>
          <span>${metric==='rate'?'50%':maximum>1?round(Math.round(maximum/2)):''}</span><span>0</span></div>
        <div class="stat-bars">
        ${bins.map((b,i)=>{
          const height=maximum ? 100*(value(b)||0)/maximum : 0;
          const future=b.start>day;
          const name=b.title+' '+(future?'予定':fmt(b));
          return `<button data-bucket="${i}" aria-label="${name}" aria-pressed="${i===selected}" ${future?'disabled':''}>
            <span><i style="height:${height}%"></i></span><small>${b.label}</small>
          </button>`;
        }).join('')}
        </div>
      </div>
      <div class="bar-detail" aria-live="polite">${binText(bins[selected],fmt(bins[selected]))}</div>`;
  }
  function binText(b,value) {
    return `<button ${b.start===b.end?`data-inspect="${b.start}"`:`data-drill="${b.start}"`}>
      <span>${b.title}</span><b>${value}</b>${arrow}</button>
      <small>${b.due ? '習慣 '+b.done+'/'+b.due : '習慣の予定なし'}　${b.count}件達成　${durationText(b.minutes)}　${round(b.xp)} XP</small>`;
  }

  // 週一覧をそのまま展開して、8週または1年の内訳を確認する。
  function weeklyDots(c,item,mon) {
    let last=false;
    return Array.from({length:7},(_,i)=>{
      const key=shiftDate(mon,i);
      const state=itemState(c,item,key);
      const join=last && state==='done';
      last=state==='done';
      const mark=last ? icon('check',12) : state==='slip' ? icon('close',11) : '';
      const angle=state==='part' ? Math.min(.98,itemLog(item,key).value/item.target) : 0;
      return `<span class="${state} ${join?'join':''}" style="--part:${angle}turn"><i>${mark}</i></span>`;
    }).join('');
  }
  function statChecklist(c,r) {
    const mon = mondayOf(r.last);
    const routines=c.routines.filter(i=>i.createdOn<=r.last && (!i.archivedOn || i.archivedOn>r.start));
    const groups=[
      ['習慣',c.habits.filter(i=>i.createdOn<=r.last && (!i.archivedOn || i.archivedOn>r.start))],
      ['日課',routines.filter(i=>!i.avoid)],
      ['やめたいこと',routines.filter(i=>i.avoid)]
    ];
    const row = i => {
      const color=i.avoid ? '#87dbae' : c.color.get(i.id) || c.tint(jobById(i.job));
      return `<details class="item-track" data-track="${i.id}" style="--tint:${color}">
        <summary class="day-matrix">
          <b>${icon(i.glyph,15)}<span>${escapeText(i.name)}</span>${icon('arrow',11)}</b>
          ${weeklyDots(c,i,mon)}
        </summary>
        <div class="track-body"></div>
      </details>`;
    };
    return `<section class="stat-card habit-matrix">
      <div class="stat-title"><h2>1週間の記録</h2><small>${md(mon)} 〜 ${md(shiftDate(mon,6))}</small></div>
      ${groups.filter(([,list])=>list.length).map(([title,list])=>`
        <div class="matrix-head day-matrix"><b>${title}</b>${dayNames.map(d=>`<span>${d}</span>`).join('')}</div>
        ${list.map(row).join('')}`).join('')||'<p class="report-note">この期間に登録された習慣・日課はありません。</p>'}
      <p class="report-note">項目を開くと${r.period==='year'?'1年':'8週間'}の記録が見られます。</p>
    </section>`;
  }
  function trackBody(c,r,i) {
    const year=r.period==='year';
    const monday=mondayOf(r.last);
    const weeks = year ? statYear(c,r.start,i) :
      `<div class="history-table">${Array.from({length:8},(_,idx)=>{
        const mon=shiftDate(monday,7*(idx-7));
        return `<div class="day-matrix"><b>${md(mon)} 〜</b>${weeklyDots(c,i,mon)}</div>`;
      }).join('')}</div>`;
    const m=statRecords(c,r,i);
    const recent=dateList(year?r.start:shiftDate(r.last,-29),r.last).filter(k=>itemState(c,i,k)==='done').length;
    return `<h3>${escapeText(i.name)}</h3>
      <div class="track-scores">
        <span>連続 ${m.currentRun}${m.unit}</span><span>期間最長 ${m.best}${m.unit}</span>
        <span>${i.kind==='habit' ? '成功率 '+rateText(m.ok,m.due) :
          (year?'年間':'直近30日')+' '+recent+'日'+(i.avoid?'守れた':'達成')}</span>
      </div>
      ${weeks}
      ${i.avoid?'<p class="report-note">×をつけなかった日を守れた日として数えます。</p>':''}
      ${i.kind==='habit' ? `<button class="stat-reset" data-scope="item:${i.id}">${freqLabel(i)}　·　この習慣を見る ${arrow}</button>` : ''}`;
  }
  statsPage.addEventListener('toggle',e=>{
    const el=e.target;
    if (el.matches('[data-track]') && el.open && el.isConnected) {
      const item=findItem(el.dataset.track);
      $('.track-body',el).innerHTML=trackBody(report.c,report.r,item);
    }
  },true);

  function renderStats() {
    if (statsUI.anchor>day) statsUI.anchor='';
    const c=statContext(statsUI.scope);
    statsUI.scope=c.scope;
    const r=statRange(statsUI.period,statsUI.anchor || day);
    const bins=statBins(r).map(b=>({...b,...statTotals(c,b.start,b.end)}));
    report={c,r,bins,selected:bins.findIndex(b=>b.start<=r.last && b.end>=r.last)};
    statsPage.style.setProperty('--tint',c.accent);
    statsPage.innerHTML=`
      ${statHead(c,r)}
      ${statGrowth(c,r)}
      <section class="stat-card graph-panel">${graphBody()}</section>
      ${statChecklist(c,r)}
      ${r.period==='year'?'':`<section class="stat-card">
        <div class="stat-title"><h2>${r.last.slice(0,4)}年の記録</h2>
          <button data-period="year">年間へ ${arrow}</button></div>
        ${statYear(c,r.last)}
      </section>`}
      <div class="record-tools">
        <button data-stat-top>上に戻る ${icon('arrow',14)}</button>
        <button data-original="stats">${icon('graph',17)}通常の統計</button>
      </div>
      <p class="storage">ジョブXPは「育成」の経験値とは別に、記録から計算します。</p>`;
  }
  function onStatButton(b) {
    const d=b.dataset;
    const {c,r}=report;
    if ('scopePicker' in d) return showScope(c);
    if ('statGuide' in d) return showStatGuide();
    if (d.inspect) return inspectStatDay(c,d.inspect);
    if ('statTop' in d) return toJobTop(statsPage);
    if (d.metric || d.bucket!==undefined) {
      if (d.metric) statsUI.metric=d.metric;
      else report.selected=Number(d.bucket);
      $('.graph-panel',statsPage).innerHTML=graphBody();
      const target=d.metric ? `[data-metric="${d.metric}"]` : `[data-bucket="${d.bucket}"]`;
      $(target,statsPage).focus({preventScroll:true});
      return;
    }
    let focus='[data-scope-picker]';
    if (d.scope) {
      if (!overlay.hidden) dismiss();
      statsUI.scope=d.scope;
    } else if (d.period) {
      statsUI.period=d.period;
      focus=`[data-period="${d.period}"]`;
    } else if ('now' in d) {
      statsUI.anchor='';
    } else if (d.shift) {
      const key=Number(d.shift)<0 ? shiftDate(r.start,-1) : shiftDate(r.end,1);
      if (!validDate(key,day)) return;
      statsUI.anchor=statRange(r.period,key).end>=day ? '' : key;
      focus=`[data-shift="${d.shift}"]`;
    } else if (d.month || d.drill) {
      statsUI.period=d.month || r.period==='year' ? 'month' : 'week';
      statsUI.anchor=d.month || d.drill;
    } else return;
    renderStats();
    statsPage.scrollTop=0;
    $(focus,statsPage)?.focus({preventScroll:true});
  }

  // 習慣の成長と記録先。入力された文字列は innerHTML に挿入しない。
  function showGrowth(j,k) {
    const p = progress(j);
    showDialog(j, `
      <div class="eyebrow">JOB ${j.no}　/　GROWTH</div>
      <h2 id="dialog-title">${j.name}の成長</h2>
      <div class="abilities">
        ${j.st.map(([label,,glyph],m) => `
          <div class="${k === m ? 'selected' : ''}">
            ${icon(glyph,20)}${label}<b>${p.stats[m].value}</b>
            <span class="small-meter"><i style="width:${100*p.stats[m].current/STAT_STEP}%"></i></span>
            <small>あと${STAT_STEP-p.stats[m].current}pt</small>
          </div>`).join('')}
      </div>
      <p>各ステータスは ${STAT_STEP}pt ごとに 1 上がります。</p>
      <div class="practice">
        ${items.filter(item => item.job === j.id && !item.archived && !item.avoid).map(item => `
          <button data-edit="${item.id}">
            <strong>${escapeText(item.name)}</strong>${icon('pencil',16)}
            <small>${item.kind === 'habit' ?
              `Lv.${p.skills[item.id]}　あと${HABIT_STEP - p.counts[item.id] % HABIT_STEP}回でレベルアップ` :
              KINDS[item.kind] + '　' + p.counts[item.id] + '回達成'}</small>
            <span>${item.gains.map((n,m) => n ? `${j.st[m][0]} +${n}pt` : '').filter(Boolean).join('　')}　+${item.xp} XP</span>
          </button>`).join('')}
      </div>
      <p>習慣は ${HABIT_STEP} 回達成するたびにレベルが上がります。</p>`, 'growth');
  }

  function toJobTop(page) {
    page.scrollTo({top:0,behavior:motion.matches ? 'auto' : 'smooth'});
  }

  function showChooser(j) {
    const desc = { task:'期限・ステップ・完了時のゴールド', habit:'目標の回数・時間・頻度', routine:'毎日やること' };
    const glyph = {task:'flag',habit:'repeat',routine:'sun'};
    showDialog(j,`
      <div class="eyebrow">JOB ${j.no}</div>
      <h2 id="dialog-title">${j.name}に追加</h2>
      <div class="type-choices">${Object.entries(KINDS).map(([key,label]) => `
        <button data-add="${j.id}" data-type="${key}">
          ${icon(glyph[key],21)}<span>${label}<small>${desc[key]}</small></span>${icon('arrow',16)}
        </button>`).join('')}
        <button data-add="${j.id}" data-type="routine" data-avoid>
          ${icon('close',21)}<span>やめたいこと<small>やってしまった日だけ記録</small></span>${icon('arrow',16)}
        </button></div>`, 'entry-panel');
  }

  function showTask(t) {
    const key = activeDate();
    const j = jobById(t.job);
    const n = t.steps.filter(s => s.doneOn && s.doneOn <= key).length;
    const all = t.steps.length;
    const later = t.doneOn && t.doneOn > key;
    const finished = t.doneOn && !later;
    showDialog(j,`
      <div class="eyebrow">TASK　/　${stamp(key)}</div>
      <h2 id="dialog-title">${escapeText(t.name)}</h2>
      <div class="detail-caption">${t.due ? `期限 ${escapeText(t.due).replaceAll('-','/')}` : '期限なし'}　完了時 +${t.xp} XP　+${t.reward} G</div>
      ${all ? `
        <div class="steps-summary">ステップ　${n} / ${all}<small>各 +${STEP_XP} XP</small></div>
        <div class="small-meter"><i style="width:${n/all*100}%"></i></div>` : ''}
      <div class="step-list">
        ${t.steps.map((s,index) => {
          const checked = s.doneOn && s.doneOn <= key;
          const disabled = t.doneOn || s.doneOn > key;
          return `<button data-task="${t.id}" data-sub="${index}" ${disabled?'disabled':''} aria-pressed="${!!checked}">
            <i class="tick">${icon('check',15)}</i><span>${escapeText(s.name)}</span>
            ${s.doneOn ? `<small>${stamp(s.doneOn)} 済</small>` : ''}
          </button>`;
        }).join('')}
      </div>
      ${t.doneOn ? '' : `
        <form class="step-add">
          <input aria-label="ステップ名" placeholder="ステップを追加" maxlength="50" required>
          <button type="submit" aria-label="ステップを追加">${icon('plus',21)}</button>
        </form>`}
      ${later ? `<p>${stamp(t.doneOn)} に完了済みです。</p>` : `
        <button data-finish="${t.id}" class="action" ${!finished && n < all ? 'disabled' : ''}>
          ${finished ? `${stamp(t.doneOn)} の完了を取り消す` : n < all ? `あと${all-n}ステップ` : `タスクを完了　+${t.xp} XP`}
        </button>`}
      <button data-edit="${t.id}" class="text-button">${icon('pencil',15)} タスクを編集</button>`, 'entry-panel task-panel');
    dialog.dataset.task = t.id;
    const form = $('.step-add',dialog);
    if (!form) return;
    const input = $('input',form);
    input.oninput = () => input.setCustomValidity('');
    form.onsubmit = e => {
      e.preventDefault();
      if (!input.value.trim()) {
        input.setCustomValidity('ステップ名を入力してください。');
        return input.reportValidity();
      }
      bridge.act({action:'addStep',kind:'task',id:t.sourceId,name:input.value.trim(),day:key});
      input.value = '';
    };
  }

  // 所属の変更では Weekly 本体の項目や履歴は書き換えない。
  function showAssignments(j) {
    const groups = Object.entries(KINDS).map(([kind,label]) => {
      const rows = items.filter(i => i.kind === kind && !i.archived);
      if (!rows.length) return '';
      return `<h3>${label}</h3>${rows.map(i => `
        <label>
          <span>${escapeText(i.name)}</span>
          <select data-owner="${i.id}">
            ${JOBS.map(job => `<option value="${job.id}" ${i.job===job.id?'selected':''}>${job.name}</option>`).join('')}
          </select>
        </label>`).join('')}`;
    }).join('');
    showDialog(j, `
      <div class="eyebrow">JOBS</div><h2 id="dialog-title">ジョブの割り当て</h2>
      <p>所属を変更すると、過去の記録も新しいジョブに集計されます。育成の経験値とゴールドは変わりません。</p>
      ${groups || '<p>タスクや習慣を追加すると、ここで所属を変更できます。</p>'}
      <button class="action" data-confirm-jobs>${groups?'保存':'閉じる'}</button>`,'assignments');
  }
  function handleEntryClick(b) {
    const d = b.dataset;
    if ('confirmJobs' in d) {
      for (const sel of $$('select[data-owner]',dialog)) {
        const i = findItem(sel.dataset.owner);
        if (i && i.job !== sel.value) bridge.act({action:'assign', kind:i.kind, id:i.sourceId, job:sel.value});
      }
      dismiss();
      return true;
    }
    if (d.manage) showAssignments(jobById(d.manage) || GENERAL);
    else if (d.top) toJobTop(pages[current]);
    else if (d.create) showChooser(jobById(d.create));
    else if (d.add) {
      if (!overlay.hidden) dismiss();
      bridge.act({action:'add', kind:d.type, job:d.add, day:activeDate(), avoid:'avoid' in d});
    } else {
      const item = findItem(d.open || d.mark || d.edit || d.task || d.finish);
      if (!item) return false;
      const info = {kind:item.kind, id:item.sourceId, day:activeDate()};
      if (d.open && item.kind === 'task') showTask(item);
      else if (d.task) {
        const part = item.steps[Number(d.sub)];
        if (part) bridge.act({...info, action:'step', stepId:part.id});
      } else {
        if (!overlay.hidden) dismiss();
        const action = d.edit ? 'edit' : d.open ? 'detail' : 'toggle';
        bridge.act({...info, action});
      }
    }
    return true;
  }

  // 別タブや本棚で変更された履歴も読み直す。ジョブの所属変更は昇格扱いにしない。
  function sync(celebrate=false) {
    const next = bridge.state();
    const oldItems = items;
    const prior = progress;
    const previousDay = day;
    ({items, today:day} = next);
    if (!selectedDay || selectedDay === previousDay || selectedDay > day) selectedDay = day;
    readStats(next);
    refreshAll();
    if (dialog.dataset.task && !overlay.hidden) {
      const t = findItem(dialog.dataset.task);
      if (t) {
        const offset = dialog.scrollTop;
        const draft = $('input',dialog)?.value;
        showTask(t);
        if (draft && $('input',dialog)) $('input',dialog).value = draft;
        dialog.scrollTop = offset;
      } else dismiss();
    }
    if (!celebrate || !prior || !overlay.hidden) return;
    const moved = oldItems.some(i => findItem(i.id)?.job !== i.job);
    if (moved) return;
    for (const j of JOBS) {
      const before = prior(j);
      const now = progress(j);
      if (now.ri > before.ri) return showPromotion(j,now.ri,false);
      if (now.lv > before.lv) return notify(`${j.name}　Lv.${now.lv} にレベルアップ！`);
    }
  }
  function open(next, focusDay) {
    host.hidden = false;
    measuredWidth = 0;
    sync();
    selectView(next);
    if (next === 'today' && focusDay) selectDay(focusDay);
    measure();
    bottomButtons.find(b => b.dataset.view === view)?.focus({preventScroll:true});
  }
  function close() {
    if (!overlay.hidden) dismiss();
    host.hidden = true;
  }
  function refresh() {
    if (!host.hidden) sync(true);
  }

  // スワイプはブラウザが処理する。scrollLeft から演出だけを計算する。
  const views = [['today','今日','calendar'],['jobs','ジョブ','compass'],['status','育成','star'],['stats','統計','graph']];
  $('#worlds').innerHTML = WORLDS.map((j,i) => `
    <div class="world" data-id="${j.id}" style="${theme(j)}">
      <img src="${imageURL(j.bg)}" fetchpriority="${i === 1 ? 'high' : 'auto'}" alt="">
    </div>`).join('');
  scroller.innerHTML = overviewPage() + JOBS.map(jobDetail).join('');
  todayPage.innerHTML = todayContent();
  tabs.innerHTML = '<i id="tab-marker"></i>' + WORLDS.map((j,i) =>
    `<button data-index="${i}">${j.name}</button>`).join('');
  $('#tabbar').innerHTML = views.map(([key,label,glyph]) =>
    `<button data-view="${key}">${icon(glyph,23)}${label}</button>`).join('');
  $('#prev').innerHTML = $('#next').innerHTML = icon('arrow',22);
  const topButtons = $$('button',tabs);
  const marker = $('#tab-marker');
  const bottomButtons = $$('#tabbar button');
  const worldEls = $$('.world');
  const pages = $$('.page',scroller);
  const layers = pages.map(page => ({
    hero: $('.hero',page),
    copy: $$('.name, .lv, .rank, .lower, .page-title, .job-list',page)
  }));
  let tabMetrics = [];
  let requested = null;
  let raf = 0;
  let lastActive = -1;
  let scrollTimer;

  function active(button, on) {
    if (on) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  }
  function markCurrent(index) {
    current = index;
    if (lastActive === index) return;
    lastActive = index;
    pages.forEach((page,i) => {
      page.inert = i !== index;
      active(topButtons[i], i === index);
    });
    $('#prev').disabled = index === 0;
    $('#next').disabled = index === pages.length - 1;
  }
  function blend(from, to, t) {
    const channel = (hex, pos) => parseInt(hex.slice(pos,pos+2),16);
    return 'rgb(' + [1,3,5].map(pos =>
      Math.round(channel(from,pos) * (1-t) + channel(to,pos) * t)
    ).join(',') + ')';
  }
  function paintWorld(x) {
    const a = Math.floor(x);
    const b = Math.min(a + 1, WORLDS.length - 1);
    const t = x - a;
    const mix = motion.matches ? Math.round(t) : t * t * (3 - 2 * t);
    // 底の写真を不透明に保つ。重なる部分が暗く沈まない。
    worldEls.forEach((el,i) => {
      const opacity = i === a ? 1 : i === b ? mix : 0;
      el.style.opacity = opacity;
      if (opacity > 0) {
        el.firstElementChild.style.transform = motion.matches ? '' :
          `translate3d(${(i - x) * 4}%,0,0)`;
      }
    });
    for (const key of ['base','a','spot','p1','p2']) {
      app.style.setProperty('--' + key, blend(WORLDS[a][key], WORLDS[b][key], mix));
    }
    const left = tabMetrics[a];
    const right = tabMetrics[b];
    marker.style.opacity = 1 - .54 * Math.sin(mix * Math.PI);
    marker.style.transform = `translateX(${left.x + (right.x - left.x) * mix}px)`;
    marker.style.width = `${left.w + (right.w - left.w) * mix}px`;
  }
  function onScroll() {
    raf = 0;
    if (host.hidden || view !== 'jobs' || !tabMetrics.length || !scroller.clientWidth) return;
    const width = scroller.clientWidth || 1;
    const x = clamp(scroller.scrollLeft / width, 0, pages.length - 1);
    markCurrent(Math.round(x));
    paintWorld(x);
    layers.forEach(({hero,copy},i) => {
      const d = x - i;
      if (Math.abs(d) > 1.1) return;
      const dist = motion.matches ? 0 : Math.abs(d);
      if (hero) {
        hero.style.transform = motion.matches ? 'translateX(-50%)' :
          `translate3d(calc(-50% - ${d * 24}px),${dist * 8}px,0) scale(${1 - dist * .05})`;
        hero.style.opacity = 1 - dist * .34;
      }
      copy.forEach((el,k) => {
        const shift = motion.matches ? 0 : d * (19 - k * 5);
        const lift = el.classList.contains('lower') || el.classList.contains('job-list') ? -7 : 7 + 6 * k;
        el.style.transform = `translate3d(${shift}px,${dist * lift}px,0)`;
        el.style.opacity = clamp(1 - Math.pow(dist, 1.45) * (1.14 + k * .09),0,1);
      });
    });
  }
  let measuredWidth = 0;
  function measure() {
    if (host.hidden) return;
    tabMetrics = topButtons.map(b => ({x: b.offsetLeft, w: b.offsetWidth}));
    if (view === 'jobs') {
      const width = scroller.clientWidth;
      if (width !== measuredWidth || lastActive < 0) {
        measuredWidth = width;
        scroller.scrollLeft = current * width;
      }
      onScroll();
    }
  }
  function go(i, instant = false) {
    const target = clamp(i,0,pages.length - 1);
    const snap = instant || motion.matches;
    requested = snap ? null : target;
    scroller.scrollTo({ left: target * scroller.clientWidth, behavior: snap ? 'auto' : 'smooth' });
    if (snap) onScroll();
  }
  function selectView(next, target = current) {
    const returning = view !== 'jobs' || !tabMetrics.length;
    if (next === 'today') {
      if (selectedDay !== day) selectDay(day);
      todayPage.scrollTop = 0;
    }
    if (next === 'stats') statsPage.scrollTop = 0;
    view = next;
    const jobs = next === 'jobs';
    app.dataset.view = view;
    tabs.hidden = !jobs;
    // 保持したまま非表示にして、別のタブから戻ったときの幅を確保する。
    scroller.style.visibility = jobs ? 'visible' : 'hidden';
    scroller.inert = !jobs;
    todayPage.hidden = next !== 'today';
    statsPage.hidden = next !== 'stats';
    $$('.arrow').forEach(b => b.hidden = !jobs);
    bottomButtons.forEach(b => active(b,b.dataset.view === next));
    $('#notice').classList.remove('show');
    if (returning) {
      measuredWidth = 0;
      measure();
    }
    if (jobs) {
      go(target,returning);
    } else {
      requested = null;
      paintWorld(0);
      refreshSummary();
    }
  }
  function step(delta) {
    if (view === 'jobs') go((requested ?? current) + delta);
  }
  // 各職の表示位置はブラウザが保持する。縦に読み進めると上のタブの背景を落ち着かせる。
  pages.forEach((page,index) => {
    if (!index) return;
    page.addEventListener('scroll', () => {
      worldEls[index].classList.toggle('reading',page.scrollTop > 115);
    }, {passive:true});
  });
  scroller.addEventListener('scroll', () => {
    if (!raf) raf = requestAnimationFrame(onScroll);
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      requested = null;
      onScroll();
    },140);
  }, {passive:true});
  scroller.addEventListener('pointerdown', () => requested = null, {passive:true});

  root.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (e.target === overlay || b?.hasAttribute('data-dismiss')) return dismiss();
    if (!b) return;
    const data = b.dataset;
    if (data.growth) {
      showGrowth(jobById(data.growth), Number(data.stat));
    } else if (handleEntryClick(b)) {
      return;
    } else if (data.day) {
      selectDay(data.day);
    } else if (data.log) {
      if (!overlay.hidden) dismiss();
      selectView('today');
      selectDay(data.log);
      $(`[data-day="${data.log}"]`,todayPage)?.focus({preventScroll:true});
    } else if (data.original) {
      exit(data.original,selectedDay);
    } else if (data.preview) {
      const j = jobById(data.preview);
      showPromotion(j, j.unlock, true);
    } else if (data.rank) {
      showRanks(jobById(data.rank));
    } else if (data.view === 'status') {
      exit('status');
    } else if (data.view) {
      if (view === 'jobs' && data.view === 'jobs') toJobTop(pages[current]);
      else selectView(data.view);
    } else if (data.link) {
      selectView('jobs', WORLDS.findIndex(j => j.id === data.link));
    } else if (data.index !== undefined) {
      const i = Number(data.index);
      if (i === current && pages[i].scrollTop > 0) toJobTop(pages[i]);
      else go(i);
    } else if (b.id === 'prev' || b.id === 'next') {
      step(b.id === 'prev' ? -1 : 1);
    } else if (view === 'stats') {
      onStatButton(b);
    }
  });
  addEventListener('keydown', e => {
    if (host.hidden || document.querySelector('.overlay[style*="display: flex"], .hb-celebrate')) return;
    if (!overlay.hidden) {
      if (e.key === 'Escape') dismiss();
      if (e.key === 'Tab') {
        e.preventDefault();
        const list = $$('button, input, select',dialog).filter(el => !el.disabled && el.getClientRects().length);
        const i = list.indexOf(root.activeElement);
        list[(i + (e.shiftKey ? -1 : 1) + list.length) % list.length].focus();
      }
      return;
    }
    if (e.key === 'Escape') return exit('today',day);
    if (view !== 'jobs' || e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      step(e.key === 'ArrowRight' ? 1 : -1);
      topButtons[requested ?? current].focus({preventScroll:true});
    }
  });

  new ResizeObserver(measure).observe($('#viewport'));
  document.fonts.ready.then(measure);
  motion.addEventListener('change',measure);
  setInterval(() => {
    if (!host.hidden && day !== dateKey()) sync();
  }, 30000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !host.hidden) sync();
  });
  window.addEventListener('pageshow', e => {
    if (e.persisted && !host.hidden) sync();
  });
  return { open, close, refresh };
}
