// Every touch suite that checks itself, one at a time: node test/touch-all.mjs [names…]   e.g. next today river-date
// Build first: node tools/build-touch.mjs. Each suite's output goes to test/results/touch/logs/<name>.log (not committed).
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const F = 'dist/arun-touch.html', O = 'test/results/touch/logs/out';
const ARGS = { drive: [F, O], real: [F, O] };
const ALL = ['check', 'next', 'today', 'river-date', 'gestures', 'dive', 'drive', 'reality', 'real', 'things', 'industrial', 'range', 'horizon', 'light', 'shade', 'android'];
const names = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
mkdirSync(O, { recursive: true });
let bad = 0;
for (const n of names) {
  const t = Date.now(), r = spawnSync(process.execPath, [`test/touch-${n}.mjs`, ...(ARGS[n] || [])], { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 600000 });
  const log = (r.stdout || '') + (r.stderr || ''), fails = log.split('\n').filter(l => /^(FAIL|✗|not ok)/.test(l));
  writeFileSync(`test/results/touch/logs/${n}.log`, log);
  const ok = r.status === 0 && !fails.length; if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${n.padEnd(11)} ${((Date.now() - t) / 1000).toFixed(0)} s  ${(log.match(/^\d+\/\d+(?: checks)?\s*$/gm) || ['']).pop().trim()}`);
  for (const l of fails) console.log('     ' + l.slice(0, 240));
}
process.exit(bad ? 1 : 0);
