// 非公開の計画を端末上の正本と照合する。新規追加と空欄の補足だけを許す。
import * as H from './habit-core.mjs';
import * as T from './todo-core.mjs';

const blocked = reason => ({ status: 'blocked', reason });
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const fields = (v, keys) => object(v) && Object.keys(v).every(k => keys.includes(k));
const text = (s, max) => typeof s === 'string' && !!s && s.trim() === s && s.length <= max && !/\p{Cc}/u.test(s);
const fold = s => s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{Cf}]/gu, '');
const label = s => text(s, 40) && !!fold(s);
const date = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && H.addDays(v, 0) === v;
const list = (v, max, test) => v === undefined || (Array.isArray(v) && v.length <= max && v.every(test));
const base = x => label(x.name) && (x.icon === undefined || text(x.icon, 8)) && list(x.aliases, 12, label);
const task = x => fields(x, ['name', 'icon', 'due', 'steps', 'match', 'output', 'hint', 'aliases']) && base(x)
  && (x.due === undefined || date(x.due)) && (x.match === undefined || date(x.match))
  && (x.output === undefined || ['send', 'publish'].includes(x.output))
  && (x.hint === undefined || text(x.hint, 160)) && list(x.steps, 30, label);
const routine = x => fields(x, ['name', 'slot', 'icon', 'aliases']) && base(x) && T.SLOTS.some(s => x.slot === s.id);
const validKey = s => typeof s === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(s)
  && !Object.hasOwn(Object.prototype, s) && s !== 'prototype';

function parse(item) {
  if (item?.kind !== '計画' || typeof item.id !== 'string' || !/^[a-zA-Z0-9_-]{1,90}$/.test(item.id)
      || typeof item.note !== 'string' || !item.note || (item.steps != null && typeof item.steps !== 'string')) return null;
  const raw = item.note + (item.steps || '');
  if (raw.length > 30000) return null;
  const p = JSON.parse(raw);
  if (!fields(p, ['v', 'key', 'tasks', 'routines', 'hints']) || p.v !== 1 || !validKey(p.key)
      || !list(p.tasks, 30, task) || !list(p.routines, 30, routine)
      || (p.hints !== undefined && (!fields(p.hints, Object.keys(H.LINKS)) || !Object.values(p.hints).every(s => text(s, 160))))) return null;
  return p.tasks?.length || p.routines?.length || Object.keys(p.hints || {}).length ? p : null;
}

export function applyPlan(storage, item, today) {
  let p, before, habitsBefore, todo, habits;
  try {
    p = parse(item);
    if (!p || !date(today)) return blocked('計画の形式を確認してください');
    before = storage.getItem(T.KEY);
    habitsBefore = storage.getItem(H.KEYS.habits);
    todo = JSON.parse(before);
    habits = JSON.parse(habitsBefore)?.habits;
  } catch { return blocked('計画または端末の記録を読み取れません'); }
  const validList = rows => Array.isArray(rows) && rows.every(x => object(x) && text(x.id, 100) && text(x.name, 40))
    && new Set(rows.map(x => x.id)).size === rows.length;
  if (!object(todo) || !validList(todo.tasks) || !validList(todo.routines) || !validList(habits) || !object(todo.rlog)
      || todo.tasks.some(t => t.steps !== undefined && !validList(t.steps))
      || (todo.planReceipts !== undefined && !object(todo.planReceipts))
      || (todo.habitHints !== undefined && !object(todo.habitHints))) return blocked('端末のタスク・日課・習慣を確認してください');
  if (Object.hasOwn(todo.planReceipts || {}, p.key)) {
    return date(todo.planReceipts[p.key]) ? { status: 'seen' } : blocked('計画の取り込み履歴を確認してください');
  }

  const result = { status: 'applied', tasks: 0, routines: 0, updated: 0 };
  const active = habits.filter(h => !h.archived && H.isActiveOn(h, today));
  const taskRows = todo.tasks.flatMap(t => [t, ...(t.steps || [])]);
  const ids = new Set([...taskRows, ...habits, ...todo.routines].map(x => x.id));
  const names = new Set([...taskRows, ...active, ...T.routinesOn(todo, today)].map(x => fold(x.name)));
  function duplicate(x) {
    const labels = [x.name, ...(x.aliases || [])].map(fold);
    const found = labels.some(s => names.has(s));
    labels.forEach(s => names.add(s));
    return found;
  }

  // 既存指定は新規作成に切り替えない。別名は重複防止にのみ使う。
  const matched = new Set();
  for (const x of (p.tasks || []).filter(t => t.match)) {
    const rows = todo.tasks.filter(t => t.createdOn === x.match && fold(t.name) === fold(x.name));
    if (rows.length !== 1 || matched.has(rows[0].id)) return blocked('指定された既存タスクを一意に確認できません');
    const t = rows[0];
    matched.add(t.id);
    duplicate(x);
    if (t.doneOn) continue;
    const missing = ['due', 'hint', 'output'].filter(k => x[k] && (t[k] == null || t[k] === ''));
    if (missing.length) result.updated++;
    for (const k of missing) t[k] = x[k];
  }

  for (const [i, x] of (p.tasks || []).entries()) {
    if (x.match || duplicate(x)) continue;
    const id = `plan_${p.key}_t${i}`;
    const steps = (x.steps || []).map((name, j) => ({ id: `${id}_s${j}`, name })).filter(st => !duplicate(st));
    if (ids.has(id) || T.isRetiredTaskId(todo, id) || steps.some(st => ids.has(st.id))) return blocked('タスクIDが重複しています');
    const t = T.normalizeTask({ id, name: x.name, due: x.due, icon: x.icon, steps }, today);
    if (x.output) t.output = x.output;
    if (x.hint) t.hint = x.hint;
    todo.tasks.push(t);
    result.tasks++;
  }
  for (const [i, x] of (p.routines || []).entries()) {
    if (duplicate(x)) continue;
    const id = `plan_${p.key}_r${i}`;
    if (ids.has(id) || Object.values(todo.rlog).some(d => Object.hasOwn(d || {}, id))) return blocked('日課IDが重複しています');
    todo.routines.push(T.normalizeRoutine({ id, name: x.name, slot: x.slot, icon: x.icon }, today));
    result.routines++;
  }
  if (todo.tasks.length > 100 || T.routinesOn(todo, today).length > 100) return blocked('タスクまたは日課の上限を超えます');
  for (const [link, hint] of Object.entries(p.hints || {})) {
    if (active.some(h => h.link === link) && !todo.habitHints?.[link]) (todo.habitHints ??= {})[link] = hint;
  }
  // 編集・保存失敗時は履歴だけが残らないよう、同じオブジェクトを一度だけ書く。
  (todo.planReceipts ??= {})[p.key] = today;
  try {
    if (storage.getItem(T.KEY) !== before || storage.getItem(H.KEYS.habits) !== habitsBefore) return blocked('端末の記録が変わりました。再度お試しください');
    storage.setItem(T.KEY, JSON.stringify(todo));
  } catch { return blocked('計画を保存できませんでした'); }
  return result;
}
