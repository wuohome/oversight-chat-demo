// 登記收款送出前的防重複檢查（dupPay）：同金額、匯款日相差 3 天內的已收款要先跳確認，不然已收會多算一次
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { dupPay } = load({ 'oversight-pay.js': ['dupPay'] });
const C = (...ledger) => ({ ledger });
const paid = (date, amount, extra = {}) => ({ paid: true, date, amount, ...extra });

test('同金額、同一天：抓到', () => {
  const row = paid('2026-11-20', 120000);
  assert.equal(dupPay(C(row), 120000, '2026-11-20'), row);
});

test('相差剛好 3 天算重複，4 天不算（前後都一樣）', () => {
  assert.ok(dupPay(C(paid('2026-11-20', 5000)), 5000, '2026-11-23'));
  assert.ok(dupPay(C(paid('2026-11-20', 5000)), 5000, '2026-11-17'));
  assert.equal(dupPay(C(paid('2026-11-20', 5000)), 5000, '2026-11-24'), null);
  assert.equal(dupPay(C(paid('2026-11-20', 5000)), 5000, '2026-11-16'), null);
});

test('跨月、跨年、閏年也照實際天數算', () => {
  assert.ok(dupPay(C(paid('2026-11-29', 8000)), 8000, '2026-12-02'));
  assert.ok(dupPay(C(paid('2026-12-30', 8000)), 8000, '2027-01-02'));
  assert.equal(dupPay(C(paid('2026-12-29', 8000)), 8000, '2027-01-02'), null);
  assert.ok(dupPay(C(paid('2028-02-28', 8000)), 8000, '2028-03-01'));
});

test('金額不同、預定未收、沒有日期的列都不算重複', () => {
  assert.equal(dupPay(C(paid('2026-11-20', 5001)), 5000, '2026-11-20'), null);
  assert.equal(dupPay(C({ paid: false, date: '2026-11-20', amount: 5000 }), 5000, '2026-11-20'), null);
  assert.equal(dupPay(C(paid('', 5000)), 5000, '2026-11-20'), null);
  assert.equal(dupPay(C(paid(null, 5000)), 5000, '2026-11-20'), null);
});

test('Ragic 給的金額是字串也能比對', () => {
  assert.ok(dupPay(C(paid('2026-11-20', '5000')), 5000, '2026-11-21'));
});

test('沒有 ledger：不擋', () => {
  assert.equal(dupPay({}, 5000, '2026-11-20'), null);
  assert.equal(dupPay(C(), 5000, '2026-11-20'), null);
});

test('網站待同步的登記（pending）也算進去', () => {
  assert.ok(dupPay(C(paid('2026-11-20', 7000, { pending: true, source: 'site' })), 7000, '2026-11-20'));
});
