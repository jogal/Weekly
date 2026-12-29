// 提出・共有の記録。タスクの完了日を参照し、報酬の処理や別の完了記録は作らない。
import { mondayOf, addDays, weekdayIdx } from "./habit-core.mjs";
import { openTasks, doneTasks } from "./todo-core.mjs";
import { JOBS, jobById } from "./jobs-stats.mjs";

const sameTitle = s => s.normalize("NFKC").toLowerCase().replace(/[\s\p{P}]/gu, "");
const stamp = d => d.slice(5).replace("-", "/");
const label = kind => kind === "publish" ? "発信" : "提出・共有";

export function outputReport(todo, day, today, scope, owner) {
  const monday = mondayOf(day), sunday = addDays(monday, 6);
  const include = o => scope === "all" || o.job === scope;
  const linked = doneTasks(todo).filter(t => t.output).map(t => ({ ...t, linked: true, job: owner(t) }));
  const rows = [...linked, ...(todo.outputs || [])].filter(o => include(o) && o.doneOn <= today)
    .sort((a,b) => b.doneOn.localeCompare(a.doneOn));
  const weekly = rows.filter(o => o.doneOn >= monday && o.doneOn <= sunday);
  const published = rows.filter(o => o.output === "publish" && o.doneOn.slice(0, 7) === day.slice(0, 7));
  const pending = openTasks(todo).filter(t => t.output && include({ job: owner(t) }));
  const next = pending.find(t => t.id === todo.nextOutput) || pending[0];
  return { monday, sunday, weekly, published, pending, next };
}

export function canRecord(todo, name, day) {
  const key = sameTitle(name);
  if (!key || name.length > 40) return "成果を40字以内で入力してください";
  if (todo.tasks.some(t => sameTitle(t.name) === key && (!t.doneOn || t.doneOn === day)))
    return "同じ名前のタスクがあります。タスクの編集で成果の種類を指定してください。";
  if (todo.outputs?.some(o => o.doneOn === day && sameTitle(o.name) === key))
    return "この日の成果に記録済みです";
  return "";
}

function text(tag, cls, value) {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = value;
  return node;
}

export function createOutputs({ btn, sheet, closeSheet, loadState, changeTodo, owner, openTask, editTask, confirm }) {
  function mount(v, day, scope, { todo, today }) {
    const report = outputReport(todo, day, today, scope, owner);
    const current = day === today;
    const title = current ? "今週の成果" : "この週の成果";
    const sunday = current && weekdayIdx(day) === 6;
    const strip = btn("", "out-strip", () => review(day, scope));
    const task = report.next;
    const line = sunday ? "日曜の振り返り" : !current ? stamp(report.monday) + " 〜 " + stamp(report.sunday)
      : task ? `次　${task.due ? stamp(task.due) + " " : ""}${task.name}` : "出したものを記録";
    strip.append(text("span", "", title), text("b", "", report.weekly.length + "件"),
      text("span", "out-teaser", line), text("span", "out-chevron", "›"));
    v.appendChild(strip);
  }

  function review(day, scope) {
    const { todo, today } = loadState();
    const { monday, sunday, weekly, published, pending, next } = outputReport(todo, day, today, scope, owner);
    const current = day === today;
    const isSunday = current && weekdayIdx(day) === 6;
    const refresh = () => review(day, scope);
    sheet(box => {
      const heading = text("div", "hb-sheet-head", "");
      heading.append(text("h3", "modal-title", isSunday ? "日曜の振り返り" : current ? "今週の成果" : "この週の成果"),
        btn("閉じる", "hb-chip", closeSheet));
      box.append(heading, text("p", "modal-sub", `${stamp(monday)} 〜 ${stamp(sunday)}　${jobById(scope)?.name || "全ジョブ"}`));
      const stats = text("div", "out-stats", "");
      stats.append(text("span", "", `出したもの　${weekly.length}件`),
        text("span", "", `${Number(day.slice(5,7))}月の発信　${published.length}件${published.length ? " ✓" : " / 1件"}`));
      box.append(stats);
      if (!weekly.length) box.append(text("p", "hb-note", "下書きを見せたら、それも一つの成果です。"));
      for (const o of weekly) {
        const row = text("div", "out-row", "");
        const job = jobById(o.job);
        const body = text("div", "out-copy", o.name);
        const meta = text("small", "", `${stamp(o.doneOn)}　${job?.name || ""} · ${label(o.output)}`);
        meta.style.color = job?.a || "";
        body.append(meta);
        const action = o.linked ? btn("編集", "hb-chip", () => editTask(o.id)) : btn("取消", "hb-chip", async () => {
          if (await confirm(`「${o.name}」を成果から外しますか？`)) {
            changeTodo(t => ({ ...t, outputs: (t.outputs || []).filter(x => x.id !== o.id) }));
            refresh();
          }
        });
        row.append(body, action);
        box.appendChild(row);
      }
      const log = btn("＋ タスク以外の成果を記録", "out-add", () => addOutput(day, scope));
      box.append(log, text("p", "hb-note", "提出・共有や発信に指定したタスクは、完了すると自動でここに入ります。"));
      if (!current) return;
      const late = pending.filter(t => t.due && t.due < today);
      if (isSunday) box.append(text("p", "out-guidance", late.length ?
        `期限を過ぎたものが${late.length}件。来週、まず何を出しますか？` : "来週、まず何を出しますか？ 当直の週は回復の時間も先に。"));
      box.append(text("p", "field-label", "次に出すものを一つ選ぶ"));
      if (!next) box.append(text("p", "hb-note", "タスクの編集で「提出・共有」か「発信」を選び、期限を決めましょう。"));
      for (const task of pending) {
        const row = text("div", "out-row", "");
        const pick = btn("", "out-pick", () => {
          changeTodo(t => ({ ...t, nextOutput: task.id }));
          refresh();
        }, { "aria-pressed": String(next === task) });
        const info = text("span", "out-copy", task.name);
        const due = task.due ? stamp(task.due) + (task.due < today ? " 期限超過" : " まで") : "期限を設定";
        info.append(text("small", task.due && task.due < today ? "out-late" : "", due));
        pick.append(text("span", "out-radio", next === task ? "●" : "○"), info);
        row.append(pick, btn(task.due ? "開く" : "編集", "hb-chip", () => {
          closeSheet();
          if (task.due) openTask(task.id); else editTask(task.id);
        }));
        box.append(row);
      }
    });
  }

  function addOutput(day, scope) {
    sheet(box => {
      box.append(text("h3", "modal-title", "出したものを記録"), text("p", "modal-sub", stamp(day) + "　タスクにない成果を一言で。"));
      const name = text("input", "field-input", "");
      name.placeholder = "例　初稿を送った";
      name.maxLength = 40;
      name.setAttribute("aria-label", "出したもの");
      const jobs = text("select", "field-input", "");
      jobs.setAttribute("aria-label", "成果のジョブ");
      for (const job of JOBS) if (scope === "all" || scope === job.id) jobs.add(new Option(job.name, job.id));
      if (jobById(scope)) jobs.value = scope;
      const publish = text("label", "check-row", "発信として数える（投稿・本番など）");
      const check = document.createElement("input");
      check.type = "checkbox";
      publish.prepend(check);
      const error = text("p", "hb-note", "");
      error.setAttribute("role", "alert");
      const row = text("div", "btn-row", "");
      row.append(btn("戻る", "btn btn-secondary", () => review(day, scope)), btn("記録する", "btn btn-primary", () => {
        const title = name.value.trim();
        const msg = canRecord(loadState().todo, title, day);
        if (msg) { error.textContent = msg; return; }
        const entry = { id: crypto.randomUUID(), name: title, doneOn: day, job: jobs.value, output: check.checked ? "publish" : "send" };
        changeTodo(t => ({ ...t, outputs: [...(t.outputs || []), entry] }));
        review(day, scope);
      }));
      box.append(name, jobs, publish, error, row);
    });
  }
  return { mount };
}
