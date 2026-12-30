// Item 43. Three objects of methods are spliced onto class prototypes with
// Object.assign, and every one of the three crosses a file boundary: the methods are
// written in one file and applied to a class declared in another. Nothing in the repo
// said what `this` has to provide, so a member removed from Game, World or Fighter
// would not fail any check here -- it would fail at the moment of a blast, a ray or a
// melee exchange.
//
// This gate declares the contract and enforces it in both directions:
//   - every member a mixin reads off `this` must be provided by the target class, or
//     be listed below as a declared exception with its reason;
//   - every declared exception must still be real, so the list cannot rot;
//   - a splice that disappears or is duplicated is noticed.
//
// It is a source-level gate. It proves the members are declared, not that they hold
// sensible values at runtime.
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {resolve} from 'node:path';

const root = resolve(process.argv[2] || '.');
const read = f => readFileSync(resolve(root, f), 'utf8');

// The three splices, and the exceptions each one needs. `kind` is one of
//   'self'     the mixin creates the field itself on first use, so the target class
//              never declares it -- the field is target state owned by another file
//   'optional' read behind a guard and injected at runtime by a named file
const SPLICES = [
  {
    mixin: 'Brawl', mixinFile: 'js/moves.js',
    target: 'Fighter', targetFile: 'js/combat.js',
    appliedFile: 'js/combat.js',
    why: 'melee behaviour for you and the rivals',
    exceptions: {
      holdBlocked: { kind: 'self', why: 'created by Brawl when a hold is blocked; Fighter never declares it' },
      wantMv: { kind: 'self', why: 'created by Brawl when a move is chosen; Fighter never declares it' },
    },
  },
  {
    mixin: 'Strike', mixinFile: 'js/strike.js',
    target: 'World', targetFile: 'js/destruct.js',
    appliedFile: 'js/destruct.js',
    why: 'ray marching, cell strikes and terrain tearing',
    exceptions: {
      stamp: { kind: 'self', why: 'ray counter, created on the first trace() at strike.js; World never declares it' },
      wrecks: { kind: 'optional', by: 'js/wreckage.js:37 sets G.world.wrecks, :130 clears it', why: 'read behind `if (this.wrecks)`' },
    },
  },
  {
    mixin: 'Combat', mixinFile: 'js/combat.js',
    target: 'Game', targetFile: 'js/main.js',
    appliedFile: 'js/main.js',
    why: 'shared damage logic on the game object',
    exceptions: {},
  },
];

// Extract a top-level `const NAME = {` object by counting braces, so a nested block
// cannot end the slice early and a call site is never mistaken for the definition.
const grabObject = (file, name) => {
  const lines = read(file).split('\n');
  const at = lines.findIndex(l => new RegExp('^(export )?const ' + name + ' = \\{').test(l));
  assert.ok(at >= 0, 'no definition of ' + name + ' at the start of a line in ' + file);
  let depth = 0, started = false;
  for (let i = at; i < lines.length; i++) {
    for (const ch of lines[i]) { if (ch === '{') { depth++; started = true; } else if (ch === '}') depth--; }
    if (started && depth <= 0) return { line: at + 1, text: lines.slice(at, i + 1).join('\n') };
  }
  throw Error('unbalanced braces in ' + name + ' in ' + file);
};

// Everything a class declares. Bare class fields matter: World declares
// `hit = { v: null, id: 0, b: null };` with no `this.` prefix, and an earlier version of
// this analysis reported it missing because it only looked for `this.x =`.
const classMembers = (file, name) => {
  const lines = read(file).split('\n');
  const at = lines.findIndex(l => new RegExp('^(export )?class ' + name + '\\b').test(l));
  assert.ok(at >= 0, 'no class ' + name + ' declared in ' + file);
  let depth = 0, started = false, end = at;
  for (let i = at; i < lines.length; i++) {
    for (const ch of lines[i]) { if (ch === '{') { depth++; started = true; } else if (ch === '}') depth--; }
    if (started && depth <= 0) { end = i; break; }
  }
  const text = lines.slice(at, end + 1).join('\n');
  const methods = [...text.matchAll(/^  (?:async |static |get |set )?([A-Za-z_$][\w$]*)\s*\(/gm)].map(m => m[1]);
  const thisFields = [...text.matchAll(/this\.([A-Za-z_$][\w$]*)\s*=[^=]/g)].map(m => m[1]);
  const bareFields = [...text.matchAll(/^  ([A-Za-z_$][\w$]*)\s*=\s*[^=]/gm)].map(m => m[1]);
  return { line: at + 1, methods: new Set(methods), have: new Set([...methods, ...thisFields, ...bareFields]) };
};

// Other Object.assign(X.prototype, Y) splices in the codebase, whose methods also land
// on X and so count as provided.
const splicesOnto = target => {
  const names = new Set();
  for (const f of readdirSync(resolve(root, 'js'))) {
    if (!f.endsWith('.js')) continue;
    for (const m of read('js/' + f).matchAll(new RegExp('Object\\.assign\\(' + target + '\\.prototype, ([A-Za-z_$][\\w$]*)\\)', 'g'))) names.add(m[1] + '|js/' + f);
  }
  return [...names];
};

const report = {};
const problems = [];

for (const sp of SPLICES) {
  // 1 — the splice itself must still be present exactly once.
  const applied = read(sp.appliedFile).split('\n').filter(l =>
    new RegExp('Object\\.assign\\(' + sp.target + '\\.prototype, ' + sp.mixin + '\\)').test(l));
  assert.equal(applied.length, 1,
    'expected exactly one Object.assign(' + sp.target + '.prototype, ' + sp.mixin + ') in ' +
    sp.appliedFile + ', found ' + applied.length + ' — the splice was removed or duplicated');

  const m = grabObject(sp.mixinFile, sp.mixin);
  const c = classMembers(sp.targetFile, sp.target);

  // 2 — what the mixin supplies, and what it reads off `this`.
  const supplied = [...m.text.matchAll(/^  (?:async )?([A-Za-z_$][\w$]*)\s*\(/gm)].map(x => x[1]);
  const suppliedSet = new Set(supplied);
  const reads = [...new Set([...m.text.matchAll(/this\.([A-Za-z_$][\w$]*)/g)].map(x => x[1]))];
  const needs = reads.filter(p => !suppliedSet.has(p)).sort();

  // 3 — what the target provides, including methods landing on it from other splices.
  const have = new Set(c.have);
  for (const entry of splicesOnto(sp.target)) {
    const [other, file] = entry.split('|');
    if (other === sp.mixin) continue;
    try {
      const g = grabObject(file, other);
      for (const x of g.text.matchAll(/^  (?:async )?([A-Za-z_$][\w$]*)\s*\(/gm)) have.add(x[1]);
    } catch { /* the other splice is not a plain object literal; its members stay unknown */ }
  }

  const missing = needs.filter(n => !have.has(n));
  const declared = Object.keys(sp.exceptions);

  // 4 — every unmet requirement must be a declared exception.
  const undeclared = missing.filter(n => !declared.includes(n));
  if (undeclared.length) {
    problems.push(sp.mixin + ' (' + sp.mixinFile + ':' + m.line + ') reads this.' + undeclared.join(', this.') +
      ' which ' + sp.target + ' (' + sp.targetFile + ') does not provide and which is not declared in tests/mixin-contract.mjs. ' +
      'Either declare it on ' + sp.target + ' or add it to the exception list with a reason.');
  }

  // 5 — and every declared exception must still be real, so the list cannot rot.
  for (const name of declared) {
    if (!missing.includes(name)) {
      problems.push(sp.mixin + ' declares ' + sp.target + '.' + name + ' as an exception, but ' + sp.target +
        ' now provides it (or ' + sp.mixin + ' no longer reads it). Remove the stale entry.');
    }
  }

  // 6 — the boundary the item is really about.
  const crosses = sp.mixinFile !== sp.targetFile || sp.appliedFile !== sp.targetFile;

  report[sp.mixin] = {
    defined: sp.mixinFile + ':' + m.line,
    applied: sp.appliedFile + ' Object.assign(' + sp.target + '.prototype, ' + sp.mixin + ')',
    target: sp.targetFile + ':' + c.line,
    crossesFileBoundary: crosses,
    supplies: supplied.length,
    requiresFromThis: needs.length,
    providedByTarget: c.have.size,
    declaredExceptions: declared,
    unmetButDeclared: missing.filter(n => declared.includes(n)),
  };
}

assert.equal(problems.length, 0, '\n  ' + problems.join('\n  '));

// Every splice in the repo must be covered by this gate. A fourth one added later would
// otherwise be invisible, which is how these contracts went undeclared in the first place.
const found = new Set();
for (const f of readdirSync(resolve(root, 'js'))) {
  if (!f.endsWith('.js')) continue;
  for (const m of read('js/' + f).matchAll(/Object\.assign\(([A-Za-z_$][\w$]*)\.prototype, ([A-Za-z_$][\w$]*)\)/g)) found.add(m[1] + ' <- ' + m[2]);
}
const covered = new Set(SPLICES.map(s => s.target + ' <- ' + s.mixin));
const uncovered = [...found].filter(f => !covered.has(f));
assert.equal(uncovered.length, 0,
  'these prototype splices exist but are not declared in tests/mixin-contract.mjs: ' + uncovered.join(', '));

console.log(JSON.stringify(report, null, 1));
console.log('PASS all ' + SPLICES.length + ' prototype splices are declared, every requirement on `this` is met by the target class or carries a stated reason, and no undeclared splice exists');
