import test from "node:test";
import assert from "node:assert/strict";
import * as H from "../js/habit-core.mjs";
import { credit, reconcileManual } from "../js/focus-credit.mjs";

const day = "2026-12-22";
const wk = H.mondayOf(day);
const make = (type, extra = {}) => H.normalizeHabit({ id: "h", goal: { type, target: 30 }, ...extra });
const state = h => ({ habits: [h], records: {}, log: {}, ledger: {} });
const complete = (source, amount = 10) => ({ kind: "complete", source, habitId: "h", day, amount });
const undo = source => ({ kind: "undo", source });
const timer = (source, token, amount = 14) => ({ ...complete(source, amount), kind: "timer", token });
function add(s, event) {
  const previous = JSON.stringify(s);
  const next = credit(s, event);
  assert.equal(JSON.stringify(s), previous);
  return { ...s, ...next };
}
const value = s => H.progressOf(s.habits[0], day, s);
function skipped(s, event, reason) {
  const next = add(s, event);
  assert.equal(next.delta, 0);
  assert.equal(next.reason, reason);
  for (const key of ["ledger", "log", "records"]) assert.equal(next[key], s[key]);
}

test("medicine ignores short credits and a short timer still supersedes its preset", () => {
  const s = state(make("minutes", { link: "medicine" }));
  skipped(s, complete("a", 4), "short");
  const a = add(s, timer("step:a", "short", 4));
  assert.equal(value(a), 0);
  skipped(a, complete("step:a"), "timed");
  const b = add(a, timer("step:a", "full", 5));
  assert.equal(value(b), 5);
  assert.equal(value(add(b, timer("step:a", "next", 5))), 10);
});

test("linked minutes preserve manual activity, rating and notes, including an undo on a different day", () => {
  const s = state(make("minutes", { link: "instrument" }));
  s.records[wk] = { tue: { instrument: { done: true, duration: "11", note: "Spain", rating: 4 }, english: { done: true } } };
  const a = add(s, complete("step:one"));
  assert.equal(value(a), 21);
  assert.equal(a.delta, 10);
  assert.equal(a.log, s.log);
  skipped(a, complete("step:one"), "duplicate");
  const b = add(a, complete("step:two", 15));
  assert.equal(value(b), 36);
  b.records[wk].tue.instrument.duration = "41"; // 連動とは別に手動で5分追加
  const c = add(b, { ...undo("step:one"), day: "2026-12-23", habitId: "other" });
  assert.equal(c.delta, -10);
  assert.equal(value(c), 31);
  const d = add(c, undo("step:two"));
  assert.deepEqual(d.records[wk].tue.instrument, { done: true, duration: "16", note: "Spain", rating: 4 });
  assert.equal(d.records[wk].tue.english.done, true);
  assert.deepEqual(d.ledger, {});
  skipped(d, undo("step:two"), "missing");
});

test("overlapping checks stay checked until their last source is removed, in either order", () => {
  for (const link of [null, "cooking"]) for (const [first, last] of [["a", "b"], ["b", "a"]]) {
    const s = state(make("check", { link }));
    const a = add(s, complete("a"));
    const b = add(a, complete("b"));
    assert.equal(b.delta, 0);
    assert.equal(value(b), 1);
    const c = add(b, undo(first));
    assert.equal(value(c), 1);
    assert.equal(value(add(c, undo(last))), 0);
    const timed = add(b, timer("other", "x"));
    assert.equal(value(add(add(timed, undo(first)), undo(last))), 1);
  }
});

test("pre-existing manual checks and custom fields are kept intact", () => {
  const s = state(make("check"));
  s.log[day] = { h: { n: 1, rest: true }, unrelated: { n: 3 } };
  const checked = add(s, complete("a"));
  assert.equal(checked.log, s.log);
  assert.equal(add(checked, undo("a")).log, s.log);
  const legacy = state(make("minutes", { link: "medicine" }));
  legacy.records[wk] = { tue: { medicine: { done: true, duration: "", note: "note", rating: 2 } } };
  assert.deepEqual(add(add(legacy, complete("a")), undo("a")).records, legacy.records);
});

test("a timed session suppresses same-source preset credit but preserves independent contributions", () => {
  const s = state(make("minutes"));
  const a = add(s, timer("step:a", "token1"));
  skipped(a, timer("step:a", "token1"), "duplicate");
  skipped(a, complete("step:a"), "timed");
  skipped(a, undo("step:a"), "missing");
  const b = add(a, complete("step:b"));
  const c = add(b, timer("step:a", "token2", 6));
  assert.equal(value(c), 30);
  const d = add(c, undo("step:b"));
  assert.equal(value(d), 20);
  assert.equal(d.records, s.records);
  const later = add(d, { ...complete("step:a"), day: "2026-12-23" });
  assert.equal(later.log["2026-12-23"].h.n, 10);
  skipped(later, { ...timer("step:a", "token2"), day: "2026-12-23" }, "duplicate");
});

test("saving a running timer replaces only its own earlier preset, even if shorter or equal", () => {
  for (const link of [null, "instrument"]) for (const minutes of [6, 10, 14]) {
    const s = state(make("minutes", { link }));
    const a = add(add(s, complete("step:a")), complete("step:b", 5));
    if (link) a.records[wk].tue.instrument.duration = "18";
    else a.log = H.setLogValue(a.log, day, "h", 18);
    const b = add(a, timer("step:a", "token", minutes));
    assert.equal(b.delta, minutes - 10);
    assert.equal(value(b), minutes + 8);
    skipped(b, timer("step:a", "token", minutes), "duplicate");
    skipped(b, undo("step:a"), "missing");
    skipped(b, complete("step:a"), "timed");
    assert.equal(value(add(b, undo("step:b"))), minutes + 3);
  }
});

test("a zero-minute timer leaves a preset intact, and a later day's timer is independent", () => {
  const a = add(state(make("minutes")), complete("task:a"));
  skipped(a, timer("task:a", "token", 0), "invalid");
  const b = add(a, { ...timer("task:a", "token"), day: "2026-12-23" });
  assert.equal(value(b), 10);
  const c = add(b, undo("task:a"));
  assert.equal(value(c), 0);
  assert.equal(c.log["2026-12-23"].h.n, 14);
});

test("manual reductions or a change of units protect the remaining custom log from a later undo", () => {
  const s = state(make("count"));
  s.log[day] = { h: { n: 2, rest: true } };
  const a = add(s, complete("b", 2));
  assert.deepEqual(a.log[day].h, { n: 4, rest: true });
  const changed = add({ ...a, habits: [make("minutes")] }, undo("b"));
  assert.equal(changed.log, a.log);
  const manual = { ...a, log: H.setLogValue(a.log, day, "h", 1) };
  const b = add(manual, undo("b"));
  assert.equal(value(b), 1);
  assert.equal(b.log, manual.log);
  assert.deepEqual(b.ledger, {});
});

test("manually clearing and then rechecking a linked habit survives undo in both source orders", () => {
  const habit = make("check", { link: "cooking" });
  const a = add(add(state(habit), complete("a")), complete("b"));
  const before = JSON.stringify(a);
  const records = { [wk]: { tue: { cooking: { done: false } } } };
  const ledger = reconcileManual({ ...a, habit, day, records });
  assert.equal(JSON.stringify(a), before);
  assert.notEqual(ledger, a.ledger);
  const s = { ...a, ledger }; // 元の記録と同じ値に手動で戻した状態
  assert.equal(reconcileManual({ ...s, habit, day }), ledger);
  for (const [first, last] of [["a", "b"], ["b", "a"]]) {
    assert.equal(add(add(s, undo(first)), undo(last)).records, a.records);
  }
});

test("manual reductions preserve later input and timer history without invalidating other days", () => {
  const habit = make("minutes");
  const s = state(habit);
  assert.equal(reconcileManual({ ...s, day, habit }), s.ledger);
  const a = add(add(s, timer("time", "token", 5)), complete("a"));
  const tomorrow = "2026-12-23";
  const b = add(a, { ...complete("b"), day: tomorrow });
  const manual = (s, n) => {
    const log = H.setLogValue(s.log, day, habit.id, n);
    return { ...s, log, ledger: reconcileManual({ ...s, day, habit, log }) };
  };
  assert.equal(manual(b, 20).ledger, b.ledger);
  const c = manual(manual(b, 0), 18);
  skipped(c, timer("time", "token", 5), "duplicate");
  skipped(c, complete("time"), "timed");
  const d = add(add(c, undo("a")), undo("b"));
  assert.equal(value(d), 18);
  assert.equal(d.log[tomorrow], undefined);
  assert.equal(value(add(add(d, complete("a")), undo("a"))), 18);
});

test("invalid, archived, future and externally recorded habits do not receive credit", () => {
  for (const link of ["reading", "workout"]) skipped(state(make("check", { link })), complete("a"), "external");
  for (const props of [{ archived: true }, { createdOn: "2026-12-23" }]) {
    skipped(state(make("count", props)), complete("a"), "inactive");
  }
  const s = state(make("minutes"));
  skipped(s, { ...complete("a"), day: "2026-02-29" }, "inactive");
  skipped(s, timer("a", ""), "invalid");
  skipped(s, timer("a", "token", -10), "invalid");
});
