// Every module and test file parses, and every relative import resolves to a file
// that exists. No browser, no game boot, no dependencies beyond Node itself.
//   node tests/syntax.mjs [checkout]
//
// This exists because the project has no linter, formatter or typechecker, and
// js/main.js contains 48 lines longer than 400 characters. A typo in one of
// those lines is invisible to review and, until this gate, invisible to the
// suite too: a module that fails to parse is only noticed if some test happens
// to import it. The suite runner discovers this file automatically.
//
// The second half checks import targets. A module that imports a file which is
// not on disk fails at runtime, not at parse time, so `node --check` alone
// cannot see it -- that is how tests/combat/terrain-rays.mjs came to import a
// js/review-strike.js that does not exist. In that single case the missing file
// is deliberate: it is served by page.route with the historical js/strike.js
// from a pinned commit. That exception is declared below with its reason rather
// than left for the next reader to rediscover.
import assert from 'node:assert/strict';
import {readdirSync, statSync, readFileSync, existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root = path.resolve(process.argv[2] || fileURLToPath(new URL('../', import.meta.url)));

// Import targets that intentionally do not exist on disk, keyed by the importing
// file, each with the reason it is allowed. Anything not listed here must exist.
const ALLOWED_MISSING = new Map([
  ['tests/combat/terrain-rays.mjs::./js/review-strike.js',
   'served by page.route with the historical js/strike.js from commit c99fead, to swap the old narrow phase into the current game'],
]);

const walk = d => readdirSync(d).sort().flatMap(n => {
  const p = path.join(d, n);
  return statSync(p).isDirectory() ? walk(p) : (/\.(js|mjs)$/.test(n) ? [p] : []);
});

const files = [...walk(path.join(root, 'js')), ...walk(path.join(root, 'tests'))]
  .filter(p => !p.includes(path.sep + 'vendor' + path.sep));
assert.ok(files.length > 100, 'expected to find the game and its tests, found ' + files.length + ' files');

// --- 1. every file parses -------------------------------------------------
const unparsed = [];
for (const f of files) {
  const p = spawnSync(process.execPath, ['--check', f], {encoding: 'utf8'});
  if (p.status !== 0) {
    const first = String(p.stderr || p.stdout || '').trim().split('\n').slice(0, 3).join('\n    ');
    unparsed.push(path.relative(root, f) + '\n    ' + first);
  }
}
assert.equal(unparsed.length, 0, 'these files do not parse:\n  ' + unparsed.join('\n  '));
console.log('parse       ' + files.length + ' files, ' + files.filter(f => f.endsWith('.js')).length + ' of them game modules');

// --- 2. every relative import resolves ------------------------------------
// Matches `... from './x.js'`, `import './x.js'` and `import('./x.js')`.
//
// A specifier can be relative to two different places. Static imports and
// top-level dynamic imports resolve against the importing file on disk. But
// inside a browser test, code passed to page.evaluate() runs in the page, where
// `import('./js/devtools.js')` resolves against the served root -- from
// tests/browser/x.mjs that same string would point at tests/browser/js/, which
// does not exist and is not meant to. So a specifier counts as resolved if it
// exists under either base, and an in-page import is checked against the root,
// which is what the browser actually sees.
const SPEC = /(?:from\s*|import\s*\(\s*|import\s+)['"](\.[^'"]+)['"]/g;
const missing = [], allowed = [], inPage = new Set();

// Import specifiers are found with a regular expression, so comments have to go
// first: this very file documents `import('./x.js')` in prose, and the first
// version of this gate reported its own documentation as three broken imports.
// Stripping is done with a small scanner rather than a regex, because `//` and
// `/*` also occur inside string literals -- 'https://host' must survive intact.
const stripComments = src => {
  let out = '', q = null;
  for (let i = 0; i < src.length; i++) {
    const c = src[i], d = src[i + 1];
    if (q) {                                   // inside a string or template literal
      out += c;
      if (c === '\\') { out += d ?? ''; i++; continue; }
      if (c === q) q = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { q = c; out += c; continue; }
    if (c === '/' && d === '/') { while (i < src.length && src[i] !== '\n') i++; out += '\n'; continue; }
    if (c === '/' && d === '*') { i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++; i++; continue; }
    out += c;
  }
  return out;
};

for (const f of files) {
  const src = stripComments(readFileSync(f, 'utf8')), rel = path.relative(root, f).split(path.sep).join('/');
  let m;
  SPEC.lastIndex = 0;
  while ((m = SPEC.exec(src))) {
    const spec = m[1];
    if (!/\.(js|mjs|json)$/.test(spec)) continue;
    if (existsSync(path.resolve(path.dirname(f), spec))) continue;          // relative to the file
    if (existsSync(path.resolve(root, spec))) { inPage.add(rel + ' -> ' + spec); continue; }  // relative to the served root
    const key = rel + '::' + spec;
    if (ALLOWED_MISSING.has(key)) allowed.push(rel + ' -> ' + spec + '  (' + ALLOWED_MISSING.get(key) + ')');
    else missing.push(rel + ' -> ' + spec);
  }
}
assert.equal(missing.length, 0, 'these imports point at files that do not exist:\n  ' + missing.join('\n  '));
console.log('imports     every relative import resolves (' + inPage.size + ' in-page specifier' + (inPage.size === 1 ? '' : 's') + ' checked against the served root' + (allowed.length ? ', ' + allowed.length + ' declared exception' + (allowed.length > 1 ? 's' : '') : '') + ')');
for (const a of allowed) console.log('            allowed: ' + a);

// --- 3. the declared exceptions are still real -----------------------------
// If one of these files ever appears on disk, the exception is stale and should
// be deleted rather than quietly widening the allow-list.
for (const key of ALLOWED_MISSING.keys()) {
  const [rel, spec] = key.split('::');
  const importer = path.join(root, rel);
  if (!existsSync(importer)) { console.log('            stale: ' + rel + ' no longer exists, remove its allow-list entry'); continue; }
  assert.ok(!existsSync(path.resolve(path.dirname(importer), spec)),
    rel + ' imports ' + spec + ', which now exists on disk -- delete its ALLOWED_MISSING entry');
}

console.log('PASS ' + files.length + ' files parse, every relative import resolves, ' + ALLOWED_MISSING.size + ' declared exception still deliberate');
