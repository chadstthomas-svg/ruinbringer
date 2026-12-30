// Item 45. js/devtools.js is never shipped, but it writes console instruments onto window,
// and an instrument assigned twice there is a silent loss: the second assignment wins and
// the first can never be called. That had already happened -- window.tour was defined twice,
// so the "four close-ups" instrument was unreachable. It is now window.closeups, and this
// gate fails if any instrument is ever assigned twice again.
//
// Three things this gate deliberately distinguishes, each of which a cruder check gets
// wrong, and each of which got a first version of this file to report a defect that does
// not exist:
//
//   1. Statement position. This file puts whole functions on one line and lets declarations
//      continue across lines. In
//          const gl = G.renderer.getContext(), px = new Uint8Array(4),
//          med = n => { ... };
//      the second line declares `med` in the same const list. It is not a write to the
//      global that window.med created. So only an assignment that *starts a statement*
//      counts here.
//
//   2. A block brace. A line ending in `=> {` or `if (x) {` opens a block, so the next line
//      does start a statement; a line ending in `= {` or `foo({` opens a literal, so it does
//      not. Classifying every trailing `{` as a continuation hides a duplicate placed
//      directly under a function header -- which is exactly how the first version of this
//      gate failed its own mutation proof.
//
//   3. Function versus value. window.CS is assigned 42 times on purpose: it is the shared
//      "last result" slot every instrument publishes into. What must never happen twice is
//      assigning a *function* to the same window name, because that loses an instrument.
//
// What this gate cannot do, and does not pretend to: decide whether a bare `name = ...`
// inside a function writes a global or assigns a local parameter. In
// `window.moveSheet = async (body = 'astral', names, ...) => { ... names = names || ... }`
// the two are indistinguishable without scope information, which needs a real parser. So no
// bare-global check is made here rather than one that would be wrong.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const root = resolve(process.argv[2] || '.');
const src = readFileSync(resolve(root, 'js/devtools.js'), 'utf8');
const lines = src.split('\n');

// Strip a trailing // comment while respecting string literals, so that a line ending in
// "..., // note" is still seen as continuing.
function significantTail(line) {
  let inStr = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inStr) { if (c === '\\') i++; else if (c === inStr) inStr = null; continue; }
    if (c === "'" || c === '"' || c === '`') { inStr = c; continue; }
    if (c === '/' && line[i + 1] === '/') return line.slice(0, i).trimEnd();
  }
  return line.trimEnd();
}

// Does the assigned value look like a function rather than a plain result?
const looksLikeFunction = rhs => /^(async\s+)?(\(|function\b|[A-Za-z_$][\w$]*\s*=>)/.test(rhs);

const functionInstruments = {};  // name -> [lines]  window.X = <function>
const valueSlots = {};           // name -> [lines]  window.X = <anything else>
let atStatementStart = true;

lines.forEach((raw, i) => {
  const n = i + 1, t = significantTail(raw).trim();
  if (!t) return;                                     // blank or comment-only: state unchanged

  if (atStatementStart) {
    const m = t.match(/^window\.([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*([\s\S]*)$/);
    if (m) {
      const bucket = looksLikeFunction(m[2]) ? functionInstruments : valueSlots;
      (bucket[m[1]] ||= []).push(n);
    }
  }

  const last = t.slice(-1);
  let continues;
  if (last === '{') {
    const before = t.slice(0, -1).trimEnd();
    continues = /[=(,:]$/.test(before) || /\breturn$/.test(before);   // literal, not block
  } else {
    continues = ',+-*/&|?:=(['.includes(last);
  }
  atStatementStart = !continues;
});

// The defect this gate exists to catch.
const lost = Object.entries(functionInstruments).filter(([, v]) => v.length > 1);
assert.deepEqual(lost, [],
  'a console instrument is assigned a function more than once, so the earlier definition can ' +
  'never be called: ' + JSON.stringify(lost));

// The instruments items 34 and 45 are about must each exist exactly once, so renaming or
// deleting one cannot pass silently.
for (const name of ['med', 'perf', 'soak', 'cost', 'beamCost', 'split', 'tour', 'closeups']) {
  assert.equal((functionInstruments[name] || []).length, 1,
    `window.${name} should be assigned a function exactly once, found ` +
    `${(functionInstruments[name] || []).length}`);
}

// window.closeups is the instrument that was unreachable; it must take the three-argument
// form, and window.tour must still take the single list argument, because that is the one
// any console user has actually been getting all along.
const defOf = name => lines[(functionInstruments[name] || [])[0] - 1] || '';
assert.match(defOf('closeups'), /^window\.closeups = async \(body, scene, hit\) =>/,
  'window.closeups must keep the (body, scene, hit) signature');
assert.match(defOf('tour'), /^window\.tour = async \(list\) =>/,
  'window.tour must keep the (list) signature it has always returned');

// Report the shared result slots rather than quietly allowing them, so the one deliberate
// exception to "assign once" is visible in the output.
const sharedSlots = Object.entries(valueSlots).filter(([, v]) => v.length > 1)
  .map(([k, v]) => `${k} x${v.length}`);

console.log(JSON.stringify({
  functionInstruments: Object.keys(functionInstruments).length,
  instrumentsAssignedTwice: 0,
  sharedResultSlots: sharedSlots,
  tour: functionInstruments.tour, closeups: functionInstruments.closeups, med: functionInstruments.med,
}));
console.log('PASS every function instrument in js/devtools.js is assigned exactly once, ' +
  'window.closeups and window.tour keep their signatures, and the only repeatedly assigned ' +
  'window names are the shared result slots: ' + (sharedSlots.join(', ') || 'none'));
