import test from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../js/habit-core.mjs';
import * as T from '../js/todo-core.mjs';
import { applyPlan } from '../js/inbox-plan.mjs';

const today = '2028-02-29', start = '2028-01-20';
const command = p => ({ kind: '計画', id: 'fixture1', note: JSON.stringify({ v: 1, key: 'sample', ...p }) });
function fixture() {
  const todo = {
    tasks: [
      { id: 'a', name: 'ポスターＡ', createdOn: start, steps: [{ id: 's', name: '図案', doneOn: start }], icon: '🎨', reward: 7, extra: true },
      { id: 'b', name: '発送', createdOn: start, steps: [], due: today, output: 'send', hint: '手入力' },
      { id: 'c', name: '受付', createdOn: start, doneOn: start, steps: [] },
    ],
    routines: [{ id: 'r', name: '水やり', createdOn: start }, { id: 'z', name: '点検', createdOn: start, archivedOn: today }],
    rlog: { [start]: { r: 1 } }, habitHints: { reading: '保存済み' }, extra: { x: true },
  };
  const habits = H.ensureHabits(null, start);
  const values = new Map([[T.KEY, JSON.stringify(todo)], [H.KEYS.habits, JSON.stringify(habits)]]);
  const writes = [];
  const storage = {
    getItem: k => values.get(k) ?? null,
    setItem(k, value) { writes.push(k); values.set(k, value); },
  };
  return { todo, values, writes, storage, read: () => JSON.parse(values.get(T.KEY)) };
}

test('plan fills only open task blanks, keeps progress and writes one replay receipt', () => {
  const f = fixture();
  const item = command({
    tasks: [
      { name: 'ポスター a', match: start, hint: '明るく', due: today, output: 'publish', steps: ['置換しない'] },
      { name: '発送', match: start, hint: '変更', due: start, output: 'publish' },
      { name: '受付', match: start, due: today },
      { name: '案内状', due: today, output: 'send', steps: ['図案', '校正', '校 正'], hint: '封書' },
    ],
    routines: [{ name: '点検', slot: 'am' }], hints: { cooking: '手順を確認', reading: '変更' },
  });
  item.steps = item.note.slice(100);
  item.note = item.note.slice(0, 100);
  assert.deepEqual(applyPlan(f.storage, item, today), { status: 'applied', tasks: 1, routines: 1, updated: 1 });
  const result = f.read();
  assert.deepEqual(result.tasks.slice(0, 3), [{ ...f.todo.tasks[0], output: 'publish', hint: '明るく', due: today }, ...f.todo.tasks.slice(1)]);
  const added = result.tasks[3];
  assert.deepEqual(added.steps.map(s => [s.name, s.doneOn]), [['校正', null]]);
  assert.equal(added.output, 'send');
  assert.equal(added.hint, '封書');
  assert.equal(added.doneOn, null);
  assert.equal(result.routines[2].slot, 'am');
  assert.deepEqual(result.rlog, f.todo.rlog);
  assert.deepEqual(result.extra, f.todo.extra);
  assert.deepEqual(result.habitHints, { cooking: '手順を確認', reading: '保存済み' });
  assert.deepEqual(result.planReceipts, { sample: today });
  const restored = T.normalizeTodo(result, today);
  assert.deepEqual(restored.habitHints, result.habitHints);
  assert.deepEqual(restored.planReceipts, result.planReceipts);
  assert.deepEqual(restored.tasks[3], added);
  result.tasks.pop();
  f.values.set(T.KEY, JSON.stringify(result));
  assert.deepEqual(applyPlan(f.storage, { ...item, id: 'retry' }, today), { status: 'seen' });
  assert.deepEqual(f.writes, [T.KEY]);
  assert.deepEqual(f.read(), result);
});

test('skip aliases, steps, active habits and daily entries across kinds and within a batch', () => {
  const f = fixture();
  const item = command({
    tasks: [{ name: 'ポスター-a' }, { name: '新規', aliases: ['図 案。'] }, { name: '水やり' }, { name: '読書' }, { name: 'A/B' }],
    routines: [{ name: 'ａｂ', slot: 'night' }, { name: '台所', aliases: ['自炊'], slot: 'am' }],
  });
  assert.deepEqual(applyPlan(f.storage, item, today), { status: 'applied', tasks: 1, routines: 0, updated: 0 });
  assert.deepEqual(f.read().tasks.at(-1).name, 'A/B');
  assert.deepEqual(f.read().tasks.slice(0, 3), f.todo.tasks);
});

test('reject malformed or ambiguous plans without any partial changes', () => {
  const entry = { name: '発送', match: start };
  for (const bad of [
    { v: 2 }, { key: '__proto__' }, { key: 'constructor' }, { tasks: null }, { tasks: [{ ...entry, match: today }] },
    { tasks: [entry, entry] }, { tasks: [{ name: 'A', due: '2028-02-30' }] }, { tasks: [{ name: 'A', output: true }] },
    { tasks: [{ name: 'A', steps: Array(31).fill('B') }] }, { tasks: [{ name: 'A', doneOn: today }] },
    { tasks: [{ name: 'A', reward: 100 }] }, { tasks: [{ name: 'X'.repeat(41) }] }, { tasks: [{ name: 'A', aliases: [null] }] },
    { hints: { constructor: 'B' } }, { hints: { workout: 'x'.repeat(161) } }, { unknown: 1 }, { routines: [{ name: 'A', slot: 'nope' }] },
  ]) {
    const f = fixture();
    const item = command({ tasks: [{ ...entry, name: 'ポスターA', due: today }], ...bad });
    assert.equal(applyPlan(f.storage, item, today).status, 'blocked');
    assert.deepEqual(f.writes, []);
  }
});

test('missing, ambiguous, changed or unwritable source and ID collisions block safely', () => {
  const item = command({ tasks: [{ name: '追加' }, { name: '発送', match: start }] });
  for (const setup of [
    f => f.values.delete(H.KEYS.habits),
    f => f.values.set(T.KEY, '{'),
    f => f.values.set(T.KEY, JSON.stringify({ ...f.todo, tasks: [...f.todo.tasks, { ...f.todo.tasks[1], id: 'other' }] })),
    f => f.values.set(T.KEY, JSON.stringify({ ...f.todo, tasks: [...f.todo.tasks, { name: '別件', id: 'plan_sample_t0' }] })),
    f => { f.storage.setItem = () => { throw Error('quota'); }; },
    f => { let n = 0; f.storage.getItem = k => ++n > 2 ? null : f.values.get(k); },
  ]) {
    const f = fixture();
    setup(f);
    const before = new Map(f.values);
    assert.equal(applyPlan(f.storage, item, today).status, 'blocked');
    assert.deepEqual(f.values, before);
    assert.deepEqual(f.writes, []);
  }
});
