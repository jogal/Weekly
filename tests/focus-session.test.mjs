import test from "node:test";
import assert from "node:assert/strict";
import * as F from "../js/focus-plan.mjs";
import * as H from "../js/habit-core.mjs";
import * as T from "../js/todo-core.mjs";
import { focusSession } from "../js/focus-session.mjs";

const day = "2026-12-22", target = F.step("t", "s");
const sample = { token: "session", minutes: 13, complete: true, day };
function fixture() {
  const music = H.normalizeHabit({ id: "music", link: "instrument", goal: { type: "minutes", target: 30 } });
  const habits = [music, H.normalizeHabit({ id: "h", goal: { type: "count", target: 2 } }),
    H.normalizeHabit({ id: "gym", link: "workout" })];
  const store = {
    [T.KEY]: T.normalizeTodo({ tasks: [{ id: "t", steps: [{ id: "s", name: "8小節" }] }] }, day),
    [F.PLAN]: F.withPlan({}, target, { habitId: music.id, amount: 20 })
  };
  const read = k => structuredClone(store[k]);
  const write = (k, v) => { store[k] = structuredClone(v); };
  const loadState = () => ({ today: day, habits, todo: read(T.KEY), log: read(H.KEYS.log) || {} });
  const session = focusSession({
    read, write, loadState, jobOf: () => ({}), toast: () => {},
    getRecords: () => read("records") || {}, setRecords: records => write("records", records),
    completeTask(t, key) {
      const s = loadState();
      session.saveTodo(T.setTaskDone(s.todo, t.id, key), s);
    }
  });
  const toggle = () => {
    const s = loadState();
    session.saveTodo(T.toggleStep(s.todo, "t", "s", day), s);
  };
  const value = id => H.progressOf(habits.find(h => h.id === id), day, { records: read("records") || {}, log: loadState().log });
  return { ...session, read, write, toggle, value, loadState };
}

test("saving a timed step credits actual minutes once and keeps them on undo and redo", () => {
  const f = fixture();
  assert.equal(f.resolve(target).canMinutes, true);
  assert.equal(f.commit(target, sample), true);
  assert.equal(f.value("music"), 13);
  assert.equal(f.loadState().todo.tasks[0].steps[0].doneOn, day);
  assert.equal(f.loadState().todo.tasks[0].doneOn, null);
  f.toggle();
  assert.equal(f.value("music"), 13);
  f.toggle();
  assert.equal(f.value("music"), 13);
  assert.equal(f.read(F.TIMES).session.minutes, 13);
});

test("steps can be timed in several sessions before being completed from another screen", () => {
  const f = fixture();
  const entry = { ...sample, complete: false };
  f.commit(target, entry);
  f.commit(target, entry);
  assert.equal(f.value("music"), 13);
  f.commit(target, { ...entry, token: "next", minutes: 7 });
  f.toggle();
  assert.equal(f.value("music"), 20);
  assert.equal(Object.keys(f.read(F.TIMES)).length, 2);
});

test("untimed step uses the preset, independent from the parent task's count link", () => {
  const f = fixture();
  f.write(F.PLAN, F.withPlan(f.read(F.PLAN), F.task("t"), { habitId: "h" }));
  f.toggle();
  assert.equal(f.value("music"), 20);
  assert.equal(f.value("h"), 0);
  f.toggle();
  assert.equal(f.value("music"), 0);
  assert.equal(f.commit(F.task("t"), sample), true);
  assert.equal(f.value("h"), 1);
  assert.equal(f.loadState().todo.tasks[0].doneOn, day);
  assert.equal(f.loadState().todo.tasks[0].steps[0].doneOn, null);
});

test("external records never get auto-checked, count requires confirmation, minutes need positive time", () => {
  const f = fixture();
  assert.equal(f.resolve(F.habit("gym")).canComplete, false);
  assert.equal(f.commit(F.habit("gym"), { ...sample, complete: false }), true);
  assert.equal(f.value("gym"), 0);
  assert.equal(f.commit(F.habit("h"), { ...sample, token: "count", complete: false }), true);
  assert.equal(f.value("h"), 0);
  assert.equal(f.commit(F.habit("h"), { ...sample, token: "checked" }), true);
  assert.equal(f.value("h"), 1);
  assert.equal(f.commit(target, { ...sample, token: "zero", minutes: 0 }), false);
  assert.equal(f.value("music"), 0);
  assert.equal(f.loadState().todo.tasks[0].steps[0].doneOn, null);
});
