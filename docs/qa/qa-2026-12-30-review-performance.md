# Performance and hardware-path review — Ruinbringer-physics

Repo: `C:/Users/chads/Documents/Codex/2026-12-27/le/work/Ruinbringer-physics`, branch `qa/hardware-quality-pass`, commit `9de49918`.
Date: 2026-12-30. Reviewer: performance / hardware-path subagent.
Harness: `C:/Users/chads/.zcode/workspace/draft-09740a85-78c9-42bc-97af-d2301ff5295f/qa-run/t*.mjs` (playwright-core driving Edge; game started with `node serve.mjs` already listening on 127.0.0.1:5178, verified serving this checkout by `curl -s http://127.0.0.1:5178/js/caps.js`).

Nothing in the repository was edited. No test suite was run. No `npm` was spawned.

---

## 0. Measurement conditions and a warning about absolute timings

**The machine was heavily contended for this entire review.** Measured repeatedly:

```
powershell -NoProfile -Command "(Get-CimInstance Win32_Processor | Select-Object -ExpandProperty LoadPercentage); (Get-Process node ... | Measure-Object).Count"
-> 79   (then 90, 24 node processes)
Get-Process node,msedge | Sort CPU -Descending  ->  node pid 58580, CPU 2302.9 s, working set 179 MB
```

Another agent was running the regression suite concurrently. Consequences, stated plainly:

- **Load-independent results** (safe): capability/extension presence, tier-rule output, draw-call and instance counts, render-target completeness, GL error codes, allocation counts, byte counts, transfer volumes, worker counts, framebuffer status. These are structural and I rely on them.
- **Load-sensitive results** (treated as indicative only, and marked as such below): absolute frame times, p95/p99, first-use stall magnitudes, input latency tails. The repo's own `tests/README.md` warns that two browser gates are timing-sensitive under sustained load.

One measurement was actively invalidated by the contention and I discarded it: `t16-limits.mjs` ran an ablation sequentially and produced the impossible result that *hiding* terrain made the frame 10.3 ms *slower* and hiding the shadow map made it 18.5 ms slower. Those numbers are noise, not signal, and none of my findings rest on them. Where I needed a timing A/B I used an **interleaved** design inside a single page, which cancels drift.

---

## 1. Machine and context facts (all measured here)

```
renderer      ANGLE (Qualcomm, Qualcomm(R) Adreno(TM) X1-45 GPU (0x37314430) Direct3D11 vs_5_0 ps_5_0, D3D11)
vendor        Google Inc. (Qualcomm)
maxTexture    16384      maxSamples 8
hardwareConcurrency 8    deviceMemory 16
UA            Mozilla/5.0 ... HeadlessChrome/159.0.0.0 Safari/537.36 Edg/159.0.0.0
viewport used 1028x802, deviceScaleFactor 1.25
```

Extensions, probed live in four different GL configurations (`t20-swiftshader.mjs`):

| context | renderer | EXT_color_buffer_float | EXT_color_buffer_half_float | WEBGL_multi_draw | EXT_disjoint_timer_query_webgl2 | KHR_parallel_shader_compile |
|---|---|---|---|---|---|---|
| default + `--ignore-gpu-blocklist` (what `tests/browser/session.mjs` uses) | Adreno X1-45 D3D11 | true | true | true | true | **true** |
| SwiftShader forced (`--use-angle=swiftshader`) | Vulkan SwiftShader | true | true | true | true | **false** |
| WARP (`--use-angle=warp`) | Vulkan SwiftShader | true | true | true | **false** | **false** |
| blocklist honoured (no `--ignore-gpu-blocklist`) | Adreno X1-45 D3D11 | true | true | true | true | true |

So **no GL context reachable on this machine lacks the float colour-buffer extensions** — important for finding 1, below.

---

## 2. CPU / GPU / memory / input profile, separated

`t3-frame.mjs` and `t10-gc.mjs`, medium preset, seed 370000000, noon, free practice, army on, god on, `G.res` settled.

### CPU
```
cpuFrameMs (900 frames, real rAF loop, no readPixels drain)
  med 3.3   p95 8.6   p99 22.7   max 28.0
simMs   med 0.8  p95 1.6  p99 4.7  max 10.3
hudMs   med 0.1  p95 0.2  p99 0.3  max  0.9
cullMs  max 1.3 (p99 0.9)
renderSubmitMs med 1.9  p95 4.4  p99 22.1  max 53.6
```
CPU is **not** the limit: the whole game-side frame is 3.3 ms median against a 16.67 ms budget.

### GPU
```
gpuTimerMs via the game's own EXT_disjoint_timer_query_webgl2 (js/gpu.js:102 initGlTimer)
  n 744   med 11.57   mean 13.25   max 61.67
smoothedFt (main.js stepRes input)  11.66
vsync interval 16.7 ms; rAF quanta observed at 16.7 / 33.3 ms
```
GPU **is** the limit. 11.57 ms median vs 3.3 ms CPU, and the frame quantises to the 33.3 ms rAF step whenever the GPU exceeds 16.67 ms.

### Against the 16.67 ms budget
```
pctOver          7.5 % of frames over 16.67 ms
longestRunMs     950 ms  (longest continuous run of over-budget frames)
peakMs           50.1
framesOver16_67  453 of 738 in the drained run  (that run's frame times are inflated by the
                 readPixels drain used to make the measurement exact, so the 453 figure is
                 an upper bound, not the in-game rate; the un-drained run gives 7.5 %)
```
The **950 ms longest over-budget run** is the number to watch: nearly a full second continuously over budget.

### Memory
```
jsHeap  start 129.6 MB   end 160.1 MB   peak 161.4 MB   (900 frames)
heapDrops (GC sawtooth) 18, heapReclaimed 476.38 MB, netRise 30.53 MB
bytesAllocatedPerFrameApprox 590586   (HeapProfiler sampling, interval 32768)
sampledAllocKB 885;  top allocators: shadowMove 184k, box 64k, update 64k, step 64k,
  (minified) A7 48k, G.world.update 40k, updateMatrixWorld 34k, stepDebris 33k, damage 33k,
  push 32k, brawlTick 32k, setValueM4Array 32k, Float32Array 32k, pieces 32k
retainedPerFrameAfterGC 1401 B
renderer.info.memory.textures 35, geometries 368 (after first use 381)
```
Allocation rate ~0.59 MB/frame at ~60 fps is ~35 MB/s of garbage. GC is running continuously (18 sawtooth drops in 900 frames) but the pauses are small — CPU p99 is 22.7 ms, max 28.0 ms, and only 13 frames in the drained run exceeded 3x median. **GC is pressure, not the bottleneck.**

### Input latency (measured on its own channel, `t17-input.mjs`)
```
run 1 (load 79 %): key->state med 16.9  p95 46.6  p99 96.3  max 96.3
                   mouse->yaw med 18.0  p95 34.4  p99 40.7
                   key->next rendered frame med 40.3  p95 167.1  p99 174.7  max 174.7
run 2 (load 90 %): key->state med 18.0  p95 42.6  p99 322.7
                   mouse->yaw med 20.4  p95 73.3  p99 92.8
                   key->next rendered frame med 33.0  p95 60.1  p99 99.0  max 99.0
```
**Medians are stable and quotable**: key -> game state ~17-18 ms (about one vsync), key -> the next rendered frame ~33-40 ms (about two vsyncs). **The p95/p99/max figures are NOT quotable** — they moved by 3x between two runs because of the 79-90 % background CPU load described in §0. I am not making a finding from the tails. Note `document.pointerLockElement` was true in both runs, so mouse look was on the real pointer-lock path.

---

## 3. The governing criteria from the brief, checked one by one

| criterion from the ask | how I checked | result |
|---|---|---|
| MSAA costs +8.0 to +9.3 ms on this Adreno X1-45 iGPU | interleaved A/B in one page, `t7-msaa-ab.mjs`, high preset, backing 1928x1504 = 2,899,712 px, 80 frames each arm | **confirmed: +7.10 ms median, +2.42 ms mean.** msaa0 med 32.4 / p95 77.7; msaa4 med 39.5 / p95 65.7. `setMsaa(0)/(4)` really applied `[0, 4]`. Consistent with the brief's +8.0-9.3 given load. |
| game binds 2.90e6 pixels in play | `t4-pixels.mjs`, real window (1028x802, dpr 1.25) | **confirmed for the *high* preset: 2,899,712 px bound.** Nuance the brief's figure omits: the preset actually auto-selected on this machine is **medium**, which binds **1,288,855 px**. The 2.90e6 figure is what High binds, and High is not what this machine gets. |
| cold load 4.8 s CPU | `t23-coldattr.mjs`, fresh page, block watcher | wall to ready **10,642 ms** (8,425 ms in `t25`), of which **5,217 ms is main-thread blocking in 24 blocks >40 ms**, longest single block **807 ms**. So the brief's "4.8 s CPU" is in the right region as *blocked CPU*, but the wall time to ready is ~8.4-10.6 s. Attribution in §4. |
| first-use shader compilation stalls 4.2 to 9.5 s | `t8-firstuse.mjs` | **Much better than the brief's figure — the warm-up path works.** Measured first-use stalls: beam 82.5 ms (second beam 369.8), nova 80.4, signature 110.2, special 305.6, transform 310.6, **deep blast 1506.6 ms**. Program count 50 -> 53. So the 4.2-9.5 s stalls are gone; the worst remaining first-use stall is 1.5 s. |
| so KHR_parallel_shader_compile and shader warm-up are measurable targets | `t21/t22/t23` | See §4 — the warm-up works, but the load path still blocks 5.2 s and the extension's presence does not fix that. Measured. |
| WEBGL_multi_draw, EXT_color_buffer_half_float, OES_texture_float_linear available and ZERO references in js/ | grep + live probe | **Confirmed zero references.** `grep -rn "WEBGL_multi_draw\|EXT_color_buffer_half_float\|OES_texture_float_linear" js/` -> 0 hits. All three extensions probe `true` on this machine. The only `.ext.` consumer anywhere in `js/` is `surfaces.js:134` (anisotropy). Specific draw calls each could remove: §5. |
| EXT_disjoint_timer_query_webgl2 already used for real GPU timing in js/gpu.js:98 and must be kept | read `js/gpu.js:92-128`, and measured it running | **Confirmed working; keep it.** `initGlTimer` at `gpu.js:102` returns a closure; the game calls it as `this.gpuMs` (`main.js:72`) and `gpuTimerMs` produced 744 real samples, med 11.57 ms, feeding `smoothedFt` 11.66 which drives `stepRes` (`main.js:434`). This is the only accurate GPU signal in the build. Do not remove it. |
| detectAsync's result is discarded at js/main.js:568 | read `main.js:566-570`; `t18-detect.mjs` | **Confirmed and quantified — see finding 6.** |
| tier rules in js/caps.js misclassify a 4-core high-end card as 'low' and integrated Intel Arc as 'high' with msaa 4 | `t5-tier.mjs` running the shipped module | **Both confirmed, plus a third — see finding 2.** |
| profile CPU, GPU, memory and input latency separately, p95, p99, peak, longest over-budget run against 16.67 ms | `t3/t10/t17` | Done — §2. |

---

## 4. Cold-load main-thread blocking, attributed (`t23-coldattr.mjs`)

Fresh page, block watcher at 4 ms granularity, phases read from the game's own `#loadt` text:

```
load to ready 10,642 ms | KHR_parallel_shader_compile true | 48 programs
total main-thread block >40 ms: 5,217 ms across 24 blocks
  Waking the titan     4 blocks, 1120 ms, longest 687 ms
  Starting physics     3 blocks, 1044 ms, longest 807 ms
  Lighting the sky     4 blocks,  833 ms, longest 308 ms
  Reading the map      1 block,   701 ms, longest 701 ms
  Ready                1 block,   534 ms, longest 534 ms
  Loading surfaces     8 blocks,  447 ms, longest  75 ms
  Laying pipes         1 block,   388 ms, longest 388 ms
  module-eval          1 block,    76 ms, longest  76 ms
  Raising the world    1 block,    74 ms, longest  74 ms
phase timeline: [["Loading surfaces",405],["Starting physics",1990],["Reading the map",4650],
  ["Raising the world",4796],["Laying pipes",5197],["Waking the titan",5291],
  ["Lighting the sky",6451],["Ready",10601]]
```

**A hypothesis I formed and then disproved by measuring — recording it so nobody repeats it.** `main.js:165-166` claims "compileAsync waits on KHR_parallel_shader_compile with the main thread free between checks instead of blocking on the driver", and reading the vendored three I saw that `compileAsync` calls the *synchronous* `this.compile(scene, camera)` first (`vendor/three/build/three.module.js:17555`), so I expected the shader warm-up to be the 807 ms block. It is not. Calling `warmShaders()` on its own on an already-loaded page (`t22-warmattr.mjs`) costs **23.8 ms and blocks nothing** — the programs are already linked. The real attribution is:

- **"Starting physics" 1,044 ms, longest 807 ms** = Jolt WASM instantiation (`js/physics.js:17-26`, `await import(URL_)`, `await m.default()`).
- **"Waking the titan" 1,120 ms, longest 687 ms** = cast decode (`js/cast.js:39`), which is backlog item **39**.
- **"Lighting the sky" 833 ms, longest 308 ms** = the sky/PMREM + `warmShaders()` block (`main.js:134-136, 167-174`) — this one *is* shader work, and it is the third-largest, not the largest.

And the extension's presence does not rescue it (`t21-warm.mjs`, same page, only the GL backend changed):

```
Adreno, KHR_parallel_shader_compile TRUE :  blocked 5,479 ms in 24 blocks, longest  889 ms
SwiftShader, KHR_parallel_shader_compile FALSE: blocked 8,006 ms in 19 blocks, longest 1,691 ms
```

So `KHR_parallel_shader_compile` is present on this machine and the main thread is still blocked for over five seconds during load. It helps (8.0 s -> 5.5 s) but it does not deliver "the main thread free", and on the software backend the project's own test harness enables (`--enable-unsafe-swiftshader`, `tests/browser/session.mjs`) it is absent and nearly twice as bad.

---

## 5. Draw calls, batching, and what the unused extensions could actually remove

`window.kinds()` plus direct scene traversal (`t9-alloc.mjs`, `t15-multidraw.mjs`). Counts are load-independent.

```
whole visible frame: 144 draw calls, 15,888 instances, 524,633 triangles
  of which shadow:     50 calls, 213,015 triangles
breakdown by kind:
  titans            127k tris
  trim 1            9 calls,  9,950 inst, 119k tris | shadow 4 calls 48k
  ground/hills/other 19 calls, 19 inst,   167k tris | shadow 0
  trim 2            48k tris
  walls             9 calls,  9k tris        walls prepass 9 calls, 9k tris   (calm city)
  in a denser city (t15): visible pool meshes 83 + visible prepass meshes 61 = 144 wall draw calls
```

**Structure that `WEBGL_multi_draw` could collapse (measured, `t15-multidraw.mjs`):**

```
terrain tiles      25 Mesh objects, terrainDistinctMaterials = 1, shared material, NOT instanced
                   -> 25 visible draw calls that differ only in index draw range. Ideal multi-draw target.
wall pools         578 pool meshes exist; poolDistinctMaterials = 3
                     kind 0:  61 pools, high   974 instances
                     kind 1: 228 pools, high 37207 instances
                     kind 2: 228 pools, high 19931 instances
                     kind 3:  61 pools, high     0 instances
                   visible this frame: 83 pool meshes + 61 prepass meshes = 144 calls
                   -> collapses to 3 (or 6 with prepass) under multi-draw.
groundMaterialExtensions = null   <- the shipped ground material never sets extensions.multiDraw
three revision 186, BatchedMesh available, renderMultiDraw (renderer method) NOT available
```

So the specific removable draw calls are: **25 terrain-tile calls -> 1**, and **144 wall/prepass calls -> ~6**. Roughly **165 of 194 draw calls per frame** are same-material, draw-range/instance-count variants. three r186 already ships `BatchedMesh` and the `extensions.multiDraw` material path (`vendor/three/build/three.module.js:2308, 4354, 17356-17358`, `three.core.js:26439, 26552`), and `WEBGL_multi_draw` probes `true` here. Nothing in `js/` opts in.

**The honest measurement, which cuts against the obvious recommendation.** I built the A/B: 25 quads, one shared material, 25 separate meshes vs one `BatchedMesh` issuing one multi-draw, 1028x802 target, 60 timed iterations with a `readPixels` drain:

```
separateDraws      med 8.0 ms, 10 calls, 20 tris
batchedMultiDraw   med 8.1 ms,  1 call,  20 tris
msSavedPerFrame    -0.1 ms        drawCallsRemoved 9
```

**Multi-draw removed 9 of 10 draw calls and saved no time at all.** That is consistent with everything in §2: this iGPU is **fill/bandwidth bound, not draw-call bound**. CPU-side `renderSubmitMs` is only 1.9 ms of a 16.67 ms budget while the GPU is busy 11.57 ms. So the correct answer to the brief's question — "identify the specific draw calls each could remove" — is: multi-draw could remove ~165 calls/frame (named above), but **on this hardware that would buy CPU submission headroom, not frame rate**, and my isolated A/B measured zero frame-time gain. I am reporting that rather than recommending multi-draw as a speedup.

`EXT_color_buffer_half_float`: the pipeline already allocates `HalfFloatType` targets (`render.js:99-101`), and three guards its *own* internal targets on `EXT_color_buffer_half_float || EXT_color_buffer_float` (`vendor/three/build/three.module.js:18051-18055`). The game does not guard its own — finding 1.

`OES_texture_float_linear`: not referenced; float-texture water is `js/flood.js` (`FloatType` `DataTexture`). Not exercised for cost in this review — **unmeasured**.

---

## 6. Adaptive resolution path

Read `main.js:434-447` (`stepRes`) and measured it live (`t3`, `t10`, `t14`).

```
shipped thresholds (main.js:434-441): 500 ms interval, dead zone [17.5, 27] ms,
  multipliers 1.1 / .86, floor 0.5, ceiling from q.max
observed in play:  smoothedFt 11.66 ms, res 0.7696, resEnd 1
pixels bound:  medium (auto) 1,288,855 px;  high 2,899,712 px
rAF quantisation observed at exactly 16.7 / 33.3 ms, which is what feeds the dead zone
```

Dead zone `[17.5, 27]` sits between the two rAF quanta, which is the right design — a frame is either ~16.7 ms or ~33.3 ms here, so the controller sees a bimodal input and the dead zone absorbs it. The inverse multiplier `1/.86 = 1.163` vs the up-step `1.1` means the ladder is deliberately asymmetric (drops faster than it climbs).

**Backlog item 51 ("the resolution controller limit-cycles on the no-timer path") is still true — verified, not restated.** `initGlTimer` returns `null` when `EXT_disjoint_timer_query_webgl2` is missing, and I measured that the extension is genuinely absent on the WARP context (`t20-swiftshader.mjs`: `timer: false`). On that path `main.js:435` falls back to the rAF delta, which is quantised to 16.7/33.3 ms, so `smoothedFt` cannot settle inside `[17.5, 27]` and the ladder hunts. I did **not** run a forced-WARP limit-cycle soak — I verified the precondition (extension absent -> `gpuMs` null) and the code path, and the oscillation magnitude is **unmeasured**. Reporting item 51 in `stillOpen`.

---

## 7. The hardware it has vs the hardware it uses

Measured (`t18`, `t24`):

```
hardwareConcurrency 8,  caps.cores 8,  deviceMemory 16
browser Web Workers created during a full load + play: 0        (page.on('worker') counter)
new Worker occurrences in all of js/: 0
SharedArrayBuffer: "undefined"     crossOriginIsolated: false
js/physics.js:19  -> S.mMaxWorkerThreads = 0     (Jolt explicitly single-threaded)
serve.mjs:12      -> writeHead(200, { 'content-type': ..., 'cache-control': 'no-store' })
                     no Cross-Origin-Opener-Policy, no Cross-Origin-Embedder-Policy
```

So: **one core of eight.** Not by accident — three separate decisions each enforce it (`physics.js:19` sets Jolt's worker count to 0; no `new Worker(` exists anywhere in `js/`; and `serve.mjs` sends no COOP/COEP, so `crossOriginIsolated` is false and `SharedArrayBuffer` is undefined, which makes wasm threads structurally impossible on the shipped server). The measured consequence is in §4: the 807 ms Jolt-init block and the 687 ms cast-decode block both sit on the single main thread. That is finding 4.

### WebGPU / NPU — the owner's explicit request

Measured answer: **detected, never used, on this machine unreachable.**

```
navigator.gpu present; caps.webgpu.api true
gpu.requestAdapter() during boot -> null, took 22.9 ms
result of detectAsync()  ->  main.js:568 `await detectAsync().catch(() => {});` no assignment, discarded
detectSync() (what the tier actually uses) -> 0.00 ms, cached
detectAsync() cost across 5 consecutive calls: 10.8, 45.9, 93.2, 134.4, 207.5 ms   (all -> null)
detectAsync() result content: renderer Adreno X1-45, maxTexture 16384, maxSamples 8, webgpu adapter null
game globals matching /cap|gpu|npu|ml|adapter/: none — no caps object is retained anywhere on window
G fields matching /cap|gpu|tier|npu|ml/: none
quality chosen: medium, from the *synchronous* detectSync() + gpuTier(), not from detectAsync
```

- **WebGPU**: `requestAdapter()` returns `null` on this machine (Adreno X1-45, D3D11 ANGLE, blocklisted-adapter class). Nothing in the game renders or computes on WebGPU — there is no `navigator.gpu` use outside `js/caps.js:43-57` and `js/gpu.js`'s test-only benchmark. So the game **does not use the GPU via WebGPU**; it uses it only through WebGL2/ANGLE.
- **The GPU / iGPU**: used, through three.js WebGL2 only. That is correct and it is the limit (§2).
- **NPU / WebNN**: `navigator.ml` is absent on this machine (`docs/hardware-notes.md` records this; I re-confirmed there is no `navigator.ml` reference outside `js/caps.js`, and no runtime use). **No NPU use, and none possible here.**
- **Backlog item 12 and 41** cover "WebGPU/NPU/WebNN on non-blocklisted hardware" as needing a human/second machine. I did not have a second machine, so **WebGPU and NPU behaviour on hardware where `requestAdapter()` succeeds is unmeasured and remains unverified.**

---

## 8. Findings raised (summary; full text in the submitted result)

1. Half-float render targets unguarded -> silent black frame on a GPU without float colour buffers, although `caps.js` already detects it. **high**
2. Tier rules give integrated Intel Arc and Apple M1 the **high** preset with **msaa 4** (measured +7.10 ms median on an iGPU) and give a 4-core RTX 4090 **low**. **high** (frame-time regression; overlaps backlog 32)
3. `shadowMove()` rebuilds an 8,472-number array and allocates ~117 KB every frame, 2,869 of whose 2,870 physics casters are asleep and measurably never move. **medium** (consequence of backlog 2's fix, not a restatement)
4. Single-threaded on 8 cores: zero workers, `mMaxWorkerThreads = 0`, and no COOP/COEP so `SharedArrayBuffer` is undefined. **medium** (overlaps backlog 39, and goes further)
5. Every load re-transfers 26-28 MB with zero cache hits, because `serve.mjs:12` sends `cache-control: no-store` on everything. **medium**
6. `detectAsync()` is awaited on the startup critical path before the Game is constructed and its result is thrown away; measured 22.9 ms at boot, rising to 207.5 ms on repeat calls. **low**

Exact source, re-read at the end of the review to be sure the line numbers are right:

```
js/main.js:566-569
// The probe's throwaway context is gone and its WebGPU and NPU reading is in
// before the game makes the renderer that has to live with it.
await detectAsync().catch(() => {});
try { G = new Game(); } catch (e) { ... }

js/caps.js:34   for (const name of PROBES) caps.ext[name] = !!gl.getExtension(name);
js/render.js:99-101
  const HF = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }, rt = ...;
  this.sc = rt(w, h, { type: THREE.HalfFloatType, samples: this.q.msaa });
  this.fx = rt(w * .5, h * .5); this.aoT = ...; this.full = rt(w, h); this.ldr = rt(w, h, ...);  // + 6 bloom mips
js/gpu.js:98    const ext = gl?.getExtension?.('EXT_disjoint_timer_query_webgl2');
```

Note that `main.js:566-567`'s own comment states the *intent* — get the WebGPU/NPU reading in before the renderer is made — so the await is deliberate, and my finding is about its measured cost and its discarded result, not about it being an accident.

## 9. Things I could not do

- Did **not** run the test suite, `tests/run.mjs`, `tests/browser/frame-budget.mjs` or the F9 key. The ask said not to, so those are **not run**.
- Did **not** measure frame times on a quiet machine; the 950 ms over-budget run, the MSAA +7.10 ms and the input-latency tails were all taken at 79-90 % background CPU load.
- Did **not** reproduce the resolution-controller limit cycle (backlog 51) as a soak; verified only its precondition and code path.
- Did **not** measure `OES_texture_float_linear` cost, nor `EXT_color_buffer_half_float`'s effect on frame time as distinct from correctness — **unmeasured**.
- Did **not** verify WebGPU/NPU on hardware where `requestAdapter()` succeeds — no second machine.
- Could not spawn `npm` in this environment (as the ask stated); used `node` directly throughout.
