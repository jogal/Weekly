// アプリ内ダイアログ(js/ui-dialog.js)を自動で「OK」にする。以前の p.on('dialog', d => d.accept()) の代わり
module.exports.autoAcceptUIDialogs = page => page.addInitScript(() => {
  new MutationObserver(() => {
    const box = document.querySelector('.uid-box:not([data-qa])');
    if (!box) return;
    box.dataset.qa = '1';
    setTimeout(() => box.querySelector('.uid-ok')?.click(), 0);
  }).observe(document, { childList: true, subtree: true });
});
