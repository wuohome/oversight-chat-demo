// 登記收款：金額解析（payNum）與「這筆錢會補到哪幾期」預覽（allocPreview）
// 預覽要跟伺服器 lib/oversight-pay.js 的沖帳順序一致，算錯會讓人以為某期已收齊
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { payNum, allocPreview } = load({ 'oversight.js': ['esc', 'money'], 'oversight-pay.js': ['payNum', 'allocPreview'] });
// 把預覽 HTML 拆成「期別｜補多少」的文字，方便比對
const lines = (html) => [...html.matchAll(/<p><span>(.*?)<\/span><b>(.*?)<\/b><\/p>/g)].map((m) => `${m[1]}｜${m[2]}`);
const over = (html) => (/<p class="over"><span>多出來的<\/span><b>(.*?)<\/b>/.exec(html) || [])[1] || null;

const CASE = {
  recon: { hasContract: true },
  pays: [
    { kind: 'step', idx: 1, name: '簽約款', amt: 300000, short: 0 },
    { kind: 'step', idx: 2, name: '木作進場', amt: 400000, short: 100000 },
    { kind: 'step', idx: 3, name: '油漆進場', amt: 200000, short: 200000 },
    { kind: 'extra', name: '追加：主臥推門', amt: 50000, short: 50000 },
  ],
};

test('payNum：千分位、NT$、空白都去掉，只留數字', () => {
  assert.equal(payNum('NT$1,234,567'), 1234567);
  assert.equal(payNum(' 120 000 '), 120000);
  assert.equal(payNum(''), 0);
  assert.equal(payNum(null), 0);
  assert.equal(payNum(undefined), 0);
});

test('payNum：負號與小數點也被拿掉（記錄現況：輸入 -500 會變 500、12.5 會變 125）', () => {
  assert.equal(payNum('-500'), 500);
  assert.equal(payNum('12.5'), 125);
});

test('合約款：跳過已收齊的期，從第 2 期開始依序補', () => {
  const h = allocPreview(CASE, 150000, 'step');
  assert.deepEqual(lines(h), ['第 2 期 木作進場｜NT$100,000，收齊', '第 3 期 油漆進場｜NT$50,000，還差 NT$150,000']);
  assert.equal(over(h), null);
});

test('合約款補滿各期後，才補追加款，再多的列成「多出來的」', () => {
  const h = allocPreview(CASE, 400000, 'step');
  assert.deepEqual(lines(h), ['第 2 期 木作進場｜NT$100,000，收齊', '第 3 期 油漆進場｜NT$200,000，收齊', '追加 主臥推門｜NT$50,000，收齊']);
  assert.equal(over(h), 'NT$50,000');
});

test('選追加款：先補追加款，剩的再往合約各期補', () => {
  const h = allocPreview(CASE, 80000, 'extra');
  assert.deepEqual(lines(h), ['追加 主臥推門｜NT$50,000，收齊', '第 2 期 木作進場｜NT$30,000，還差 NT$70,000']);
});

test('金額剛好等於差額：標收齊、沒有多出來', () => {
  const h = allocPreview(CASE, 100000, 'step');
  assert.deepEqual(lines(h), ['第 2 期 木作進場｜NT$100,000，收齊']);
  assert.equal(over(h), null);
});

test('每一期都收齊時，整筆列為多出來的', () => {
  const paid = { recon: { hasContract: true }, pays: CASE.pays.map((p) => ({ ...p, short: 0 })) };
  const h = allocPreview(paid, 12345, 'step');
  assert.match(h, /每一期都已經收齊/);
  assert.equal(over(h), 'NT$12,345');
});

test('沒有金額或沒有合約：不分配', () => {
  assert.match(allocPreview(CASE, 0, 'step'), /填了金額/);
  assert.match(allocPreview({ recon: {}, pays: CASE.pays }, 1000, 'step'), /沒有可對照的合約/);
  assert.match(allocPreview({ pays: CASE.pays }, 1000, 'step'), /沒有可對照的合約/);
});

test('期別名稱裡的 HTML 會被跳脫', () => {
  const c = { recon: { hasContract: true }, pays: [{ kind: 'step', idx: 1, name: '<img onerror=x>', amt: 10, short: 10 }] };
  const h = allocPreview(c, 10, 'step');
  assert.ok(!h.includes('<img'));
  assert.ok(h.includes('&lt;img onerror=x&gt;'));
});
