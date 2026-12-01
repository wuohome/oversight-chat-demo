// 日期小工具：台北今天（localISO）、加減天數（addDays）、相差天數（dayDiff）
// 收款、結案、追加單的日期預設值與「明天以後不能選」都靠這幾個，錯一天就會記到錯的日子
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { load } from './load.mjs';

const helpers = { 'oversight.js': ['ts', 'dayDiff', 'addDays'] };
const at = (iso) => load({ 'oversight-edit.js': ['localISO'] }, { now: Date.parse(iso) });

test('localISO：台北時間，跨過午夜就換日', () => {
  assert.equal(at('2026-11-30T15:59:59Z').localISO(), '2026-11-30');   // 台北 23:59:59
  assert.equal(at('2026-11-30T16:00:00Z').localISO(), '2026-12-01');   // 台北 00:00
  assert.equal(at('2026-12-31T16:00:00Z').localISO(), '2027-01-01');   // 跨年
});

test('addDays：跨月、跨年、閏年、負數', () => {
  const { addDays } = load(helpers);
  assert.equal(addDays('2026-11-30', 1), '2026-12-01');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addDays('2026-11-24', -6), '2026-11-18');
  assert.equal(addDays('2026-11-24', 0), '2026-11-24');
});

test('dayDiff：b − a 天數，方向正確、跨年正確', () => {
  const { dayDiff } = load(helpers);
  assert.equal(dayDiff('2026-11-18', '2026-11-24'), 6);
  assert.equal(dayDiff('2026-11-24', '2026-11-18'), -6);
  assert.equal(dayDiff('2026-12-25', '2027-01-05'), 11);
  assert.equal(dayDiff('2028-01-01', '2029-01-01'), 366);
  assert.equal(dayDiff('2026-11-24', '2026-11-24'), 0);
});

test('addDays 與 dayDiff 互為反運算', () => {
  const { addDays, dayDiff } = load(helpers);
  for (const n of [-400, -31, -1, 0, 1, 29, 365, 800]) assert.equal(dayDiff('2026-02-27', addDays('2026-02-27', n)), n);
});

test('瀏覽器在不同時區（含夏令時間）結果都一樣', () => {
  const probe = fileURLToPath(new URL('./dates-tz-probe.mjs', import.meta.url));
  const outs = ['UTC', 'Asia/Taipei', 'America/Los_Angeles', 'Europe/London', 'Pacific/Kiritimati']
    .map((TZ) => execFileSync(process.execPath, [probe], { env: { ...process.env, TZ } }).toString());
  for (const o of outs) assert.equal(o, outs[0]);
});
