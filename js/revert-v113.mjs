// v113 の撤回対象を起動時に一度だけ照合する。端末の記録・取り込み内容は公開しない。
// receipt は計画キーと受領日、added は生成直後の行全体、fields と hints は追記した値。
// どの照合にも端末にある計画キーを含める。IDの接頭辞や名前だけで削除しない。
const target = {
  "receipt": "a58870741b0dca540c3b54122c85304b591725eb4eb3ef1a9858d40758350026",
  "added": [
    "ff1610bc0f20028d46eb6359dbd163ee378374e3035f9e9bfa289215fbd45e1d",
    "52c5bd8ad905273f240e6ab9a08e649c22e7c79b2586cc3a043f646a0e7c87f3",
    "20299da3b865cfa13b62cd1a443ba31626c77933d8005aa695195b5978eecf78",
    "706e8d173a067df7dd490116cab9c49b0ede2af70f4353499be3f35d3268644a",
    "1ad664c0043c6cf62e699ebab3be0234b805ea785f1c758fe397432d216c2f0c",
    "56e96526afd6419d2a5ecb34cd4ae944cf724f55c352bf18335d467fc4e5ad6a",
    "e7a4a7c817655dbb93ecc032ffc6165fa8e7974f78180d74854f589c2a57250e",
    "f96ec63e19ed1e2d2a19708e4c3d04eecf94135f92fb12f339ee067134a0afca",
    "27ba7f85de50dd059a0343f8f32e06337b77fb79dfb793c417547cc294071984"
  ],
  "fields": [
    "5639bf78feab2b380fd661f4aa49018011251beef87db48582a451daa42815a2",
    "b714542e18037d1b0a498f78ac9d13ffd26d353fcc2ba0f6828ded62007c6859",
    "063db2cb5fd4e6e0e475214865dcb853646916e093928eee7175cb7fc42c5628",
    "a3fe91bb9e42832632386db0a2013273f3706a512799af26872ea45c793ec618",
    "d353378a070f4e76c6df1abc187015b88764375a9f75255afb1bf74f0ff4aa8c"
  ],
  "hints": [
    "655d00cc067ca81c3512c76db230f56c2941c4df8b905e322195197c33fef1be",
    "6e7862915daa69e9ad689a7950189a631f86303e6055fc9acba6c66713a32448",
    "6d62c87718788e0fb922c2832fa224109bf8a6e703b34dbe864a39b7f681b05a"
  ]
};
const TODO = "wt_todo_v1";
export const BACKUP = "wt_before_v113_undo";
const references = ["wt_jobs_v1", "wt_focus_plan_v1", "wt_focus_notes_v1", "wt_focus_clock_v1",
  "wt_focus_time_v1", "wt_focus_credits_v1"];

const record = v => !!v && typeof v === "object" && !Array.isArray(v);
export async function fingerprint(...parts) {
  const json = JSON.stringify(parts, (_, v) => record(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(json));
  return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, "0")).join("");
}

export async function revertImport(storage, match = target) {
  const raw = storage.getItem(TODO);
  const todo = JSON.parse(raw);
  if (!record(todo?.planReceipts)) return false;
  let key;
  for (const [candidate, day] of Object.entries(todo.planReceipts)) {
    if (await fingerprint(candidate, day) === match.receipt) { key = candidate; break; }
  }
  if (!key) return false;
  if (!Array.isArray(todo.tasks) || !Array.isArray(todo.routines) || !record(todo.rlog))
    throw new Error("Invalid todo data");

  const rows = [...todo.tasks, ...todo.routines];
  const ids = new Set();
  for (const row of rows) {
    if (!row?.id || ids.has(row.id)) throw new Error("Invalid row");
    ids.add(row.id);
  }
  const removable = new Set();
  await Promise.all(rows.map(async row => {
    if (row.id.startsWith("plan_" + key + "_") && match.added.includes(await fingerprint(key, "added", row))) {
      removable.add(row.id);
    }
  }));
  // 補足前に空だった欄だけを戻す。ステップ・達成記録・元の期限は書き換えない。
  for (const t of todo.tasks) {
    if (t.id.startsWith("plan_" + key + "_") || (!t.hint && !t.output)) continue;
    for (const field of ["hint", "output", "due"]) {
      if (!t[field] || !match.fields.includes(await fingerprint(key, t.createdOn, t.name, field, t[field]))) continue;
      if (field === "due") t.due = null;
      else delete t[field];
    }
  }
  if (record(todo.habitHints)) {
    for (const [link, hint] of Object.entries(todo.habitHints)) {
      if (match.hints.includes(await fingerprint(key, "habit", link, hint))) delete todo.habitHints[link];
    }
    if (!Object.keys(todo.habitHints).length) delete todo.habitHints;
  }
  // 取り込み後に記録・ジョブ指定・タイマー設定をした項目を残す。
  const linked = references.map(k => storage.getItem(k) || "");
  const keep = row => !removable.has(row.id) || linked.some(v => v.includes(row.id))
    || Object.values(todo.rlog).some(day => day?.[row.id]);
  todo.tasks = todo.tasks.filter(keep);
  todo.routines = todo.routines.filter(keep);
  if (removable.has(todo.nextOutput) && !todo.tasks.some(t => t.id === todo.nextOutput)) delete todo.nextOutput;
  delete todo.planReceipts[key];
  if (!Object.keys(todo.planReceipts).length) delete todo.planReceipts;

  // 非同期の照合中に他の画面で変更された場合や退避できない場合、元データには触れない。
  const after = JSON.stringify(todo);
  if (storage.getItem(TODO) !== raw) throw new Error("Concurrent edit");
  if (storage.getItem(BACKUP) == null) storage.setItem(BACKUP, raw);
  if (storage.getItem(BACKUP) !== raw || storage.getItem(TODO) !== raw) throw new Error("Backup mismatch");
  storage.setItem(TODO, after);
  return true;
}
