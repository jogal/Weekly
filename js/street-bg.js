// Header background: a rainy jazz-bar street. The lit scene is a pre-rendered pixel image (img/bg/jazz-street.png,
// 195x422, made with the pixelcore skill); only cheap 2D work runs here: rain streaks, a shimmer on the wet street,
// and the LIVE JAZZ neon blinking off now and then. 8 s loop, 12 fps, stopped while the app is hidden,
// a still frame when the system asks for reduced motion.
(function () {
  const W = 195, H = 422, T = 8, STREET = 239, FPS = 12;
  const wrap = document.createElement('div'); wrap.id = 'street-bg'; wrap.setAttribute('aria-hidden', 'true');
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; wrap.appendChild(cv);
  const cx = cv.getContext('2d');
  const img = new Image(); img.src = 'img/bg/jazz-street.png';
  const hash = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  const DROPS = Array.from({ length: 90 }, (_, i) => ({ x: hash(i, 1) * W, y: hash(i, 2) * H,
    laps: 3 + Math.floor(hash(i, 3) * 3), len: 3 + Math.floor(hash(i, 4) * 3), a: 0.25 + hash(i, 5) * 0.3 }));
  let ready = false, raf = 0, last = 0;
  function draw(t) {
    if (!ready) return;
    const u = (t % T) / T, step = Math.floor(u * T * 6);
    cx.drawImage(img, 0, 0);
    for (let y = STREET + 1; y < H; y++) {           // wet street: rows slip 0/±1 px, re-rolled 6x a second
      const s = Math.round((hash(y, step) - 0.5) * 2.4);
      if (s) cx.drawImage(img, 0, y, W, 1, s, y, W, 1);
    }
    if (hash(Math.floor(u * T * 4), 9) > 0.85) { cx.fillStyle = 'rgba(20,10,10,.55)'; cx.fillRect(130, 76, 26, 28); }
    cx.fillStyle = '#9aa2c0';
    for (const d of DROPS) {
      const y = Math.floor((d.y + u * d.laps * H) % H), x = Math.floor((d.x - y / 4 + W) % W);
      cx.globalAlpha = d.a; cx.fillRect(x, y, 1, d.len);
    }
    cx.globalAlpha = 1;
  }
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function loop(now) { raf = requestAnimationFrame(loop); if (now - last < 1000 / FPS) return; last = now; draw(now / 1000); }
  function start() { if (ready && !raf && !document.hidden && !still()) raf = requestAnimationFrame(loop); }
  function stop() { cancelAnimationFrame(raf); raf = 0; }
  img.onload = () => { ready = true; draw(2); start(); };
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  function mount() { document.body.prepend(wrap); document.body.classList.add('street-bg-on'); }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
  window.StreetBg = { draw, stop, start };
})();
