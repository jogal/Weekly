import test from "node:test";
import assert from "node:assert/strict";
import { outputReport, canRecord } from "../js/outputs.mjs";
import * as T from "../js/todo-core.mjs";
import * as H from "../js/habit-core.mjs";

const today = "2026-01-04";
const owner = task => task.id === "a" ? "sc" : "mu";
const report = (t, scope = "all") => outputReport(t, today, today, scope, owner);
function sample() {
  return T.normalizeTodo({
    tasks: [
      { id: "a", name: "原稿Ａ", due: "2026-01-05", output: "send", hint: "一節から", steps: [{ name: "構成", doneOn: today }] },
      { id: "b", name: "公開用デモ", due: "2026-01-03", output: "publish" },
      { id: "c", name: "印刷", doneOn: today },
    ],
    outputs: [
      { id: "m", name: "発表", job: "mu", doneOn: "2025-12-29", output: "publish" },
      { id: "n", name: "旧稿", job: "sc", doneOn: "2025-12-28", output: "send" },
    ],
    planReceipts: { batch: today }, habitHints: { cooking: "定番" },
  }, today);
}

test("one output per completed flagged task, no double gold, undo follows task", () => {
  const t = sample();
  assert.equal(report(t).weekly.length, 1);
  const done = T.setTaskDone(t, "a", today);
  const replay = T.setTaskDone(done, "a", today);
  assert.deepEqual(report(replay).weekly.map(x => x.name), ["原稿Ａ", "発表"]);
  const plain = structuredClone(done);
  delete plain.tasks[0].output;
  delete plain.outputs;
  assert.deepEqual(T.dayGoldItems(replay, today), T.dayGoldItems(plain, today));
  assert.deepEqual(report(T.setTaskDone(replay, "a", null)).weekly, report(t).weekly);
});

test("Monday to Sunday, monthly publishing and job filters are independent", () => {
  const t = sample();
  assert.equal(report(t).published.length, 0);
  const done = T.setTaskDone(t, "b", today);
  assert.equal(report(done).published.length, 1);
  assert.equal(report(done, "sc").weekly.length, 0);
  assert.equal(report(done, "mu").weekly.length, 2);
  const next = H.addDays(today, 1);
  const future = outputReport(done, next, next, "all", owner);
  assert.equal(future.weekly.length, 0);
  assert.equal(future.published.length, 1);
});

test("next choice follows open tasks and imported fields survive ordinary edits", () => {
  const t = sample();
  assert.equal(report(t).next.id, "b");
  t.nextOutput = "a";
  const restored = T.normalizeTodo(T.saveTask(t, { ...t.tasks[0], name: "稿" }, today), today);
  assert.equal(report(restored).next.id, "a");
  assert.equal(restored.tasks[0].hint, "一節から");
  assert.deepEqual(restored.planReceipts, t.planReceipts);
  assert.deepEqual(restored.habitHints, t.habitHints);
  assert.deepEqual(restored.outputs, t.outputs);
  assert.equal(report(T.setTaskDone(restored, "a", today)).next.id, "b");
  assert.equal(report(T.deleteTask(restored, "a")).next.id, "b");
});

test("one-line outputs reject repeated entries and names matching open tasks", () => {
  const t = sample();
  assert.ok(canRecord(t, "原稿 a", today));
  assert.ok(canRecord(t, "発 表", "2025-12-29"));
  assert.ok(canRecord(t, "   ", today));
  assert.equal(canRecord(t, "発表", today), "");
});
