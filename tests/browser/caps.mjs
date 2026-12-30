// Capability detection: the sync WebGL read against a stub context, the tier
// mapping, the async WebGPU and NPU probes with absent APIs as clean
// fallbacks, and the quality fallback in settings() when nothing is stored.
// node caps.mjs <checkout>
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.argv[2];
if (!root) throw Error('Provide a trusted game checkout');
const js = name => pathToFileURL(resolve(root, 'js', name)).href;
// detectSync caches per import, so a scenario that needs a bare environment
// gets its own module instance through a query suffix.
const fresh = tag => import(js('caps.js') + '?' + tag);

// A fixed four-core Adreno machine behind a stub WebGL2 context.
const RENDERER = 'ANGLE (Qualcomm, Qualcomm(R) Adreno(TM) X1-45 GPU (0x37314430) Direct3D11 vs_5_0 ps_5_0, D3D11)';
let lost = 0;
const EXT = {
  WEBGL_debug_renderer_info: { UNMASKED_RENDERER_WEBGL: 0x9246, UNMASKED_VENDOR_WEBGL: 0x9245 },
  WEBGL_provoking_vertex: {},
  EXT_color_buffer_float: {},
  EXT_texture_filter_anisotropic: {},
  WEBGL_lose_context: { loseContext() { lost++; } },
};
const gl = {
  MAX_TEXTURE_SIZE: 0x0d33, MAX_SAMPLES: 0x8d57,
  getParameter(p) {
    if (p === 0x9246) return RENDERER;
    if (p === 0x9245) return 'Google Inc. (Qualcomm)';
    if (p === 0x0d33) return 16384;
    if (p === 0x8d57) return 8;
    return null;
  },
  getExtension(name) { return EXT[name] ?? null; },
};
const nav0 = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
const stubNav = value => Object.defineProperty(globalThis, 'navigator', { value, configurable: true, writable: true });
globalThis.document = { createElement: () => ({ getContext: kind => kind === 'webgl2' ? gl : null }) };
globalThis.crossOriginIsolated = true;
globalThis.isSecureContext = true;
stubNav({ hardwareConcurrency: 4, deviceMemory: 2 });

// The sync read against the stub, then the cache and the released context.
const caps = await import(js('caps.js'));
const sync = caps.detectSync();
assert.equal(sync.renderer, RENDERER);
assert.equal(sync.vendor, 'Google Inc. (Qualcomm)');
assert.equal(sync.maxTexture, 16384);
assert.equal(sync.maxSamples, 8);
assert.deepEqual(sync.ext, Object.fromEntries(Object.keys(EXT).map(name => [name, true])));
assert.equal(sync.cores, 4);
assert.equal(sync.deviceMemory, 2);
assert.equal(sync.isolated, true);
assert.equal(sync.secure, true);
assert.equal(lost, 1, 'throwaway context released');
assert.equal(caps.detectSync(), sync, 'second read is the cached one');
assert.equal(lost, 1, 'cached read opens no context');

// The tier mapping, including the low rules beating a discrete renderer.
const { gpuTier, weakGpu } = caps;
assert.equal(gpuTier({ cores: 4, deviceMemory: 8, renderer: 'NVIDIA GeForce RTX 4090' }), 'low');
assert.equal(gpuTier({ cores: 16, deviceMemory: 2, renderer: 'NVIDIA GeForce RTX 4090' }), 'low');
assert.equal(gpuTier({ cores: 8, deviceMemory: 8, renderer: 'ANGLE (Qualcomm, Qualcomm Adreno (TM) 740, OpenGL ES 3.2)' }), 'medium');
assert.equal(gpuTier({ cores: 8, deviceMemory: 8, renderer: 'Mali-G715 MC10' }), 'medium');
assert.equal(gpuTier({ cores: 8, deviceMemory: 8, renderer: 'PowerVR Rogue GE8320' }), 'medium');
assert.equal(gpuTier({ cores: 8, deviceMemory: 8, renderer: 'Intel(R) UHD Graphics 630' }), 'medium');
assert.equal(gpuTier({ cores: 8, deviceMemory: 8, renderer: 'Intel(R) HD Graphics 530' }), 'medium');
assert.equal(gpuTier({ cores: 16, deviceMemory: 32, renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3080 Direct3D11 vs_5_0 ps_5_0, D3D11)' }), 'high');
assert.equal(gpuTier({ cores: 8, deviceMemory: 8, renderer: 'AMD Radeon RX 6800 XT' }), 'high');
assert.equal(gpuTier({ cores: 10, deviceMemory: 16, renderer: 'Apple M2 Pro' }), 'high');
assert.equal(gpuTier({ cores: 16, deviceMemory: 16, renderer: 'Intel(R) Arc(TM) A770 Graphics' }), 'high');
assert.equal(gpuTier({ cores: 8, deviceMemory: 8, renderer: 'SwiftShader Device' }), 'medium');
assert.equal(gpuTier({ cores: 8, deviceMemory: 8 }), 'medium', 'unknown renderer is medium');
assert.equal(gpuTier(), 'medium', 'no caps at all is medium');
// weakGpu is what F9's msaa clamp reads: only a roomy discrete GPU clears it.
assert.equal(weakGpu({ cores: 16, deviceMemory: 32, renderer: 'NVIDIA GeForce RTX 3080' }), false);
assert.equal(weakGpu({ cores: 8, deviceMemory: 8, renderer: 'Adreno (TM) 740' }), true);
assert.equal(weakGpu(sync), true);

// settings() with nothing stored falls back to the detected tier, and a stored
// choice still wins over it.
const { settings } = await import(js('options.js'));
const base = { roster: { titan: {} }, quality: { low: {}, medium: {}, high: {} }, scenes: [{ id: 'free' }], missions: [], cities: {}, newSeed: () => 7 };
assert.equal(settings({}, {}, base).opt.quality, 'low', 'no stored quality takes the tier');
assert.equal(settings({ quality: 'high' }, {}, base).opt.quality, 'high', 'stored quality wins');
assert.equal(settings({ quality: 'toString' }, {}, base).opt.quality, 'low', 'damaged quality falls back to the tier');

// No WebGPU and no ML: presence recorded as false, no throw.
const absent = await caps.detectAsync();
assert.deepEqual(absent.webgpu, { api: false, adapter: false, device: false, vendor: '', architecture: '' });
assert.deepEqual(absent.ml, { api: false, device: null });
assert.equal(absent.renderer, RENDERER, 'the sync read rides along');

// A working adapter and an ML context that only lands on cpu.
const calls = [];
stubNav({
  hardwareConcurrency: 4, deviceMemory: 2,
  gpu: { requestAdapter: async () => ({ info: { vendor: 'nvidia', architecture: 'ada' }, requestDevice: async () => ({ destroy() { calls.push('destroy'); } }) }) },
  ml: { createContext: async ({ deviceType }) => { calls.push(deviceType); if (deviceType !== 'cpu') throw Error('unavailable'); return { deviceType, destroy() { calls.push('ml-destroy'); } }; } },
});
const rich = await caps.detectAsync();
assert.deepEqual(rich.webgpu, { api: true, adapter: true, device: true, vendor: 'nvidia', architecture: 'ada' });
assert.deepEqual(rich.ml, { api: true, device: 'cpu' });
assert.deepEqual(calls, ['destroy', 'npu', 'gpu', 'cpu', 'ml-destroy']);

// The API is there but every step fails: presence true, success false.
stubNav({ hardwareConcurrency: 4, deviceMemory: 2, gpu: { requestAdapter: async () => { throw Error('blocked'); } }, ml: { createContext: async () => { throw Error('no device'); } } });
const dead = await caps.detectAsync();
assert.deepEqual(dead.webgpu, { api: true, adapter: false, device: false, vendor: '', architecture: '' });
assert.deepEqual(dead.ml, { api: true, device: null });
stubNav({ hardwareConcurrency: 4, deviceMemory: 2, gpu: { requestAdapter: async () => null } });
assert.deepEqual((await caps.detectAsync()).webgpu, { api: true, adapter: false, device: false, vendor: '', architecture: '' });
stubNav({ hardwareConcurrency: 4, deviceMemory: 2, gpu: { requestAdapter: async () => ({ info: { vendor: 'amd' }, requestDevice: async () => { throw Error('no device'); } }) } });
assert.deepEqual((await caps.detectAsync()).webgpu, { api: true, adapter: true, device: false, vendor: 'amd', architecture: '' });

// A bare environment: no document and no browser flags, still a full record.
delete globalThis.document;
delete globalThis.crossOriginIsolated;
delete globalThis.isSecureContext;
Object.defineProperty(globalThis, 'navigator', nav0);
const bare = await fresh('bare');
const empty = bare.detectSync();
assert.equal(empty.renderer, '');
assert.deepEqual(empty.ext, Object.fromEntries(Object.keys(EXT).map(name => [name, false])));
assert(empty.cores > 0, 'Node reports hardwareConcurrency');
assert(empty.deviceMemory >= 0 && Number.isFinite(empty.deviceMemory));
assert.equal(empty.isolated, false);
assert.equal(empty.secure, false);
assert.deepEqual((await bare.detectAsync()).webgpu, { api: false, adapter: false, device: false, vendor: '', architecture: '' });
assert(['low', 'medium', 'high'].includes(bare.gpuTier(empty)), 'bare tier is one of the three');
console.log('PASS capability read, tier mapping, WebGPU and ML fallbacks, stored quality wins', JSON.stringify({ renderer: sync.renderer.slice(0, 40), tier: bare.gpuTier(empty), lost }));
