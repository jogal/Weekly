import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as H from '../js/habit-core.mjs';
import * as T from '../js/todo-core.mjs';
import { jobItemId, jobsModel } from '../js/jobs-model.mjs';

const today = '2026-12-23', mon = H.mondayOf(today), yesterday = H.addDays(today, -1);
const saved = { habits: [{ id: 'h_medicine', link: 'medicine', goal: { type: 'check', target: 1 } }] };
const { habits } = H.ensureHabits(saved, today);
const med = habits[0];
const item = jobItemId('habit', med.id);
const state = { habits, today, todo: T.normalizeTodo({}, today) };
const html = readFileSync(new URL('../tracker.html', import.meta.url), 'utf8');

// Exercise the same classic script that receives server days and clipboard / URL imports.
function importer(records = {}) {
  const script = html.slice(html.indexOf('const MIN_STUDY_MINUTES'), html.indexOf('function applyNeuroPayload'));
  const merge = runInNewContext(script + '\nmergeNeuroDay', {
    records, DAY_KEYS: H.DAY_KEYS, getWeekKey: () => mon, daysSince: () => 0,
  });
  return { records, sync: (min, details) => merge({ d: today, min, ...details }) };
}

test('quiz, reading, and short intervals alone award neither progress nor XP', () => {
  const { sync, records } = importer();
  for (const min of [undefined, 0, 4, 4.99, NaN, Infinity]) {
    assert.equal(sync(min, { q: 12, c: 10, l: 1 }), null);
  }
  assert.deepEqual(records, {});
  assert.equal(H.habitDayGold(med, today, { records }), null);
  assert.deepEqual(jobsModel(state, { records }).records, {});
});

test('daily totals are idempotent, partial minutes count, and ten triggers XP and gold once', () => {
  const { sync, records } = importer();
  const ctx = { records, today };
  for (const min of [5, 6, 9.99, 10, 13]) {
    const details = { q: 4, c: 3, l: 1 };
    assert.equal(sync(min, details).changed, true);
    assert.equal(sync(min, details).changed, false);
    const achieved = min >= 10;
    assert.equal(H.isAchieved(med, today, ctx), achieved);
    assert.equal(H.progressLabel(med, today, ctx), Math.floor(min) + '/10分');
    assert.equal(!!H.habitDayGold(med, today, ctx), achieved);
    const log = jobsModel(state, ctx).records[today][item];
    assert.deepEqual([log.minutes, log.done, log.xp], [Math.floor(min), achieved, achieved ? 48 : 0]);
  }
  assert.match(records[mon].wed.medicine.note, /4問中3問正解/);
  records[mon].wed.medicine.note = '手書き';
  sync(5);
  assert.equal(records[mon].wed.medicine.note, '手書き');
  assert.equal(records[mon].wed.medicine.duration, '13');
});

test('the one-time migration keeps earlier checks, real time and streaks across reloads', () => {
  const records = { [mon]: { mon: { medicine: { done: true } },
    tue: { medicine: { done: true, duration: '3' } }, wed: { medicine: { done: true, duration: '5' } } } };
  const ctx = { records, today };
  assert.equal(saved.habits[0].goal.type, 'check');
  assert.equal(med.studyFrom, today);
  assert.deepEqual(med.goal, { type: 'minutes', target: 10 });
  const reload = H.ensureHabits(JSON.parse(JSON.stringify({ habits })), H.addDays(today, 1));
  assert.deepEqual(reload.habits, habits);
  assert.equal(H.currentStreak(med, today, ctx).n, 2);
  const history = jobsModel(state, ctx).records;
  assert.deepEqual([history[mon][item].minutes, history[yesterday][item].minutes], [0, 3]);
  assert.deepEqual([history[mon][item].xp, history[yesterday][item].xp, history[today][item].xp], [48, 48, 0]);
  importer(records).sync(10);
  assert.equal(H.currentStreak(med, today, ctx).n, 3);
  assert.equal(H.isAchieved(med, H.addDays(today, 1), ctx), false);
});

test('legacy daily minute targets are respected only before migration', () => {
  const old = { ...saved.habits[0], goal: { type: 'minutes', target: 25 } };
  const h = H.ensureHabits({ habits: [old] }, today).habits[0];
  const record = { medicine: { duration: '15', done: true } };
  const ctx = { records: { [mon]: { tue: record, wed: record } } };
  assert.equal(H.isAchieved(h, yesterday, ctx), false);
  assert.equal(H.isAchieved(h, today, ctx), true);
});
