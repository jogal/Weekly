// Weekly の記録をジョブ画面で読むための変換。保存・報酬精算は元の各機能に任せる。
import * as H from './habit-core.mjs';
import { routineActiveOn } from './todo-core.mjs';
import { pagesOnDay } from './reading-core.mjs';

// ジョブXPは目標を達成した日につき1回。従来のトラックXP・ゴールドとは独立。
const TRACKS = new Map([
  ['medicine',   { job: 'doc', glyph: 'book',     xp: 48, gains: [2, 1, 0] }],
  ['workout',    { job: 'tr',  glyph: 'dumbbell', xp: 54, gains: [2, 1, 0] }],
  ['instrument', { job: 'mu',  glyph: 'sax',      xp: 40, gains: [2, 0, 1] }],
  ['english',    { job: 'sc',  glyph: 'globe',    xp: 32, gains: [2, 1, 0] }],
  ['reading',    { job: 'sc',  glyph: 'book',     xp: 28, gains: [0, 2, 1] }],
  ['cooking',    { job: 'li',  glyph: 'pot',      xp: 36, gains: [0, 2, 1] }],
]);
const JOBS = new Set(['doc', 'tr', 'mu', 'sc', 'li']);
const SLOTS = { am: 'morning', pm: 'noon', night: 'night', any: 'any' };

// 名前を変えたり並べ替えたりしても同じ項目。種別間で同じIDでも衝突しない。
// バックアップから読み込んだ任意の文字列も data-* に埋め込めるようにする。
export function jobItemId(kind, sourceId) {
  return kind + '-' + String(sourceId).replace(/[^a-zA-Z0-9_-]/g,
    ch => '~' + ch.charCodeAt(0).toString(16).padStart(4, '0'));
}

// 目的が明確な語を「英語」「勉強」などの広い語より優先。予約や購入だけでは決めない。
const TASK_RULES = [
  ['doc', /医師|医療|医学|内科|外科|専門医|研修医|臨床|症例|病歴|病棟|当直|回診|外来|診療|診断書|紹介状|カルテ|患者|処方|退院|入院時|サマリ/],
  ['doc', /カンファ|抄読会|学会|学術集会|地方会|抄録|演題|治験|倫理審査|神経学|脳卒中|脳波|筋電図|医局|ポスター発表|認定医|専門研修|教育研修会/],
  // 略称に開催回を付けた医療系の学会や、病歴登録システムの略記。
  ['doc', /\b(?:neuro|jsn|jsim|aan|ean|aha|esc)[ -]?\d{1,4}\b/i],
  ['doc', /\b(?:j[ \t‐‑–—−ー-]*osler|osler|jsim|usmle|medical|clinical|medicine|neurolog(?:y|ical)|patients?|grand rounds|ward rounds|discharge summar(?:y|ies))\b/i],
  ['doc', /\b(?:case reports?|case presentations?|board exams?|conference abstracts?|abstract submission|submit (?:an? )?abstract|poster presentation)\b/i],
  ['doc', /(?:^|[^\w.])JS\s*(?:入力|登録|提出|要約)/],
  ['mu', /楽器|演奏|音楽|楽譜|譜面|譜読み|採譜|耳コピ|音階|作曲|編曲|合奏|吹奏楽|ジャズ|サックス|サクソ[フホ]ォ?ン|ピアノ|ギター|ドラム|トランペット|トロンボーン/],
  ['mu', /ジャムセッション|セッション曲|ビッグバンド|バンド練|バンドリハ|リハーサル|ロングトーン|アドリブ|アンサンブル|ライブ出演|スケール練習/],
  ['mu', /\b(?:jazz|music|sax(?:ophone)?|piano|guitar|drums?|trumpet|trombone|violin|concerts?|recitals?|rehearsals?|jam session|big band|sheet music|improvisation)\b/i],
  ['tr', /筋トレ|宅トレ|ジム|水泳|泳ぐ|スイミング|ランニング|ジョギング|マラソン|ウォーキング|サイクリング|筋力|ダンベル|腕立て|スクワット|ベンチプレス|デッドリフト|ストレッチ|ヨガ|フィットネス|トレーニング|有酸素|運動/],
  ['tr', /\b(?:gym|workouts?|fitness|swim(?:ming)?|running|jogging|marathon|weightlifting|strength training|cardio|squats?|bench press|deadlifts?|dumbbells?|yoga|stretching)\b/i],
  ['li', /家事|掃除|洗濯|自炊|料理|食器|引っ越し|引越し|片付け|家計|確定申告|ゴミ出し|ごみ出し|\b(?:chores|laundry|housework|groceries|cooking|cleaning)\b/i],
  ['doc', /研究|論文|査読|文献検索|文献レビュー|\b(?:research|manuscript|peer review|pubmed|literature review)\b/i],
  ['sc', /知識人|教養|読書|読了|本を読む|図書館|哲学|語学|英語|英会話|英単語|英検|学習|勉強|\b(?:english|toeic|toefl|ielts|vocabulary|philosophy|reading|book club|book review|study|studying)\b/i],
];
const TASK_ICONS = [
  ['doc', /🏥|🩺|🥼|🔬|🧪/u], ['tr', /💪|🏋|🏃|🏊|🚴/u],
  ['mu', /🎤|🎷|🎹|🎺|🎵|🎼|🎸/u], ['sc', /📚|📖|🎓|📕/u],
];

const taskText = row => typeof row === 'string' ? row : [row?.name, row?.title].filter(Boolean).join('\n');
function jobFromText(value) {
  const text = value.normalize('NFKC');
  return TASK_RULES.find(([, pattern]) => pattern.test(text))?.[0];
}

// 未指定のタスクだけで使う推定値。保存はせず、名前やステップの編集にも追従する。
export function inferTaskJob(task) {
  const title = jobFromText(taskText(task));
  if (title) return title;
  const steps = Array.isArray(task?.steps) ? task.steps.map(taskText).join('\n') : task?.steps;
  return (typeof steps === 'string' && jobFromText(steps)) ||
    TASK_ICONS.find(([, pattern]) => pattern.test(task?.icon || ''))?.[0] || 'li';
}

function jobAssignment(kind, row, assignments, id) {
  const manual = assignments?.[id];
  const manualJob = JOBS.has(manual) ? manual : undefined;
  if (kind !== 'task') return { job: manualJob || TRACKS.get(row.link)?.job || 'li' };
  const autoJob = inferTaskJob(row);
  return { job: manualJob || autoJob, autoJob, ...(manualJob ? { manualJob } : {}) };
}

// 「今日」の絞り込みとジョブ・統計で同じ所属判定を使う。
export function assignedJob(kind, row, assignments) {
  return jobAssignment(kind, row, assignments, jobItemId(kind, row.id)).job;
}

function baseItem(kind, row, assignments) {
  const id = jobItemId(kind, row.id);
  return {
    id, sourceId: row.id, kind, name: row.name, icon: row.icon,
    ...jobAssignment(kind, row, assignments, id),
    createdOn: row.createdOn || '', archived: !!row.archived, archivedOn: row.archivedOn || '',
  };
}

function habitItem(h, assignments) {
  const track = TRACKS.get(h.link);
  const unit = h.goal.type === 'minutes' ? 'minute' : h.goal.type;
  const countLabel = h.link === 'reading' ? 'ページ' : h.link === 'workout' ? '部位' : '回';
  return {
    ...baseItem('habit', h, assignments),
    // 既存の5トラックは習慣機能の導入前にも記録がある。H.isActiveOn と同じ扱い。
    createdOn: h.link && h.link !== 'reading' ? '' : h.createdOn || '',
    link: h.link, color: h.color, glyph: track?.glyph || 'repeat', note: '', lv: 1,
    xp: track?.xp ?? 30, gains: track ? [...track.gains] : [1, 1, 1],
    unit, unitLabel: unit === 'count' ? countLabel : unit === 'minute' ? '分' : '',
    target: H.targetOf(h), freq: h.freq.type, weekly: h.freq.times,
    days: h.freq.days.map(d => (d + 1) % 7), // Weekly は月曜=0、画面は日曜=0
  };
}

// アーカイブ後に同じトラックの習慣を作り直した場合も、1日の記録の帰属先は1つ。
// 過去分は当時の習慣へ。作成日以前の履歴は一番古い習慣で受け取る。
function ownerOn(list, key) {
  if (!list) return null;
  if (list.length === 1) return H.isActiveOn(list[0], key) ? list[0] : null;
  let first, current;
  for (const h of list) {
    if (!H.isActiveOn(h, key)) continue;
    if (!first || h.createdOn < first.createdOn) first = h;
    if (h.createdOn && h.createdOn > key) continue;
    if (!current || (current.archived && !h.archived) ||
      (current.archived === h.archived && h.createdOn > current.createdOn)) current = h;
  }
  return current || first;
}

// loadState(), ctxOf(s), { [jobItemId(kind, sourceId)]: jobId }, readingBooks(s.today)
// 記録のある日だけを走査する。タスクとステップは doneOn を使い、日別の記録に重複させない。
export function jobsModel(s, ctx, assignments = {}, books = []) {
  const { today, todo } = s;
  const items = [], records = {};
  const validDay = key => /^\d{4}-\d{2}-\d{2}$/.test(key) && key <= today && H.addDays(key, 0) === key;
  const habits = new Map(), linked = new Map(), routines = new Map();
  const source = {
    ...ctx, log: ctx.log ?? s.log, freezes: ctx.freezes ?? s.reward?.freezes,
    readPages: ctx.readPages ?? (key => pagesOnDay(books, key)),
  };
  for (const h of s.habits) {
    if (habits.has(h.id)) continue;
    const item = habitItem(h, assignments);
    items.push(item);
    habits.set(h.id, { h, item });
    if (h.link) {
      if (!linked.has(h.link)) linked.set(h.link, []);
      linked.get(h.link).push(h);
    }
  }
  // 同日中のアーカイブと作り直しで、両方がカレンダーの分母に入るのを防ぐ。
  for (const list of linked.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => (a.createdOn || '').localeCompare(b.createdOn || '') ||
      Number(b.archived) - Number(a.archived));
    for (let i = 1; i < list.length; i++) {
      const h = list[i];
      if (!h.createdOn) continue;
      const prior = habits.get(list[i - 1].id).item;
      if (prior.archivedOn > h.createdOn) prior.archivedOn = h.createdOn;
      habits.get(h.id).item.createdOn = h.createdOn;
    }
  }
  const tasks = new Set();
  for (const t of todo.tasks) {
    if (tasks.has(t.id)) continue;
    tasks.add(t.id);
    items.push({
      ...baseItem('task', t, assignments), glyph: 'flag', xp: 30, gains: [1, 1, 1],
      reward: t.reward, due: t.due || '', doneOn: validDay(t.doneOn) ? t.doneOn : '',
      steps: t.steps.map(st => ({ ...st, doneOn: validDay(st.doneOn) ? st.doneOn : '' })),
    });
  }
  for (const r of todo.routines) {
    if (routines.has(r.id)) continue;
    const item = {
      ...baseItem('routine', r, assignments), archived: !!r.archivedOn && r.archivedOn <= today,
      slot: SLOTS[r.slot], avoid: !!r.avoid, glyph: r.slot === 'night' ? 'moon' : 'sun',
      xp: r.avoid ? 0 : 8, gains: [0, 0, 1],
    };
    items.push(item);
    routines.set(r.id, { r, item });
  }

  const dates = new Set([...Object.keys(source.log || {}), ...Object.keys(source.freezes || {})]);
  const readingDates = new Set();
  for (const b of books) {
    if (b.recordOnly) continue;
    for (const key of Object.keys(b.log)) {
      readingDates.add(key);
      dates.add(key);
    }
  }
  const days = new Map();
  for (const [week, data] of Object.entries(source.records || {})) {
    if (!validDay(week) || H.weekdayIdx(week) !== 0) continue;
    H.DAY_KEYS.forEach((weekday, index) => {
      if (!data?.[weekday]) return;
      const key = H.addDays(week, index);
      dates.add(key);
      days.set(key, data[weekday]);
    });
  }
  for (const key of dates) {
    if (!validDay(key)) continue;
    const ids = new Set(Object.keys(source.log?.[key] || {}));
    const protectedIds = source.freezes?.[key];
    if (Array.isArray(protectedIds)) for (const id of protectedIds) ids.add(id);
    const minutes = new Map();
    for (const [category, rec] of Object.entries(days.get(key) || {})) {
      if (!rec?.done || category === 'workout' || category === 'reading') continue;
      const link = category.startsWith('workout_') ? 'workout' : category;
      const duration = Math.max(0, parseInt(rec.duration, 10) || 0);
      minutes.set(link, (minutes.get(link) || 0) + duration);
    }
    if (readingDates.has(key)) minutes.set('reading', 0);
    for (const link of minutes.keys()) {
      const h = ownerOn(linked.get(link), key);
      if (h) ids.add(h.id);
    }
    for (const id of ids) {
      const pair = habits.get(id);
      if (!pair || !H.isActiveOn(pair.h, key)) continue;
      const { h, item } = pair;
      if (h.link && ownerOn(linked.get(h.link), key) !== h) continue;
      const daily = H.habitOn(h, key);
      const progress = H.progressOf(daily, key, source);
      const value = Number.isFinite(progress) ? Math.max(0, progress) : 0;
      const done = value >= H.targetOf(daily);
      const frozen = Array.isArray(protectedIds) && H.isFrozen(h, key, source);
      const rest = !done && (frozen || H.isRest(h, key, source));
      if (!value && !rest) continue;
      // ジムなどで連携を外していた期間にも記録が残っていれば、そこまでさかのぼる。
      if (key < item.createdOn) item.createdOn = key;
      (records[key] ??= {})[item.id] = {
        value, done, rest, frozen, xp: done ? item.xp : 0,
        minutes: daily.goal.type === 'minutes' ? value : minutes.get(h.link) || 0,
      };
    }
  }
  for (const [key, row] of Object.entries(todo.rlog)) {
    if (!validDay(key)) continue;
    for (const id of Object.keys(row)) {
      const pair = routines.get(id);
      if (!row[id] || !pair || !routineActiveOn(pair.r, key)) continue;
      const { item } = pair;
      (records[key] ??= {})[item.id] = {
        value: 1, done: !item.avoid, rest: false, xp: item.xp, minutes: 0,
      };
    }
  }
  return { today, items, records };
}
