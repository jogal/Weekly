import * as F from "./focus-plan.mjs";
import { MIN_STUDY, isTimedStudy } from "./habit-core.mjs";
import * as T from "./todo-core.mjs";
import { focusSession } from "./focus-session.mjs";
import { createClock } from "./focus-clock.mjs";

const dateText = date => date.slice(5).replace("-", "/");
const rowText = (tag, cls, text) => {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
};
const playIcon = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M7 5.4Q7 3.2 9 4.4L20 11Q21.6 12 20 13L9 19.6Q7 20.8 7 18.6Z"/></svg>';

export function createFocus(deps) {
  const { loadState, read, write, el, btn, toast, sheet, closeSheet, render, jobOf } = deps;
  const { saveTodo, resolve, commit } = focusSession(deps);
  const clock = createClock({ ...deps, resolve, commit });
  let slot = 0, plans = {}, elapsed = new Map(), habits = [], date = "", past = false, moreOpen = false;
  const current = target => F.planFor(plans, target);
  const link = plan => habits.find(h => h.id === plan.habitId && F.linkable(h));
  const toggle = n => { slot = slot === n ? 0 : n; render(); };

  function play(target, name, label = "") {
    return btn(label || playIcon, label ? "hb-chip" : "fp-play", e => {
      e.stopPropagation();
      if (label) closeSheet();
      clock.start(target);
    }, { "aria-label": name + "の集中タイマー" });
  }
  function caption(target) {
    const p = current(target), h = link(p), n = elapsed.get(F.keyOf(target));
    if (past) return n ? `計測 ${n}分` : "";
    return [p.date && (p.date === date ? "今日実行" : dateText(p.date) + "予定"),
      !n && p.minutes && `目安${p.minutes}分`, h && (isTimedStudy(h) && p.amount < MIN_STUDY ? "専門医勉強は5分から加算"
        : h.goal.type === "minutes" && !n ? `完了で${h.name} ＋${p.amount || 1}分` : h.name),
      n && `計測 ${n}分`].filter(Boolean).join(" · ");
  }
  function describe(container, target) {
    const text = caption(target);
    if (text) container.appendChild(rowText("small", "fp-meta", text));
  }

  // タスクの追加・編集と、各項目から直接開くシートで同じ設定欄を使う。
  function fields(box, target, draft) {
    const isTask = target.kind === "task";
    const area = el("div", "fp-fields"), state = loadState();
    function field(name, type, value, update) {
      const label = el("label", "fp-field");
      const input = el(type === "select" ? "select" : "input", "field-input");
      input.setAttribute("aria-label", name);
      if (type !== "select") {
        input.type = type;
        if (type === "number") {
          input.min = "1";
          input.max = "1440";
          input.inputMode = "numeric";
          input.placeholder = "未設定";
        }
        input.value = value || "";
      }
      input.oninput = input.onchange = () => update(type === "number" ? Number(input.value) : input.value);
      label.append(rowText("span", "", name), input);
      area.appendChild(label);
      return { label, input };
    }
    if (isTask) {
      const { input } = field("実行日", "date", draft.date, v => draft.date = v);
      const row = el("div", "fp-shortcuts");
      for (const [label, value] of [["今日", state.today], ["指定なし", ""]]) {
        row.appendChild(btn(label, "hb-chip", () => { input.value = draft.date = value; }));
      }
      area.append(row, el("p", "hb-note", "実行日を指定すると、その日のメインに入ります。期限は変わりません。"));
    }
    const estimate = field("目安（分）", "number", draft.minutes, v => draft.minutes = v);
    const row = el("div", "fp-shortcuts");
    for (const value of [5, 15, 30, 60]) {
      row.appendChild(btn(value + "分", "hb-chip", () => {
        estimate.input.value = draft.minutes = value;
      }));
    }
    area.appendChild(row);
    if (target.kind !== "habit") {
      const choices = state.habits.filter(F.linkable);
      const select = field("連動する習慣", "select", "", id => {
        if (id !== draft.habitId) draft.amount = 0;
        draft.habitId = id;
        sync();
      }).input;
      select.add(new Option("なし", ""));
      for (const h of choices) select.add(new Option(h.name, h.id));
      select.value = draft.habitId || "";
      const amount = field("完了時に加算（分）", "number", draft.amount, n => draft.amount = n);
      const note = el("p", "hb-note");
      area.appendChild(note);
      function sync() {
        const h = choices.find(h => h.id === draft.habitId);
        const timed = h?.goal.type === "minutes";
        amount.label.hidden = !timed;
        if (timed && !draft.amount) draft.amount = draft.minutes || 15;
        amount.input.value = draft.amount || "";
        note.textContent = !h ? "筋トレと読書は従来どおり専用画面で記録します。" : timed
          ? "計測した日は、設定した分数の代わりに実測時間を加算します。"
          : h.goal.type === "check" ? "完了時にチェックします。分数を記録するには習慣の目標を「時間」に変更してください。"
          : "完了すると1回分を加算します。";
      }
      sync();
    }
    box.appendChild(area);
  }
  function savePlan(target, draft) {
    const s = loadState();
    const stored = read(F.PLAN) || {};
    if (target.kind === "task" && !F.hasRoom(s.todo, stored, target.id, draft.date)) {
      toast("この日のメインは3件までです");
      return false;
    }
    const h = s.habits.find(h => h.id === draft.habitId && F.linkable(h));
    const valid = n => Number.isInteger(n) && n > 0 && n <= 1440;
    if (isTimedStudy(h) && draft.amount < MIN_STUDY) {
      toast("専門医勉強に加算する時間は5分以上にしてください");
      return false;
    }
    if ((draft.minutes !== 0 && !valid(draft.minutes)) || (h?.goal.type === "minutes" && !valid(draft.amount))) {
      toast("分数は1〜1440の整数で入力してください");
      return false;
    }
    const next = F.withPlan(stored, target, { ...draft,
      habitId: h?.id || "", amount: h?.goal.type === "minutes" ? draft.amount : 1 });
    if (JSON.stringify(stored) !== JSON.stringify(next)) write(F.PLAN, next);
    return true;
  }
  function taskFields(box, draft) {
    const target = F.task(draft.id);
    draft.focus ??= F.planFor(read(F.PLAN), target);
    const details = el("details", "fp-editor");
    const p = draft.focus;
    details.appendChild(rowText("summary", "", ["実行日・目安・習慣", p.date && dateText(p.date),
      p.minutes && p.minutes + "分", p.habitId && "連動中"].filter(Boolean).join("　")));
    fields(details, target, draft.focus);
    box.appendChild(details);
  }
  function settings(target, name) {
    const draft = F.planFor(read(F.PLAN), target);
    sheet(box => {
      box.appendChild(rowText("h3", "modal-title", name));
      fields(box, target, draft);
      const actions = el("div", "btn-row");
      actions.append(btn("キャンセル", "btn btn-secondary", closeSheet), btn("保存", "btn btn-primary", () => {
        if (!savePlan(target, draft)) return;
        closeSheet();
        render();
      }));
      box.appendChild(actions);
    });
  }
  function setting(target, name) {
    const mini = target.kind === "step";
    const label = target.kind === "habit" ? "目安時間" : mini ? "目安と習慣" : "予定と連動";
    return btn(mini ? "•••" : label, mini ? "fp-menu" : target.kind === "habit" ? "hb-chip" : "td-tbtn",
      () => settings(target, name), { "aria-label": name + "の" + label });
  }
  function choose() {
    const s = loadState(), today = s.today, open = T.openTasks(s.todo);
    const stored = read(F.PLAN);
    const selected = new Set(open.filter(t => F.planFor(stored, F.task(t.id)).date === today).map(t => t.id));
    sheet(box => {
      const title = el("h3", "modal-title");
      box.append(title, el("p", "modal-sub", "全ジョブから3件まで。選んだタスクの実行日を今日に変更します。未指定なら期限順に候補を表示します。"));
      const rows = [];
      function update() {
        title.textContent = `今日のメイン　${selected.size} / ${F.LIMIT}`;
        for (const [id, b] of rows) {
          b.setAttribute("aria-pressed", String(selected.has(id)));
          b.disabled = !selected.has(id) && selected.size >= F.LIMIT;
        }
      }
      for (const t of open) {
        const p = F.planFor(stored, F.task(t.id));
        const b = btn("", "fp-pick", () => {
          if (selected.has(t.id)) selected.delete(t.id);
          else selected.add(t.id);
          update();
        });
        const job = jobOf("task", t);
        const info = [job?.name, p.date && dateText(p.date) + "予定", t.due && dateText(t.due) + "期限"].filter(Boolean);
        b.append(rowText("span", "", t.name), rowText("small", "", info.join(" · ")));
        rows.push([t.id, b]);
        box.appendChild(b);
      }
      update();
      const actions = el("div", "btn-row fp-sticky");
      actions.append(btn("キャンセル", "btn btn-secondary", closeSheet), btn("決定", "btn btn-primary", () => {
        const fresh = loadState();
        if (fresh.today !== today || JSON.stringify(read(F.PLAN)) !== JSON.stringify(stored)) return choose();
        let next = stored || {};
        for (const t of open) {
          const target = F.task(t.id), p = F.planFor(next, target);
          if (selected.has(t.id) || p.date === today) {
            next = F.withPlan(next, target, { ...p, date: selected.has(t.id) ? today : "" });
          }
        }
        write(F.PLAN, next);
        moreOpen = false;
        closeSheet();
        render();
      }));
      box.appendChild(actions);
    });
  }

  function tasks(v, header, selected, all, makeCard, day) {
    const open = T.openTasks(selected), done = T.doneTasks(selected).filter(t => t.doneOn === day);
    v.appendChild(header);
    if (day !== date) {
      for (const t of [...open, ...done]) v.appendChild(makeCard(t));
      return;
    }
    const { ids, explicit } = F.mainTasks(all, plans, day);
    if (all.tasks.some(t => !t.doneOn)) {
      const pick = btn(explicit ? "メインを変更" : "メインを選ぶ", "fp-select", choose);
      header.lastElementChild.before(pick);
      header.querySelector(".hb-group").textContent = explicit ? "今日のメイン" : "大きなタスク";
    }
    const main = open.filter(t => ids.includes(t.id)), rest = open.filter(t => !ids.includes(t.id));
    for (const t of main) v.appendChild(makeCard(t));
    function fold(title, list, other) {
      if (!list.length) return;
      const details = el("details", "fp-fold");
      const summary = rowText("summary", "", `${title}　${list.length}件`);
      if (other) {
        const due = list.map(t => T.dueInfo(t, day)).filter(d => d && d.days <= 3);
        if (due.length) {
          const alert = due[0].label + (due.length > 1 ? ` ほか${due.length - 1}件` : "");
          summary.appendChild(rowText("span", "fp-soon", alert));
        }
        details.open = moreOpen;
        details.ontoggle = () => { if (details.isConnected) moreOpen = details.open; };
      }
      details.appendChild(summary);
      for (const t of list) details.appendChild(makeCard(t));
      v.appendChild(details);
    }
    fold("ほかのタスク", rest, true);
    fold("今日の完了", done, false);
  }

  // 空き時間で絞り込んだら、元の長い一覧の代わりに候補だけを表示する。
  function mount(v, state, active, ctx, day, onReveal) {
    past = day !== state.today;
    if (date !== state.today || day !== state.today) {
      slot = 0;
      moreOpen = false;
    }
    date = state.today;
    plans = read(F.PLAN) || {};
    habits = state.habits;
    elapsed = new Map();
    for (const entry of Object.values(read(F.TIMES) || {})) {
      if (entry?.day === day && Number.isInteger(entry.minutes)) {
        elapsed.set(entry.source, (elapsed.get(entry.source) || 0) + entry.minutes);
      }
    }
    clock.mount(v);
    if (day !== date) return false;
    const bar = el("div", "fp-bar");
    bar.appendChild(el("span", "", "空き時間"));
    for (const n of [5, 15, 30, 60]) {
      bar.appendChild(btn(n + (n === 60 ? "分〜" : "分"), "fp-slot", () => toggle(n), { "aria-pressed": String(n === slot) }));
    }
    v.appendChild(bar);
    if (!slot) return false;
    const options = F.optionsFor({ ...state, habits: active }, ctx, plans), matches = F.fitting(options, slot);
    const head = el("div", "td-head");
    head.append(rowText("p", "hb-group", slot === 60 ? "長いものから" : `${slot}分以内でできること`),
      btn("絞り込みを解除", "fp-select", () => toggle(0)));
    v.appendChild(head);
    function option(row, unset) {
      const { target, item, owner, minutes } = row;
      const card = el("div", "fp-result");
      const job = jobOf(target.kind === "habit" ? "habit" : "task", owner);
      card.style.setProperty("--tone", job?.spot);
      const b = btn("", "fp-item", () => {
        if (unset) return settings(target, item.name);
        onReveal(target);
      });
      const sub = [job?.name, owner !== item && owner.name, clock.note(target)].filter(Boolean).join(" · ");
      b.append(rowText("strong", "", item.name), rowText("small", "", sub));
      card.appendChild(b);
      if (unset) card.appendChild(btn("設定", "fp-select", () => settings(target, item.name)));
      else card.append(rowText("span", "fp-duration", minutes + "分"), play(target, item.name));
      return card;
    }
    if (!matches.length) v.appendChild(el("p", "fp-empty", "今の条件に合う未完了の項目はありません。"));
    for (const row of matches) v.appendChild(option(row, false));
    const unknown = options.filter(row => !row.minutes);
    if (unknown.length) {
      const details = el("details", "fp-fold");
      details.appendChild(rowText("summary", "", `目安を設定する　${unknown.length}件`));
      for (const row of unknown) details.appendChild(option(row, true));
      details.open = !matches.length;
      v.appendChild(details);
    }
    return true;
  }
  return { mount, play, setting, describe, tasks, saveTodo, taskFields, savePlan,
    reset() { moreOpen = false; slot = 0; },
    reveal() { moreOpen = true; slot = 0; } };
}
