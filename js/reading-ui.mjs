// 読書記録の画面。ヘッダーの「本棚」から開く本棚、今日タブの読書カード、統計タブの読書まとめ。
// tracker.html とは window.ReadingUI だけでつながる(ロジックは reading-core.mjs)。
import * as R from "./reading-core.mjs";
import { SETTLE_WINDOW, addDays } from "./habit-core.mjs";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const today = () => R.keyOfDate(new Date());
const slash = k => k.replaceAll("-", "/");
const shortDate = k => { const [, m, d] = k.split("-").map(Number); return `${m}/${d}`; };
const dayName = (k, t) => (k === t ? "今日" : k === addDays(t, -1) ? "昨日" : shortDate(k));
const inGoldWindow = (k, t) => k > addDays(t, -SETTLE_WINDOW);

function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(R.KEY)); } catch { raw = null; }
  return R.normalize(raw, today());
}
function save(data) {
  localStorage.setItem(R.KEY, JSON.stringify(data));
  window.dispatchEvent(new CustomEvent("weekly:local-saved", { detail: { key: R.KEY } }));
}
function updateBook(id, fn) {
  const data = load();
  data.books = data.books.map(b => (b.id === id ? fn(b) : b));
  save(data);
  return data.books.find(b => b.id === id);
}
// 開いているタブを描き直す(今日タブならゴールドも精算し直される)
function refresh() { if (typeof render === "function") render(); }

// ── sheet ──────────────────────────────────────────────────────────────────
let seg = "reading";
function sheet(build) {
  document.getElementById("rd-undo")?.remove();
  let o = document.getElementById("rd-sheet");
  if (!o) {
    o = h("div", "overlay"); o.id = "rd-sheet"; o.style.display = "none";
    o.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true"></div>';
    o.addEventListener("click", e => { if (e.target === o) closeSheet(); });
    document.body.appendChild(o);
  }
  const box = o.querySelector(".modal-box");
  box.innerHTML = "";
  build(box);
  o.style.display = "flex";
  box.scrollTop = 0;
}
function closeSheet() {
  const o = document.getElementById("rd-sheet");
  if (o) o.style.display = "none";
  refresh(); // 今日の「+10ページ」はシートを開かずに保存する。
}
function button(label, cls, onClick, attrs = {}) {
  const b = h("button", cls || "", label); b.type = "button";
  Object.entries(attrs).forEach(([k, v]) => b.setAttribute(k, v));
  b.onclick = onClick; return b;
}
function btnRow(list) { const row = h("div", "btn-row"); list.forEach(b => row.appendChild(b)); return row; }
const closeBtn = () => button("閉じる", "btn btn-secondary", closeSheet);
function bar(ratio) { return `<div class="rd-bar"><div style="width:${(ratio * 100).toFixed(1)}%"></div></div>`; }
function pageText(b, page) { return b.pages ? `p.${page} / ${b.pages}` : `p.${page}`; }
function bookSub(b) {
  const t = R.totals(b);
  if (b.status === "done") return `読了 ${esc(slash(b.finishedOn))}`;
  if (b.status === "want") return `追加 ${esc(shortDate(b.addedOn))}` + (b.pages ? ` ・ ${b.pages}ページ` : "");
  return [pageText(b, t.page), t.last ? `最後に読んだ日 ${shortDate(t.last)}` : "まだ記録がありません"].join(" ・ ");
}
function gainToast(before, after, day) {
  const g = (after?.g || 0) - (before?.g || 0);
  if (typeof showToast !== "function") return;
  if (!inGoldWindow(day, today())) showToast("📖 記録しました");
  else showToast(g > 0 ? `📖 +${g}G` : "📖 記録しました");
}

// ── 本棚(一覧) ─────────────────────────────────────────────────────────────
export function openShelf(s = seg) {
  seg = s;
  sheet(box => {
    const data = load();
    box.appendChild(h("h3", "modal-title", "📚 本棚"));
    const yr = today().slice(0, 4), yd = data.books.filter(b => b.status === "done" && b.finishedOn.startsWith(yr)).length;
    box.appendChild(h("p", "modal-sub", `これまで読了 ${data.books.filter(b => b.status === "done").length}冊 ・ ${yr}年は ${yd}冊`));
    const sg = h("div", "hb-seg");
    R.STATUSES.forEach(st => {
      const n = data.books.filter(b => b.status === st).length;
      sg.appendChild(button(`${R.STATUS_LABEL[st]} ${n}`, seg === st ? "on" : "", () => openShelf(st)));
    });
    box.appendChild(sg);
    const list = R.sortBooks(data.books, seg);
    if (!list.length) {
      box.appendChild(h("p", "hb-empty", seg === "reading" ? "読んでいる本を追加すると、今日タブで何ページまで進んだかを記録できます。"
        : seg === "want" ? "読みたい本をメモしておけます。" : "読み終えた本がここに残ります。"));
    }
    list.forEach(b => {
      const row = button("", "rd-row", () => openBook(b.id));
      const p = R.progress(b);
      row.innerHTML = `<div class="rd-main"><div class="rd-title">${esc(b.title)}</div>
        ${b.author ? `<div class="rd-author">${esc(b.author)}</div>` : ""}
        <div class="rd-sub">${bookSub(b)}</div>${p != null && b.status === "reading" ? bar(p) : ""}
        ${b.status === "done" && b.review ? `<div class="rd-review">${esc(b.review)}</div>` : ""}</div>
        <span class="rd-chev" aria-hidden="true">›</span>`;
      if (b.status === "reading") {
        const entry = h("div", "rd-shelf-entry");
        entry.append(row, button("記録", "rd-action", () => openPage(b.id, today()),
          { "aria-label": `${b.title}を今日の読書に記録` }));
        box.appendChild(entry);
      } else box.appendChild(row);
    });
    box.appendChild(btnRow([button("＋ 本を追加", "btn btn-primary", () => openEditor(null)), closeBtn()]));
  });
}

// ── 本ごとの画面: 状態・記録・感想 ──────────────────────────────────────────
export function openBook(id, logDay = today()) {
  const t0 = today();
  if (logDay > t0) logDay = t0;
  const draw = () => sheet(box => {
    const b = load().books.find(x => x.id === id);
    if (!b) { openShelf(); return; }
    const t = R.totals(b), p = R.progress(b);
    box.appendChild(h("div", "rd-head", `<div class="rd-title big">${esc(b.title)}</div>${b.author ? `<div class="rd-author">${esc(b.author)}</div>` : ""}`));

    const sg = h("div", "hb-seg");
    ["want", "reading", "done"].forEach(st => sg.appendChild(button(R.STATUS_LABEL[st], b.status === st ? "on" : "", () => {
      updateBook(id, x => R.setStatus(x, st, t0, t0)); draw();
    })));
    box.appendChild(sg);

    const st3 = h("div", "hb-stats3");
    st3.innerHTML = `<div><b>${t.page}${b.pages ? `<small>/${b.pages}</small>` : ""}</b><span>ページ</span></div>
      <div><b>${t.days}</b><span>読んだ日</span></div><div><b>${b.startedOn ? shortDate(b.startedOn) : "—"}</b><span>読みはじめ</span></div>`;
    box.appendChild(st3);
    if (p != null && b.status !== "done") box.insertAdjacentHTML("beforeend", bar(p));
    if (b.recordOnly) box.appendChild(h("p", "hb-note", "読了で登録した本なので、記録だけでゴールドは付きません。"));

    if (b.status !== "want") {
      box.appendChild(h("span", "field-label", "何ページまで進んだか"));
      const row = h("div", "rd-add");
      const date = h("input", "field-input rd-date"); date.type = "date"; date.max = t0; date.value = logDay;
      date.setAttribute("aria-label", "記録する日");
      date.onchange = () => {
        if (date.value && date.value <= t0) logDay = date.value;
        else date.value = logDay;
      };
      row.appendChild(date);
      row.appendChild(button("この日を記録", "btn btn-secondary rd-add-btn", () => openPage(id, logDay)));
      box.appendChild(row);
    }
    if (b.status === "done") {
      box.appendChild(h("span", "field-label", "読了日"));
      const fin = h("input", "field-input rd-date"); fin.type = "date"; fin.max = t0; fin.value = b.finishedOn;
      fin.setAttribute("aria-label", "読了日");
      fin.onchange = () => { if (/^\d{4}-\d{2}-\d{2}$/.test(fin.value)) updateBook(id, x => R.setFinishedOn(x, fin.value, t0)); };
      box.appendChild(fin);
    }
    box.appendChild(h("span", "field-label", b.status === "done" ? "感想" : "メモ"));
    const rv = h("textarea", "field-input"); rv.maxLength = 2000; rv.value = b.review;
    rv.placeholder = b.status === "done" ? "ひとことで残しておく" : "気になったところなど";
    rv.setAttribute("aria-label", b.status === "done" ? "感想" : "メモ");
    rv.onchange = () => updateBook(id, x => ({ ...x, review: rv.value.trim().slice(0, 2000) }));
    box.appendChild(rv);

    const days = Object.keys(b.log).sort().reverse();
    if (days.length) {
      box.appendChild(h("span", "field-label", "これまでの記録"));
      const lst = h("div", "rd-log");
      days.slice(0, 30).forEach(k => {
        const n = R.readOn(b, k), r = h("div", "rd-log-row");
        const edit = button(`<span>${slash(k)}</span><span>p.${b.log[k].page}${n ? `（+${n}）` : ""}</span>`,
          "rd-log-edit", () => openPage(id, k), { "aria-label": `${k} の記録を修正` });
        r.appendChild(edit);
        r.appendChild(button("×", "hb-chip", async () => {
          if (!(await UIDialog.confirm(`${slash(k)} の記録を消しますか？`, { ok: "消す", danger: true }))) return;
          updateBook(id, x => R.removeLog(x, k)); draw();
        }, { "aria-label": `${k} の記録を消す` }));
        lst.appendChild(r);
      });
      if (days.length > 30) lst.appendChild(h("p", "hb-note", `ほか ${days.length - 30}日分`));
      box.appendChild(lst);
    }
    box.appendChild(btnRow([button("‹ 本棚", "btn btn-secondary", () => openShelf(b.status)), button("編集", "btn btn-secondary", () => openEditor(id)), closeBtn()]));
  });
  draw();
}

// 今日のカード・習慣・本棚から同じ記録を開く。複数冊なら最近読んだ順に選べる。
export function openReading(day = today()) {
  const books = R.sortBooks(load().books, "reading");
  if (!books.length) return openEditor(null, { status: "reading", day });
  if (books.length === 1) return openPage(books[0].id, day);
  sheet(box => {
    box.appendChild(h("h3", "modal-title", `${dayName(day, today())}の読書`));
    const list = h("div", "rd-pick");
    const empty = h("p", "hb-note", "一致する本がありません。");
    empty.hidden = true;
    if (books.length >= 5) {
      const search = h("input", "field-input");
      search.type = "search";
      search.placeholder = "書名・著者で検索";
      search.setAttribute("aria-label", search.placeholder);
      search.oninput = () => {
        const query = search.value.trim().toLowerCase();
        books.forEach((b, i) => {
          list.children[i].hidden = !(b.title + " " + b.author).toLowerCase().includes(query);
        });
        empty.hidden = [...list.children].some(row => !row.hidden);
      };
      box.appendChild(search);
    }
    for (const book of books) {
      const page = R.pageAt(book, day);
      list.appendChild(button(
        `<span class="rd-main"><span class="rd-title">${esc(book.title)}</span>
        <span class="rd-sub">${esc(book.author)}${book.author ? " ・ " : ""}${pageText(book, page)}</span></span><span class="rd-chev">›</span>`,
        "rd-row", () => openPage(book.id, day)));
    }
    box.append(list, empty, btnRow([
      button("＋ 本を追加", "btn btn-secondary", () => openEditor(null, { status: "reading", day })), closeBtn()
    ]));
  });
}

// 書名やメモだけの変更は残し、別画面でページや読了状態が変わったら上書きしない。
function saveProgress(book, day, page, finish = false) {
  const data = load(), index = data.books.findIndex(b => b.id === book.id);
  const current = data.books[index], t = today();
  if (!current || current.pages !== book.pages || current.status !== book.status ||
      JSON.stringify(current.log) !== JSON.stringify(book.log) || day > t) {
    closeSheet();
    showToast("本の記録が変わりました。もう一度開いてください。");
    return;
  }
  const before = R.bookDayGold(current, day);
  let updated = current;
  const range = R.readingRange(current, day);
  if (page !== range.start) {
    updated = page === range.before ? R.removeLog(current, day) : R.setPage(current, day, page);
  }
  if (finish) updated = R.setStatus(updated, "done", day, t);
  if (updated === current) return closeSheet();
  data.books[index] = updated;
  save(data);
  closeSheet();
  if (finish) {
    gainToast(before, R.bookDayGold(updated, day), day);
    openBook(updated.id, day);
  } else offerUndo(current, updated, day);
}

let undoTimer;
function offerUndo(previous, saved, day) {
  clearTimeout(undoTimer);
  document.getElementById("rd-undo")?.remove();
  const notice = h("div", "rd-notice");
  notice.id = "rd-undo";
  const page = R.pageAt(saved, day), diff = page - R.pageAt(previous, day);
  const text = h("span", "");
  text.setAttribute("role", "status");
  text.textContent = `${dayName(day, today())}　p.${page} まで記録（${diff > 0 ? "+" : ""}${diff}）`;
  const undo = button("元に戻す", "", () => {
    notice.remove();
    const data = load(), index = data.books.findIndex(b => b.id === saved.id);
    const current = data.books[index];
    if (!current || current.status !== saved.status || current.pages !== saved.pages ||
        current.startedOn !== saved.startedOn || JSON.stringify(current.log) !== JSON.stringify(saved.log)) {
      showToast("その後の記録があるため、本の詳細から修正してください。");
      return;
    }
    data.books[index] = { ...current, log: previous.log, startedOn: previous.startedOn, status: previous.status };
    save(data);
    refresh();
    showToast("読書記録を元に戻しました");
  });
  notice.append(text, undo);
  document.body.appendChild(notice);
  undoTimer = setTimeout(() => notice.remove(), 6000);
}

// キーボードを閉じたときに入力欄や保存ボタンを作り直さない。
export function openPage(id, day = today()) {
  const t = today(), b = load().books.find(x => x.id === id);
  if (!b || day > t) return;
  const range = R.readingRange(b, day);
  const { before, start, max } = range;
  const canFinish = b.status === "reading" && !Object.keys(b.log).some(k => k > day);
  const label = dayName(day, t);
  let mode = "page", page = start;
  sheet(box => {
    const form = h("form", "rd-entry");
    const top = h("div", "rd-top");
    const date = h("label", "rd-day", `${label}の読書 <span aria-hidden="true">⌄</span>`);
    const picker = h("input", "");
    picker.type = "date";
    picker.value = day;
    picker.max = t;
    picker.setAttribute("aria-label", "読書の記録日");
    picker.onchange = () => {
      if (picker.value && picker.value <= t) openPage(id, picker.value);
      else picker.value = day;
    };
    date.appendChild(picker);
    top.append(date, button("×", "rd-close", closeSheet, { "aria-label": "閉じる" }));
    const title = h("h3", "rd-title big", esc(b.title));
    const tabs = h("div", "rd-modes");
    const field = h("label", "rd-number");
    const input = h("input", "rd-page");
    input.type = "text";
    input.inputMode = "numeric";
    input.autocomplete = "off";
    input.enterKeyHint = "done";
    input.setAttribute("aria-describedby", "rd-help");
    input.addEventListener("focus", () => input.select());
    const unit = h("span", "");
    field.append(input, unit);

    const controls = h("div", "hb-ctrl rd-steps");
    const preview = h("div", "rd-preview");
    const result = h("div", "rd-result");
    const line = h("div", "rd-path");
    const help = h("div", "rd-feedback");
    help.id = "rd-help";
    help.setAttribute("aria-live", "polite");
    result.append(line, help);
    preview.appendChild(result);
    const progress = h("div", "rd-bar", "<div></div>");
    if (b.pages) preview.appendChild(progress);

    const submit = h("button", "btn btn-primary rd-save", "記録する");
    submit.type = "submit";
    form.onsubmit = e => {
      e.preventDefault();
      update();
      if (!submit.disabled) saveProgress(b, day, page);
    };
    const details = button("本の詳細", "rd-secondary", () => openBook(id, day));
    const finish = button("読了にする", "rd-secondary", () => {
      update();
      if (!finish.disabled) saveProgress(b, day, page, true);
    });
    const footer = h("div", "rd-footer");
    footer.appendChild(details);
    if (canFinish) footer.appendChild(finish);
    const modes = [["page", "何ページまで"], ["add", "今回読んだ数"]];
    const choose = next => {
      if (next === "add" && page !== null && page < start) return;
      mode = next;
      const add = next === "add";
      input.setAttribute("aria-label", add ? "今回読んだページ数" : "進んだページ");
      unit.textContent = add ? "ページ追加" : "ページまで";
      for (const btn of tabs.children) btn.setAttribute("aria-pressed", String(btn.dataset.mode === mode));
      setValue(page ?? start);
    };
    function setValue(value) {
      input.value = String(mode === "add" ? value - start : value);
      update();
    }
    function update() {
      page = R.pageEntry(range, mode, input.value);
      const valid = page !== null, add = mode === "add";
      const changed = valid && page !== start;
      submit.disabled = !changed;
      finish.disabled = !valid || page < start;
      input.setAttribute("aria-invalid", String(!valid && input.value !== ""));
      tabs.lastElementChild.disabled = valid && page < start;
      line.textContent = valid ? `p.${start} → ${pageText(b, page)}` : `記録済み　p.${start}`;
      if (b.pages) progress.firstElementChild.style.width = `${(page ?? start) / b.pages * 100}%`;
      help.classList.toggle("rd-warn", !valid && input.value !== "");
      if (!valid) {
        help.textContent = add ? `0〜${max - start}の整数を入力` : `${before}〜${max}の整数を入力`;
      } else {
        const n = page - before;
        const gold = inGoldWindow(day, t) && !b.recordOnly ? ` ・ +${R.pagesGold(before, page)}G` : "";
        help.textContent = n ? `${label} +${n}ページ${gold}` : changed ? `${label}の記録を取り消します` : "読んだ分を入力してください";
      }
      for (const step of controls.children) {
        const d = Number(step.dataset.delta);
        step.disabled = d < 0 ? (page ?? start) <= (add ? start : before) : (page ?? start) >= max;
      }
    }
    for (const [key, text] of modes) {
      const btn = button(text, "", () => choose(key));
      btn.dataset.mode = key;
      tabs.appendChild(btn);
    }
    for (const d of [-10, -1, 1, 5, 10, 20]) {
      const btn = button(d > 0 ? `+${d}` : `−${-d}`, "", () => {
        const lo = mode === "add" ? start : before;
        setValue(Math.max(lo, Math.min(max, (page ?? start) + d)));
      });
      btn.dataset.delta = String(d);
      controls.appendChild(btn);
    }
    input.oninput = update;
    choose("page");
    form.append(top, title, tabs, field, controls, preview, submit);
    if (max < (b.pages || 20000)) form.appendChild(h("p", "hb-note", `後日の記録があるため、p.${max} まで入力できます。`));
    if (!inGoldWindow(day, t)) form.appendChild(h("p", "hb-note", `${SETTLE_WINDOW}日以上前の記録は本棚と統計に反映されます。ゴールドは変わりません。`));
    form.appendChild(footer);
    box.appendChild(form);
  });
}

// ── 本の追加・編集 ───────────────────────────────────────────────────────────
export function openEditor(id, opts = {}) {
  const data = load(), orig = id ? data.books.find(b => b.id === id) : null;
  const draft = orig ? { ...orig } : { title: "", author: "", pages: 0, status: opts.status || seg };
  let msg = "";
  const draw = () => sheet(box => {
    box.appendChild(h("h3", "modal-title", orig ? "本を編集" : "本を追加"));
    const field = (label, val, attrs, set) => {
      box.appendChild(h("span", "field-label", label));
      const i = h("input", "field-input"); Object.assign(i, attrs); i.value = val; i.setAttribute("aria-label", label);
      i.oninput = () => set(i.value); box.appendChild(i);
    };
    field("書名", draft.title, { maxLength: 120, placeholder: "例：神経診断学を学ぶ人のために" }, v => { draft.title = v; });
    field("著者（任意）", draft.author, { maxLength: 80 }, v => { draft.author = v; });
    field("全ページ数", draft.pages || "", { type: "number", inputMode: "numeric", min: 1 }, v => { draft.pages = parseInt(v, 10) || 0; });
    if (!orig) {
      box.appendChild(h("span", "field-label", "状態"));
      const sg = h("div", "hb-seg");
      ["want", "reading", "done"].forEach(st => sg.appendChild(button(R.STATUS_LABEL[st], draft.status === st ? "on" : "", () => { draft.status = st; draw(); })));
      box.appendChild(sg);
    }
    if (msg) box.appendChild(h("p", "hb-note rd-warn", esc(msg)));
    if (!orig && draft.status === "done") box.appendChild(h("p", "hb-note", "読了で登録した本は記録として残り、ゴールドは付きません。"));
    box.appendChild(h("p", "hb-note", `読み進めた${R.PAGES_PER_GOLD}ページごとに1G、読了した日に全ページ数×1/4のボーナス${draft.pages > 0 ? `（${R.finishBonus(draft)}G）` : ""}。`));
    const list = [];
    if (orig) list.push(button("削除", "btn btn-secondary", async () => {
      if (!(await UIDialog.confirm(`「${orig.title}」と、その読書記録を消しますか？`, { ok: "消す", danger: true }))) return;
      const d = load(); d.books = d.books.filter(b => b.id !== id); save(d); openShelf(orig.status);
    }));
    const saveBook = record => {
      if (!draft.title.trim()) { msg = "書名を入れてください。"; draw(); return; }
      if (!(draft.pages > 0)) { msg = "全ページ数を入れてください。"; draw(); return; }
      const t0 = today(), d = load();
      if (orig) {
        d.books = d.books.map(b => (b.id === id ? R.normalizeBook({ ...b, title: draft.title, author: draft.author, pages: draft.pages }, t0) : b));
        save(d); openBook(id);
      } else {
        const nb = R.normalizeBook({ id: "b_" + Date.now().toString(36), title: draft.title, author: draft.author, pages: draft.pages,
          status: draft.status, addedOn: t0, startedOn: draft.status === "want" ? null : (opts.day || t0), finishedOn: t0,
          recordOnly: draft.status === "done" }, t0);
        d.books.push(nb); save(d); seg = nb.status;
        if (record) return openPage(nb.id, opts.day || t0);
        if (opts.day) closeSheet(); else openBook(nb.id);
      }
    };
    const canRecord = !orig && draft.status === "reading";
    list.push(button("保存", canRecord ? "btn btn-secondary" : "btn btn-primary", () => saveBook(false)));
    if (canRecord) list.push(button("保存して記録", "btn btn-primary", () => saveBook(true)));
    box.appendChild(btnRow(list));
    box.appendChild(btnRow([button("戻る", "btn btn-secondary", () => (orig ? openBook(id) : opts.day ? closeSheet() : openShelf())), closeBtn()]));
  });
  draw();
}

// ── 今日タブの読書カード ─────────────────────────────────────────────────────
export function renderTodayBooks(v, day) {
  const t0 = today(), books = R.booksOn(load().books, day);
  const sec = h("div", "rd-today"); sec.id = "rd-today";
  // 見出しは今日タブの日課・タスク・習慣と同じ形(td-head)
  const head = h("div", "td-head", `<p class="hb-group">読書</p>`);
  head.appendChild(button("＋", "td-plus rd-today-add", () => openEditor(null, { status: "reading", day }), { "aria-label": "読書中の本を追加" }));
  sec.appendChild(head);
  if (!books.length) sec.appendChild(h("p", "hb-note", "読んでいる本を追加すると、何ページまで進んだかを記録できます（2ページで1G・読了でボーナス）。"));
  books.forEach(b => {
    const page = R.pageAt(b, day), n = R.readOn(b, day), ratio = b.pages ? Math.min(1, page / b.pages) : 0;
    const row = h("div", "hb-card rd-tile" + (n ? " done" : ""));
    row.style.setProperty("--c", "#fabe20");
    const card = button("", "rd-book", () => (b.status === "done" ? openBook(b.id, day) : openPage(b.id, day)));
    const e = R.bookDayGold(b, day);
    card.innerHTML = `<div class="hb-icon" aria-hidden="true">${b.status === "done" ? "🎉" : "📖"}</div>
      <div class="hb-main"><div class="hb-name">${esc(b.title)}</div>
        <div class="hb-sub">${pageText(b, page)}${n ? ` ・ この日 +${n}ページ` : ""}${b.status === "done" ? " ・ 読了" : ""}${e && inGoldWindow(day, t0) ? ` ・ +${e.g}G` : ""}</div>
        ${b.pages ? bar(ratio) : ""}</div>`;
    const action = b.status === "done" ? "本の詳細" : "読書を記録";
    card.setAttribute("aria-label", `${b.title} ${pageText(b, page)}。${action}`);
    row.appendChild(card);
    const amount = Math.min(10, R.readingRange(b, day).max - page);
    if (day === t0 && b.status === "reading" && amount > 0) {
      row.appendChild(button(`+${amount}<small>ページ</small>`, "rd-quick", () => saveProgress(b, day, page + amount),
        { "aria-label": `「${b.title}」に${amount}ページ追加` }));
    } else if (b.pages) row.appendChild(h("span", "rd-pct", `${Math.round(ratio * 100)}%`));
    sec.appendChild(row);
  });
  v.appendChild(sec);
}

// ── 統計タブの読書まとめ ─────────────────────────────────────────────────────
// range: {from: Date, to: Date}、mode: "week" | "month" | "year"
export function renderReadingStats(wrap, range, mode) {
  const data = load();
  if (!data.books.length) return;
  const from = R.keyOfDate(range.from), to = R.keyOfDate(range.to);
  const s = R.periodStats(data.books, from, to);
  wrap.appendChild(h("p", "section-label", "読書"));
  const card = h("div", "stats-card"); card.id = "rd-stats";
  const st3 = h("div", "hb-stats3");
  st3.innerHTML = `<div><b>${s.finished.length}</b><span>読了</span></div><div><b>${s.pages}</b><span>ページ</span></div><div><b>${s.days}</b><span>読んだ日</span></div>`;
  card.appendChild(st3);
  if (mode === "year") {
    const months = R.finishedByMonth(data.books, range.from.getFullYear()), max = Math.max(1, ...months);
    const bars = h("div", "rd-months");
    months.forEach((n, i) => {
      bars.insertAdjacentHTML("beforeend", `<div class="rd-month" title="${i + 1}月 ${n}冊"><span class="rd-month-n">${n || ""}</span>
        <div class="rd-month-bar" style="height:${Math.round(n / max * 100)}%"></div><span class="rd-month-l">${i + 1}</span></div>`);
    });
    card.appendChild(bars);
  }
  if (s.finished.length) {
    const lst = h("div", "rd-log");
    s.finished.forEach(b => {
      const r = button("", "rd-log-row rd-fin", () => openBook(b.id));
      r.innerHTML = `<span>${esc(shortDate(b.finishedOn))}</span><span class="rd-fin-title">${esc(b.title)}${b.author ? ` <small>${esc(b.author)}</small>` : ""}</span>`;
      lst.appendChild(r);
    });
    card.appendChild(lst);
  }
  card.appendChild(h("p", "hb-note", "冊数は読了日で、ページは記録した日に進んだ分で数えています。"));
  wrap.appendChild(card);
}

window.ReadingUI = { renderTodayBooks, renderReadingStats, openShelf, openBook, openPage, openReading, openEditor };
document.getElementById("rd-open")?.addEventListener("click", () => openShelf());
window.addEventListener("storage", e => { if (e.key === R.KEY) refresh(); });
