// The GPU timing path: benchmarkGpu runs its kernel only when requestAdapter
// and requestDevice both produced a real device — every rung of that ladder
// answers null — initGlTimer smooths the WebGL2 disjoint timer or answers
// null, and initGpuTimer falls back WebGPU bench -> WebGL timer -> null
// without testing an API name. The live half runs under session.mjs's launch
// flags (--ignore-gpu-blocklist --enable-unsafe-swiftshader --mute-audio
// only), so neither WebGPU nor the timer extension can be assumed: a null
// gpuMs() is accepted and no live timer reading is asserted.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { session } from './session.mjs';

const root = process.argv[2];
if (!root) throw Error('Provide a trusted game checkout');
const { benchmarkGpu, initGlTimer, initGpuTimer } = await import(pathToFileURL(resolve(root, 'js', 'gpu.js')).href);

// The WebGPU globals a browser defines for real; Node only needs the shapes.
globalThis.GPUBufferUsage = { MAP_READ: 0x1, COPY_SRC: 0x4, COPY_DST: 0x8, STORAGE: 0x80, QUERY_RESOLVE: 0x200 };
globalThis.GPUMapMode = { READ: 0x1 };
const stubNav = value => Object.defineProperty(globalThis, 'navigator', { value, configurable: true, writable: true });

// A device double: fixed 5 ms timestamps through the map path, an optional
// queue delay for the latency path, and counters for what really ran.
const deviceDouble = ({ stamp = false, finishMs = 0, badShader = false } = {}) => {
  const calls = { dispatch: 0, destroy: 0 };
  const mapped = new ArrayBuffer(16);
  new BigUint64Array(mapped)[1] = 5_000_000n; // the readback says 5 ms
  const device = {
    features: { has: f => stamp && f === 'timestamp-query' },
    createShaderModule() { if (badShader) throw Error('bad kernel'); return {}; },
    createComputePipeline: () => ({ getBindGroupLayout: () => ({}) }),
    createBuffer: () => ({ mapAsync: async () => {}, getMappedRange: () => mapped, unmap() {} }),
    createBindGroup: () => ({}),
    createQuerySet: () => ({}),
    createCommandEncoder: () => ({
      beginComputePass: () => ({ setPipeline() {}, setBindGroup() {}, dispatchWorkgroups() { calls.dispatch++; }, end() {} }),
      resolveQuerySet() {}, copyBufferToBuffer() {}, finish: () => ({}),
    }),
    queue: { submit() {}, onSubmittedWorkDone: () => new Promise(r => setTimeout(r, finishMs)) },
    destroy() { calls.destroy++; },
  };
  return { device, calls };
};
const adapterOf = (device, features = []) => ({ features: new Set(features), requestDevice: async () => device });

// --- benchmarkGpu: only a really created device runs the kernel. ---
stubNav(undefined); // no navigator at all
assert.equal(await benchmarkGpu(), null, 'no navigator answers null');
stubNav({}); // navigator without gpu
assert.equal(await benchmarkGpu(), null, 'no navigator.gpu answers null');
stubNav({ gpu: { requestAdapter: async () => { throw Error('blocked'); } } });
assert.equal(await benchmarkGpu(), null, 'a throwing requestAdapter answers null');
stubNav({ gpu: { requestAdapter: async () => null } });
assert.equal(await benchmarkGpu(), null, 'a missing adapter answers null');
stubNav({ gpu: { requestAdapter: async () => ({ features: new Set(), requestDevice: async () => { throw Error('refused'); } }) } });
assert.equal(await benchmarkGpu(), null, 'a throwing requestDevice answers null');
stubNav({ gpu: { requestAdapter: async () => ({ features: new Set(), requestDevice: async () => null }) } });
assert.equal(await benchmarkGpu(), null, 'a null device answers null');

// A created device with the timestamp feature: the readback says 5 ms.
const stamped = deviceDouble({ stamp: true });
stubNav({ gpu: { requestAdapter: async () => adapterOf(stamped.device, ['timestamp-query']) } });
assert.deepEqual(await benchmarkGpu(), { score: 209715, ms: 5 }, 'the timestamp path reads the mapped stamps');
assert.equal(stamped.calls.dispatch, 1, 'the kernel ran once');
assert.equal(stamped.calls.destroy, 1, 'the device was destroyed');

// A created device without the feature: queue latency instead of stamps.
const plain = deviceDouble({ finishMs: 3 });
stubNav({ gpu: { requestAdapter: async () => adapterOf(plain.device) } });
const timed = await benchmarkGpu();
assert(timed && timed.ms > 0 && Number.isFinite(timed.ms), 'the latency path answers a positive ms, got ' + JSON.stringify(timed));
assert(timed.score > 0 && Number.isFinite(timed.score), 'the latency path answers a positive score');
assert.equal(plain.calls.dispatch, 1, 'the kernel ran once');
assert.equal(plain.calls.destroy, 1, 'the device was destroyed');

// A refused requiredFeatures falls back to a plain device instead of null.
const fallback = deviceDouble({ finishMs: 3 });
let asked = 0;
stubNav({ gpu: { requestAdapter: async () => ({
  features: new Set(['timestamp-query']),
  requestDevice: async desc => { asked++; if (desc?.requiredFeatures) throw Error('feature refused'); return fallback.device; },
}) } });
assert(await benchmarkGpu(), 'a refused feature request still runs on a plain device');
assert.equal(asked, 2, 'the plain requestDevice is the fallback');

// A kernel that cannot build answers null but still destroys the device.
const broken = deviceDouble({ badShader: true });
stubNav({ gpu: { requestAdapter: async () => adapterOf(broken.device) } });
assert.equal(await benchmarkGpu(), null, 'a refused kernel answers null');
assert.equal(broken.calls.destroy, 1, 'the device is destroyed even when the kernel fails');

// --- initGlTimer: the disjoint timer smoothed, or null. ---
// readings in ns: 4 ms then 8 ms; availAfter 0 means available on the first
// poll, 1 means the query has to be polled twice.
const glStub = ({ readings = [4e6, 8e6], disjoint = false, availAfter = 0 } = {}) => {
  const gl = {
    QUERY_RESULT: 0x8866, QUERY_RESULT_AVAILABLE: 0x8867,
    getExtension: name => name === 'EXT_disjoint_timer_query_webgl2'
      ? { TIME_ELAPSED_EXT: 0x88bf, GPU_DISJOINT_EXT: 0x8fbf } : null,
    createQuery: () => ({ id: ++gl.seq, ns: 0, ended: false, polls: 0 }),
    beginQuery(target, q) { gl.open = q; },
    endQuery() { const q = gl.open; gl.open = null; q.ended = true; q.ns = readings[Math.min(q.id, readings.length) - 1]; },
    getQueryParameter(q, p) {
      if (p === gl.QUERY_RESULT_AVAILABLE) { q.polls++; return q.ended && q.polls > availAfter; }
      if (p === gl.QUERY_RESULT) return q.ns;
      return null;
    },
    getParameter(p) { return p === 0x8fbf ? disjoint : null; },
    deleteQuery(q) { q.deleted = true; },
    seq: 0, open: null,
  };
  return gl;
};
const reader = initGlTimer({ getContext: () => glStub() });
assert.equal(typeof reader, 'function', 'the extension answers a reader');
assert.deepEqual([reader(), reader(), reader()], [null, 4, 5], 'first call opens, then 4 ms folds in, then 8 ms smooths to 5');
const delayed = initGlTimer({ getContext: () => glStub({ availAfter: 1 }) });
assert.deepEqual([delayed(), delayed(), delayed(), delayed()], [null, null, 4, 5], 'an unfinished query stays pending and then folds in');
const skewed = initGlTimer({ getContext: () => glStub({ disjoint: true }) });
assert.deepEqual([skewed(), skewed(), skewed()], [null, null, null], 'disjoint readings are dropped, not folded');
assert.equal(initGlTimer(null), null, 'no renderer answers null');
assert.equal(initGlTimer({}), null, 'a renderer without getContext answers null');
assert.equal(initGlTimer({ getContext() { throw Error('lost'); } }), null, 'a throwing getContext answers null');
assert.equal(initGlTimer({ getContext: () => ({ getExtension: () => null }) }), null, 'no extension answers null');

// --- initGpuTimer: WebGPU bench, then the GL timer, then null. ---
const chainBench = deviceDouble({ stamp: true });
stubNav({ gpu: { requestAdapter: async () => adapterOf(chainBench.device, ['timestamp-query']) } });
const fromBench = await initGpuTimer(null);
assert.equal(typeof fromBench, 'function', 'a created device answers a reader');
assert.equal(fromBench(), 5, 'the reader reports the bench reading');
// The API name is present but no adapter comes back: the chain keeps going.
stubNav({ gpu: { requestAdapter: async () => null } });
const fromGl = await initGpuTimer({ getContext: () => glStub() });
assert.equal(typeof fromGl, 'function', 'a dead WebGPU step falls through to the GL timer');
assert.equal(fromGl(), null, 'the GL reader starts on null, which callers accept');
// No WebGPU at all, but the extension: still a reader, never an API-name test.
stubNav({});
assert.equal(typeof await initGpuTimer({ getContext: () => glStub() }), 'function', 'no navigator.gpu still reaches the GL timer');
// Neither step answers: null.
assert.equal(await initGpuTimer({ getContext: () => ({ getExtension: () => null }) }), null, 'both steps failing answers null');

// --- The live session: shapes only, never a live reading. ---
await session(async page => {
  const out = await page.evaluate(async () => {
    const { benchmarkGpu, initGlTimer, initGpuTimer } = await import('./js/gpu.js');
    const G = window.__game;
    const bench = await benchmarkGpu();
    const direct = initGlTimer(G.renderer);
    const gpuMs = await initGpuTimer(G.renderer);
    return {
      webgl2: G.renderer.isWebGLRenderer === true,
      bench: bench && { score: bench.score, ms: bench.ms },
      direct: direct === null ? 'null' : typeof direct,
      chain: gpuMs === null ? 'null' : typeof gpuMs,
      first: gpuMs ? gpuMs() : null,
      second: gpuMs ? gpuMs() : null,
    };
  });
  assert(out.webgl2, 'the picture still comes from the WebGL2 renderer');
  if (out.bench) {
    assert(Number.isFinite(out.bench.ms) && out.bench.ms > 0, 'a bench reading is positive: ' + JSON.stringify(out.bench));
    assert(Number.isFinite(out.bench.score) && out.bench.score > 0, 'a bench score is positive: ' + JSON.stringify(out.bench));
  }
  assert(['function', 'null'].includes(out.direct), 'the GL timer answers a reader or null: ' + out.direct);
  assert(['function', 'null'].includes(out.chain), 'the chain answers a reader or null: ' + out.chain);
  for (const r of [out.first, out.second])
    assert(r === null || (Number.isFinite(r) && r >= 0), 'gpuMs() must be null or a non-negative number, got ' + r);
  console.log('PASS gpu bench runs only on a created device, the GL timer smooths or answers null, the chain falls back', JSON.stringify(out));
});
