// アプリ内の確認・入力ダイアログ。iPhone標準の confirm / prompt / alert の代わりに使う。
// どれも Promise を返す: UIDialog.confirm(msg, opts) → true/false、UIDialog.prompt(label, opts) → 文字列/null、
// UIDialog.choose(msg, [{label, value}]) → value/null、UIDialog.alert(msg) → undefined
(function () {
  const STYLE = `
.uid-bg{position:fixed;inset:0;z-index:400;display:flex;align-items:flex-end;justify-content:center;
  background:#08060499;padding:16px;padding-bottom:max(16px,env(safe-area-inset-bottom));
  animation:uid-fade .16s ease-out}
.uid-box{width:100%;max-width:420px;background:var(--panel,#17130f);border:1px solid #312b25;border-radius:20px;
  padding:20px 18px 16px;color:var(--txt,#f6f3ec);box-shadow:0 18px 50px #0008;animation:uid-up .2s cubic-bezier(.2,.8,.2,1)}
.uid-msg{margin:0 0 16px;font-size:15px;line-height:1.7;white-space:pre-line;text-wrap:pretty}
.uid-in{width:100%;box-sizing:border-box;margin:0 0 16px;padding:12px 14px;border-radius:12px;border:1px solid #3b352f;
  background:#100c09;color:inherit;font:inherit;font-size:16px}
.uid-in:focus-visible{outline:2px solid var(--accent,#d4ac68);outline-offset:1px}
.uid-row{display:flex;gap:8px;flex-wrap:wrap}
.uid-row button{flex:1 1 0;min-width:96px;min-height:46px;border-radius:12px;border:1px solid #36302a;background:#201b16;
  color:inherit;font:inherit;font-size:14px;font-weight:600;cursor:pointer;touch-action:manipulation;
  transition:transform .14s cubic-bezier(.2,.8,.2,1)}
.uid-row button:active{transform:scale(.97)}
.uid-row .uid-ok{background:var(--accent,#d4ac68);border-color:transparent;color:#1a1511}
.uid-row .uid-ok.danger{background:#c9655f;color:#fff}
.uid-col{flex-direction:column}
.uid-col button{flex:none;width:100%}
@keyframes uid-fade{from{opacity:0}}
@keyframes uid-up{from{transform:translateY(16px);opacity:0}}
@media (prefers-reduced-motion:reduce){.uid-bg,.uid-box{animation:none}}`;
  let styled = false;
  function open(build) {
    if (!styled) { const s = document.createElement("style"); s.textContent = STYLE; document.head.appendChild(s); styled = true; }
    return new Promise(resolve => {
      const prev = document.activeElement;
      const bg = document.createElement("div");
      bg.className = "uid-bg";
      const box = document.createElement("div");
      box.className = "uid-box";
      box.setAttribute("role", "alertdialog");
      box.setAttribute("aria-modal", "true");
      bg.appendChild(box);
      const done = v => {
        document.removeEventListener("keydown", onKey, true);
        bg.remove();
        if (prev && prev.focus) try { prev.focus({ preventScroll: true }); } catch (_) {}
        resolve(v);
      };
      const cancelValue = build(box, done);
      const onKey = e => { if (e.key === "Escape") { e.preventDefault(); done(cancelValue); } };
      document.addEventListener("keydown", onKey, true);
      bg.addEventListener("click", e => { if (e.target === bg) done(cancelValue); });
      document.body.appendChild(bg);
      const f = box.querySelector("input") || box.querySelector(".uid-ok") || box.querySelector("button");
      if (f) f.focus({ preventScroll: true });
    });
  }
  function msgEl(text) { const p = document.createElement("p"); p.className = "uid-msg"; p.textContent = text; return p; }
  function button(label, cls, fn) {
    const b = document.createElement("button"); b.type = "button"; b.className = cls || ""; b.textContent = label; b.onclick = fn; return b;
  }
  const UIDialog = {
    confirm(message, opts = {}) {
      return open((box, done) => {
        box.appendChild(msgEl(message));
        const row = document.createElement("div"); row.className = "uid-row";
        row.appendChild(button(opts.cancel || "キャンセル", "uid-cancel", () => done(false)));
        row.appendChild(button(opts.ok || "OK", "uid-ok" + (opts.danger ? " danger" : ""), () => done(true)));
        box.appendChild(row);
        return false;
      });
    },
    alert(message, opts = {}) {
      return open((box, done) => {
        box.appendChild(msgEl(message));
        const row = document.createElement("div"); row.className = "uid-row";
        row.appendChild(button(opts.ok || "OK", "uid-ok", () => done(undefined)));
        box.appendChild(row);
        return undefined;
      });
    },
    prompt(label, opts = {}) {
      return open((box, done) => {
        box.appendChild(msgEl(label));
        const inp = document.createElement("input");
        inp.className = "uid-in"; inp.type = opts.type || "text"; inp.value = opts.value ?? "";
        inp.setAttribute("aria-label", label);
        inp.autocomplete = "off";
        if (opts.placeholder) inp.placeholder = opts.placeholder;
        if (opts.inputmode) inp.inputMode = opts.inputmode;
        inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); done(inp.value); } });
        box.appendChild(inp);
        const row = document.createElement("div"); row.className = "uid-row";
        row.appendChild(button(opts.cancel || "キャンセル", "uid-cancel", () => done(null)));
        row.appendChild(button(opts.ok || "OK", "uid-ok", () => done(inp.value)));
        box.appendChild(row);
        return null;
      });
    },
    choose(message, choices, opts = {}) {
      return open((box, done) => {
        box.appendChild(msgEl(message));
        const row = document.createElement("div"); row.className = "uid-row uid-col";
        choices.forEach((c, i) => row.appendChild(button(c.label, i === 0 ? "uid-ok" : "", () => done(c.value))));
        row.appendChild(button(opts.cancel || "キャンセル", "uid-cancel", () => done(null)));
        box.appendChild(row);
        return null;
      });
    },
  };
  window.UIDialog = UIDialog;
})();
