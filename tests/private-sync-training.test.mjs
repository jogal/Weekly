import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPayload, validatePayload } from '../js/private-sync-protocol.mjs';
import { deriveStatistics } from '../js/private-sync-stats.mjs';
import { snapshotBlocks } from '../server/private-sync/notion.mjs';

const OPTIONS = { asOf: '2026-12-02', timeZone: 'Asia/Tokyo' };
// Tokyo is UTC+9: 09:40Z = 18:40 local.
const set = (t, ex, kg, reps, extra = {}) => ({ t, ex, part: 'chest', kg, reps, ...extra });
const fixture = () => ({
  wt_habits_v1: { habits: [{ id: 'h_1', name: '練習', link: null, goal: { type: 'check', target: 1 }, freq: { type: 'daily', days: [], times: 1 }, createdOn: '2026-11-01' }] },
  gym_logs: [
    set('2026-12-01T09:40:00.000Z', 'ベンチプレス', 40, 10, { kind: 'warmup', loadMode: 'external' }),
    set('2026-12-01T09:45:00.000Z', 'ベンチプレス', 60, 8, { kind: 'working', loadMode: 'external' }),
    set('2026-12-01T09:50:00.000Z', 'ベンチプレス', 60, 7),
    set('2026-12-01T10:00:00.000Z', '懸垂', 0, 8, { loadMode: 'bodyweight', sessionId: 'S1', slot: 'MAIN2' }),
    set('2026-12-01T10:10:00.000Z', 'ラットプルダウン', 45, 10),
    set('2026-12-01T10:20:00.000Z', 'ショルダープレス', 20, 8, { note: 'NOTE_SECRET' }),
    set('2026-11-01T09:45:00.000Z', 'ベンチプレス', 57.5, 8),
    set('2026-05-01T09:45:00.000Z', 'ベンチプレス', 30, 8),          // older than 180 days
    set('2026-12-03T09:45:00.000Z', 'ベンチプレス', 70, 8),          // after asOf
    { t: 'broken', ex: 'X', kg: 1, reps: 1 }, { ex: '', kg: 'a' }, null,
  ],
  gym_daily_v2: { '2026-12-01': { pain: { ベンチプレス: true }, weightKg: 54, proteinG: 'PROTEIN_SECRET' } },
  gym_sessions_v2: [{ id: 'S1', date: '2026-12-01', templateId: 'MAIN', pain: { MAIN2: true }, status: 'completed' }],
  gym_home_v1: { v: 1, custom: [], logs: [
    { t: '2026-11-30T12:10:00.000Z', ex: '腕立て伏せ', n: 20, unit: 'reps' },
    { t: '2026-11-30T12:12:00.000Z', ex: '腕立て伏せ', n: 18, unit: 'reps' },
    { t: '2026-11-30T12:15:00.000Z', ex: 'ダンベルカール', n: 12, unit: 'reps', kg: 5, x: 2 },
    { t: '2026-11-30T12:20:00.000Z', ex: 'プランク', n: 60, unit: 'sec' },
  ] },
  gym_profile_v2: { aiToken: 'TOKEN_SECRET', currentWeightKg: 54 }, gym_ai_cache_v1: { text: 'AI_SECRET' },
});
const storage = (data = fixture(), reads = []) => ({ getItem(key) { reads.push(key); return Object.hasOwn(data, key) ? JSON.stringify(data[key]) : null; } });

test('gym sets are sent per day in entry order with load, warmup, pain and clear stage', () => {
  const reads = [], out = buildPayload(storage(fixture(), reads), OPTIONS);
  assert.equal(out.schemaVersion, 3);
  assert.deepEqual(out.training.gym.map(d => d.date), ['2026-11-01', '2026-12-01']);
  const day = out.training.gym[1];
  assert.equal(day.start, '18:40'); assert.equal(day.end, '19:20');
  assert.equal(day.clear, 'bonus'); // 4 Main Quest candidates of 3 needed, FULL at 5
  assert.deepEqual(day.exercises.map(e => [e.name, e.pain]), [['ベンチプレス', true], ['懸垂', true], ['ラットプルダウン', false], ['ショルダープレス', false]]);
  assert.deepEqual(day.exercises[0].sets, [
    { kg: 40, reps: 10, load: 'external', warmup: true }, { kg: 60, reps: 8, load: 'external', warmup: false }, { kg: 60, reps: 7, load: 'external', warmup: false }]);
  assert.deepEqual(day.exercises[1].sets, [{ kg: 0, reps: 8, load: 'bodyweight', warmup: false }]);
  assert.doesNotMatch(JSON.stringify(out), /SECRET|weightKg|protein|aiToken/);
  assert.ok(!reads.some(k => /gym_profile|gym_ai/.test(k)));
  assert.deepEqual(validatePayload(out), out);
});

test('宅トレ items keep time, value, unit and dumbbell weight', () => {
  const out = buildPayload(storage(), OPTIONS);
  assert.deepEqual(out.training.home, [{ date: '2026-11-30', items: [
    { time: '21:10', name: '腕立て伏せ', value: 20, unit: 'reps', kg: 0, count: 0 },
    { time: '21:12', name: '腕立て伏せ', value: 18, unit: 'reps', kg: 0, count: 0 },
    { time: '21:15', name: 'ダンベルカール', value: 12, unit: 'reps', kg: 5, count: 2 },
    { time: '21:20', name: 'プランク', value: 60, unit: 'sec', kg: 0, count: 0 }] }]);
});

test('broken or missing gym stores never block the rest of the sync', () => {
  const data = fixture();
  data.gym_logs = 'not-an-array'; data.gym_home_v1 = [1, 2]; data.gym_daily_v2 = 'x'; data.gym_sessions_v2 = {};
  assert.deepEqual(buildPayload(storage(data), OPTIONS).training, { gym: [], home: [] });
  const f = fixture(), raw = { getItem: k => k === 'gym_logs' ? '{' : Object.hasOwn(f, k) ? JSON.stringify(f[k]) : null };
  assert.equal(buildPayload(raw, OPTIONS).training.gym.length, 0);
});

test('training alone is enough data to sync', () => {
  const data = fixture(); data.wt_habits_v1 = { habits: [] };
  assert.equal(buildPayload(storage(data), OPTIONS).training.gym.length, 2);
});

test('strict validation rejects unknown or inconsistent training fields; schema 2 stays valid', () => {
  const base = () => buildPayload(storage(), OPTIONS);
  const bad = [
    p => p.training.extra = 1, p => p.training.gym[1].note = 'x', p => p.training.gym[1].exercises[0].sets[0].rpe = 9,
    p => p.training.gym[1].clear = 'mega', p => p.training.gym[1].exercises[0].sets[0].kg = '60',
    p => p.training.gym[1].exercises[1].sets[0].kg = 5, p => p.training.gym[1].start = '25:00',
    p => p.training.gym[1].start = '23:00', p => p.training.gym.reverse(), p => p.training.gym[1].date = '2026-12-05',
    p => p.training.gym[1].exercises[0].sets = [], p => p.training.home[0].items[0].count = 1,
    p => p.training.home[0].items.reverse(), p => p.training.gym[1].exercises[0].sets[0].kg = 60.123,
  ];
  for (const change of bad) { const p = base(); change(p); assert.throws(() => validatePayload(p), /INVALID_PAYLOAD/); }
  const v2 = base(); delete v2.training; v2.schemaVersion = 2; v2.statistics = deriveStatistics(v2);
  assert.equal(validatePayload(v2).schemaVersion, 2);
  const missing = base(); delete missing.training;
  assert.throws(() => validatePayload(missing), /INVALID_PAYLOAD/);
});

test('Notion snapshot shows gym days, per-exercise summary and 宅トレ in readable text', () => {
  const payload = validatePayload(buildPayload(storage(), OPTIONS));
  const blocks = snapshotBlocks({ schemaVersion: 1, deviceId: 'd', revision: 1, operationId: 'o', syncedAt: '2026-12-02T05:00:00.000Z', payload });
  const all = blocks.map(b => b[b.type].rich_text.map(t => t.text.content).join('')).join('\n');
  assert.match(all, /筋トレ（ジム Main Quest）/);
  assert.match(all, /2026-12-01（火） 18:40〜19:20 BONUS CLEAR（4種目）/);
  assert.match(all, /1\. ベンチプレス［痛みあり］ 準備40kg×10, 60kg×8, 60kg×7/);
  assert.match(all, /2\. 懸垂［痛みあり］ 自重×8/);
  assert.match(all, /ベンチプレス: 実施2日 \/ 前回 2026-12-01 60kg×8, 60kg×7 \/ 最高 60kg×8（2026-12-01） \/ 30日以上前の直近 2026-11-01 57\.5kg×8/);
  assert.match(all, /2026-11-30（月） 21:10〜21:20\n腕立て伏せ 20回, 18回 \/ ダンベルカール 5kg×2本 12回 \/ プランク 60秒/);
});
