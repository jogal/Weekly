import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOCK_KEY, NOTES_KEY, clockState, clockText, elapsedMs } from '../js/focus-clock.mjs';

const habit = { kind: 'habit', id: '1' };
const task = { kind: 'task', id: '1' };
const step = { kind: 'step', id: '1', stepId: 'a' };
const day = '2026-12-22';
const save = { minutes: 10, complete: false, day };

function fixture(accept = () => true) {
  const store = new Map();
  const sent = [];
  let time = new Date(2026, 11, 22, 23, 58).getTime();
  const now = () => time;
  const read = key => JSON.parse(store.get(key) ?? 'null');
  const write = (key, value) => store.set(key, JSON.stringify(value));
  const commit = (target, entry) => { sent.push({ target, ...entry }); return accept(); };
  const reload = () => clockState({ read, write, commit, now });
  return { now, read, write, sent, reload, advance(ms) { time += ms; }, state: reload() };
}

test('スリープと再読み込みの間も実時間で計測し、一時停止中は経過しない', () => {
  const f = fixture();
  const first = f.state.start(habit);
  f.advance(3_612_567);
  const fresh = f.reload();
  assert.deepEqual(fresh.current(), first);
  assert.equal(clockText(elapsedMs(first, f.now())), '01:00:12');
  const paused = fresh.setRunning(first, false);
  f.advance(1_800_000);
  assert.equal(elapsedMs(paused, f.now()), 3_612_567);
  assert.equal(fresh.setRunning(paused, false), paused);
  const resumed = f.reload().setRunning(paused, true);
  f.advance(500);
  assert.equal(clockText(elapsedMs(resumed, f.now())), '01:00:13');
  f.advance(-2000);
  assert.equal(elapsedMs(resumed, f.now()), paused.elapsed);
  assert.deepEqual(f.sent, []);
});

test('同時に1件だけ計測し、古いタブからの操作で別の状態を上書きしない', () => {
  const f = fixture();
  const s = f.state.start(step);
  const other = f.reload();
  assert.equal(other.start(task), null);
  const paused = other.setRunning(s, false);
  assert.equal(f.state.setRunning(s, false), null);
  assert.equal(f.state.discard(s), false);
  assert.equal(other.start(step), null);
  assert.equal(other.discard(paused), true);
  const next = f.state.start(task);
  assert.equal(other.saveNote(paused, '古いメモ'), false);
  assert.equal(other.finish(paused, save), false);
  assert.deepEqual(f.state.current(), next);
  assert.deepEqual(f.sent, []);
});

test('終了確認までは記録せず、修正した分数と明示的な完了指定だけを一度送る', () => {
  const f = fixture();
  const s = f.state.start(task);
  f.advance(62_345);
  assert.equal(f.state.finish(s, save), false);
  const paused = f.state.setRunning(s, false);
  assert.equal(clockText(paused.elapsed), '01:02');
  for (const minutes of [0, -1, 0.5, 1441, NaN, '10']) {
    assert.equal(f.state.finish(paused, { ...save, minutes }), false);
  }
  assert.equal(f.state.finish(paused, { ...save, complete: 'false' }), false);
  assert.deepEqual(f.sent, []);
  assert.equal(f.state.finish(paused, save), true);
  assert.equal(f.state.finish(paused, save), false);
  assert.deepEqual(f.sent, [{ target: task, ...save, token: s.token }]);
  assert.equal(f.read(CLOCK_KEY), null);
});

test('日付をまたいだら現地の開始日または今日のみ選べる', () => {
  for (const selected of [day, '2026-12-23']) {
    const f = fixture();
    const s = f.state.start(habit);
    assert.equal(s.day, day);
    f.advance(300_000);
    const paused = f.state.setRunning(s, false);
    assert.equal(f.state.finish(paused, { ...save, day: '2026-12-21' }), false);
    assert.equal(f.state.finish(paused, { ...save, day: '2026-12-24' }), false);
    assert.equal(f.state.finish(paused, { ...save, day: selected }), true);
    assert.equal(f.sent.length, 1);
    assert.equal(f.sent[0].day, selected);
  }
});

test('保存に失敗したら停止状態を維持し、再試行も同じトークンで送る', () => {
  let accept = false;
  const f = fixture(() => accept);
  const paused = f.state.setRunning(f.state.start(step), false);
  const complete = { day, complete: true, minutes: 0 };
  assert.equal(f.state.finish(paused, complete), false);
  assert.deepEqual(f.reload().current(), paused);
  accept = true;
  assert.equal(f.reload().finish(paused, complete), true);
  assert.deepEqual(f.sent[0], { target: step, ...complete, token: paused.token });
  assert.deepEqual(f.sent[1], f.sent[0]);
});

test('再開メモは習慣・タスク・各手順を区別し、記録や破棄の後も残る', () => {
  const f = fixture();
  const targets = [habit, task, step, { ...step, stepId: 'b' }];
  targets.forEach((target, i) => {
    const s = f.state.start(target);
    assert.equal(f.state.note(target), '');
    assert.equal(f.state.saveNote(s, '再開' + i), true);
    if (i % 2) f.state.discard(s);
    else f.state.finish(f.state.setRunning(s, false), save);
  });
  targets.forEach((target, i) => assert.equal(f.reload().note(target), '再開' + i));
  const s = f.state.start(step);
  f.state.saveNote(s, 'あ'.repeat(260));
  assert.equal(f.state.note(step).length, 240);
  f.state.saveNote(s, '  ');
  assert.equal(f.state.note(step), '');
  assert.equal(Object.keys(f.read(NOTES_KEY)).length, 3);
});

test('破損した保存データや手順IDなしの対象は計測中とみなさない', () => {
  const f = fixture();
  const s = f.state.start(task);
  for (const invalid of [false, {}, { ...s, day: '2026-13-31' }, { ...s, elapsed: -1 }, { ...s, target: { kind: 'step', id: '1' } }]) {
    f.write(CLOCK_KEY, invalid);
    assert.equal(f.state.current(), null);
  }
  assert.equal(f.state.start({ kind: 'step', id: '1' }), null);
  assert.ok(f.state.start(habit));
});
