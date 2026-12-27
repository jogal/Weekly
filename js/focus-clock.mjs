// 集中時間は経過秒を加算せず、再開時刻と一時停止までの累計から復元する。
import { addDays, keyOfDate, isTimedStudy } from './habit-core.mjs';
import { keyOf as key } from './focus-plan.mjs';

export const CLOCK_KEY = 'wt_focus_clock_v1';
export const NOTES_KEY = 'wt_focus_notes_v1';
const MAX_NOTE = 240;
const MAX_MINUTES = 1440;
const localDay = ms => keyOfDate(new Date(ms));
const validId = value => typeof value === 'string' && value.length > 0;
const validTarget = t => ['habit', 'task', 'step'].includes(t?.kind) &&
  validId(t.id) && (t.kind !== 'step' || validId(t.stepId));

export function elapsedMs(session, now) {
  return session.elapsed + (session.since === null ? 0 : Math.max(0, now - session.since));
}
export function clockText(ms) {
  const sec = Math.floor(ms / 1000);
  const units = [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60];
  if (!units[0]) units.shift();
  return units.map(n => String(n).padStart(2, '0')).join(':');
}

// 計測中の1件と再開メモだけ保存する。習慣やタスクへの反映は「記録する」の時だけ。
export function clockState({ read, write, commit, now = Date.now }) {
  function current() {
    const s = read(CLOCK_KEY);
    if (!validTarget(s?.target) || !validId(s.token) || !Number.isSafeInteger(s.version) ||
        !Number.isSafeInteger(s.elapsed) || s.elapsed < 0 ||
        !(s.since === null || Number.isSafeInteger(s.since)) ||
        typeof s.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s.day) || addDays(s.day, 0) !== s.day) return null;
    return s;
  }
  function fresh(s) {
    const saved = current();
    return !!s && saved?.token === s.token && saved.version === s.version;
  }
  function start(target) {
    if (!validTarget(target) || current()) return null;
    const time = now();
    const token = globalThis.crypto?.randomUUID?.() || 'fc-' + time + '-' + Math.random().toString(36).slice(2);
    const s = { token, version: 0, target, day: localDay(time), elapsed: 0, since: time };
    write(CLOCK_KEY, s);
    return s;
  }
  function setRunning(s, running) {
    if (!fresh(s)) return null;
    if (running === (s.since !== null)) return s;
    const time = now();
    const next = { ...s, version: s.version + 1, elapsed: elapsedMs(s, time), since: running ? time : null };
    write(CLOCK_KEY, next);
    return next;
  }
  function note(target) {
    if (!validTarget(target)) return '';
    const value = read(NOTES_KEY)?.[key(target)];
    return typeof value === 'string' ? value.slice(0, MAX_NOTE) : '';
  }
  function saveNote(s, value) {
    if (!fresh(s)) return false;
    const notes = { ...read(NOTES_KEY) };
    if (value.trim()) notes[key(s.target)] = value.slice(0, MAX_NOTE);
    else delete notes[key(s.target)];
    write(NOTES_KEY, notes);
    return true;
  }
  function discard(s) {
    if (!fresh(s)) return false;
    write(CLOCK_KEY, null);
    return true;
  }
  function finish(s, { minutes, complete, day }) {
    const today = localDay(now());
    if (!fresh(s) || s.since !== null || typeof complete !== 'boolean' ||
        !Number.isInteger(minutes) || minutes > MAX_MINUTES || minutes < (complete ? 0 : 1) ||
        ![s.day, today].includes(day) || day > today) return false;
    if (!commit(s.target, { minutes, complete, day, token: s.token })) return false;
    discard(s);
    return true;
  }
  return { current, fresh, start, setRunning, note, saveNote, discard, finish };
}

function element(tag, cls, text) {
  const el = document.createElement(tag);
  el.className = 'fc-' + cls;
  if (text) el.textContent = text;
  return el;
}
function button(cls, text, action) {
  const b = element('button', cls, text);
  b.type = 'button';
  b.onclick = action;
  return b;
}
function tint(el, color) {
  if (/^#[0-9a-f]{6}$/i.test(color)) el.style.setProperty('--fc-accent', color);
}
function status(s) {
  return s.since === null ? '一時停止中' : '集中中';
}

export function createClock(options) {
  const { resolve, sheet, closeSheet, toast, render } = options;
  const state = clockState(options);
  let interval;
  function updateTimes(s) {
    clearInterval(interval);
    if (!s || document.hidden) return;
    const tick = () => {
      const text = clockText(elapsedMs(s, Date.now()));
      for (const timer of document.querySelectorAll('.fc-time')) timer.textContent = text;
    };
    tick();
    if (s.since !== null) interval = setInterval(tick, 1000);
  }
  function refresh() {
    render();
    updateTimes(state.current());
  }
  function stale() {
    closeSheet();
    refresh();
    toast('タイマーの状態が変わりました');
  }
  // 他のタブで開始・停止した計測を上書きしない。
  window.addEventListener('storage', event => {
    if (event.key !== CLOCK_KEY && event.key !== null) return;
    if (document.querySelector('.fc-panel')?.getClientRects().length) closeSheet();
    refresh();
  });
  document.addEventListener('visibilitychange', () => updateTimes(state.current()));

  function mount(container) {
    const s = state.current();
    if (!s) { clearInterval(interval); return; }
    const info = resolve(s.target);
    const strip = button('strip', '', () => openPanel(s));
    tint(strip, info?.color);
    strip.append(element('span', 'state', status(s)), element('span', 'title', info?.name || '計測先を確認'),
      element('span', 'time', clockText(elapsedMs(s, Date.now()))), element('span', 'arrow', '›'));
    container.appendChild(strip);
    updateTimes(s);
  }
  function start(target) {
    if (!validTarget(target)) return toast('対象が見つかりません');
    const s = state.current();
    if (s) {
      openPanel(s, false, key(s.target) !== key(target));
      return;
    }
    if (!resolve(target)) return toast('対象が見つかりません');
    const started = state.start(target);
    if (!started) return stale();
    refresh();
    openPanel(started);
  }
  async function discard(s) {
    if (!await window.UIDialog.confirm('今回の計測を破棄しますか？ 再開メモは残ります。', { ok: '破棄する', danger: true })) return;
    if (!state.discard(s)) return stale();
    closeSheet();
    refresh();
    toast('計測を破棄しました');
  }
  function openPanel(s, finishing = false, switching = false) {
    if (!state.fresh(s)) return stale();
    const info = resolve(s.target);
    const running = s.since !== null;
    const change = (run, finish = false) => {
      const next = state.setRunning(s, run);
      if (!next) return stale();
      refresh();
      openPanel(next, finish);
    };
    sheet(box => {
      const panel = element('section', 'panel');
      panel.setAttribute('aria-label', '集中タイマー');
      tint(panel, info?.color);
      box.appendChild(panel);
      const head = element('div', 'head');
      head.append(element('span', 'state', finishing ? '記録の確認' : status(s)), button('close', '閉じる', closeSheet));
      panel.appendChild(head);
      if (switching) panel.appendChild(element('p', 'notice', '別の計測が残っています。先にこの計測を終了してください。'));
      panel.appendChild(element('h3', 'name', info?.name || '計測先が見つかりません'));
      if (info?.hint) panel.appendChild(element('p', 'hint', info.hint));
      if (!info) {
        panel.appendChild(element('p', 'notice', '習慣やタスクの状態が変わったため、記録できません。'));
      }
      if (finishing && info) {
        showReview(panel, s, info);
      } else {
        const time = element('div', 'time', clockText(elapsedMs(s, Date.now())));
        time.setAttribute('role', 'timer');
        panel.appendChild(time);
        if (info) {
          const row = element('div', 'actions');
          row.append(button(running ? 'secondary' : 'primary', running ? '一時停止' : '再開', () => change(!running)),
            button(running ? 'primary' : 'secondary', '終了', () => change(false, true)));
          panel.appendChild(row);
        }
        const label = element('label', 'memo', '再開メモ');
        const input = element('textarea', 'note');
        input.maxLength = MAX_NOTE;
        input.rows = 2;
        input.value = state.note(s.target);
        input.placeholder = '次はどこから始める？';
        input.oninput = () => { if (!state.saveNote(s, input.value)) stale(); };
        input.onchange = render;
        label.appendChild(input);
        panel.append(label, element('p', 'hint', running ? '閉じても計測は続きます。メモは自動保存されます。' : 'メモは次回も表示されます。'),
          button('discard', '計測を破棄', () => discard(s)));
      }
    });
    updateTimes(s);
  }

  function showReview(panel, s, info) {
    const today = localDay(Date.now());
    let day = today;
    if (s.day < today) {
      const label = element('label', 'line', '記録日');
      const date = element('select', 'date');
      date.add(new Option(s.day + '（開始日）', s.day));
      date.add(new Option(today + '（今日）', today));
      day = date.value;
      date.onchange = () => { day = date.value; };
      label.appendChild(date);
      panel.appendChild(label);
    }
    const minutes = element('input', 'minutes');
    minutes.type = 'number';
    minutes.inputMode = 'numeric';
    minutes.min = info.canMinutes ? '1' : '0';
    minutes.max = String(MAX_MINUTES);
    const study = isTimedStudy(info.habit);
    minutes.value = String(study ? Math.floor(s.elapsed / 60000) : Math.round(s.elapsed / 60000));
    const duration = element('label', 'line', '記録する時間');
    duration.append(minutes, element('span', 'unit', '分'));
    panel.append(duration, element('p', 'hint', '計測時間 ' + clockText(s.elapsed) + ' ・ 分数は調整できます'));
    if (info.canMinutes || (info.canComplete && info.habitName && s.target.kind !== 'habit')) {
      const habit = '「' + (info.habitName || info.name) + '」';
      panel.appendChild(element('p', 'credit', study ? habit + 'には5分以上の記録を加算' :
        info.canMinutes ? habit + 'に時間を加算' : '完了時に' + habit + 'にも記録'));
    }
    const check = element('input', 'complete');
    check.type = 'checkbox';
    if (info.canComplete) {
      const label = element('label', 'check');
      label.append(check, document.createTextNode(info.completeLabel || '完了にする'));
      panel.appendChild(label);
    }
    const row = element('div', 'actions');
    const save = button('primary', '記録する', () => {
      if (!state.fresh(s)) return stale();
      if (today !== localDay(Date.now())) {
        openPanel(s, true);
        toast('日付が変わりました。記録日をご確認ください');
        return;
      }
      const n = minutes.valueAsNumber;
      const complete = !!info.canComplete && check.checked;
      const minimum = complete && !info.canMinutes ? 0 : 1;
      if (!Number.isInteger(n) || n < minimum || n > MAX_MINUTES) {
        toast(minimum + '〜' + MAX_MINUTES + '分で入力してください');
        return;
      }
      save.disabled = true;
      if (!state.finish(s, { minutes: n, complete, day })) {
        save.disabled = false;
        return;
      }
      closeSheet();
      refresh();
    });
    row.append(button('secondary', '戻る', () => openPanel(s)), save);
    panel.appendChild(row);
  }
  return { start, mount, note: state.note, active: () => state.current()?.target || null };
}
