// warmHeld must keep at most one material per form program cache key, so the
// linked programs survive while a run's repeated Body spawns stop growing it.
// node tests/warm-hold.mjs .
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const root = process.argv[2] || '.', game = k => import(pathToFileURL(resolve(root, 'js', k + '.js')).href);
globalThis.matchMedia = () => ({ matches: true });
globalThis.location = { search: '' };
const { warmHeld, Body } = await game('creature'), { loadCast } = await game('cast');
globalThis.fetch = async url => new Response(await readFile(url));
await Promise.all(['titan', 'astral'].map(k => loadCast(k, 'high')));
let compiles = 0;
globalThis.__game = { loading: false, renderer: { compile() { compiles++; } }, camera: {}, scene: {} };
const wait = ms => new Promise(r => setTimeout(r, ms));
// One warmForms pass per Body, two compile() passes per warm-up (skin, then depth).
const warmed = async n => {
  const t = Date.now();
  while (compiles < n && Date.now() - t < 10000) await wait(25);
  assert.ok(compiles >= n, 'warm-up never ran: ' + compiles + '/' + n);
};
new Body('titan');
await warmed(2);
const held = warmHeld.length;
assert.ok(held > 0, 'warm-up held no materials');
for (let i = 0; i < 4; i++) new Body('titan');
await warmed(10);
assert.equal(warmHeld.length, held, 'warmHeld grew with repeated titan Bodies: ' + warmHeld.length);
new Body('astral');
await warmed(12);
const grown = warmHeld.length;
assert.ok(grown > held, 'a second key held no programs of its own: ' + grown);
for (let i = 0; i < 3; i++) new Body('astral');
await warmed(18);
assert.equal(warmHeld.length, grown, 'warmHeld grew with repeated astral Bodies: ' + warmHeld.length);
const keys = warmHeld.map(m => m.customProgramCacheKey());
assert.equal(new Set(keys).size, keys.length, 'a program cache key is held twice: ' + keys.join());
console.log(JSON.stringify({ held: keys.length, keys }));
