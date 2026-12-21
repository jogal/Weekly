import test from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../js/habit-core.mjs';
import * as T from '../js/todo-core.mjs';
import { jobsModel, jobItemId } from '../js/jobs-model.mjs';
import { JOBS, GENERAL, jobStats, jobById, dateList } from '../js/jobs-stats.mjs';

const today = '2026-12-23';
const d = day => '2026-12-' + String(day).padStart(2, '0');
const scope = id => 'item:' + jobItemId('habit', id);
function fixture({ habits = [], log = {}, freezes = {}, records = {}, todo, assignments } = {}, day = today) {
  const s = { today: day, habits: habits.map(H.normalizeHabit), log, todo: T.normalizeTodo(todo, day) };
  const ctx = { today: day, records, log, freezes, floorKey: H.dataFloor(records, log) };
  const model = jobsModel(s, ctx, assignments);
  return { ...jobStats(model), ctx, s };
}

test('daily rates and streaks agree with Weekly across partial, rest and protected days', () => {
  const log = {};
  for (const day of [14, 15, 18, 20, 21, 22]) log[d(day)] = { a: { n: 30 } };
  log[d(16)] = { a: { n: 15 } };
  log[d(17)] = { a: { rest: true } };
  log[today] = { a: { n: 5 } };
  const stats = fixture({ log, freezes: { [d(19)]: ['a'] },
    habits: [{ id: 'a', createdOn: d(14), goal: { type: 'minutes', target: 30 } }] });
  const c = stats.statContext(scope('a')), range = stats.statRange('month', today);
  const h = stats.s.habits[0], result = stats.statRecords(c, range);
  assert.deepEqual(result, { count: 6, ok: 6, due: 7, best: 4, currentRun: 4, unit: '日' });
  assert.equal(result.due, H.habitRate(h, range.start, range.end, today, stats.ctx).due);
  assert.equal(result.best, H.bestStreak(h, range.start, today, stats.ctx).n);
  assert.equal(result.currentRun, H.currentStreak(h, today, stats.ctx).n);
  assert.deepEqual([13, 14, 16, 17, 19, 23, 24].map(n => stats.calendarDay(c, d(n)).state),
    ['off', 'done', 'part', 'rest', 'rest', 'part', 'future']);
  assert.equal(stats.calendarDay(c, d(16)).fraction, 0.5);
  const t = stats.statTotals(c, range.start, range.end);
  assert.deepEqual([t.minutes, t.active, t.habits, t.xp], [200, 8, 6, 180]);
});

test('weekly streaks skip protected weeks, pending goals and future records', () => {
  const first = '2026-11-30';
  const log = Object.fromEntries([first, d(1), d(7), d(14), d(15), d(21)].map(k => [k, { w: { n: 1 } }]));
  const weekly = { id: 'w', createdOn: first, freq: { type: 'weekly', times: 2 } };
  const freezes = { [d(7)]: ['w'] };
  const stats = fixture({ habits: [weekly], log, freezes });
  const c = stats.statContext(scope('w')), range = stats.statRange('year', today);
  const result = stats.statRecords(c, range), h = stats.s.habits[0];
  assert.deepEqual(result, { count: 6, ok: 2, due: 2, best: 2, currentRun: 2, unit: '週' });
  assert.equal(result.due, H.habitRate(h, range.start, range.end, today, stats.ctx).due);
  assert.equal(result.currentRun, H.currentStreak(h, today, stats.ctx).n);
  assert.equal(stats.calendarDay(c, today).due, 0);
  assert.equal(stats.calendarDay(c, d(21)).done, 1);
  assert.equal(stats.tally(today).total, H.dayCompletion([h], today, stats.ctx).due);
  assert.equal(stats.tally(d(21)).total, H.dayCompletion([h], d(21), stats.ctx).due);
  const future = fixture({ habits: [weekly], freezes, log: { ...log, [d(24)]: { w: { n: 1 } } } });
  assert.deepEqual(future.statRecords(future.statContext(scope('w')), range), result);
  const met = fixture({ habits: [weekly], freezes, log: { ...log, [today]: { w: { n: 1 } } } });
  assert.equal(met.statRecords(met.statContext(scope('w')), range).currentRun, 3);
});

test('tracked minutes survive check goals, combined gym parts, partial targets and job filters', () => {
  const stats = fixture({
    habits: [{ id: 'gym', link: 'workout' }, { id: 'en', link: 'english' },
      { id: 'med', link: 'medicine', goal: { type: 'minutes', target: 45 } }],
    records: { [d(21)]: {
      mon: { workout_leg: { done: true, duration: '12' }, workout_core: { done: true, duration: '28' },
        english: { done: true, duration: '35' }, medicine: { done: false, duration: '55' } },
      tue: { medicine: { done: true, duration: '30' } },
    } },
  });
  const total = scope => stats.statTotals(stats.statContext(scope), d(21), d(27));
  const t = total('all');
  assert.deepEqual([t.minutes, t.active, t.habits, t.xp], [105, 2, 2, 86]);
  assert.deepEqual([t.jobs.tr.minutes, t.jobs.sc.minutes, t.jobs.doc.minutes], [40, 35, 30]);
  assert.equal(total('job:tr').habits, 1);
  assert.equal(total(scope('en')).minutes, 35);
  assert.equal(total('job:doc').xp, 0);
});

test('step dates and task completion contribute once, and earlier level windows stay historical', () => {
  const start = '2026-11-23', med = { medicine: { done: true } };
  const stats = fixture({
    habits: [{ id: 'med', link: 'medicine', createdOn: today }],
    records: { [start]: { mon: med, tue: med, wed: med, thu: med }, '2026-11-30': { thu: med } },
    todo: { tasks: [{ id: 't', createdOn: start, doneOn: d(2), reward: 500,
      steps: ['2026-11-27', d(1), d(1), d(2)].map((doneOn, i) => ({ id: 's' + i, doneOn })) }] },
    assignments: { [jobItemId('task', 't')]: 'doc' },
  });
  const doc = jobById('doc'), c = stats.statContext('job:doc');
  const nov = stats.statRange('month', start), dec = stats.statRange('month', today);
  const a = stats.statTotals(c, nov.start, nov.end), b = stats.statTotals(c, dec.start, dec.end);
  assert.deepEqual([a.xp, a.steps, a.tasks, a.active], [197, 1, 0, 5]);
  assert.deepEqual([b.xp, b.steps, b.tasks, b.active], [93, 3, 1, 3]);
  assert.equal(stats.tally(d(2), doc).xp, 35);
  assert.deepEqual(stats.levelWindow(doc, nov, a), { before: 1, end: 1 });
  assert.deepEqual(stats.levelWindow(doc, dec, b), { before: 1, end: 2 });
  const p = stats.progress(doc);
  assert.deepEqual([p.lv, p.xp, p.left, p.skills[jobItemId('habit', 'med')]], [2, 50, 190, 2]);
  assert.equal(stats.progress(jobById('li')).lv, 1);
  const habit = stats.statContext(scope('med'));
  const totals = stats.statTotals(habit, nov.start, nov.end);
  assert.deepEqual(stats.levelWindow(doc, nov, totals, habit.chosen), { before: 1, end: 2 });
});

test('routine pose requires every active regular routine in that job and at least one', () => {
  const life = jobById('li'), music = jobById('mu');
  const excluded = [{ id: 'avoid', avoid: true }, { id: 'old', createdOn: d(21), archivedOn: today },
    { id: 'future', createdOn: d(24) }];
  const assignments = { [jobItemId('routine', 'practice')]: 'mu' };
  const read = (routines, row) => fixture({ assignments, todo: { routines, rlog: { [today]: row } } });
  assert.equal(read([], {}).progress(life).pose, 'idle');
  assert.equal(read(excluded, { avoid: 1, old: 1, future: 1 }).progress(life).pose, 'idle');
  const routines = [...excluded, { id: 'a' }, { id: 'b', archivedOn: d(24) }, { id: 'practice' }];
  const some = read(routines, { a: 1, practice: 1 });
  assert.equal(some.progress(life).pose, 'idle');
  assert.equal(some.progress(music).pose, 'routine');
  const all = read(routines, { a: 1, b: 1, avoid: 1 });
  assert.equal(all.progress(life).pose, 'routine');
  assert.equal(all.progress(music).pose, 'idle');
});

test('one task outranks one habit, then all routines, with undo and next-day reset', () => {
  const job = jobById('li');
  const habits = [{ id: 'a', createdOn: d(21), goal: { type: 'minutes', target: 30 } }, { id: 'b' }];
  const log = { [today]: { a: { n: 15 } } };
  const todo = T.normalizeTodo({ routines: [{ id: 'r' }], tasks: [{ id: 't', reward: 0 }, { id: 'u' }] }, today);
  const pose = (state, day = today, owner = job) => fixture({ habits, log, todo: state }, day).progress(owner).pose;
  assert.equal(pose(todo), 'idle');
  const routines = T.toggleRoutine(todo, today, 'r');
  assert.equal(pose(routines), 'routine');
  log[today].a.n = 30;
  assert.equal(pose(routines), 'habit');
  const completed = T.setTaskDone(routines, 't', today);
  assert.equal(pose(completed), 'task');
  assert.equal(pose(completed, today, jobById('doc')), 'idle');
  assert.equal(pose(completed, d(24)), 'idle');
  const undone = T.setTaskDone(completed, 't', null);
  assert.equal(pose(undone), 'habit');
  delete log[today];
  assert.equal(pose(undone), 'routine');
  assert.equal(pose(T.toggleRoutine(undone, today, 'r')), 'idle');
});

test('a promotion still updates level, XP and rank without overriding the daily pose', () => {
  const job = jobById('li');
  const steps = Array.from({ length: 6 }, (_, i) => ({ id: 's' + i, doneOn: i < 5 ? d(22) : null }));
  const todo = T.normalizeTodo({ tasks: [{ id: 't', createdOn: d(22), steps }], routines: [{ id: 'r' }] }, today);
  // 71日 × 30 XP + 5ステップ × 5 XP で Lv.10 まであと 5 XP。
  const start = H.addDays(today, -71);
  const habits = [{ id: 'a', createdOn: start }];
  const log = Object.fromEntries(dateList(start, d(22)).map(k => [k, { a: { n: 1 } }]));
  const read = state => {
    const { lv, xp, rank, pose } = fixture({ habits, log, todo: state }).progress(job);
    return [lv, xp, rank, pose];
  };
  assert.deepEqual(read(todo), [9, 235, job.R[0], 'idle']);
  assert.deepEqual(read(T.toggleStep(todo, 't', 's5', today)), [10, 0, job.R[1], 'idle']);
  assert.deepEqual(read(T.toggleRoutine(todo, today, 'r')), [10, 3, job.R[1], 'routine']);
  assert.deepEqual(read(T.setTaskDone(todo, 't', today)), [10, 25, job.R[1], 'task']);
  log[today] = { a: { n: 1 } };
  assert.deepEqual(read(todo), [10, 25, job.R[1], 'habit']);
});

test('archived habits and routines keep earned XP, avoid routines record slips without XP', () => {
  const stats = fixture({
    habits: [{ id: 'a', createdOn: d(20), archived: true, archivedOn: d(22) }],
    log: { [d(21)]: { a: { n: 1 } } },
    todo: { routines: [{ id: 'r', createdOn: d(20), archivedOn: d(22) },
      { id: 'avoid', createdOn: d(20), avoid: true }],
      rlog: { [d(21)]: { r: 1 }, [d(22)]: { avoid: 1 } } },
  });
  const job = jobById('li'), c = stats.statContext('job:li');
  const t = stats.statTotals(c, d(20), today);
  assert.deepEqual([t.habits, t.routines, t.xp, t.active], [1, 1, 38, 1]);
  assert.equal(stats.progress(job).xp, 38);
  assert.equal(stats.entriesFor(job, 'habit', d(21)).length, 1);
  assert.equal(stats.entriesFor(job, 'habit', today).length, 0);
  assert.equal(stats.calendarDay(c, d(21)).state, 'done');
  assert.equal(stats.calendarDay(c, d(22)).state, 'off');
  const r = stats.findItem(jobItemId('routine', 'avoid'));
  assert.equal(stats.itemState(c, r, d(22)), 'slip');
  assert.equal(stats.statRecords(c, stats.statRange('month', today), r).currentRun, 1);
});

test('week, month and year bins cover exactly their period across New Year and leap day', () => {
  const stats = fixture();
  for (const [period, date, length] of [
    ['week', '2025-01-01', 7], ['month', '2024-02-29', 29], ['year', '2024-02-29', 366],
  ]) {
    const range = stats.statRange(period, date);
    const keys = stats.statBins(range).flatMap(bin => dateList(bin.start, bin.end));
    assert.equal(keys.length, length);
    assert.deepEqual(keys, dateList(range.start, range.end));
  }
});

test('statistics inherit the job palette across all jobs, individual habits and reassignment', () => {
  const habits = [{id:'a', name:'A'}, {id:'b', name:'B'}];
  const a = jobItemId('habit','a'), b = jobItemId('habit','b');
  for (const job of JOBS) {
    const stats = fixture({ habits, assignments: { [a]:job.id, [b]:job.id } });
    const all = stats.statContext('all');
    assert.equal(all.theme, GENERAL);
    assert.equal(all.accent, GENERAL.a);
    assert.equal(all.tint(job), job.spot);
    assert.equal(all.color.get(b), job.spot);
    for (const key of ['job:'+job.id, scope('a'), scope('b')]) {
      const c = stats.statContext(key);
      assert.equal(c.theme, job);
      assert.equal(c.accent, job.a);
      assert.equal(c.color.get(a), job.a);
      assert.equal(c.color.get(b), job.a);
    }
    assert.equal(stats.statContext('item:missing').theme, GENERAL);
  }
});
