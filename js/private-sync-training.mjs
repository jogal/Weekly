// Gym Main Quest sets and 宅トレ logs for the private Notion feed (schema 3).
// Reads only the gym stores listed in TRAINING_KEYS and builds every field
// individually: no notes, AI cache, profile, body weight, protein or credentials.
// Malformed single records are skipped so an odd old log never stops the whole sync.
import { questView } from './gym-quest.mjs';
import { DEFAULT_TEMPLATES } from './training-data.mjs';
import { loadModeOf } from './training-targets.mjs';

export const TRAINING_KEYS = Object.freeze({ logs: 'gym_logs', home: 'gym_home_v1', daily: 'gym_daily_v2',
  sessions: 'gym_sessions_v2', program: 'gym_program_v2' });
export const TRAINING_DAYS = 180;
export const LIMITS = Object.freeze({ days: 200, exercises: 40, sets: 60, homeItems: 120, kg: 1000, reps: 999, homeValue: 9999 });
export const LOADS = Object.freeze(['external', 'bodyweight', 'weighted', 'assisted']);
export const CLEARS = Object.freeze(['none', 'main', 'bonus', 'full']);

const plain = o => o !== null && typeof o === 'object' && !Array.isArray(o);
function read(storage, key, fallback) {
  let raw;
  try { raw = storage.getItem(key); } catch { return fallback; }
  if (typeof raw !== 'string' || raw.length > 8 * 1024 * 1024) return fallback;
  try { const v = JSON.parse(raw); return v ?? fallback; } catch { return fallback; }
}
const name = s => typeof s === 'string' && s.trim() && s.trim().length <= 40 && !/[\u0000-\u001f\u007f]/.test(s) ? s.trim() : null;
export const roundKg = n => Math.round(n * 100) / 100;

function clock(timeZone) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return iso => {
    const t = new Date(iso);
    if (typeof iso !== 'string' || !Number.isFinite(t.getTime())) return null;
    const p = Object.fromEntries(f.formatToParts(t).map(x => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour === '24' ? '00' : p.hour}:${p.minute}` };
  };
}
function addDays(day, n) { return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10); }

function mainTemplate(storage) {
  const program = read(storage, TRAINING_KEYS.program, null);
  const templates = plain(program) && Array.isArray(program.templates) ? program.templates : [];
  return templates.find(t => plain(t) && Number.isInteger(t.minExercises) && Array.isArray(t.exercises)) || DEFAULT_TEMPLATES[0];
}

function gymDays(storage, at, from, asOf) {
  const logs = read(storage, TRAINING_KEYS.logs, []);
  if (!Array.isArray(logs)) return [];
  const daily = read(storage, TRAINING_KEYS.daily, {});
  const sessions = read(storage, TRAINING_KEYS.sessions, []);
  const tpl = mainTemplate(storage);
  const byDay = new Map();
  for (const l of logs) {
    if (!plain(l)) continue;
    const ex = name(l.ex), when = at(l.t);
    const kg = Number(l.kg), reps = Number(l.reps);
    if (!ex || !when || when.date < from || when.date > asOf) continue;
    if (!Number.isFinite(kg) || kg < 0 || kg > LIMITS.kg || !Number.isInteger(reps) || reps < 0 || reps > LIMITS.reps) continue;
    const load = loadModeOf({ kg, loadMode: l.loadMode }, ex);
    const set = { t: l.t, ex, slot: typeof l.slot === 'string' ? l.slot : null, sessionId: typeof l.sessionId === 'string' ? l.sessionId : null,
      time: when.time, kg: load === 'bodyweight' ? 0 : roundKg(kg), reps, warmup: l.kind === 'warmup', load: LOADS.includes(load) ? load : 'external' };
    if (!byDay.has(when.date)) byDay.set(when.date, []);
    byDay.get(when.date).push(set);
  }
  const days = [];
  for (const [date, sets] of [...byDay].sort(([a], [b]) => a < b ? -1 : 1)) {
    sets.sort((a, b) => a.t < b.t ? -1 : a.t > b.t ? 1 : 0);
    // 痛みあり: the quick toggle stores names per day; Workout mode stores slot or name per session.
    const pain = new Set();
    const dayPain = plain(daily) && plain(daily[date]) && plain(daily[date].pain) ? daily[date].pain : {};
    for (const [k, v] of Object.entries(dayPain)) if (v) pain.add(k);
    for (const s of Array.isArray(sessions) ? sessions : []) {
      if (!plain(s) || s.date !== date || !plain(s.pain)) continue;
      for (const [k, v] of Object.entries(s.pain)) {
        if (!v) continue;
        const hit = sets.find(x => x.sessionId === s.id && x.slot === k) || sets.find(x => x.ex === k);
        if (hit) pain.add(hit.ex);
      }
    }
    const exercises = [];
    for (const s of sets) {
      let e = exercises.find(x => x.name === s.ex);
      if (!e) { e = { name: s.ex, pain: pain.has(s.ex), sets: [] }; exercises.push(e); }
      if (e.sets.length < LIMITS.sets) e.sets.push({ kg: s.kg, reps: s.reps, load: s.load, warmup: s.warmup });
    }
    const view = questView(tpl, sets.map(s => ({ ex: s.ex })));
    days.push({ date, start: sets[0].time, end: sets.at(-1).time, clear: view.complete ? view.stage : 'none',
      exercises: exercises.slice(0, LIMITS.exercises) });
  }
  return days.slice(-LIMITS.days);
}

function homeDays(storage, at, from, asOf) {
  const state = read(storage, TRAINING_KEYS.home, {});
  const logs = plain(state) && Array.isArray(state.logs) ? state.logs : [];
  const byDay = new Map();
  for (const l of logs) {
    if (!plain(l)) continue;
    const ex = name(l.ex), when = at(l.t), value = Number(l.n);
    if (!ex || !when || when.date < from || when.date > asOf || !Number.isInteger(value) || value < 1 || value > LIMITS.homeValue) continue;
    const kg = Number(l.kg), x = Number(l.x);
    const weighted = Number.isFinite(kg) && kg > 0 && kg <= 100 && (x === 1 || x === 2);
    if (!byDay.has(when.date)) byDay.set(when.date, []);
    byDay.get(when.date).push({ t: l.t, time: when.time, name: ex, value, unit: l.unit === 'sec' ? 'sec' : 'reps',
      kg: weighted ? roundKg(kg) : 0, count: weighted ? x : 0 });
  }
  return [...byDay].sort(([a], [b]) => a < b ? -1 : 1).slice(-LIMITS.days).map(([date, items]) => ({ date,
    items: items.sort((a, b) => a.t < b.t ? -1 : a.t > b.t ? 1 : 0).slice(0, LIMITS.homeItems)
      .map(({ time, name, value, unit, kg, count }) => ({ time, name, value, unit, kg, count })) }));
}

export function buildTraining(storage, { asOf, timeZone }) {
  const at = clock(timeZone), from = addDays(asOf, -(TRAINING_DAYS - 1));
  return { gym: gymDays(storage, at, from, asOf), home: homeDays(storage, at, from, asOf) };
}
