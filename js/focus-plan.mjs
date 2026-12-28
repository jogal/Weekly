// 既存タスクの正規化・統合で失われないよう、予定は対象の固定IDで管理する。
import * as H from "./habit-core.mjs";
import * as T from "./todo-core.mjs";

export const PLAN = "wt_focus_plan_v1";
export const TIMES = "wt_focus_time_v1";
export const CREDITS = "wt_focus_credits_v1";
export const LIMIT = 3;
export const keyOf = t => JSON.stringify([t.kind, t.id, t.kind === "step" ? t.stepId : ""]);
export const task = id => ({ kind: "task", id });
export const step = (id, stepId) => ({ kind: "step", id, stepId });
export const habit = id => ({ kind: "habit", id });
export const linkable = h => h && !h.archived && !["reading", "workout"].includes(h.link);
const duration = value => Number.isInteger(value) && value > 0 && value <= 1440 ? value : 0;

export function planFor(plans, target) {
  const raw = plans?.[keyOf(target)] || {};
  const date = target.kind === "task" && typeof raw.date === "string" && /^\d{4}-\d\d-\d\d$/.test(raw.date) &&
    H.addDays(raw.date, 0) === raw.date ? raw.date : "";
  return {
    date, minutes: duration(raw.minutes),
    habitId: target.kind !== "habit" && typeof raw.habitId === "string" ? raw.habitId : "",
    amount: duration(raw.amount)
  };
}

export function withPlan(plans, target, fields) {
  const result = { ...plans }, key = keyOf(target);
  const plan = planFor({ [key]: fields }, target);
  if (!plan.habitId) plan.amount = 0;
  if (plan.date || plan.minutes || plan.habitId) result[key] = plan;
  else delete result[key];
  return result;
}

// 今日の枠は全ジョブで共有する。自分で決めていない日だけ、期限の近い順に候補を出す。
export function mainTasks(todo, plans, day) {
  const date = t => planFor(plans, task(t.id)).date;
  const explicit = todo.tasks.some(t => date(t) === day && (!t.doneOn || t.doneOn === day));
  const list = T.openTasks(todo).filter(t => explicit ? date(t) === day : date(t) <= day);
  return { explicit, ids: list.slice(0, LIMIT).map(t => t.id) };
}

export function hasRoom(todo, plans, id, day) {
  return !day || todo.tasks.filter(t => !t.doneOn && t.id !== id &&
    planFor(plans, task(t.id)).date === day).length < LIMIT;
}

// 分数が未登録のタスクやチェック習慣は推定しない。時間目標の習慣は残り時間まで。
export function optionsFor({ todo, habits, today }, ctx, plans) {
  const list = [];
  function add(target, item, owner, remaining = 0) {
    const estimate = planFor(plans, target).minutes;
    const suggested = remaining && estimate ? Math.min(remaining, estimate) : remaining || estimate;
    const minutes = target.kind === "habit" && H.isTimedStudy(item) ? Math.max(H.MIN_STUDY, suggested) : suggested;
    list.push({ target, item, owner, minutes });
  }
  for (const t of T.openTasks(todo)) {
    if (planFor(plans, task(t.id)).date > today) continue;
    add(task(t.id), t, t);
    for (const st of t.steps) if (!st.doneOn) add(step(t.id, st.id), st, t);
  }
  for (const h of habits) {
    if (h.archived || !H.isActiveOn(h, today) || H.isRest(h, today, ctx) || H.isFrozen(h, today, ctx) || H.isAchieved(h, today, ctx)) continue;
    if (h.freq.type === "weekly") {
      if (H.weekCount(h, H.mondayOf(today), ctx) >= h.freq.times) continue;
    } else if (!H.isDue(h, today)) continue;
    add(habit(h.id), h, h, h.goal.type === "minutes" ? H.targetOf(h) - H.progressOf(h, today, ctx) : 0);
  }
  return list;
}

export function fitting(rows, slot) {
  // 60分以上空いているときは長い候補を優先し、31〜59分も見つけられるようにする。
  return rows.filter(r => r.minutes && (slot === 60 || r.minutes <= slot))
    .sort((a, b) => b.minutes - a.minutes);
}

// 完了日が変わった対象だけ処理する。親の完了時に残りのステップへは加算しない。
export function transitions(before, after, plans) {
  const events = [];
  function compare(target, prev, next) {
    if (!prev || prev.doneOn === next.doneOn) return;
    const source = keyOf(target);
    if (prev.doneOn) events.push({ source, kind: "undo" });
    const p = planFor(plans, target);
    if (next.doneOn && p.habitId) events.push({
      source, kind: "complete", habitId: p.habitId, day: next.doneOn, amount: p.amount || 1
    });
  }
  const old = new Map(before.tasks.map(t => [t.id, t]));
  for (const t of after.tasks) {
    const prev = old.get(t.id);
    if (!prev) continue;
    compare(task(t.id), prev, t);
    const steps = new Map(prev.steps.map(st => [st.id, st]));
    for (const st of t.steps) compare(step(t.id, st.id), steps.get(st.id), st);
  }
  return events;
}
