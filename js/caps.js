// Capability detection: the real GPU behind a throwaway WebGL2 context, the
// WebGPU device, the NPU, and the quality tier they are strong enough for.
// Every step degrades to a recorded absence, so an absent API is a clean
// fallback and never a throw.

// The five extensions the picture pipeline and the GPU-loss recovery lean on.
const PROBES = ['WEBGL_debug_renderer_info','WEBGL_provoking_vertex','EXT_color_buffer_float','EXT_texture_filter_anisotropic','WEBGL_lose_context'];
const MOBILE = /adreno|mali|powervr|intel.*hd/i; // phone and laptop integrated parts
const DISCRETE = /rtx|radeon rx|apple m|geforce|arc/i; // cards and Apple silicon
let cached;

// Synchronous read, cached for the menu: unmasked renderer and vendor, the
// texture and MSAA limits, the probe set and the machine shape, then
// loseContext() so the throwaway canvas never crowds out the game's context.
export function detectSync() {
  if (cached) return cached;
  const caps = {renderer:'',vendor:'',maxTexture:0,maxSamples:0,ext:{},deviceMemory:0,cores:0,isolated:false,secure:false};
  for (const name of PROBES) caps.ext[name] = false;
  try {
    const nav = typeof navigator === 'undefined' ? null : navigator;
    caps.cores = Number(nav?.hardwareConcurrency) || 0;
    caps.deviceMemory = Number(nav?.deviceMemory) || 0;
    caps.isolated = globalThis.crossOriginIsolated === true;
    caps.secure = globalThis.isSecureContext === true;
    const gl = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('webgl2');
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        caps.renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '');
        caps.vendor = String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) ?? '');
      }
      caps.maxTexture = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 0;
      caps.maxSamples = Number(gl.getParameter(gl.MAX_SAMPLES)) || 0;
      for (const name of PROBES) caps.ext[name] = !!gl.getExtension(name);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch { /* a failed probe leaves the field at its empty default */ }
  return (cached = caps);
}

// Asynchronous probe: the WebGPU adapter, its info and a device, then the
// device type the ML context lands on, preferring npu over gpu over cpu.
// API presence is recorded apart from success, so a browser without navigator.gpu
// or navigator.ml keeps the record and never crashes.
export async function detectAsync() {
  const caps = {...detectSync(), webgpu:{api:false,adapter:false,device:false,vendor:'',architecture:''}, ml:{api:false,device:null}};
  const nav = typeof navigator === 'undefined' ? null : navigator;
  // Each WebGPU step has its own guard: a missing adapter still records info
  // about the API, a device that refuses still keeps the adapter.
  caps.webgpu.api = !!nav?.gpu?.requestAdapter;
  if (caps.webgpu.api) {
    let adapter = null;
    try { adapter = await nav.gpu.requestAdapter(); } catch { /* no adapter */ }
    caps.webgpu.adapter = !!adapter;
    if (adapter) {
      try {
        const info = adapter.info ?? (adapter.requestAdapterInfo ? await adapter.requestAdapterInfo() : null);
        caps.webgpu.vendor = String(info?.vendor ?? '');
        caps.webgpu.architecture = String(info?.architecture ?? '');
      } catch { /* no adapter info */ }
      try {
        const device = await adapter.requestDevice();
        caps.webgpu.device = !!device;
        device?.destroy?.();
      } catch { /* no device */ }
    }
  }
  caps.ml.api = typeof nav?.ml?.createContext === 'function';
  if (caps.ml.api) for (const deviceType of ['npu','gpu','cpu']) {
    try {
      const ctx = await nav.ml.createContext({deviceType});
      caps.ml.device = ctx?.deviceType ?? deviceType;
      ctx?.destroy?.();
      break;
    } catch { /* try the next device type */ }
  }
  return caps;
}

// The tier the detected machine can run: a known small machine is low, mobile
// integrated and unknown renderers sit in the middle, a discrete GPU with room
// to spare is high. Unknown cores or memory are not evidence of a small machine.
export function gpuTier(caps) {
  const c = caps || {}, cores = Number(c.cores) || 0, mem = Number(c.deviceMemory) || 0;
  if ((cores > 0 && cores <= 4) || (mem > 0 && mem <= 4)) return 'low';
  const gpu = String(c.renderer || '');
  if (MOBILE.test(gpu)) return 'medium';
  if (DISCRETE.test(gpu)) return 'high';
  return 'medium';
}

// F9 clamps a tier's MSAA to zero wherever a 4x resolve is not worth its cost:
// everything that is not a discrete GPU with room to spare.
export function weakGpu(caps) {
  return gpuTier(caps) !== 'high';
}

// The sample count the high tier may ask for. The rule lives here, beside the
// tier it is derived from, so it can be asserted without a document; main.js
// applies it to QUAL.high.msaa. On the Adreno X1-45 this pass measured the 4x
// resolve cost ~8 ms a frame on top of a high preset that was already over
// budget, so weakGpu() returning true means High runs at msaa 0 — and the
// Graphics panel says so (main.js drawSettings()).
export function highMsaa(caps) {
  return weakGpu(caps) ? 0 : 4;
}
