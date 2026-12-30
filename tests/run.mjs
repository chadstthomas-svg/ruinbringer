// One command for the whole suite, with a real exit code.
//   node tests/run.mjs [repo] [--only <substring>] [--list] [--bail] [--timeout <ms>] [--out <file>]
// Every test takes the checkout as its first argument and runs serially: the
// browser tests each start their own Edge and contend for the GPU, so running
// them together produces timing failures that are not real. Two files under
// tests/ are not tests and are skipped: browser/session.mjs is the helper every
// browser test imports, and combat/duel-report.mjs is a report generator that
// wants duel logs on its command line. Anything skipped is reported as skipped
// and never counted as a pass.
//
// A test may also skip itself at runtime by exiting 3, which means "a
// precondition this test needs is missing, so nothing was verified". That is
// reported as SKIP with the reason it printed, and counts as neither a pass nor
// a failure -- a gate that passes without executing would be worse than one that
// fails, so this must not be reported as a pass. combat/terrain-rays.mjs does
// this when the Git commit it compares against is absent from a shallow clone.
import {readdirSync, statSync, writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const SKIP = new Map([['browser/session.mjs', 'helper, imported by every browser test'], ['combat/duel-report.mjs', 'report generator, needs duel logs as arguments']]);

const here = path.dirname(fileURLToPath(import.meta.url)), argv = process.argv.slice(2);
const flag = n => { const i = argv.indexOf(n); if (i < 0) return null; const v = argv[i + 1]; argv.splice(i, v && !v.startsWith('--') ? 2 : 1); return v ?? true; };
const only = flag('--only'), list = flag('--list'), bail = flag('--bail'), out = flag('--out'), timeout = Number(flag('--timeout')) || 420000;
const root = path.resolve(argv[0] && !argv[0].startsWith('--') ? argv[0] : path.join(here, '..'));

const walk = (d, base = '') => readdirSync(d).sort().flatMap(n => { const p = path.join(d, n), rel = base ? base + '/' + n : n; return statSync(p).isDirectory() ? walk(p, rel) : (n.endsWith('.mjs') ? [rel] : []); });
const found = walk(here).filter(r => r !== 'run.mjs');
const chosen = only ? found.filter(r => r.includes(only)) : found;

if (list) { for (const r of chosen) console.log((SKIP.has(r) ? 'skip ' : 'test ') + r + (SKIP.has(r) ? '  — ' + SKIP.get(r) : '')); process.exit(0); }

const rows = [], skipped = chosen.filter(r => SKIP.has(r)), run = chosen.filter(r => !SKIP.has(r));
for (const r of skipped) { rows.push({name: r, state: 'skip', ms: 0, why: SKIP.get(r)}); console.log('SKIP  ' + r.padEnd(52) + '       — ' + SKIP.get(r)); }
if (!run.length) { console.error('nothing matched' + (only ? ' --only ' + only : '')); process.exit(2); }

let pass = 0, fail = 0; const failed = [], selfSkipped = [], t0 = Date.now();
for (const r of run) {
  const at = Date.now(), p = spawnSync(process.execPath, [path.join(here, r), root], {encoding: 'utf8', timeout});
  const ms = Date.now() - at, ok = p.status === 0 && !p.error, skippedHere = p.status === 3 && !p.error;
  const text = String((p.stderr || '') + (p.stdout || '')).trim();
  if (skippedHere) {
    selfSkipped.push(r);
    const why = (text.split('\n').find(l => /^SKIP /.test(l)) || text.split('\n')[0] || 'precondition missing').replace(/^SKIP \S+:\s*/, '');
    rows.push({name: r, state: 'skip', ms, code: 3, why});
    console.log('SKIP  ' + r.padEnd(52) + String(Math.round(ms / 1000)).padStart(4) + 's  — ' + why);
    continue;
  }
  if (ok) pass++; else { fail++; failed.push(r); }
  rows.push({name: r, state: ok ? 'pass' : 'fail', ms, code: p.status, error: p.error ? String(p.error.message) : undefined, tail: ok ? undefined : text.split('\n').slice(-6).join('\n')});
  console.log((ok ? 'PASS  ' : 'FAIL  ') + r.padEnd(52) + String(Math.round(ms / 1000)).padStart(4) + 's');
  if (!ok) { console.log('      ' + String(p.error ? p.error.message : text).trim().split('\n').slice(-3).join('\n      ')); if (bail) break; }
}
const secs = Math.round((Date.now() - t0) / 1000), totalSkip = skipped.length + selfSkipped.length;
const line = `\n${pass} of ${run.length - selfSkipped.length} passed` + (fail ? `, ${fail} FAILED: ${failed.join(' ')}` : '') + `, ${totalSkip} skipped` + (selfSkipped.length ? ` (${selfSkipped.join(' ')} — precondition missing, nothing verified)` : '') + `, ${secs}s`;
console.log(line);
if (out) { writeFileSync(path.resolve(out), rows.map(x => `${x.state.toUpperCase().padEnd(5)} ${x.name.padEnd(52)} ${String(Math.round(x.ms / 1000)).padStart(4)}s`).join('\n') + '\n' + line.trim() + '\n'); console.log('written to ' + out); }
process.exit(fail ? 1 : 0);
