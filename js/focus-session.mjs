import * as H from "./habit-core.mjs";
import * as T from "./todo-core.mjs";
import * as F from "./focus-plan.mjs";
import { credit } from "./focus-credit.mjs";

// 今日とジョブの両方がこの保存経路を使う。時計も同じ完了処理を通す。
export function focusSession(deps) {
  const { read, write, loadState, getRecords, setRecords, jobOf, completeTask, toast } = deps;
  function apply(s, events) {
    if (!events.length) return;
    const ledger = read(F.CREDITS) || {}, records = getRecords();
    let result = { records, log: s.log, ledger };
    for (const event of events) {
      const h = s.habits.find(x => x.id === event.habitId);
      if (event.kind === "complete" && h?.goal.type !== "minutes") event.amount = 1;
      result = credit({ ...result, habits: s.habits }, event);
    }
    if (result.records !== records) setRecords(result.records);
    if (result.log !== s.log) write(H.KEYS.log, result.log);
    if (result.ledger !== ledger) write(F.CREDITS, result.ledger);
    return result.reason;
  }
  function saveTodo(next, s) {
    const events = F.transitions(s.todo, next, read(F.PLAN));
    write(T.KEY, next);
    apply(s, events);
  }
  function lookup(target, s) {
    const isHabit = target.kind === "habit";
    const parent = isHabit ? s.habits.find(h => h.id === target.id && !h.archived)
      : s.todo.tasks.find(t => t.id === target.id);
    const item = target.kind === "step" ? parent?.steps.find(st => st.id === target.stepId) : parent;
    if (!item) return null;
    const plan = F.planFor(read(F.PLAN), target);
    const linked = isHabit ? parent : s.habits.find(h => h.id === plan.habitId);
    const habit = F.linkable(linked) ? linked : null;
    const job = jobOf(isHabit ? "habit" : "task", parent);
    const canMinutes = habit?.goal.type === "minutes";
    const canComplete = isHabit ? !!habit && !canMinutes : !item.doneOn && !parent.doneOn;
    const label = isHabit ? (habit?.goal.type === "count" ? "1回記録する" : "この習慣を達成")
      : target.kind === "step" ? "このステップを完了" : "大きなタスクを完了";
    const hint = [job?.name, item !== parent && parent.name, plan.minutes && `目安 ${plan.minutes}分`,
      isHabit && !habit && "時間のみ保存します。達成はいつもの画面で記録できます。"].filter(Boolean).join(" · ");
    return { name: item.name, color: job?.spot, hint, habit, parent, isHabit,
      canMinutes, canComplete, completeLabel: label, habitName: habit?.name };
  }
  function commit(target, { minutes, complete, day, token }) {
    const s = loadState(), info = lookup(target, s);
    const reject = msg => { toast(msg); return false; };
    if (!info || (complete && !info.canComplete)) return reject("状態が変わりました。計測を開き直してください");
    const { habit, isHabit, parent, canMinutes } = info;
    if (!minutes && canMinutes) return reject("記録する分数を入力してください");
    const times = read(F.TIMES) || {};
    if (Object.hasOwn(times, token)) return true;
    const source = F.keyOf(target);
    if ((canMinutes && minutes) || (isHabit && complete)) {
      const reason = apply(s, [{ kind: "timer", source, day, token,
        habitId: habit.id, amount: canMinutes ? minutes : 1 }]);
      if (!["changed", "covered", "duplicate"].includes(reason)) return reject("この日には記録できません");
    }
    if (minutes) write(F.TIMES, { ...times, [token]: { day, source, minutes } });
    // 実測を先に反映し、完了イベントの既定分と重複させない。
    if (complete && !isHabit) {
      if (target.kind === "task") completeTask(parent, day);
      else {
        const fresh = loadState();
        saveTodo(T.toggleStep(fresh.todo, target.id, target.stepId, day), fresh);
      }
    }
    const detail = H.isTimedStudy(habit) && minutes < H.MIN_STUDY ? " · 5分未満のため習慣には未加算"
      : habit && (canMinutes || complete) ? ` · ${habit.name}` : "";
    toast((minutes ? `${minutes}分を記録しました` : "完了しました") + detail);
    return true;
  }
  return { saveTodo, resolve: target => lookup(target, loadState()), commit };
}
