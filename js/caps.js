// Capability detection: the real GPU behind a throwaway WebGL2 context, the
// WebGPU device, the NPU, and the quality tier they are strong enough for.
// Every step degrades to a recorded absence, so an absent API is a clean
// fallback and never a throw.

// The extensions the picture pipeline and the GPU-loss recovery lean on.
const PROBES = ['WEBGL_debug_renderer_info','WEBGL_provoking_vertex','EXT_color_buffer_float','EXT_color_buffer_half_float','EXT_texture_filter_anisotropic','WEBGL_lose_context'];
const MOBILE = /adreno|mali|immortalis|xclipse|powervr|apple (?:gpu|a\d)|intel.*hd/i;
// Drawn by the processor, not a graphics chip.
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;
// Phone and board chips that miss a playable frame rate above the low preset.
const SMALL = /adreno[^\d]*(?:[2-5]\d\d|6[01]\d)\b|mali-(?:[2-4]\d\d|t\d|g3\d|g5[127])|powervr|apple a(?:[7-9]|1[0-2])\b|videocore|vivante|tegra/i;
const DISCRETE = /rtx|geforce|quadro|radeon\s+(?:rx|pro)|\barc(?:\s*\([^)]*\))?\s+[ab]\d{3,4}\b/i;
const APPLE_M = /apple\s+m\d+/i;
const INTEGRATED = /intel.*(?:uhd|iris|arc|graphics)|amd.*(?:radeon.*graphics|vega)|radeon\s+\d{3,4}m\b/i;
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
    try { adapter = await nav.gpu.requestAdapter({powerPreference:'high-performance'}); } catch { /* no adapter */ }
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

function gpuClass(caps) {
  const gpu = String(caps?.renderer || '');
  if (SOFTWARE.test(gpu)) return 'software';
  if (DISCRETE.test(gpu)) return 'discrete';
  if (APPLE_M.test(gpu)) return 'apple';
  if (SMALL.test(gpu)) return 'small';
  if (MOBILE.test(gpu) || INTEGRATED.test(gpu)) return 'integrated';
  return 'unknown';
}

// CPU core count does not identify a graphics card: a small host CPU can still
// drive a strong one. It does date a machine with integrated graphics, which
// shares that processor's age, memory and power.
const old = (c,kind) => kind === 'integrated' && Number(c.cores) > 0 && Number(c.cores) <= 4;
export function gpuTier(caps) {
  const c = caps || {}, mem = Number(c.deviceMemory) || 0;
  if (mem > 0 && mem <= 4) return 'low';
  const kind = gpuClass(c);
  if (kind === 'software' || kind === 'small' || old(c,kind)) return 'low';
  return kind === 'discrete' || kind === 'apple' ? 'high' : 'medium';
}

export function gpuTierReason(caps) {
  const c = caps || {}, mem = Number(c.deviceMemory) || 0;
  if (mem > 0 && mem <= 4) return 'Low: the browser reports 4 GB of system memory or less.';
  const kind = gpuClass(c);
  if (kind === 'software') return 'Low: the browser is drawing without a graphics chip. Turn on hardware acceleration in its settings.';
  if (kind === 'small') return 'Low: an entry-level mobile graphics chip was recognized.';
  if (old(c,kind)) return 'Low: integrated graphics with four processor threads or fewer.';
  if (kind === 'discrete') return 'High: a discrete GPU was recognized.';
  if (kind === 'apple') return 'High: Apple M-series graphics were recognized.';
  if (kind === 'integrated') return 'Medium: integrated or mobile graphics were recognized.';
  return 'Medium: the renderer is unknown, so the conservative default is used.';
}

// 4x MSAA is restricted to recognized discrete GPUs that report at least four
// samples. Integrated GPUs may still get the High preset, but not its MSAA cost.
export function highMsaa(caps) {
  const c = caps || {}, gpu = String(c.renderer || ''), samples = Number(c.maxSamples) || 0;
  return gpuTier(c) === 'high' && DISCRETE.test(gpu) && samples >= 4 ? 4 : 0;
}

// Laptops with two graphics chips often give the browser the weaker one. WebGPU
// can see the stronger one, so its maker's name is returned when they differ.
export function idleGpu(caps) {
  const maker = /nvidia|amd/i.exec(String(caps?.webgpu?.vendor || ''))?.[0];
  return maker && gpuClass(caps) === 'integrated' && !new RegExp(maker,'i').test(caps.renderer) ? maker.toUpperCase() : '';
}
