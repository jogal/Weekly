// Hero pixel effects: the hero jumps in and punches a habit's check ring when it
// is completed (strike), and a pixel-style LEVEL UP screen (levelUp).
// Uses the current hero sprite sheets (monk: idle 2 frames + actions guard /
// punch / flex; other jobs: their 2-frame idle sheet). Effects run only for
// the moment they play; nothing animates while idle. Off when the user turned
// it off (localStorage wt_hero_fx_v1 = "off") or prefers reduced motion.
(function () {
  "use strict";
  const KEY = "wt_hero_fx_v1";
  const motionQuery = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : null;

  // 3x5 pixel font (digits, A-Z subset, + - > ! . / :)
  const GLYPHS = {
    "0": "111101101101111", "1": "010110010010111", "2": "111001111100111", "3": "111001111001111",
    "4": "101101111001001", "5": "111100111001111", "6": "111100111101111", "7": "111001010010010",
    "8": "111101111101111", "9": "111101111001111", A: "010101111101101", E: "111100110100111",
    G: "011100101101011", L: "100100100100111", P: "110101110100100", U: "101101101101111",
    V: "101101101101010", "+": "000010111010000", "-": "000000111000000", ">": "100010001010100",
    "!": "010010010000010", ".": "000000000000010", " ": "000000000000000",
  };
  // Returns a canvas with the text drawn at 1 px per font pixel; size it with CSS (pixelated).
  function pixelText(str, color, shadow) {
    const s = String(str).toUpperCase();
    const sh = shadow ? 1 : 0;
    const c = document.createElement("canvas");
    c.width = Math.max(1, s.length * 4 - 1 + sh);
    c.height = 5 + sh;
    const g = c.getContext("2d");
    const draw = (col, ox, oy) => {
      g.fillStyle = col;
      [...s].forEach((ch, i) => {
        const bits = GLYPHS[ch] || GLYPHS[" "];
        for (let k = 0; k < 15; k++) if (bits[k] === "1") g.fillRect(i * 4 + (k % 3) + ox, Math.floor(k / 3) + oy, 1, 1);
      });
    };
    if (shadow) draw(shadow, 1, 1);
    draw(color, 0, 0);
    c.className = "hfx-px";
    c.setAttribute("aria-hidden", "true");
    return c;
  }
  function sized(canvas, scale) {
    canvas.style.width = canvas.width * scale + "px";
    canvas.style.height = canvas.height * scale + "px";
    return canvas;
  }
  let coinURL = null;
  function coinImage() {
    if (!coinURL) {
      const c = document.createElement("canvas"); c.width = 7; c.height = 7;
      const g = c.getContext("2d");
      const px = (col, x, y, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
      px("#3a2a12", 1, 0, 5, 7); px("#3a2a12", 0, 1, 7, 5);
      px("#d4ac68", 1, 1, 5, 5); px("#f5d696", 2, 1, 3, 1); px("#f5d696", 1, 2, 1, 2);
      px("#8c6832", 2, 5, 3, 1); px("#8c6832", 5, 3, 1, 2); px("#a87d3c", 3, 2, 1, 3);
      coinURL = c.toDataURL();
    }
    const im = document.createElement("img");
    im.src = coinURL; im.alt = ""; im.className = "hfx-coin";
    return im;
  }

  // ── hero sprite ────────────────────────────────────────────────────────────
  let hero = null, heroKey = "";
  function loadFirst(list) {
    return new Promise(resolve => {
      let i = 0;
      const next = () => {
        if (i >= list.length) return resolve(null);
        const src = list[i++], im = new Image();
        im.onload = () => resolve({ src, w: im.naturalWidth, h: im.naturalHeight });
        im.onerror = next;
        im.src = src;
      };
      next();
    });
  }
  // candidates: ordered sprite paths (same order the hero card tries).
  function prepare(candidates) {
    const key = (candidates || []).join("|");
    if (!key || key === heroKey) return hero;
    heroKey = key;
    hero = loadFirst(candidates).then(async got => {
      if (!got) return null;
      const m = got.src.match(/sprites\/monk-(idle|actions)\/lv(\d+)\.webp/);
      const frames = m ? (m[1] === "idle" ? 2 : 3) : /x2\.png$/.test(got.src) ? 2 : 1;
      const out = { idle: { src: got.src, n: frames }, aspect: got.w / frames / got.h, actions: null };
      if (m) {
        const act = await loadFirst([`sprites/monk-actions/lv${m[2]}.webp`]);
        if (act) out.actions = { src: act.src, n: 3 };
        if (m[1] === "actions") out.idle = { src: got.src, n: 3, only: true };
      }
      return out;
    });
    return hero;
  }
  // pose: idle | idle2 | guard | punch | flex
  function setPose(elm, h, pose) {
    let sheet = h.idle, i = 0;
    if (h.actions && (pose === "guard" || pose === "punch" || pose === "flex")) {
      sheet = h.actions; i = { guard: 0, punch: 1, flex: 2 }[pose];
    } else if (h.idle.only) {
      i = pose === "flex" ? 2 : pose === "punch" ? 1 : 0;
    } else {
      i = (pose === "idle2" || pose === "punch" || pose === "flex") && sheet.n > 1 ? 1 : 0;
    }
    elm.style.backgroundImage = `url("${sheet.src}")`;
    elm.style.backgroundSize = `${sheet.n * 100}% 100%`;
    elm.style.backgroundPosition = sheet.n > 1 ? `${(i / (sheet.n - 1)) * 100}% 0` : "0 0";
    elm.dataset.pose = pose;
  }
  function heroEl(h, height, cls) {
    const d = document.createElement("div");
    d.className = "hfx-hero " + (cls || "");
    d.style.height = height + "px";
    d.style.width = Math.round(height * h.aspect) + "px";
    d.setAttribute("aria-hidden", "true");
    setPose(d, h, "idle");
    return d;
  }

  // ── queue so a level-up waits for the strike in progress ─────────────────
  let chain = Promise.resolve();
  function enqueue(fn) {
    const run = chain.then(fn, fn);
    chain = run.catch(() => {});
    return run;
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const anim = (elm, frames, opts) => (elm.animate ? elm.animate(frames, opts) : null);

  function enabled() {
    try { if (localStorage.getItem(KEY) === "off") return false; } catch (e) {}
    return !(motionQuery && motionQuery.matches);
  }
  function setEnabled(on) {
    try { on ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, "off"); } catch (e) {}
  }
  function isOn() {
    try { return localStorage.getItem(KEY) !== "off"; } catch (e) { return true; }
  }

  // ── A: strike the check ring ───────────────────────────────────────────────
  // target: the ring element (already re-rendered). opts: {gold, streak, color}
  function strike(target, opts = {}) {
    if (!enabled() || !hero || !target) return false;
    enqueue(async () => {
      const h = await hero;
      if (!h || !target.isConnected) return;
      const r = target.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const root = document.createElement("div");
      root.className = "hfx-strike";
      root.style.setProperty("--c", opts.color || "#d4ac68");
      root.setAttribute("aria-hidden", "true");
      const H = 78, W = Math.round(H * h.aspect);
      const fig = heroEl(h, H, "hfx-flip");
      // fist (right edge after flipping) lands next to the ring
      const hx = cx - r.width / 2 - W + 14, hy = cy + 32 - H;
      fig.style.left = hx + "px"; fig.style.top = hy + "px";
      setPose(fig, h, "guard");
      root.appendChild(fig);
      document.body.appendChild(root);

      anim(fig, [{ transform: "translate(6px,-110px) scaleX(-1)", opacity: 0 }, { transform: "translate(6px,0) scaleX(-1)", opacity: 1 }],
        { duration: 220, easing: "cubic-bezier(.2,.9,.3,1)", fill: "forwards" });
      await wait(240);
      setPose(fig, h, "punch");
      anim(fig, [{ transform: "translate(-2px,0) scaleX(-1)" }, { transform: "translate(4px,0) scaleX(-1)" }, { transform: "translate(0,0) scaleX(-1)" }],
        { duration: 260, fill: "forwards" });
      if (navigator.vibrate) navigator.vibrate(15);
      // impact
      const burst = document.createElement("div");
      burst.className = "hfx-burst";
      burst.style.left = cx + "px"; burst.style.top = cy + "px";
      root.appendChild(burst);
      anim(burst, [{ transform: "translate(-50%,-50%) scale(.3)", opacity: 1 }, { transform: "translate(-50%,-50%) scale(1.5)", opacity: 0 }],
        { duration: 380, easing: "ease-out", fill: "forwards" });
      anim(target, [{ transform: "scale(1)" }, { transform: "scale(1.22)" }, { transform: "scale(1)" }], { duration: 300, easing: "ease-out" });
      // coins
      const coins = [[-14, -46], [6, -58], [24, -44], [36, -22], [-4, -30], [16, -66]];
      coins.forEach(([dx, dy], i) => {
        const c = coinImage();
        c.style.left = cx + "px"; c.style.top = cy + "px";
        root.appendChild(c);
        const fall = 30 + i * 4;
        anim(c, [
          { transform: "translate(-50%,-50%) scale(.6)", opacity: 1 },
          { transform: `translate(calc(-50% + ${dx * .6}px), calc(-50% + ${dy}px)) scale(1)`, opacity: 1, offset: .45 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy + fall}px)) scale(1)`, opacity: 0 },
        ], { duration: 720 + i * 40, easing: "cubic-bezier(.3,.7,.6,1)", fill: "forwards" });
      });
      // +NG like a damage number
      if (opts.gold) {
        const num = document.createElement("div");
        num.className = "hfx-num";
        num.appendChild(sized(pixelText("+" + opts.gold + "G", "#f5d696", "#1a1208"), 3));
        if (opts.streak) {
          const s = document.createElement("span");
          s.className = "hfx-streak"; s.textContent = opts.streak;
          num.appendChild(s);
        }
        num.style.left = cx + "px"; num.style.top = r.top - 6 + "px";
        root.appendChild(num);
        anim(num, [
          { transform: "translate(-50%,-30%) scale(.4)", opacity: 0 },
          { transform: "translate(-50%,-100%) scale(1.2)", opacity: 1, offset: .2 },
          { transform: "translate(-50%,-90%) scale(1)", opacity: 1, offset: .3 },
          { transform: "translate(-50%,-110%) scale(1)", opacity: 1, offset: .85 },
          { transform: "translate(-50%,-130%) scale(1)", opacity: 0 },
        ], { duration: 1450, easing: "ease-out", fill: "forwards" });
      }
      await wait(420);
      setPose(fig, h, "guard");
      await wait(140);
      setPose(fig, h, "flex");
      [[-4, 8], [W - 6, 2], [W / 2, -10]].forEach(([sx, sy], i) => {
        const st = document.createElement("div");
        st.className = "hfx-spark";
        st.style.left = hx + sx + "px"; st.style.top = hy + sy + "px";
        st.style.animationDelay = i * 90 + "ms";
        root.appendChild(st);
      });
      await wait(520);
      anim(fig, [{ transform: "translate(0,0) scaleX(-1)", opacity: 1 }, { transform: "translate(-50px,-18px) scaleX(-1)", opacity: 1, offset: .5 }, { transform: "translate(-90px,4px) scaleX(-1)", opacity: 0 }],
        { duration: 320, easing: "ease-in", fill: "forwards" });
      setPose(fig, h, "idle");
      await wait(340);
      root.remove();
    });
    return true;
  }

  // ── D: level up ────────────────────────────────────────────────────────────
  // info: {stat, track, icon, rank, from, to, totalFrom, totalTo}
  function levelUp(info) {
    if (!enabled() || !hero) return false;
    enqueue(async () => {
      const h = await hero;
      if (!h) return;
      const ov = document.createElement("div");
      ov.className = "hfx-lvl";
      ov.setAttribute("role", "dialog");
      ov.setAttribute("aria-label", `レベルアップ ${info.stat || info.track} Lv.${info.to}`);
      ov.innerHTML = `<div class="hfx-rays"></div><div class="hfx-title"></div>
        <div class="hfx-stage"></div>
        <div class="hfx-win"><div class="hfx-line l1"><span class="t"></span><span class="v"></span></div>
          <div class="hfx-line l2"><span class="t"></span></div>
          <div class="hfx-line l3"><span class="t"></span><span class="v"></span></div></div>
        <div class="hfx-tap">タップで閉じる</div>`;
      const stage = ov.querySelector(".hfx-stage");
      const fig = heroEl(h, 176, "hfx-big");
      stage.appendChild(fig);
      for (let i = 0; i < 14; i++) {
        const st = document.createElement("div");
        st.className = "hfx-spark";
        st.style.left = (6 + Math.random() * 88) + "%";
        st.style.top = (4 + Math.random() * 70) + "%";
        st.style.animationDelay = Math.round(Math.random() * 1400) + "ms";
        st.style.animationIterationCount = "infinite";
        stage.appendChild(st);
      }
      ov.querySelector(".hfx-title").appendChild(sized(pixelText("LEVEL UP!", "#f5d696", "#6b4c1e"), 6));
      document.body.appendChild(ov);
      if (navigator.vibrate) navigator.vibrate([40, 40, 80]);
      let closable = false, done;
      const closed = new Promise(r => (done = r));
      ov.addEventListener("click", () => {
        if (!closable) return;
        anim(ov, [{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: "forwards" });
        setTimeout(() => { ov.remove(); done(); }, 190);
      });
      // entrance: flash silhouette + hop, then flex
      setPose(fig, h, "guard");
      fig.classList.add("hfx-white");
      anim(fig, [{ transform: "translateY(24px)", opacity: 0 }, { transform: "translateY(-14px)", opacity: 1, offset: .6 }, { transform: "translateY(0)" }],
        { duration: 420, easing: "ease-out", fill: "forwards" });
      anim(ov.querySelector(".hfx-title"), [{ transform: "translateY(-70px)", opacity: 0 }, { transform: "translateY(6px)", opacity: 1, offset: .7 }, { transform: "translateY(0)", opacity: 1 }],
        { duration: 520, delay: 200, easing: "ease-out", fill: "both" });
      await wait(160); fig.classList.remove("hfx-white");
      await wait(120); fig.classList.add("hfx-white");
      await wait(90); fig.classList.remove("hfx-white");
      await wait(150);
      setPose(fig, h, "flex");
      fig.classList.add("hfx-flexing");
      setTimeout(() => (closable = true), 500);
      // window: typewriter
      const type = async (elm, text) => {
        for (let i = 1; i <= text.length; i++) { elm.textContent = text.slice(0, i); await wait(45); }
      };
      const lv = (a, b, scale) => {
        const w = document.createElement("span");
        w.className = "hfx-lv";
        w.appendChild(sized(pixelText("LV." + a, "#9b968f"), scale));
        w.appendChild(sized(pixelText(">", "#d4ac68"), scale));
        w.appendChild(sized(pixelText("LV." + b, "#f5d696", "#3a2a12"), scale + 1));
        return w;
      };
      const l1 = ov.querySelector(".l1"), l2 = ov.querySelector(".l2"), l3 = ov.querySelector(".l3");
      await type(l1.querySelector(".t"), info.stat || info.track);
      l1.querySelector(".v").appendChild(lv(info.from, info.to, 2));
      await wait(120);
      await type(l2.querySelector(".t"), [info.icon, info.track, info.rank].filter(Boolean).join(" "));
      if (info.totalTo) {
        await wait(120);
        await type(l3.querySelector(".t"), "総合レベル");
        l3.querySelector(".v").appendChild(lv(info.totalFrom, info.totalTo, 2));
      }
      ov.querySelector(".hfx-tap").classList.add("on");
      setTimeout(() => fig.classList.remove("hfx-flexing"), 1600);
      setTimeout(() => setPose(fig, h, "idle"), 1700);
      await closed;
    });
    return true;
  }

  window.HeroFX = { prepare, strike, levelUp, enabled, isOn, setEnabled, pixelText };
})();
