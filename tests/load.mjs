// 測試用：從前端原始檔抽出指定的頂層函式／常數，放進隔離的 vm 環境執行（不載入整頁、不連網）
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const ROOT = new URL('../', import.meta.url);

function extract(src, name) {
  const m = new RegExp(`^(const ${name} = |function ${name}\\()`, 'm').exec(src);
  if (!m) throw new Error(`找不到 ${name}`);
  if (m[1].startsWith('const')) return src.slice(m.index, src.indexOf('\n', m.index));   // 只支援單行常數
  // function：從第一個 { 開始括號配對（原始檔裡模板字串的 ${} 也是成對的）
  let i = src.indexOf('{', m.index), depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) break;
  }
  return src.slice(m.index, i + 1);
}

// spec: { 'oversight.js': ['money', ...], ... }；globals：要先放進環境的變數；now：固定的 Date.now()
export function load(spec, { globals = {}, now } = {}) {
  const ctx = vm.createContext({ ...globals });
  if (now != null) vm.runInContext(`Date.now = () => ${Number(now)};`, ctx);
  const names = [];
  let code = '';
  for (const [file, list] of Object.entries(spec)) {
    const src = readFileSync(new URL(file, ROOT), 'utf8');
    for (const n of list) { code += extract(src, n) + '\n'; names.push(n); }
  }
  code += names.map((n) => `globalThis.${n} = ${n};`).join('\n');
  vm.runInContext(code, ctx, { filename: 'extracted.js' });
  return ctx;
}
