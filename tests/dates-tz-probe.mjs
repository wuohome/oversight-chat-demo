// dates.test.mjs 用：在指定 TZ 下印出日期小工具的結果（含美國、英國夏令時間切換日）
import { load } from './load.mjs';
const c = load({ 'oversight.js': ['ts', 'dayDiff', 'addDays'], 'oversight-edit.js': ['localISO'] }, { now: Date.parse('2026-11-30T16:30:00Z') });
process.stdout.write(JSON.stringify([c.localISO(), c.addDays('2026-03-08', 1), c.addDays('2026-11-01', 1), c.addDays('2026-03-29', 1), c.dayDiff('2026-03-01', '2026-04-01')]));
