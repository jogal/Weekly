// タスク連動で仮に足した分だけを取り消せるよう、習慣・日付ごとに内訳を記録する。
// 手入力と実測分は確定扱い。習慣の正本は従来の records / log のまま。
import * as H from "./habit-core.mjs";

const total = entries => Object.values(entries).reduce((sum, n) => sum + n, 0);
const validDay = day => /^\d{4}-\d{2}-\d{2}$/.test(day) && H.addDays(day, 0) === day;
const needsReset = (row, h, current) => row.unit !== h.goal.type || row.link !== h.link || current < row.expected;

// 手動で減らした後に再入力すると、次の完了・取り消し時には減少を検出できない。
// 減らした時点で仮加算を確定し、再送を防ぐための連動元と計測トークンは保持する。
export function reconcileManual({ habit, day, records, log, ledger }) {
  const bucket = JSON.stringify([day, habit.id]);
  const row = ledger?.[bucket];
  if (!row) return ledger;
  const current = H.progressOf(habit, day, { records, log });
  if (!needsReset(row, habit, current)) return ledger;
  const pending = Object.fromEntries(Object.keys(row.pending).map(key => [key, 0]));
  return { ...ledger, [bucket]: { ...row, unit: habit.goal.type, link: habit.link,
    pending, base: current, expected: current, preserveDone: false } };
}

export function credit({ habits, records = {}, log = {}, ledger = {} }, event) {
  const { source, kind, token } = event;
  const skip = reason => ({ records, log, ledger, delta: 0, reason });
  if (!source || typeof source !== "string" || !["complete", "timer", "undo"].includes(kind)) return skip("invalid");
  const entries = Object.values(ledger);
  const key = "source:" + source;
  const receipt = entries.find(row => Object.hasOwn(row?.pending || {}, key));
  if (kind === "undo" && !receipt) return skip("missing");
  if (kind === "complete" && receipt) return skip("duplicate");
  if (kind === "timer") {
    if (!token || typeof token !== "string") return skip("invalid");
    if (entries.some(row => Object.hasOwn(row?.timers || {}, token))) return skip("duplicate");
  }

  const { habitId, day } = kind === "undo" ? receipt : event;
  const h = habits.find(item => item.id === habitId);
  if (!h || !validDay(day) || !H.isActiveOn(h, day) || (h.archived && kind !== "undo")) return skip("inactive");
  if (h.link === "workout" || h.link === "reading") return skip("external");
  const check = h.goal.type === "check";
  if (kind !== "undo" && (!Number.isSafeInteger(event.amount) || event.amount <= 0)) return skip("invalid");
  // 5分未満の実測は0分。計測済みの印を残してタスク完了時の予定分も重ねない。
  const short = H.isTimedStudy(h) && event.amount < H.MIN_STUDY;
  if (short && kind === "complete") return skip("short");
  const amount = check ? 1 : short ? 0 : event.amount;
  const bucket = JSON.stringify([day, habitId]);
  const old = ledger[bucket];
  if (kind === "complete" && Object.values(old?.timers || {}).includes(source)) return skip("timed");
  const current = H.progressOf(h, day, { records, log });
  const wk = H.mondayOf(day), dk = H.DAY_KEYS[H.weekdayIdx(day)];
  const originalDay = records[wk]?.[dk] || {};
  const prev = originalDay[h.link];

  // 手動で減らした場合はどの分を消したか区別できない。残りを再度引かない。
  // 目標の単位を変えた場合も過去の数値を新しい単位で引かない。
  const reset = !old || needsReset(old, h, current);
  const pending = { ...old?.pending };
  if (reset) for (const k of Object.keys(pending)) pending[k] = 0;
  let base = reset ? current : old.base + (current - old.expected);
  const timers = { ...old?.timers };
  if (kind === "undo") delete pending[key];
  if (kind === "complete") pending[key] = amount;
  if (kind === "timer") {
    // 計測中に手動で完了した場合も、同じ日・習慣・連動元の仮加算を実測分で置き換える。
    delete pending[key];
    timers[token] = source;
    base = check ? Math.max(base, 1) : base + amount;
  }

  // チェック型は連動元が複数あっても1回。最後の連動元を外した時だけ未完了に戻す。
  const expected = check ? Math.max(base, Number(total(pending) > 0)) : base + total(pending);
  const delta = expected - current;
  const next = { ...ledger };
  const preserveDone = reset ? !!prev?.done && !current : old.preserveDone;
  if (Object.keys(pending).length || Object.keys(timers).length) {
    next[bucket] = { day, habitId, unit: h.goal.type, link: h.link, pending, timers, base, expected, preserveDone };
  } else delete next[bucket];

  if (delta && h.link) {
    const change = check ? { type: "toggle" } :
      { type: "minutes", delta: expected - (parseInt(prev?.duration, 10) || 0) };
    const updated = H.linkedDayPatch(originalDay, h, change);
    if (preserveDone && !expected) updated[h.link].done = true;
    records = { ...records, [wk]: { ...records[wk], [dk]: updated } };
  } else if (delta) {
    log = H.setLogValue(log, day, h.id, expected);
  }
  return { records, log, ledger: next, delta, reason: delta ? "changed" : "covered" };
}
