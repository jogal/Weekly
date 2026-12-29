// inbox-core.mjs — AI受け取り箱(Notion)から届いた行を、週クエの記録に変える純粋ロジック。
// DOMにもlocalStorageにも触らない。流れは
//   Muse/Claude/ChatGPT → Notion「Weekly 受け取り箱」→ Apps Script(中継) → 週クエ
// 届く1行の形(Apps Scriptの toItem と同じ):
//   {id, kind:"英語"|"タスク", title, date:"YYYY-MM-DD"|null, minutes, questions, correct, note, steps, gold}
// AI経由の記録は手入力と同じ扱いで、AIを使った分のおまけゴールドは付けない。
import { addDays } from "./habit-core.mjs";
import { isConsolidationCommand, wasConsolidatedSource } from "./task-consolidation.mjs";

export const KEY = "wt_inbox_v1";           // {url, key, seen:{行id: 取り込んだ日}}。接続コードを含むので書き出しには入れない
export const MARK = "🤖";                    // 英語学習のメモに足す1行の頭
export const ENGLISH_DAYS = 30;              // 英語は今日から30日前まで受け付ける
export const TASK_GOLD_MAX = 200;            // AIが書いたごほうびの上限
const MINUTES_MAX = 600, LINE_MAX = 80, NOTE_MAX = 300, STEPS_MAX = 30, SEEN_MAX = 500;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = v => typeof v === "string" && DATE_RE.test(v);
const num = v => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = v => String(v ?? "").replace(/\s+/g, " ").trim();

export function normalize(raw) {
  const seen = {};
  if (raw?.seen && typeof raw.seen === "object") {
    Object.entries(raw.seen).forEach(([id, d]) => { if (isDate(d)) seen[id] = d; });
  }
  return { url: typeof raw?.url === "string" ? raw.url : "", key: typeof raw?.key === "string" ? raw.key : "", seen };
}

// 設定に貼る接続コード「/exec のURL|合い言葉」
export function parseConnection(text) {
  const [url = "", key = ""] = String(text || "").split("|").map(s => s.trim());
  if (!/^https:\/\/script\.google(?:usercontent)?\.com\/\S+$/.test(url) || key.length < 8) return null;
  return { url, key };
}

// 英語の1行 → {date, minutes, line}。読めなければ null(Notionに残して直してもらう)
export function englishEntry(item, today) {
  let date = isDate(item?.date) ? item.date : today;
  if (date > today) date = today;
  if (date < addDays(today, -ENGLISH_DAYS)) return null;
  const minutes = Math.max(0, Math.min(MINUTES_MAX, Math.round(num(item?.minutes) ?? 0)));
  const q = Math.max(0, Math.round(num(item?.questions) ?? 0));
  const c = Math.max(0, Math.min(q, Math.round(num(item?.correct) ?? 0)));
  if (minutes <= 0 && q <= 0) return null;
  const parts = [str(item?.title)];
  if (q > 0) parts.push(`${q}問中${c}問正解（${Math.round((c / q) * 100)}%）`);
  const note = str(item?.note);
  if (note) parts.push(note);
  const line = `${MARK} ${parts.filter(Boolean).join(" ") || "英語学習"}`.slice(0, LINE_MAX);
  return { date, minutes, line };
}

// 英語学習の1日分の記録に足す。時間は足し算、メモは1行ずつ足す(手書きのメモは消さない)
export function mergeEnglish(prev, entry) {
  const p = prev || { done: false, note: "", duration: "", rating: 0 };
  const total = Math.min(MINUTES_MAX, (parseInt(p.duration, 10) || 0) + entry.minutes);
  const note = (p.note ? `${p.note} / ${entry.line}` : entry.line).slice(0, NOTE_MAX);
  return { ...p, done: true, duration: total > 0 ? String(total) : p.duration || "", note };
}

// メモは送信元の目印。接続権限は既存の Notion 側で管理する。
export const isMuseTask = item => str(item?.kind) === "タスク" && str(item?.note).toLowerCase() === "muse";
const comparable = value => str(value).normalize("NFKC").toLowerCase().replace(/[\s\u200b\ufeff]/gu, "");

function duplicateTask(row, task, existing, today) {
  const name = comparable(task.name);
  // 保留中に元タスクを完了しても、翌日に同じ行を取り込まない。作成時刻は Notion の UTC。
  const time = typeof row.created === "string" && /^\d{4}-\d\d-\d\dT/.test(row.created) ? Date.parse(row.created) : NaN;
  const since = Number.isFinite(time) ? new Date(time + 9 * 3600000).toISOString().slice(0, 10) : today;
  return existing.some(t => {
    if (!t) return false;
    if (comparable(t.name) === name &&
        (!t.doneOn || t.doneOn >= since || (task.due && t.due === task.due))) return true;
    return Array.isArray(t.steps) && t.steps.some(step => step && comparable(step.name) === name &&
      (!(step.doneOn || t.doneOn) || (step.doneOn || t.doneOn) >= since));
  });
}

// タスクの1行 → 大きなタスク(todo-core の saveTask に渡す形)。名前がなければ null
export function taskFrom(item, today) {
  const name = str(item?.title);
  if (!name) return null;
  const steps = String(item?.steps || "").split(/\r?\n/)
    .map(s => s.replace(/^\s*(?:[-・*•]|\d+[.)．])\s*/, "").trim()).filter(Boolean)
    .map(n => ({ name: n }));
  if (steps.length > STEPS_MAX) return null; // Never silently drop requested steps.
  const muse = isMuseTask(item);
  if (muse) {
    // 正規化で切り捨てたり、読めない日付を期限なしとして登録したりしない。
    if (typeof item.title !== "string" || !comparable(name) || name.length > 40 ||
        (item.steps != null && typeof item.steps !== "string") ||
        steps.some(s => !comparable(s.name) || s.name.length > 40)) return null;
    if (item.date != null && item.date !== "" && (!isDate(item.date) || addDays(item.date, 0) !== item.date)) return null;
  }
  const g = muse ? null : num(item?.gold);
  return {
    name, icon: "📝", due: isDate(item?.date) ? item.date : null, steps, createdOn: today,
    ...(g === null ? {} : { reward: Math.max(0, Math.min(TASK_GOLD_MAX, Math.round(g))) }),
  };
}

// 届いた行を仕分ける。seen にある行は記録済み(取り込み済みの印だけ付け直す)
export function plan(items, state, today, todo) {
  const out = { english: [], tasks: [], consolidations: [], ack: [], skipped: [], duplicates: [] };
  const batchIds = new Set();
  const tasks = Array.isArray(todo?.tasks) ? todo.tasks : [];
  const candidates = [];
  (Array.isArray(items) ? items : []).forEach(it => {
    const id = typeof it?.id === "string" ? it.id : "";
    if (!id || batchIds.has(id)) return;
    batchIds.add(id);
    if (state.seen[id] || wasConsolidatedSource(todo, id)) { out.ack.push(id); return; }
    const kind = str(it.kind);
    if (kind === "英語") {
      const e = englishEntry(it, today);
      if (e) { out.english.push({ id, ...e }); out.ack.push(id); return; }
    } else if (kind === "タスク") {
      if (!/^[A-Za-z0-9_-]{1,90}$/.test(id)) { out.skipped.push(id); return; }
      // 初回の端末保存後、取り込み済みの通知だけ失敗したときは既存の編集を維持する。
      if (isMuseTask(it) && tasks.some(task => task?.id === `inbox_${id}`)) { out.ack.push(id); return; }
      const t = taskFrom(it, today);
      if (t) { candidates.push({ item: it, task: { ...t, id: `inbox_${id}` } }); return; }
    } else if (kind === "タスク統合" && isConsolidationCommand(it)) {
      out.consolidations.push(it); return; // ACK only after the atomic write succeeds.
    }
    out.skipped.push(id);
  });
  // 通常のタスクが同じ受信バッチの後ろにあっても、Museからの重複を作らない。
  const existing = tasks.concat(candidates.filter(c => !isMuseTask(c.item)).map(c => c.task));
  for (const { item, task } of candidates) {
    const id = item.id;
    if (isMuseTask(item)) {
      if (duplicateTask(item, task, existing, today)) {
        out.duplicates.push(id);
        out.skipped.push(id);
        continue;
      }
      existing.push(task);
    }
    out.tasks.push({ id, task });
    out.ack.push(id);
  }
  // 受領通知と保留リストを受信時の並びに保つ。
  const accepted = new Set(out.ack), skipped = new Set(out.skipped);
  out.ack = [...batchIds].filter(id => accepted.has(id));
  out.skipped = [...batchIds].filter(id => skipped.has(id));
  return out;
}

// 記録した行を覚える。古いものから捨てて上限を守る
export function remember(state, ids, today) {
  const seen = { ...state.seen };
  ids.forEach(id => { seen[id] = seen[id] || today; });
  const keep = Object.entries(seen).sort((a, b) => (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : 0)).slice(0, SEEN_MAX);
  return { ...state, seen: Object.fromEntries(keep) };
}
