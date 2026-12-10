// 示範頁的假後端（shim.js）：待辦按鈕「做完了／不用做／這週先不管／還沒做完／復原／備註」只改記憶體裡的資料
// 每個測試都重新載入 data.js＋shim.js，彼此不互相影響；不連網
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ROOT = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, ROOT), 'utf8');

function boot() {
  const window = {};
  const ctx = vm.createContext({ window, Response, localStorage: { setItem() {} } });
  vm.runInContext(read('data.js'), ctx);
  vm.runInContext(read('shim.js'), ctx);
  const DATA = window.DEMO_DATA;
  const task = (key) => DATA.dash.tasks.find((t) => t.key === key);
  const post = async (body) => {
    const r = await window.fetch('/oversightEdit', { method: 'POST', body: JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  return { window, DATA, task, post };
}

const OPEN = 'chat:201:a1b2c3d4e5f6';     // 群組交代、還沒做
const AI_DONE = 'chat:201:d4e5f6a1b2c3';  // 群組裡已說做好了（AI 自動結案）

test('gen/shim.js 與根目錄 shim.js 一致（build.sh 會複製，不能各改各的）', () => {
  assert.equal(read('shim.js'), read('gen/shim.js'));
});

test('做完了：狀態變 done，記今天與看的人', async () => {
  const { DATA, task, post } = boot();
  assert.equal((await post({ op: 'task', key: OPEN, act: 'done' })).status, 200);
  const t = task(OPEN);
  assert.equal(t.state, 'done');
  assert.equal(t.skip, false);
  assert.equal(t.doneAt, DATA.dash.today);
  assert.equal(t.doneBy, DATA.viewer.name);
});

test('不用做 → 復原：回到待辦、不留「不用做」標記', async () => {
  const { task, post } = boot();
  await post({ op: 'task', key: OPEN, act: 'skip' });
  assert.equal(task(OPEN).skip, true);
  await post({ op: 'task', key: OPEN, act: 'undo' });
  assert.equal(task(OPEN).state, 'active');
  assert.equal(task(OPEN).skip, false);
});

test('這週先不管：回傳 7 天後的日期', async () => {
  const { DATA, task, post } = boot();
  const r = await post({ op: 'task', key: OPEN, act: 'snooze' });
  const until = new Date(Date.parse(DATA.dash.today + 'T00:00:00Z') + 7 * 864e5).toISOString().slice(0, 10);
  assert.deepEqual(r.body, { until });
  assert.equal(task(OPEN).state, 'snooze');
  assert.equal(task(OPEN).until, until);
});

test('這週先不管：不留下先前的「不用做／AI 結案」標記', async () => {
  const { task, post } = boot();
  await post({ op: 'task', key: OPEN, act: 'skip' });
  await post({ op: 'task', key: OPEN, act: 'snooze' });
  assert.equal(task(OPEN).skip, false);
  await post({ op: 'task', key: AI_DONE, act: 'snooze' });
  assert.equal(task(AI_DONE).aiClosed, false);
});

test('群組已說做好的：還沒做完 → 復原，會回到 AI 結案狀態', async () => {
  const { task, post } = boot();
  const t = task(AI_DONE);
  assert.equal(t.state, 'done');
  assert.equal(t.aiClosed, true);
  await post({ op: 'task', key: AI_DONE, act: 'reopen' });
  assert.equal(t.state, 'active');
  assert.equal(t.aiClosed, false);
  await post({ op: 'task', key: AI_DONE, act: 'undo' });
  assert.equal(t.state, 'done');
  assert.equal(t.aiClosed, true);
  assert.equal(t.doneAt, t.chat.doneAt);
  assert.match(t.doneBy, /^群組裡.+說做好了$/);
});

test('整案「這週先不管」（task_batch）與復原：不會跳錯誤，每件都套用', async () => {
  const { task, post } = boot();
  const keys = ['chat:201:a1b2c3d4e5f6', 'chat:201:b2c3d4e5f6a1'];
  const items = keys.map((key) => ({ key, sig: '', title: key }));
  const r = await post({ op: 'task_batch', act: 'snooze', items });
  assert.equal(r.status, 200);
  assert.equal(r.body.count, 2);
  assert.match(r.body.until, /^\d{4}-\d{2}-\d{2}$/);
  for (const k of keys) assert.equal(task(k).state, 'snooze');
  assert.equal((await post({ op: 'task_batch', act: 'undo', items })).status, 200);
  for (const k of keys) assert.equal(task(k).state, 'active');
  assert.equal((await post({ op: 'task_batch', act: 'skip', items })).status, 400);   // 正式後端也不收
  assert.equal((await post({ op: 'task_batch', act: 'snooze', items: [] })).status, 400);
});

test('備註：寫入與清空', async () => {
  const { DATA, task, post } = boot();
  await post({ op: 'task', key: OPEN, act: 'note', note: '週二再問' });
  assert.equal(task(OPEN).note, '週二再問');
  assert.equal(task(OPEN).noteAt, DATA.dash.today);
  await post({ op: 'task', key: OPEN, act: 'note', note: '' });
  assert.equal(task(OPEN).note, null);
  assert.equal(task(OPEN).noteAt, null);
});

test('找不到的待辦、其他編輯、其他路徑、壞掉的 body 都不會丟例外', async () => {
  const { window, post } = boot();
  assert.deepEqual((await post({ op: 'task', key: 'nope', act: 'done' })).body, {});
  assert.equal((await post({ op: 'pay' })).status, 400);
  assert.equal((await window.fetch('/oversightPhoto?id=1')).status, 400);
  const bad = await window.fetch('/oversightEdit', { method: 'POST', body: '{壞掉' });
  assert.equal(bad.status, 400);
});

test('/oversightData 每次給一份新拷貝，前端改了不會污染原始假資料', async () => {
  const { window, DATA } = boot();
  const a = await (await window.fetch('/oversightData')).json();
  a.dash.tasks.length = 0;
  assert.ok(DATA.dash.tasks.length > 0);
});
