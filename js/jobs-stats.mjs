// ランクの位置は0始まり。unlock で衣装が切り替わる。
export const JOBS = [
  {
    id: 'doc', no: '01', name: '医師', en: 'DOCTOR', bg: 'bg-doc.webp', hero: 'job-doc.webp',
    reward: 'job-doc-r3.webp', unlock: 2,
    R: ['研修医','専攻医','専門医','指導医','名医'],
    st: [['知識',1,'book'],['臨床',1,'pulse'],['研究',1,'flask']],
    a: '#ffac90', a2: '#ffb09b', p1: '#9d375f', p2: '#4d3588', base: '#19162f',
    glass: '#211c40a8', ink: '#fff', wash: '#201838', spot: '#ff6e71', badge: 'stethoscope'
  },
  {
    id: 'tr', no: '02', name: 'トレーニー', en: 'TRAINEE', bg: 'bg-tr.webp', hero: 'job-tr.webp',
    reward: 'job-tr-r4.webp', unlock: 3,
    R: ['ビギナー','トレーニー','アスリート','ビルダー','鉄人'],
    st: [['筋力',1,'dumbbell'],['持久',1,'flame'],['回復',1,'heart']],
    a: '#ffb36a', a2: '#ffbb75', p1: '#b53520', p2: '#661924', base: '#1c1015',
    glass: '#270f15bb', ink: '#fff', wash: '#310c11', spot: '#ff6328', badge: 'dumbbell'
  },
  {
    id: 'mu', no: '03', name: '演奏者', en: 'PLAYER', bg: 'bg-mu.webp', hero: 'job-mu.webp',
    reward: 'job-mu-r3.webp', unlock: 2,
    R: ['練習生','セッションマン','バンドマン','ソリスト','巨匠'],
    st: [['技術',1,'tuning'],['耳',1,'wave'],['表現',1,'music']],
    a: '#ffda86', a2: '#ffe097', p1: '#2356a2', p2: '#1f3163', base: '#081429',
    glass: '#071936b0', ink: '#fff', wash: '#091d40', spot: '#ebb342', badge: 'music'
  },
  {
    id: 'sc', no: '04', name: '知識人', en: 'SCHOLAR', bg: 'bg-sc.webp', hero: 'job-sc.webp',
    reward: 'job-sc-r3.webp', unlock: 2,
    R: ['学徒','読書家','教養人','知識人','賢人'],
    st: [['英語',1,'globe'],['読書',1,'book'],['教養',1,'library']],
    a: '#ffdb75', a2: '#ffe691', p1: '#915313', p2: '#603610', base: '#241907',
    glass: '#352007b8', ink: '#fff', wash: '#4b2600', spot: '#fabe20', badge: 'book'
  },
  {
    id: 'li', no: '05', name: '生活者', en: 'LIFE', bg: 'bg-li.webp', hero: 'job-li.webp',
    reward: 'job-li-r2.webp', unlock: 1,
    R: ['ひとり暮らし','暮らし上手','整える人','達人','仙人'],
    st: [['体調',1,'heart'],['暮らし',1,'home'],['余裕',1,'leaf']],
    a: '#ffe59c', a2: '#175944', p1: '#277254', p2: '#16555a', base: '#102e29',
    glass: '#133f36bf', ink: '#103e35', wash: '#104337', spot: '#a6db86', badge: 'leaf'
  }
];
export const GENERAL = {
  id: 'all', name: 'ぜんぶ', bg: 'bg-today.webp', a: '#ffcd9c', spot: '#f895a1',
  p1: '#965069', p2: '#50407e', base: '#13182c', wash: '#241f45'
};
export const WORLDS = [GENERAL, ...JOBS];
export const RANK_LEVELS = [1, 10, 20, 30, 40];
export const STEP = 240;

export const KINDS = { task:'タスク', habit:'習慣', routine:'日課' };
export const SLOTS = { morning:'朝', noon:'昼', night:'夜', any:'いつでも' };
export const STEP_XP = 5;

// 端末の日付を使用する。日付の加減算は現地の正午を基準にする。
export function dateKey(d = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  return `${String(d.getFullYear()).padStart(4,'0')}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function shiftDate(key, delta) {
  const d = new Date(key + 'T12:00:00');
  d.setDate(d.getDate() + delta);
  return dateKey(d);
}
export const HABIT_STEP = 3;
export const STAT_STEP = 6;
export const weekdayOf = key => new Date(key+'T12:00:00').getDay();

export const weekday = ['日','月','火','水','木','金','土'];
export const round = n => n.toLocaleString('ja-JP');
export const jobById = id => JOBS.find(j => j.id === id);
export const validDate = (key, day) => /^\d{4}-\d{2}-\d{2}$/.test(key) &&
  key >= '0001-01-01' && key <= day && shiftDate(key,0) === key;
export const earlier = (a,b) => a < b ? a : b;
export const later = (a,b) => a > b ? a : b;
export const mondayOf = key => shiftDate(key, -(weekdayOf(key)+6)%7);
export const monthOf = key => key.slice(0,7) + '-01';
export const yearOf = key => key.slice(0,4) + '-01-01';
export const md = key => Number(key.slice(5,7)) + '/' + Number(key.slice(-2));
export const percent = (n,d) => d ? Math.round(100*n/d) : null;
export const rateText = (n,d) => d ? percent(n,d) + '%' : '—';
export function durationText(value) {
  const h = Math.floor(value/60);
  return (h ? round(h)+'時間' : '') + (!h || value%60 ? value%60+'分' : '');
}
export function dateList(from,to) {
  const dates = [];
  for (let k = from; k <= to; k = shiftDate(k,1)) dates.push(k);
  return dates;
}
export function nextMonth(key,n) {
  const d = new Date(monthOf(key)+'T12:00:00');
  d.setMonth(d.getMonth()+n);
  return dateKey(d);
}

// 画面を描くたびに同じ記録から再計算し、レベルや累計を別途保存しない。
export function jobStats({today: day, items, records}) {
  const findItem = id => items.find(item => item.id === id);
  const itemLog = (item,key) => records[key]?.[item.id];
  function entriesFor(j, kind, key = '') {
    const list = items.filter(item => item.job === j.id && item.kind === kind &&
      (!item.archived || (key && item.archivedOn && key < item.archivedOn)));
    if (kind === 'task') {
      list.sort((a,b) => Number(!!a.doneOn)-Number(!!b.doneOn) ||
        (a.due || '9999-12-31').localeCompare(b.due || '9999-12-31'));
    } else if (kind === 'routine') {
      const order = Object.keys(SLOTS);
      list.sort((a,b) => order.indexOf(a.slot)-order.indexOf(b.slot));
    }
    if (!key) return list;
    return list.filter(item => {
      if (item.createdOn > key) return false;
      if (kind === 'task') return !item.doneOn || item.doneOn >= key;
      return item.freq !== 'days' || item.days.includes(weekdayOf(key)) || itemLog(item,key);
    });
  }
  function tally(key, job = null) {
    let done = 0;
    let total = 0;
    let steps = 0;
    let xp = 0;
    for (const item of items) {
      if (job && item.job !== job.id) continue;
      if (item.kind === 'task') {
        const n = item.steps.filter(s => s.doneOn === key).length;
        steps += n;
        xp += n * STEP_XP;
        if (item.doneOn === key) {
          xp += item.xp;
          done++;
          total++;
        } else if ((!item.archived || item.archivedOn > key) && item.createdOn <= key && (!item.doneOn || item.doneOn > key)) {
          total++;
        }
      } else {
        const log = itemLog(item,key);
        if (item.avoid || log?.rest) continue;
        if (log?.done) {
          xp += log.xp;
          done++;
          total++;
        } else if (item.freq !== 'weekly' && (!item.archived || item.archivedOn > key) && item.createdOn <= key &&
          (item.freq !== 'days' || item.days.includes(weekdayOf(key)))) {
          total++;
        }
      }
    }
    return { done, total, steps, xp };
  }
  function thisWeek(item,key) {
    const monday = shiftDate(key,-((weekdayOf(key) + 6) % 7));
    let n = 0;
    for (let d = 0; d < 7; d++) {
      const k = shiftDate(monday,d);
      if (k > day) break;
      n += Number(!!itemLog(item,k)?.done);
    }
    return n;
  }
  // 目標を変更した場合は、現在の目標で過去の達成判定とジョブXPも再計算する。
  // 同じ履歴をジョブ・今日・統計で繰り返し集計しない。次の記録更新時に作り直す。
  const growth = new Map();
  function progress(j) {
    if (growth.has(j.id)) return growth.get(j.id);
    let total = 0;
    const stats = j.st.map(([,base]) => ({value:base,current:0}));
    const counts = {};
    const skills = {};
    for (const item of items) {
      if (item.job !== j.id) continue;
      let n = 0;
      if (item.kind === 'task') {
        n = Number(!!item.doneOn);
        total += n * item.xp + STEP_XP * item.steps.filter(s => s.doneOn).length;
      } else {
        for (const row of Object.values(records)) {
          if (row[item.id]?.done) {
            total += row[item.id].xp;
            n++;
          }
        }
      }
      counts[item.id] = n;
      if (item.kind === 'habit') skills[item.id] = item.lv + Math.floor(n / HABIT_STEP);
      stats.forEach((stat,k) => stat.current += n * item.gains[k]);
    }
    stats.forEach(stat => {
      stat.value += Math.floor(stat.current / STAT_STEP);
      stat.current %= STAT_STEP;
    });
    const lv = 1 + Math.floor(total / STEP);
    const xp = total % STEP;
    const ri = Math.max(0,RANK_LEVELS.filter(n => lv >= n).length - 1);
    const result = {lv,xp,left:STEP-xp,ri,rank:j.R[ri],pct:xp/STEP,counts,skills,stats};
    growth.set(j.id,result);
    return result;
  }
  function guide(j,p) {
    const t = tally(day,j);
    if (!t.total && !entriesFor(j,'habit').length) return '下の「追加」から最初の習慣を登録しよう。';
    if (t.total && t.done === t.total) return `今日はすべて達成。合計 ${t.xp} XP！`;
    const urgent = entriesFor(j,'task').find(i => !i.doneOn && i.due && i.due <= day);
    if (urgent) return urgent.due < day ? '期限を過ぎたタスクを確認しよう。' : '今日が期限のタスクがあります。';
    const next = entriesFor(j,'habit',day).find(i => !itemLog(i,day)?.done && !itemLog(i,day)?.rest);
    if (next) {
      const n = Math.ceil(p.left/next.xp);
      if (next.name.length <= 7 && !/を/.test(next.name)) {
        return `${next.name}をあと${n}回で Lv.${p.lv+1}。`;
      }
      return `次の習慣で +${next.xp} XP。Lv.${p.lv+1}まで ${p.left} XP`;
    }
    return t.xp ? `今日の獲得 ${t.xp} XP。次のLvまで ${p.left} XP` : `あと ${p.left} XP で Lv.${p.lv+1}。`;
  }

  function statRange(period,key) {
    let start,end,label;
    if (period === 'week') {
      start = mondayOf(key);
      end = shiftDate(start,6);
      label = start.slice(0,4)+'年 '+md(start)+' 〜 '+(end.slice(0,4) === start.slice(0,4) ? '' : end.slice(0,4)+'年 ')+md(end);
    } else {
      const year = period === 'year';
      start = year ? yearOf(key) : monthOf(key);
      end = shiftDate(nextMonth(start,year ? 12 : 1),-1);
      label = start.slice(0,4)+'年' + (year ? '' : ' '+Number(start.slice(5,7))+'月');
    }
    return {period,start,end,last:earlier(day,end),label};
  }
  function statBins(range) {
    const bins = [];
    for (let a=range.start; a<=range.end;) {
      const month = range.period === 'year';
      const week = range.period === 'month';
      const b = month ? shiftDate(nextMonth(a,1),-1) :
        week ? earlier(range.end,shiftDate(mondayOf(a),6)) : a;
      bins.push({
        start:a,end:b,
        label:month ? Number(a.slice(5,7))+'月' : week ? md(a) : weekday[weekdayOf(a)],
        title:month ? Number(a.slice(5,7))+'月' : a===b ? md(a)+'（'+weekday[weekdayOf(a)]+'）' : md(a)+' 〜 '+md(b)
      });
      a = shiftDate(b,1);
    }
    return bins;
  }

  // 絞り込みと集計対象を揃える。過去に獲得したXPはアーカイブ後も残す。
  function statContext(scope) {
    const habits = items.filter(i => i.kind === 'habit' && (!i.archived || i.archivedOn));
    const chosen = habits.find(i => scope === 'item:'+i.id);
    const job = chosen ? jobById(chosen.job) : JOBS.find(j => scope === 'job:'+j.id);
    const contains = i => chosen ? i === chosen : !job || i.job === job.id;
    const list = items.filter(contains);
    const colors = ['#ff9989','#ffa94d','#79bcff','#f8d66f','#84d7aa'];
    const tint = j => colors[JOBS.indexOf(j)];
    const color = new Map();
    for (const j of JOBS) {
      const tones = [tint(j),['#ffacd5','#ff866c','#9e9dff','#f6b066','#5fd4d0'][JOBS.indexOf(j)]];
      habits.filter(h => h.job===j.id).forEach((h,i) => color.set(h.id,tones[i%2]));
    }
    let floor = day;
    for (const [key,row] of Object.entries(records)) {
      if (Object.keys(row).some(id => id.startsWith("habit-"))) floor = earlier(floor,key);
    }
    for (const item of items) {
      if (item.kind === "habit" && item.createdOn) floor = earlier(floor,item.createdOn);
    }
    return {
      scope:chosen || job ? scope : 'all',chosen,job,list,habits:habits.filter(contains),
      routines:list.filter(i=>i.kind==='routine' && (!i.archived || i.archivedOn)),
      floor,color,tint,accent:chosen ? color.get(chosen.id) : job ? tint(job) : '#ffcb9a'
    };
  }
  function itemState(c,item,k) {
    if (k > day) return 'future';
    if (item.archivedOn && k >= item.archivedOn) return 'off';
    if (k < (item.createdOn || c.floor)) return 'off';
    const entry = itemLog(item,k);
    if (item.avoid) return entry?.value ? 'slip' : 'done';
    if (item.kind === 'habit' && k < c.floor) return 'off';
    if (entry?.done) return 'done';
    if (entry?.rest) return 'rest';
    if (item.freq==='days' && !item.days.includes(weekdayOf(k))) return 'off';
    if (entry?.value) return 'part';
    return item.freq==='weekly' ? 'free' : 'miss';
  }
  // 週N回は達成した日だけ日別の予定に含める。曜日外に達成した場合も同様。
  function calendarDay(c,k) {
    let done=0, due=0, rest=0, part=0;
    const paints=[];
    for (const h of c.habits) {
      const s = itemState(c,h,k);
      if (s==='rest') rest++;
      if (s==='part' && c.chosen) part = Math.min(.98,itemLog(h,k).value / h.target);
      if (s==='done') {
        done++; due++;
        paints.push(c.color.get(h.id));
      } else if (h.freq!=='weekly' && (s==='miss'||s==='part')) {
        due++;
        paints.push('');
      }
    }
    const state = k>day ? 'future' : c.chosen ? itemState(c,c.chosen,k) :
      !due ? rest ? 'rest' : 'off' : done===due ? 'done' : done ? 'part' : 'miss';
    return {key:k,done,due,state,paints,fraction:part || (due ? done/due : 0)};
  }
  // 休息日・予定外の日は飛ばし、今日がまだなら昨日までの連続を維持する。
  function statRecords(c,range,item=c.chosen) {
    const subjects = item ? [item] : c.habits;
    let ok=0, due=0, count=0, best=0, currentRun=0;
    const weekly = item?.freq === 'weekly';
    const from = later(range.start,item?.kind === 'routine' ? (item.createdOn || c.floor) : c.floor);
    const to = range.last;
    const activeOn = (h,k) => h.freq !== 'days' || h.days.includes(weekdayOf(k));
    const single = (h,k) => {
      const s = itemState(c,h,k);
      if (!activeOn(h,k) || s==='rest' || s==='off') return 0;
      if (s==='done') return 1;
      return k===day && s!=='slip' ? 0 : -1;
    };
    const weekResult = (h,mon) => {
      const sun = shiftDate(mon,6);
      if (h.archivedOn && mon >= h.archivedOn) return 0;
      if (sun < later(c.floor,h.createdOn)) return 0;
      if (thisWeek(h,mon) >= h.weekly) return 1;
      if (itemLog(h,mon)?.frozen) return 0;
      return sun < day ? -1 : 0;
    };
    const keys = dateList(from,to);
    for (const h of subjects) {
      for (const k of keys) {
        if (itemState(c,h,k)==='done') count++;
        if (h.freq==='weekly') continue;
        const result = single(h,k);
        if (result) due++;
        if (result===1) ok++;
      }
      if (h.freq==='weekly' && from<=to) {
        for (let m=mondayOf(from);m<=to;m=shiftDate(m,7)) {
          const result = weekResult(h,m);
          if (result) due++;
          if (result===1) ok++;
        }
      }
    }
    function outcome(k) {
      if (weekly) return weekResult(item,k);
      if (item) return single(item,k);
      const {state} = calendarDay(c,k);
      if (state==='done') return 1;
      if (k===day || state==='off' || state==='rest') return 0;
      return -1;
    }
    const unit = weekly ? '週' : '日';
    const step = weekly ? 7 : 1;
    const align = weekly ? mondayOf : k => k;
    let run=0;
    if (subjects.length && from<=to) {
      for (let k=align(from);k<=to;k=shiftDate(k,step)) {
        const result = outcome(k);
        run = result < 0 ? 0 : run + result;
        best = Math.max(best,run);
      }
    }
    const start = item?.kind === 'routine' ? (item.createdOn || c.floor) : later(c.floor,item?.createdOn || '');
    if (subjects.length && start) {
      for (let k=align(day);k>=align(start);k=shiftDate(k,-step)) {
        const result = outcome(k);
        if (result<0) break;
        currentRun+=result;
      }
    }
    return {count,ok,due,unit,best,currentRun};
  }
  // 期間の実績。タスクと日課はXPに含め、習慣の成功率とは分ける。
  function statTotals(c,start,end) {
    const empty = () => ({xp:0,minutes:0,tasks:0,steps:0,habits:0,routines:0,count:0,active:0,done:0,due:0});
    const total=empty();
    const jobs=Object.fromEntries(JOBS.map(j=>[j.id,empty()]));
    const last = earlier(end,day);
    for (const key of dateList(start,last)) {
      const d=calendarDay(c,key);
      total.done+=d.done;
      total.due+=d.due;
      const active=new Set();
      for (const item of c.list) {
        const row=jobs[item.job];
        if (item.kind==='task') {
          const steps=item.steps.filter(s=>s.doneOn===key).length;
          if (!steps && item.doneOn!==key) continue;
          row.steps+=steps;
          row.xp+=steps*STEP_XP;
          if (item.doneOn===key) {
            row.xp+=item.xp;
            row.tasks++;
            row.count++;
          }
        } else {
          const log=itemLog(item,key);
          if (item.avoid || !log || log.rest || !log.value) continue;
          row.minutes+=log.minutes ?? (item.unit==='minute' ? log.value : 0);
          if (log.done) {
            row.xp+=log.xp;
            row[item.kind==='habit' ? 'habits' : 'routines']++;
            row.count++;
          }
        }
        active.add(item.job);
      }
      if (active.size) total.active++;
      for (const id of active) jobs[id].active++;
    }
    for (const row of Object.values(jobs)) {
      for (const k of ['xp','count','minutes','tasks','steps','habits','routines']) total[k]+=row[k];
    }
    return {...total,jobs};
  }

  // 期間末のレベルを記録から復元する。今日までに増えた分は過去の月に持ち込まない。
  function levelWindow(j,r,totals,habit=null) {
    const p = progress(j);
    let endScore = habit ? p.counts[habit.id] : p.lv * STEP + p.xp;
    const after = Object.entries(records).filter(([k])=>k>r.last);
    for (const item of habit ? [habit] : items.filter(i=>i.job===j.id)) {
      if (item.kind==='task') {
        if (item.doneOn>r.last) endScore-=item.xp;
        endScore-=item.steps.filter(s=>s.doneOn>r.last).length * STEP_XP;
      } else {
        for (const [,row] of after) {
          if (row[item.id]?.done) endScore-=habit ? 1 : row[item.id].xp;
        }
      }
    }
    const level=n=>habit ? habit.lv+Math.floor(n/HABIT_STEP) : Math.floor(n/STEP);
    return {
      before:level(endScore-(habit?totals.habits:totals.xp)),
      end:level(endScore)
    };
  }

  return {
      findItem, itemLog, entriesFor, tally, thisWeek, progress, guide,
      statRange, statBins, statContext, itemState, calendarDay, statRecords, statTotals, levelWindow
  };
}
