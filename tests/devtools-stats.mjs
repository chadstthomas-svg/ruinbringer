// Item 34, and part of item 36. The measurement API in js/devtools.js was entirely
// untested, and its three frame-time reporters disagreed about which percentiles
// they returned: med and perf reported p90 but not p95, soak reported p95 but not
// p90, and none reported the full set. This gate pins the shape of each result and
// checks the percentile arithmetic itself.
//
// devtools.js is never imported by the game (index.html imports only main.js), so
// this is a source-level gate: it reads the shipped expressions and evaluates the
// arithmetic, rather than driving a browser. It proves the statistics are declared
// and computed correctly, not that the scene the numbers describe is fast.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root = process.argv[2] || '.';
const src = readFileSync(resolve(root, 'js/devtools.js'), 'utf8');
const lines = src.split('\n');

// Locate a top-level `window.NAME = ` declaration and return its full text, found by
// counting braces so a nested block cannot end the slice early. Same principle as
// tests/lib/extract.mjs, applied to a window assignment rather than a class method.
const declaration = name => {
  const at = lines.findIndex(l => l.startsWith('window.' + name + ' ='));
  assert.ok(at >= 0, 'no window.' + name + ' declaration in js/devtools.js');
  let depth = 0, started = false;
  for (let i = at; i < lines.length; i++) {
    for (const ch of lines[i]) {
      if (ch === '{') { depth++; started = true; }
      else if (ch === '}') depth--;
    }
    if (started && depth <= 0) return { line: at + 1, text: lines.slice(at, i + 1).join('\n') };
  }
  throw Error('unbalanced braces in window.' + name);
};

// The three reporters each build a result object. Find the one that carries the
// frame statistics, so an unrelated return in the same function is not mistaken for it.
const stats = (name, marker) => {
  const d = declaration(name);
  const re = new RegExp('return \\{[^{}]*' + marker + '[^{}]*\\}', 'g');
  const hits = d.text.match(re);
  assert.ok(hits, 'window.' + name + ' no longer returns an object containing ' + marker);
  assert.equal(hits.length, 1, 'expected exactly one statistics return in window.' + name + ', found ' + hits.length);
  return { line: d.line, text: hits[0] };
};

// 1 — every reporter declares the full set of statistics.
const REQUIRED = [['p90', /\bp90:/], ['p95', /\bp95:/], ['max', /\bmax:/]];
const cases = [
  { fn: 'med', marker: 'median', med: /\bmedian:/ },
  { fn: 'perf', marker: 'over50', med: /\bmed:/ },
  { fn: 'soak', marker: 'p95', med: /\bmed:/ },
];
const shape = {};
for (const c of cases) {
  const s = stats(c.fn, c.marker);
  assert.ok(c.med.test(s.text), 'window.' + c.fn + ' lost its median statistic');
  for (const [label, re] of REQUIRED) {
    assert.ok(re.test(s.text), 'window.' + c.fn + ' does not report ' + label + ', so its result cannot be compared with the others');
  }
  shape[c.fn] = { line: s.line, text: s.text };
}

// perf builds its statistics in an inner `sample` helper, so check that one too --
// it is what produces calm, blast and after.
const perfDecl = declaration('perf');
assert.ok(/const sample = async n =>/.test(perfDecl.text), 'window.perf lost its sample helper');
const sampleRet = perfDecl.text.match(/return \{ n: s\.length[^{}]*\}/);
assert.ok(sampleRet, 'window.perf sample no longer returns statistics');
for (const [label, re] of REQUIRED) assert.ok(re.test(sampleRet[0]), 'perf sample does not report ' + label);
assert.ok(/\bmed:/.test(sampleRet[0]), 'perf sample lost its median');

// 2 — the percentile arithmetic. Pull the actual expressions out of the shipped
// source rather than retyping them, so this test follows the code. Each expression
// names its own array (t in med, s in perf, T in soak), so that name is bound to
// the sample being tested -- the shipped text is evaluated, not a paraphrase of it.
const exprs = [...src.matchAll(/\+\s*([A-Za-z_$][\w$]*)\[([^[\]]*)\](\.toFixed\(1\)| \| 0)?/g)]
  .filter(m => /\.9\b|\.95\b|>> 1/.test(m[2]));
assert.ok(exprs.length >= 6, 'expected the percentile expressions in devtools.js to still be present, found ' + exprs.length);

// Evaluate one shipped expression against a known sorted array, binding the array
// name the source uses and the requested count n.
const run = (expr, arr, n) => {
  const [, name, idx, , tail] = expr;
  const scope = { [name]: arr, n };
  const value = Function('scope', 'with (scope) { return ' + name + '[' + idx + ']; }')(scope);
  return tail === ' | 0' ? value | 0 : +value.toFixed(1);
};
const full = Array.from({ length: 60 }, (_, i) => (i + 1) * 0.5); // 0.5 .. 30, sorted

let checked = 0;
for (const m of exprs) {
  const [, name, idx, , tail] = m;
  const v = run(m, full, 60);
  assert.ok(Number.isFinite(v), 'percentile expression ' + name + '[' + idx + '] produced ' + v + ' on a full sample');
  // Hand-compute which sample the index should land on.
  const want = idx.includes('>> 1') ? full[30]
    : idx.includes('.95') ? full[(60 * .95) | 0]
    : idx.includes('.9') ? full[(60 * .9) | 0]
    : undefined;
  if (want !== undefined) {
    assert.equal(v, tail === ' | 0' ? want | 0 : +want.toFixed(1), name + '[' + idx + '] picked the wrong sample of 60');
    checked++;
  }
}
assert.ok(checked >= 6, 'expected at least six percentile expressions to be checked against a known array, checked ' + checked);

// 3 — the reason the indices now use the collected length rather than the requested
// count. Prove the difference instead of describing it: with fewer samples collected
// than asked for, indexing by n throws on undefined.toFixed(), indexing by the
// collected length does not.
const short = Array.from({ length: 7 }, (_, i) => i + 1); // 7 collected, 60 requested
let threwOnN = false;
try { Function('scope', 'with (scope) { return +scope.t[scope.n * .95 | 0].toFixed(1); }')({ t: short, n: 60 }); } catch { threwOnN = true; }
assert.ok(threwOnN, 'indexing by the requested count was expected to throw when fewer frames were collected');
const safe = +short[(short.length * .95) | 0].toFixed(1);
assert.ok(Number.isFinite(safe), 'indexing by the collected length must not throw');
assert.equal(safe, +short[(7 * .95) | 0].toFixed(1), 'indexing by the collected length must still pick the right sample');

// 4 — and confirm the shipped source really does use the collected length, so a
// revert of that change fails here rather than passing silently. Checked across the
// whole file, because item 34 named three reporters and there are actually six
// sampling helpers: med, perf's sample, soak, cost's T, beamCost's med and split's med.
assert.ok(!/[A-Za-z_$][\w$]*\[n >> 1\]/.test(src), 'a frame-time helper indexes its median by the requested count again');
assert.ok(!/[A-Za-z_$][\w$]*\[n \* \.9 \| 0\]/.test(src), 'a frame-time helper indexes p90 by the requested count again');
assert.ok(!/[A-Za-z_$][\w$]*\[n \* \.95 \| 0\]/.test(src), 'a frame-time helper indexes p95 by the requested count again');

// 5 — beamCost reports [median, p90, p95] as a three-element array, stored whole in
// its result. Nothing destructures it by position, so the third element is safe.
const beam = declaration('beamCost');
assert.ok(/\+t\[t\.length \* \.95 \| 0\]\.toFixed\(1\)\]/.test(beam.text), 'window.beamCost lost its p95 element');

// 6 — two helpers still return a bare median with no p90 or p95, and that is
// deliberate: their callers store the result as a number (out.all, out.game,
// out.noTrace, out.all2, out.full, out.noShadow, out.noPre, out.noProps, out.noBuild,
// out.noGround), so widening the return to an object would change what the console
// prints. This asserts the documented state, so if someone does add the statistics
// here the gate says so and the note can be updated instead of rotting.
const cost = declaration('cost'), split = declaration('split');
assert.ok(/return \+t\.sort\(\(a, b\) => a - b\)\[t\.length >> 1\]\.toFixed\(1\)/.test(cost.text), 'window.cost T no longer returns a bare median -- if statistics were added, update this note');
assert.ok(/return \+t\[t\.length >> 1\]\.toFixed\(1\)/.test(split.text), 'window.split med no longer returns a bare median -- if statistics were added, update this note');
assert.ok(/out\.all = med\(\)/.test(split.text), 'window.split no longer stores the median as a number');
assert.ok(/out\.noProps = hide\(/.test(cost.text), 'window.cost no longer stores hide() results as numbers');

console.log(JSON.stringify({
  reporters: Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, ':' + v.line])),
  percentiles: exprs.length,
  safeOnShortSample: safe,
}));
console.log('PASS every frame-time reporter declares med/p90/p95/max, and the percentile arithmetic picks the right sample without throwing on a short run');
