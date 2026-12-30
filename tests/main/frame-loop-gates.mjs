// Two gates in js/main.js: the shadow wrapper takes its per-pass scratch list
// from the object instead of allocating one, and what it does is unchanged —
// one draw, the light meshes swapped in and back out, shade(true) before the
// pass and shade(false) after it — and the write-only gpuT and never-read fc
// fields are gone. node frame-loop-gates.mjs <checkout>
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root = process.argv[2];
if (!root) throw Error('Provide a trusted game checkout');
const main = readFileSync(resolve(root, 'js/main.js'), 'utf8');

// 1 — the scratch list is a member array, cleared on the way in and on the way
// out, and the pass around it is exactly what it was.
const wrap = main.split('\n').find(l => l.includes('sm.render = (l, s, c)'));
assert(wrap, 'the shadow wrapper is missing');
assert(!/const on = \[\]/.test(wrap), 'the shadow wrapper still allocates its list on every pass');
assert(/on = this\.shOn = \[\]/.test(wrap), 'the scratch list is not hoisted to a member array');
assert.equal((wrap.match(/on\.length = 0/g) || []).length, 2, 'the hoisted list must be cleared on the way in and out');
assert(/on\.push\(h\.sh\.mesh\)/.test(wrap), 'the herd meshes left the shadow pass');
assert(/for \(const m of on\) m\.visible = false/.test(wrap), 'the herd meshes are no longer hidden again');
assert.equal((wrap.match(/shade\(true\)/g) || []).length, 1, 'the wrapper must shade(true) once per pass');
assert.equal((wrap.match(/shade\(false\)/g) || []).length, 1, 'the wrapper must shade(false) once per pass');
assert.equal((wrap.match(/draw\.call\(sm, l, s, c\)/g) || []).length, 1, 'the wrapper must run one shadow pass');
assert.equal((wrap.match(/this\.shadowDirty = false/g) || []).length, 1, 'the wrapper must close the dirty gate once');

// 2 — gpuT is written once and never read, fc is written and reset and never
// read, so neither survives in the game code. The disjoint timer reader behind
// them is live and stays, and the WebGPU benchmark in js/gpu.js is deliberately
// untouched: only tests/browser/gpu-timer.mjs calls it.
assert(!/\.gpuT\b/.test(main), 'the write-only gpuT field is still there');
assert(!/\.fc\b/.test(main), 'the never-read fc field is still there');
assert(/this\.gpuMs = initGlTimer\(r\)/.test(main), 'the live disjoint timer reader must stay');
assert(/import \{ initGlTimer \} from '\.\/gpu\.js'/.test(main), 'the live timer import must stay');
assert(!/benchmarkGpu|initGpuTimer/.test(main), 'main.js must not call the test-only benchmark');

console.log(JSON.stringify({shadowScratch: 'member array', shadowPass: 'one draw, shade(true/false) once', gpuT: 'gone', fc: 'gone', gpuMs: 'kept'}));
