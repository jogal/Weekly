import test from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../js/habit-core.mjs';
import * as T from '../js/todo-core.mjs';
import * as R from '../js/reading-core.mjs';
import { assignedJob, inferTaskJob, jobItemId, jobsModel } from '../js/jobs-model.mjs';

const today = '2026-12-23', mon = '2026-12-21', tue = '2026-12-22';
const state = ({ habits, todo, log = {}, freezes = {} } = {}) => ({
  today, log, reward: { freezes }, todo: T.normalizeTodo(todo, today),
  habits: habits ? habits.map(H.normalizeHabit) : H.ensureHabits(null, today).habits,
});
const habit = id => jobItemId('habit', id);
const routine = id => jobItemId('routine', id);

test('unassigned task titles use their objective ahead of language or scheduling words', () => {
  const titles = {
    doc: ['英語で症例報告', '学会の抄録提出', '研究計画書', '退院サマリー', '専門医試験の勉強',
      '症例をＪ－ＯＳＬＥＲに登録', 'J-OSLER', 'JS 入力', 'Conference abstract', 'Medical board exam',
      '地方会の準備', '教育研修会に申し込む', 'Ｎｅｕｒｏ７５のポスターを印刷', 'JSIM 120 のスライド'],
    mu: ['サックスレッスンの予約', 'ジャズの採譜', 'Book an alto saxophone lesson', 'Piano rehearsal'],
    tr: ['ジムの手続き', '水泳の予定', '筋トレの計画', 'SWIMMING', 'Plan workouts'],
    sc: ['哲学の読書会', '英会話の予約', 'ＴＯＥＩＣ', 'English vocabulary', 'Book club', 'JS の勉強'],
    li: ['予約する', '家事', '掃除と洗濯', '荷物の受け取り', 'Book a room', 'Node.js', 'Laundry'],
  };
  for (const [job, list] of Object.entries(titles)) {
    for (const title of list) {
      assert.equal(inferTaskJob({ title }), job, title);
      assert.equal(assignedJob('task', { id: 'x', name: title }, {}), job, title);
    }
  }
  assert.equal(inferTaskJob({}), 'li');
});

test('title, step text and icons are used in that order across task formats', () => {
  assert.equal(inferTaskJob({ name: '読書会', steps: [{ name: 'ジム' }], icon: '🎷' }), 'sc');
  assert.equal(inferTaskJob({ name: '資料の準備', steps: [{ name: '病歴要約' }], icon: '📚' }), 'doc');
  assert.equal(inferTaskJob({ title: '準備', steps: '日程を決める\n楽譜を用意' }), 'mu');
  assert.equal(inferTaskJob({ steps: ['日程確認', 'Find a gym'] }), 'tr');
  assert.equal(inferTaskJob({ steps: [{ title: '英単語の復習' }] }), 'sc');
  assert.equal(inferTaskJob({ name: '家事', steps: 'ジム' }), 'li');
  for (const [icon, expected] of [['🏥', 'doc'], ['🏋️', 'tr'], ['🎤', 'mu'], ['📚', 'sc'], ['📝', 'li']]) {
    assert.equal(inferTaskJob({ name: '予定確認', icon }), expected);
  }
});

test('existing and new tasks share inference; explicit assignments, including life, always win', () => {
  const name = 'サックス練習';
  const s = state({ habits: [{ id: 'x', name }], todo: {
    routines: [{ id: 'x', name }], tasks: [{ id: 'x', name, doneOn: mon }, { id: 'y', name }],
  } });
  const id = jobItemId('task', 'x');
  for (const manual of [undefined, 'invalid', 'doc', 'mu', 'sc', 'tr', 'li']) {
    const assignments = { [id]: manual };
    const { items } = jobsModel(s, {}, assignments);
    const task = items.find(item => item.id === id);
    const valid = manual && manual !== 'invalid';
    assert.equal(task.autoJob, 'mu');
    assert.equal(task.manualJob, valid ? manual : undefined);
    assert.equal(task.job, valid ? manual : 'mu');
    assert.equal(task.job, assignedJob('task', s.todo.tasks[0], assignments));
    assert.equal(items.find(item => item.sourceId === 'y').job, 'mu');
    assert.ok(items.filter(i => i.kind !== 'task').every(i => i.job === 'li' && !('autoJob' in i)));
  }
  s.todo.tasks[0].name = '病棟回診';
  const updated = jobsModel(s, {}, { [id]: 'li' }).items.find(item => item.id === id);
  assert.deepEqual([updated.job, updated.autoJob, updated.manualJob], ['li', 'doc', 'li']);
  assert.equal(assignedJob('task', s.todo.tasks[0], {}), 'doc');
});

test('Weekly starts without sample completions, tasks or levels', () => {
  const { items, records } = jobsModel(state(), {});
  assert.deepEqual(items.map(item => [item.link, item.job]), [
    ['workout', 'tr'], ['medicine', 'doc'], ['english', 'sc'],
    ['instrument', 'mu'], ['cooking', 'li'], ['reading', 'sc'],
  ]);
  assert.ok(items.every(i => i.kind === 'habit' && i.lv === 1 && i.target === (i.link === 'medicine' ? 10 : 1)));
  assert.deepEqual(records, {});
});

test('IDs survive renames, separate record types and encode unsafe attribute characters', () => {
  const id = 'a~0022"><手書き 🏷', task = jobItemId('task', id);
  const s = state({ habits: [{ id }], todo: { tasks: [{ id }], routines: [{ id }] } });
  const assignments = { [habit(id)]: 'mu', [task]: 'doc', [routine(id)]: 'unknown' };
  s.habits[0].name = '名前を変更';
  const { items } = jobsModel(s, {}, assignments);
  assert.deepEqual(items.map(i => i.job), ['mu', 'doc', 'li']);
  assert.ok(items.every(i => i.sourceId === id && /^[a-zA-Z0-9_~-]+$/.test(i.id)));
  assert.notEqual(habit('~0022'), habit('"'));
  assert.equal(jobsModel(state(), {}, { [habit('h_english')]: 'constructor' }).items[2].job, 'sc');
});

test('linked records predate habit creation, sum workout minutes, and earn job XP once', () => {
  const s = state();
  s.habits[0].goal = { type: 'count', target: 2 };
  s.habits[1].priorGoal = { type: 'minutes', target: 30 };
  const ctx = { records: { [mon]: { mon: {
    workout_back: { done: true, duration: '25' }, workout_core: { done: true, duration: '15' },
    workout_leg: { done: false, duration: '50' }, medicine: { done: true, duration: '29' },
    english: { done: true, duration: '75' },
  } } } };
  const { items, records } = jobsModel(s, ctx);
  assert.equal(items[0].weekly, 4);
  assert.equal(items[0].unitLabel, '部位');
  assert.equal(items[1].createdOn, '');
  assert.equal(items[1].unit, 'minute');
  assert.equal(Object.keys(records[mon]).length, 3);
  const gym = records[mon][habit('h_workout')], med = records[mon][habit('h_medicine')];
  assert.deepEqual([gym.value, gym.minutes, gym.xp], [2, 40, 54]);
  assert.deepEqual([med.done, med.minutes, med.xp], [false, 29, 0]);
  assert.equal(records[mon][habit('h_english')].minutes, 75);
});

test('custom habits map weekdays, rest, protected days, partial minutes and backfills', () => {
  const h = { id: 'x', createdOn: mon, goal: { type: 'minutes', target: 20 },
    freq: { type: 'days', days: [0, 6] } };
  const s = state({ habits: [h], log: {
    '2026-12-20': { x: { n: 20 } }, [mon]: { x: { n: 12 } }, [today]: { x: { n: 20, rest: true } },
    '2026-12-24': { x: { n: 99 } }, '2026-11-31': { x: { n: 99 } },
  }, freezes: { [tue]: ['x'] } });
  const { items, records } = jobsModel(s, {});
  assert.deepEqual(items[0].days, [1, 0]);
  assert.equal(Object.keys(records).length, 3);
  assert.equal(records[mon][habit('x')].minutes, 12);
  assert.equal(records[mon][habit('x')].xp, 0);
  assert.ok(records[tue][habit('x')].frozen && records[tue][habit('x')].rest);
  assert.equal(records[today][habit('x')].rest, false);
  assert.equal(records[today][habit('x')].xp, 30);
  delete s.log[today].x.n;
  const rest = jobsModel(s, {}).records[today][habit('x')];
  assert.ok(rest.rest && !rest.done && !rest.xp);
});

test('book-only days use page deltas from the shelf and ignore record-only imports', () => {
  const books = R.normalize({ books: [
    { pages: 100, status: 'reading', log: { [mon]: { page: 12 }, [tue]: { page: 21 } } },
    { pages: 100, status: 'done', recordOnly: true, log: { [today]: { page: 100 } } },
  ] }, today).books;
  const s = state({ habits: [{ id: 'b', link: 'reading', createdOn: mon, goal: { type: 'count', target: 10 } }] });
  const { records, items } = jobsModel(s, { readPages: key => R.pagesOnDay(books, key) }, {}, books);
  assert.equal(items[0].unitLabel, 'ページ');
  assert.equal(records[mon][habit('b')].xp, 28);
  assert.equal(records[tue][habit('b')].value, 9);
  assert.equal(records[tue][habit('b')].xp, 0);
  assert.equal(records[today], undefined);
});

test('archive and relink keep past achievements without double-counting overlapping tracks', () => {
  const s = state({ habits: [
    { id: 'old', link: 'medicine', createdOn: mon, archived: true, archivedOn: today },
    { id: 'new', link: 'medicine', createdOn: tue },
  ], log: { [tue]: { old: { rest: true } } } });
  const day = { medicine: { done: true } };
  const { records, items } = jobsModel(s, { records: { [mon]: { mon: day, tue: day, wed: day, thu: day } } });
  assert.equal(items[0].archivedOn, tue);
  assert.equal(items[1].createdOn, tue);
  assert.equal(s.habits[0].archivedOn, today);
  assert.deepEqual(Object.keys(records[mon]), [habit('old')]);
  assert.deepEqual(Object.keys(records[tue]), [habit('new')]);
  assert.deepEqual(Object.keys(records[today]), [habit('new')]);
  assert.equal(Object.keys(records).length, 3);
});

test('task/step dates are counted outside daily logs; avoid slips never reward XP', () => {
  const s = state({ habits: [], todo: {
    tasks: [{ id: 't', reward: 100, due: '2026-12-25', createdOn: mon, doneOn: today,
      steps: [{ id: 'st', name: '準備', doneOn: tue }] }],
    routines: [
      { id: 'a', createdOn: mon, archivedOn: tue, slot: 'am' },
      { id: 'b', createdOn: tue, avoid: true, slot: 'pm' },
    ],
    rlog: { [mon]: { a: 1, b: 1 }, [tue]: { a: 1, b: 1 } },
  } });
  const before = JSON.stringify(s);
  const { records, items: [task, a, b] } = jobsModel(s, {});
  assert.deepEqual([task.reward, task.xp, task.doneOn, task.steps[0].doneOn], [100, 30, today, tue]);
  assert.deepEqual([a.slot, a.archived, b.slot], ['morning', true, 'noon']);
  assert.equal(records[today], undefined);
  assert.deepEqual(Object.keys(records[mon]), [routine('a')]);
  assert.deepEqual(Object.keys(records[tue]), [routine('b')]);
  assert.equal(records[mon][a.id].xp, 8);
  const slip = records[tue][b.id];
  assert.deepEqual([slip.value, slip.done, slip.xp], [1, false, 0]);
  task.steps[0].name = '変更';
  assert.equal(JSON.stringify(s), before);
});
