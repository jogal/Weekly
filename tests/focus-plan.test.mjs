import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/focus-plan.mjs';
import * as H from '../js/habit-core.mjs';
import * as T from '../js/todo-core.mjs';
import { assignedJob } from '../js/jobs-model.mjs';

const mon = '2026-12-21', today = '2026-12-22', tomorrow = '2026-12-23';
const todoOf = (...tasks) => T.normalizeTodo({ tasks }, today);
const schedule = (...ids) => ids.reduce((p, id) => F.withPlan(p, F.task(id), { date: today }), {});
const five = todoOf(
  { id: 'a', name: '掃除' },
  { id: 'b', name: '読書会', due: '2026-12-25' },
  { id: 'c', name: 'ジムの手続き', due: today },
  { id: 'd', name: 'サックスの予約', due: tomorrow },
  { id: 'e', name: '学会の抄録', due: mon }
);

test('main quests are the three earliest deadlines across all jobs, unless explicitly planned', () => {
  assert.deepEqual(five.tasks.map(t => assignedJob('task', t, {})), ['li', 'sc', 'tr', 'mu', 'doc']);
  assert.deepEqual(F.mainTasks(five, {}, today), { explicit: false, ids: ['e', 'c', 'd'] });
  const plans = schedule('a', 'b');
  assert.deepEqual(F.mainTasks(five, plans, today), { explicit: true, ids: ['b', 'a'] });
  const finished = T.setTaskDone(T.setTaskDone(five, 'a', today), 'b', today);
  assert.deepEqual(F.mainTasks(finished, plans, today), { explicit: true, ids: [] });
  assert.deepEqual(F.mainTasks(finished, plans, tomorrow), { explicit: false, ids: ['e', 'c', 'd'] });
});

test('three slots are shared, editing an existing choice or moving it to another day is allowed', () => {
  const plans = schedule('a', 'b', 'c');
  assert.equal(F.hasRoom(five, plans, 'd', today), false);
  assert.equal(F.hasRoom(five, plans, 'a', today), true);
  assert.equal(F.hasRoom(five, plans, 'd', tomorrow), true);
  assert.equal(F.hasRoom(five, plans, 'd', ''), true);
  assert.equal(F.hasRoom(T.setTaskDone(five, 'a', today), plans, 'd', today), true);
  // An imported plan or undo can leave more than three open choices.
  const overflow = F.withPlan(plans, F.task('e'), { date: today });
  assert.deepEqual(F.mainTasks(five, overflow, today).ids, ['e', 'c', 'b']);
});

test('missed plans reappear, upcoming plans wait even if overdue, and deadlines remain separate', () => {
  const target = F.task('e');
  const plans = F.withPlan({}, target, { date: tomorrow, minutes: 20 });
  const moved = F.withPlan(plans, F.task('c'), { date: mon });
  assert.deepEqual(F.mainTasks(five, moved, today), { explicit: false, ids: ['c', 'd', 'b'] });
  assert.deepEqual(F.mainTasks(five, moved, tomorrow), { explicit: true, ids: ['e'] });
  assert.equal(T.openTasks(five)[0].due, mon);
  const saved = T.saveTask(five, { ...T.openTasks(five)[0], due: '2026-12-30' }, today);
  assert.equal(saved.tasks.find(t => t.id === 'e').due, '2026-12-30');
  assert.equal(F.planFor(moved, target).date, tomorrow);
  assert.equal(F.planFor(plans, F.task('c')).date, '');
  assert.deepEqual(F.withPlan(moved, F.task('c'), {}), plans);
});

test('plan keys distinguish kinds, step parents and arbitrary IDs, and invalid dates are discarded', () => {
  const targets = [F.task('x'), F.habit('x'), F.step('x', 'a:b'), F.step('x:a', 'b')];
  assert.equal(new Set(targets.map(F.keyOf)).size, 4);
  const [task, habit, step] = targets;
  for (const date of ['2026-02-29', '2026-13-01', '2026-1-2', [today], null]) {
    assert.equal(F.planFor({ [F.keyOf(task)]: { date } }, task).date, '');
  }
  const fields = { date: today, minutes: 15, habitId: 'h', amount: 10 };
  assert.deepEqual(F.planFor(F.withPlan({}, task, fields), task), fields);
  assert.deepEqual(F.planFor(F.withPlan({}, step, fields), step), { ...fields, date: '' });
  assert.deepEqual(F.planFor(F.withPlan({}, habit, fields), habit), {
    date: '', minutes: 15, habitId: '', amount: 0
  });
  for (const minutes of [-1, 0, 1.5, '5', 1441]) assert.deepEqual(F.withPlan({}, task, { minutes }), {});
  assert.equal(F.planFor(F.withPlan({}, task, { minutes: 1440 }), task).minutes, 1440);
});

test('time options keep unfinished steps with their parent and skip completed and future tasks', () => {
  const todo = todoOf(
    { id: 'old', steps: [{ id: 's' }, { id: 'done', doneOn: mon }] },
    { id: 'later', steps: [{ id: 's' }] },
    { id: 'done', doneOn: mon, steps: [{ id: 's' }] },
    { id: 'other' }
  );
  let plans = F.withPlan({}, F.task('old'), { date: mon, minutes: 40 });
  plans = F.withPlan(plans, F.task('later'), { date: tomorrow, minutes: 5 });
  plans = F.withPlan(plans, F.step('old', 's'), { minutes: 5 });
  const rows = F.optionsFor({ todo, habits: [], today }, {}, plans);
  assert.deepEqual(rows.map(r => [r.target, r.minutes]), [
    [F.task('old'), 40], [F.step('old', 's'), 5], [F.task('other'), 0]
  ]);
  assert.equal(rows[1].item, todo.tasks[0].steps[0]);
  assert.equal(rows[1].owner, todo.tasks[0]);
  assert.deepEqual(F.fitting(rows, 5), [rows[1]]);
});

test('only active, due, unfinished habits and weekly goals still below quota are suggested', () => {
  const habits = [
    { id: 'daily' }, { id: 'rest' }, { id: 'done' }, { id: 'archived', archived: true },
    { id: 'future', createdOn: tomorrow }, { id: 'frozen' },
    { id: 'monday', freq: { type: 'days', days: [0] } },
    { id: 'tuesday', freq: { type: 'days', days: [1] } },
    { id: 'met', freq: { type: 'weekly', times: 1 } },
    { id: 'pending', freq: { type: 'weekly', times: 2 } }
  ].map(H.normalizeHabit);
  const ctx = { freezes: { [today]: ['frozen'] }, log: {
    '2026-12-20': { pending: { n: 1 } },
    [mon]: { pending: { n: 1 }, met: { n: 1 } },
    [today]: { rest: { rest: true }, done: { n: 1 } }
  } };
  const rows = F.optionsFor({ todo: todoOf(), habits, today }, ctx, {});
  assert.deepEqual(rows.map(r => r.item.id), ['daily', 'tuesday', 'pending']);
  assert.deepEqual(F.fitting(rows, 60), []);
});

test('time goals use remaining minutes capped by estimates, checks require estimates', () => {
  const habits = [
    { id: 'linked', link: 'instrument', goal: { type: 'minutes', target: 30 } },
    { id: 'short', goal: { type: 'minutes', target: 30 } },
    { id: 'long', goal: { type: 'minutes', target: 30 } },
    { id: 'check' }
  ].map(H.normalizeHabit);
  const ctx = {
    log: { [today]: { short: { n: 8 }, long: { n: 27 } } },
    records: { [mon]: { tue: { instrument: { done: true, duration: '12' } } } }
  };
  let plans = F.withPlan({}, F.habit('short'), { minutes: 10 });
  plans = F.withPlan(plans, F.habit('long'), { minutes: 15 });
  plans = F.withPlan(plans, F.habit('check'), { minutes: 5 });
  const rows = F.optionsFor({ todo: todoOf(), habits, today }, ctx, plans);
  assert.deepEqual(rows.map(r => r.minutes), [18, 10, 3, 5]);
  assert.deepEqual(F.fitting(rows, 10).map(r => r.item.id), ['short', 'check', 'long']);
});

test('time filters include exact boundaries and order longest first, 60+ includes longer blocks', () => {
  const values = [0, 5, 15, 16, 30, 31, 59, 60, 90];
  const rows = values.map(minutes => ({ minutes }));
  const times = slot => F.fitting(rows, slot).map(r => r.minutes);
  assert.deepEqual(times(15), [15, 5]);
  assert.deepEqual(times(30), [30, 16, 15, 5]);
  assert.deepEqual(times(60), [90, 60, 59, 31, 30, 16, 15, 5]);
  assert.deepEqual(rows.map(r => r.minutes), values);
});

test('linkable habits exclude archived, workout and reading sources', () => {
  const habits = H.ensureHabits(null, today).habits;
  assert.deepEqual(habits.filter(F.linkable).map(h => h.link).sort(),
    ['cooking', 'english', 'instrument', 'medicine']);
  assert.ok(F.linkable(H.normalizeHabit({ id: 'custom' })));
  assert.ok(!F.linkable(H.normalizeHabit({ id: 'old', archived: true })));
});

test('step and parent emit independent completion, undo and redo, never crediting untouched steps', () => {
  const initial = todoOf({ id: 'p', steps: [{ id: 's' }, { id: 'other' }] });
  const parent = F.task('p'), step = F.step('p', 's');
  let plans = F.withPlan({}, parent, { habitId: 'check' });
  plans = F.withPlan(plans, step, { habitId: 'minutes', amount: 15 });
  plans = F.withPlan(plans, F.step('p', 'other'), { habitId: 'count', amount: 2 });
  const events = (a, b) => F.transitions(a, b, plans);
  const stepDone = T.toggleStep(initial, 'p', 's', today);
  const both = T.setTaskDone(stepDone, 'p', today);
  const stepEvent = { source: F.keyOf(step), kind: 'complete', habitId: 'minutes', amount: 15, day: today };
  const parentEvent = { source: F.keyOf(parent), kind: 'complete', habitId: 'check', amount: 1, day: today };
  assert.deepEqual(events(initial, stepDone), [stepEvent]);
  assert.deepEqual(events(stepDone, both), [parentEvent]);
  assert.deepEqual(events(both, T.moveStep(both, 'p', 's', 1)), []);
  const reopened = T.setTaskDone(both, 'p', null);
  assert.deepEqual(events(both, reopened), [{ source: parentEvent.source, kind: 'undo' }]);
  const cleared = T.toggleStep(reopened, 'p', 's', tomorrow);
  assert.deepEqual(events(reopened, cleared), [{ source: stepEvent.source, kind: 'undo' }]);
  assert.deepEqual(events(cleared, T.toggleStep(cleared, 'p', 's', tomorrow)), [{ ...stepEvent, day: tomorrow }]);
  assert.deepEqual(events(reopened, T.setTaskDone(reopened, 'p', tomorrow)), [{ ...parentEvent, day: tomorrow }]);
});

test('a corrected date reverses the original credit first, unlinking does not prevent undo', () => {
  const initial = todoOf({ id: 'p' });
  const plans = F.withPlan({}, F.task('p'), { habitId: 'h' });
  const yesterday = T.setTaskDone(initial, 'p', mon);
  const corrected = T.setTaskDone(yesterday, 'p', today);
  const source = F.keyOf(F.task('p'));
  assert.deepEqual(F.transitions(yesterday, corrected, plans), [
    { source, kind: 'undo' }, { source, kind: 'complete', habitId: 'h', amount: 1, day: today }
  ]);
  assert.deepEqual(F.transitions(corrected, initial, {}), [{ source, kind: 'undo' }]);
  assert.deepEqual(F.transitions(initial, corrected, {}), []);
  assert.deepEqual(F.transitions(todoOf(), corrected, plans), []);
});
