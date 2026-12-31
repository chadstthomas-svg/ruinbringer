// Capability detection: the sync WebGL read against a stub context, the tier
// mapping, the async WebGPU and NPU probes with absent APIs as clean
// fallbacks, and the quality fallback in settings() when nothing is stored.
// It also pins the mapping for the renderer strings the game actually meets,
// including the one measured on this machine, and the sample count the high
// preset is allowed as a result.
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
  EXT_color_buffer_half_float: {},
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

// GPU class, not CPU core count, decides the graphics tier. Low reported system
// memory still wins; integrated graphics never inherit the discrete-GPU match.
const { gpuTier, gpuTierReason, highMsaa } = caps;
assert.equal(gpuTier({ cores: 4, deviceMemory: 8, renderer: 'NVIDIA GeForce RTX 4090' }), 'high');
assert.equal(gpuTier({ cores: 16, deviceMemory: 2, renderer: 'NVIDIA GeForce RTX 4090' }), 'low');
assert.equal(gpuTier({ cores: 8, deviceMemory: 8, renderer: 'ANGLE (Qualcomm, Qualcomm Adreno (TM) 740, OpenGL ES 3.2)' }), 'medium');
assert.equal(gpuTier({ cores: 8, deviceMemory: 8, renderer: 'Mali-G715 MC10' }), 'medium');
assert.equal(gpuTier({ cores: 8, deviceMemory: 8, renderer: 'PowerVR Rogue GE8320' }), 'low');
assert.equal(gpuTier({ cores: 8, deviceMemory: 8, renderer: 'Intel(R) UHD Graphics 630' }), 'medium');
assert.equal(gpuTier({ cores: 8, deviceMemory: 8, renderer: 'Intel(R) HD Graphics 530' }), 'medium');
assert.equal(gpuTier({ cores: 16, deviceMemory: 32, renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3080 Direct3D11 vs_5_0 ps_5_0, D3D11)' }), 'high');
assert.equal(gpuTier({ cores: 8, deviceMemory: 8, renderer: 'AMD Radeon RX 6800 XT' }), 'high');
assert.equal(gpuTier({ cores: 10, deviceMemory: 16, renderer: 'Apple M2 Pro' }), 'high');
assert.equal(gpuTier({ cores: 16, deviceMemory: 16, renderer: 'Intel(R) Arc(TM) A770 Graphics' }), 'high');
assert.equal(gpuTier({ cores: 8, deviceMemory: 16, renderer: 'Intel(R) Arc(TM) Graphics (0x7D55)' }), 'medium');
assert.equal(gpuTier({ cores: 8, deviceMemory: 8, renderer: 'SwiftShader Device' }), 'low', 'drawn by the processor');
assert.equal(gpuTier({ cores: 8, deviceMemory: 8 }), 'medium', 'unknown renderer is medium');
assert.equal(gpuTier(), 'medium', 'no caps at all is medium');
assert.match(gpuTierReason({ cores: 4, deviceMemory: 8, renderer: 'NVIDIA GeForce RTX 4090' }), /^High:/);
assert.match(gpuTierReason({ cores: 8, deviceMemory: 16, renderer: 'Intel Arc Graphics' }), /^Medium:/);

// The tier and MSAA rules travel together for each renderer. Four samples are
// allowed only for recognized discrete GPUs that report a four-sample path.
const X145 = 'ANGLE (Qualcomm, Qualcomm(R) Adreno(TM) X1-45 GPU (0x37314430) Direct3D11 vs_5_0 ps_5_0, D3D11)';
const RTX3080 = 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3080 Direct3D11 vs_5_0 ps_5_0, D3D11)';
const RTX4090 = 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4090 Direct3D11 vs_5_0 ps_5_0, D3D11)';
const ARCIGPU = 'ANGLE (Intel, Intel(R) Arc(TM) Graphics (0x7D55), D3D11)';
const ROWS = [
  {renderer: X145, cores: 8, deviceMemory: 16, maxSamples: 8, tier: 'medium', msaa: 0},
  {renderer: 'ANGLE (Qualcomm, Qualcomm Adreno (TM) 740, OpenGL ES 3.2)', cores: 8, deviceMemory: 16, maxSamples: 8, tier: 'medium', msaa: 0},
  {renderer: 'Mali-G715 MC10', cores: 8, deviceMemory: 16, maxSamples: 8, tier: 'medium', msaa: 0},
  {renderer: 'PowerVR Rogue GE8320', cores: 8, deviceMemory: 8, maxSamples: 8, tier: 'low', msaa: 0},
  {renderer: 'Intel(R) UHD Graphics 630', cores: 8, deviceMemory: 16, maxSamples: 8, tier: 'medium', msaa: 0},
  {renderer: 'Intel(R) HD Graphics 530', cores: 8, deviceMemory: 8, maxSamples: 8, tier: 'medium', msaa: 0},
  {renderer: 'Intel(R) Arc(TM) A770 Graphics', cores: 16, deviceMemory: 16, maxSamples: 8, tier: 'high', msaa: 4},
  {renderer: RTX3080, cores: 16, deviceMemory: 32, maxSamples: 8, tier: 'high', msaa: 4},
  {renderer: 'AMD Radeon RX 6800 XT', cores: 16, deviceMemory: 32, maxSamples: 8, tier: 'high', msaa: 4},
  {renderer: 'Apple M2 Pro', cores: 10, deviceMemory: 16, maxSamples: 8, tier: 'high', msaa: 0},
  {renderer: 'SwiftShader Device', cores: 8, deviceMemory: 8, maxSamples: 8, tier: 'low', msaa: 0},
  {renderer: 'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)', cores: 16, deviceMemory: 16, maxSamples: 8, tier: 'low', msaa: 0},
  {renderer: 'llvmpipe (LLVM 15.0.7, 256 bits)', cores: 16, deviceMemory: 16, maxSamples: 4, tier: 'low', msaa: 0},
  {renderer: 'Intel(R) HD Graphics 520', cores: 4, deviceMemory: 8, maxSamples: 8, tier: 'low', msaa: 0},
  {renderer: 'ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11)', cores: 16, deviceMemory: 16, maxSamples: 8, tier: 'medium', msaa: 0},
  {renderer: 'Adreno (TM) 618', cores: 8, deviceMemory: 6, maxSamples: 4, tier: 'low', msaa: 0},
  {renderer: 'Mali-G57 MC2', cores: 8, deviceMemory: 6, maxSamples: 4, tier: 'low', msaa: 0},
  {renderer: 'Mali-G710 MC10', cores: 8, deviceMemory: 8, maxSamples: 4, tier: 'medium', msaa: 0},
  {renderer: 'Samsung Xclipse 940', cores: 8, deviceMemory: 8, maxSamples: 4, tier: 'medium', msaa: 0},
  {renderer: 'Apple GPU', cores: 6, maxSamples: 4, tier: 'medium', msaa: 0}, // Safari hides the model and the memory
  {renderer: 'V3D 7.1 VideoCore', cores: 4, deviceMemory: 8, maxSamples: 4, tier: 'low', msaa: 0},
  {renderer: RTX4090, cores: 4, deviceMemory: 8, maxSamples: 8, tier: 'high', msaa: 4},
  {renderer: RTX4090, cores: 16, deviceMemory: 2, maxSamples: 8, tier: 'low', msaa: 0},
  {renderer: ARCIGPU, cores: 8, deviceMemory: 16, maxSamples: 8, tier: 'medium', msaa: 0},
  {renderer: RTX3080, cores: 16, deviceMemory: 32, maxSamples: 2, tier: 'high', msaa: 0},
];
for (const c of ROWS) {
  assert.equal(gpuTier(c), c.tier, `${c.renderer} on ${c.cores} cores / ${c.deviceMemory} GB is ${c.tier}`);
  assert.equal(highMsaa(c), c.msaa, `${c.renderer} may ask for ${c.msaa}x MSAA on high`);
}
const MEASURED = { cores: 8, deviceMemory: 16, maxSamples: 8, renderer: X145 };
assert.equal(gpuTier(MEASURED), 'medium', 'the measured Adreno X1-45 machine maps to medium');
assert.equal(highMsaa(MEASURED), 0, 'the measured integrated GPU does not use 4x MSAA');
assert.equal(highMsaa(sync), 0, 'the detected Adreno does not use 4x MSAA');
assert.equal(highMsaa(), 0, 'unknown hardware keeps the high preset at msaa 0');

// The faster chip a dual-GPU laptop left idle is named, and nothing else is.
const both = (renderer, vendor) => caps.idleGpu({ renderer, webgpu: { vendor } });
assert.equal(both('Intel(R) UHD Graphics 630', 'nvidia'), 'NVIDIA');
assert.equal(both('NVIDIA GeForce RTX 3080', 'nvidia'), '');
assert.equal(both('Intel(R) UHD Graphics 630', 'intel'), '');
assert.equal(both(X145, 'qualcomm'), '');
assert.equal(caps.idleGpu(), '');

// settings() with nothing stored falls back to the detected tier, and a stored
// choice still wins over it.
const { settings } = await import(js('options.js'));
const base = { roster: { titan: {} }, quality: { low: {}, medium: {}, high: {} }, scenes: [{ id: 'free' }], missions: [], cities: {}, newSeed: () => 7 };
assert.equal(settings({}, {}, base).opt.quality, 'low', 'no stored quality takes the tier');
assert.equal(settings({ quality: 'high' }, {}, base).opt.quality, 'high', 'stored quality wins');
assert.equal(settings({}, {}, base).opt.auto, true, 'a new player starts on Auto');
assert.equal(settings({ quality: 'high' }, {}, base).opt.auto, false, 'a preset stored before Auto existed stays fixed');
assert.equal(settings({ quality: 'low', auto: true }, {}, base).opt.auto, true);
assert.deepEqual([30, '60', 45, null].map(fps => settings({ fps }, {}, base).opt.fps), [30, 60, 0, 0]);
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
