// GPU timing for the quality pass: a WebGPU benchmark that only runs on a
// device it really created, the WebGL2 disjoint timer behind one smoothed
// reader, and the chain that takes whichever answers first. Nothing here
// swaps the renderer — the game keeps drawing through WebGL2, whose GLSL
// onBeforeCompile materials a WebGPURenderer cannot run — and no step
// decides by an API name being present: each is attempted and every
// failure answers null.

// Kernel shape: one storage u32 per thread, GROUP-sized workgroups, OPS
// rounds of integer work per thread, so the measured time tracks the
// device rather than the dispatch count.
const THREADS = 16384, GROUP = 64, OPS = 64;
const KERNEL = `
@group(0) @binding(0) var<storage, read_write> data: array<u32>;
@compute @workgroup_size(${GROUP})
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  var x = id.x + 1u;
  for (var i = 0u; i < ${OPS}u; i = i + 1u) { x = x * 1664525u + 1013904223u; }
  data[id.x] = x;
}`;
// Each finished reading moves the average a quarter of the way towards it.
const SMOOTH = .25;

// The WebGPU benchmark: the adapter and the device both have to be really
// created before a single kernel runs, and every later failure — a refused
// shader, a submit that never comes back — answers null instead of a
// number. Timing prefers a timestamp-query pass when the device carries
// the feature and falls back to the queue's onSubmittedWorkDone latency
// otherwise; no launch flag is assumed to produce either. score is nominal
// kernel work per millisecond, ms the measured dispatch time.
export async function benchmarkGpu() {
  const nav = typeof navigator === 'undefined' ? null : navigator;
  let adapter = null;
  try { adapter = await nav?.gpu?.requestAdapter?.(); } catch { /* blocked or missing */ }
  if (!adapter) return null;
  let device = null;
  try {
    const stamp = typeof adapter.features?.has === 'function' && adapter.features.has('timestamp-query');
    try { device = await adapter.requestDevice(stamp ? { requiredFeatures: ['timestamp-query'] } : undefined); }
    catch { device = stamp ? await adapter.requestDevice() : null; } // a refused feature still leaves a plain device
  } catch { return null; }
  if (!device) return null;
  try { return await runKernel(device); }
  catch { return null; }
  finally { try { device.destroy?.(); } catch { /* already gone */ } }
}

// One dispatch: a timestamp-query pair around the pass when the device has
// the feature, the queue's completion latency when it does not. Both paths
// throw back into benchmarkGpu's null rather than returning a partial number.
async function runKernel(device) {
  const module = device.createShaderModule({ code: KERNEL });
  const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint: 'main' } });
  const data = device.createBuffer({ size: THREADS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
  const bind = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: data } }] });
  const encode = stamp => {
    const enc = device.createCommandEncoder();
    const pass = enc.beginComputePass(stamp ? { timestampWrites: stamp } : undefined);
    pass.setPipeline(pipeline); pass.setBindGroup(0, bind); pass.dispatchWorkgroups(THREADS / GROUP); pass.end();
    return enc;
  };
  let ms = null;
  if (typeof device.features?.has === 'function' && device.features.has('timestamp-query')) {
    try {
      const qs = device.createQuerySet({ type: 'timestamp', count: 2 });
      const enc = encode({ querySet: qs, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 });
      const resolve = device.createBuffer({ size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
      const read = device.createBuffer({ size: 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
      enc.resolveQuerySet(qs, 0, 2, resolve, 0);
      enc.copyBufferToBuffer(resolve, 0, read, 0, 16);
      device.queue.submit([enc.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      const t = new BigUint64Array(read.getMappedRange());
      const ns = Number(t[1] - t[0]);
      read.unmap();
      ms = ns / 1e6;
    } catch { ms = null; }
  }
  if (!(ms > 0)) {
    const t0 = performance.now();
    device.queue.submit([encode().finish()]);
    await device.queue.onSubmittedWorkDone();
    ms = performance.now() - t0;
  }
  if (!(ms > 0)) return null;
  return { score: Math.round(THREADS * OPS / ms), ms };
}

// The WebGL2 disjoint timer behind one smoothed reader. Each gpuMs() call
// closes the open TIME_ELAPSED query, folds every finished reading into an
// exponential moving average — disjoint readings are dropped, not folded —
// and opens the next one. No extension or a failed context answers null
// from initGlTimer; a reader with no finished reading yet answers null
// too, which callers have to accept.
export function initGlTimer(renderer) {
  let gl = null;
  try { gl = renderer?.getContext?.() ?? null; } catch { return null; }
  const ext = gl?.getExtension?.('EXT_disjoint_timer_query_webgl2');
  if (!gl || !ext) return null;
  let open = null, smooth = null;
  const pending = [];
  return function gpuMs() {
    try {
      if (open) { gl.endQuery(ext.TIME_ELAPSED_EXT); pending.push(open); open = null; }
      for (let i = pending.length - 1; i >= 0; i--) {
        const q = pending[i];
        if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) continue;
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) {
          const ms = Number(gl.getQueryParameter(q, gl.QUERY_RESULT)) / 1e6;
          if (Number.isFinite(ms) && ms >= 0) smooth = smooth == null ? ms : smooth + (ms - smooth) * SMOOTH;
        }
        gl.deleteQuery(q);
        pending.splice(i, 1);
      }
      open = gl.createQuery();
      if (open) gl.beginQuery(ext.TIME_ELAPSED_EXT, open);
    } catch { /* a lost context stops the timer; the last reading stands */ }
    return smooth;
  };
}

// The chain the game asks for a frame time: the WebGPU bench reading when
// a device was really created, the WebGL disjoint timer when the extension
// answers, null when neither does. Each step is attempted for real — no
// API name is tested to decide which branch runs.
export async function initGpuTimer(renderer) {
  const bench = await benchmarkGpu();
  if (bench) { const ms = bench.ms; return () => ms; }
  return initGlTimer(renderer);
}
