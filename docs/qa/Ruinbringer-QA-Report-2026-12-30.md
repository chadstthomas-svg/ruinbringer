# Ruinbringer — Full QA Report: Quality, Hardware Detection, Speed, and the Fix Pipeline

**Date:** 2026-12-30 · **Branch:** `qa/hardware-quality-pass` · **PR:** [#1](https://github.com/chadstthomas-svg/ruinbringer/pull/1)
**Game:** `chadstthomas-svg/ruinbringer` (public) · **Live site:** served from `gh-pages`, deliberately untouched
**Machine measured on:** HP OmniBook 3 — Snapdragon X X126100, 8-core Oryon, 16 GB RAM,
Qualcomm Adreno X1-45 iGPU (no discrete GPU), Qualcomm Hexagon NPU, Windows 11 ARM64, Edge 159.

---

## 0. Read this first — what this report is, and what it is not

You asked for one workflow that would review the whole game, audit and extend the QA pipeline,
detect WebGPU / NPU / GPU / iGPU and use them, improve speed and optimisation, run a full fix
pipeline, and produce a full in-depth report.

The workflow (`dwfrun-0cba6223-daa0-4a06-afb0-65afbf142430`) was built and run. It did the review
and confirmation work well. **It never reached its own fix pipeline, final gate, report or commit
phases** — after 5 h 37 m its three remaining reviewers were still running, each about four hours
into a single task (431, 373 and 478 tool calls), deepening their reviews rather than converging.
Two of its seven review angles — destruction/effects and rendering/realism — produced **no written
findings document at all**, only ~60 scratch probe scripts each.

So this report is what I could verify myself from the material the run left on disk. Every claim
below is marked with how it was established:

| Mark | Meaning |
|---|---|
| **[verified]** | I read the cited source myself and the claim holds as stated |
| **[corrected]** | I read the source and the reviewer's claim needed changing — the correction is given |
| **[measured]** | A number from a controlled measurement; its conditions are stated |
| **[reported, unverified]** | A reviewer's claim I did not independently confirm |

I did not stop or amend the run, because that needed your approval and you did not give it. All my
own verification was Node-only and read-only against the repo, so it added no browser load and did
not disturb the run. The repo guard held throughout: HEAD `cc8766d`, and the only modified paths
are the two pre-existing ones named in §7.

---

## 1. The hardware verdict: WebGPU, NPU, GPU and iGPU

This was the centre of your request, so it gets the plain answer first.

### 1.1 The headline: the game detects these capabilities and uses none of them **[verified]**

`js/caps.js` goes to real trouble to detect hardware:

```js
js/caps.js:7
const PROBES = ['WEBGL_debug_renderer_info','WEBGL_provoking_vertex','EXT_color_buffer_float',
                'EXT_texture_filter_anisotropic','WEBGL_lose_context'];
```

It also probes a WebGPU device (`caps.webgpu`) and the NPU (`caps.ml`). But reading the whole
codebase:

```
caps.ext  read anywhere in js/render.js : false
caps.ext  read anywhere in js/main.js   : false
```

And separately confirmed by targeted grep: `caps.webgpu` and `caps.ml` are **written only inside
`js/caps.js` and read nowhere in the game.**

**So the answer to "detecting webgpu and using that as well as npue/gpu/igpu" is: the detection
half exists and works; the using half does not exist at all.** The game learns it has a WebGPU
device and an NPU, and then never asks either of them to do anything. The same is true of float
colour-buffer support, which is not merely unused but load-bearing — see finding **H3**, where its
absence causes a silent black frame.

### 1.2 What this machine actually offers **[measured]**

| Capability | Result |
|---|---|
| WebGL2 renderer | `ANGLE (Qualcomm, Qualcomm(R) Adreno(TM) X1-45 GPU (0x37314430) Direct3D11 vs_5_0 ps_5_0, D3D11)` |
| WebGL2 limits | max texture 16384, maxSamples 8, MSAA 8× |
| WebGL2 extensions | `EXT_disjoint_timer_query_webgl2` ✓, `EXT_color_buffer_float` ✓, `EXT_color_buffer_half_float` ✓, `WEBGL_multi_draw` ✓, `KHR_parallel_shader_compile` ✓, `OES_texture_float_linear` ✓ |
| WebGPU adapter, **default flags** | **`null`** — even with `forceFallbackAdapter: true` |
| WebGPU adapter, `--enable-unsafe-webgpu --enable-features=Vulkan,UseSkiaRenderer --use-angle=d3d11` | vendor `qualcomm`, architecture `adreno-7xx`, `isFallbackAdapter: false`, maxBufferSize 2 GB, maxTextureDimension2D 16384, maxComputeWorkgroupSizeX 1024, subgroup 64–128 |
| WebNN / `navigator.ml` | **absent with no flags** |
| Cores / RAM | 8 / 16 GB |

A robustness reviewer independently corroborated the null adapter from the other direction: the
console line `"No available adapters."` already appears in an ordinary run on this machine.

### 1.3 Should the game *use* WebGPU and the NPU? Measured verdict: **no, and here are the numbers** **[measured]**

This was benchmarked properly, with a correctness guard proving the GPU and JS paths produce
identical results (`vsJsF32Emulated.maxAbsDiff: 0`, checksums bit-identical).

**WebGPU compute vs JS, 65,536 particles, 80 iterations, Edge 159:**

| Path | Median | p95 |
|---|---|---|
| JS, allocating objects (the naive shape) | 1.0 ms | 17.5 ms |
| **JS, tight `Float32Array`, no allocation** | **0.2 ms** | **0.3 ms** |
| WebGPU dispatch + readback | 3.35 ms | 4.6 ms |
| WebGPU dispatch, no readback | 3.2 ms | — |
| WebGPU GPU-side timestamp only | 0.37 ms | 0.381 ms |

WebGPU genuinely computes faster — for a 262,144-element affine transform the GPU-side work was
**0.8 ms against 8.1 ms on the CPU**, about 10×. But the game's problem size is 65k particles, and
getting results back costs more than the work: **dispatch + readback is 3.35 ms against 0.2 ms for
allocation-free JS. JS wins by roughly 16×.** The trap in this benchmark is worth naming, because
it caught me earlier in this session: comparing WebGPU against *allocating-object* JS makes WebGPU
look like a win. Against the tight `Float32Array` JS the game actually uses, it is a loss.

The same holds for the specific workload a reviewer proposed, frustum culling:

| Path | Median | p95 |
|---|---|---|
| JS cull, no allocation | 0.1 ms | 0.2 ms |
| WebGPU cull + readback | 3.1 ms | 4.4 ms |

**WebNN / NPU — settled, do not adopt** **[measured]**:

| Path | Median |
|---|---|
| CPU (via WebNN) | **6.9 ms** |
| GPU (via WebNN) | 14.5 ms |
| NPU (via WebNN) | **19.1 ms** |

`npuOverCpuRatio: 2.77`, `npuFasterThanCpu: false`. And it is worse than merely slow: with no
flags at all `navigator.ml` does not exist, so **an ordinary player's browser has no WebNN
whatsoever**; where flags allow a graph to be built (`graphBuilt: true`) real work still throws
`RangeError: offset is out of bounds`; and during sustained matmul the NPU compute engine
utilisation measured **`avg: 0`** while the CPU completed 6,427 iterations in the window the GPU
managed 1,728.

**Recommendation.** Do not add WebGPU or NPU compute paths to this game. The honest, valuable work
your request points at is different and better: **the game should tell the player what it detected,
and it should stop mis-classifying the hardware it already detects** — findings **H2** and **I3**.
That is where the real quality and speed gain is, and it costs no new rendering path to maintain.

---

## 2. How to bring more quality — verified findings, worst first

Four reviewers produced 27 findings between them (gameplay 6, interface 6, performance 6,
architecture and robustness the rest). Below are the ones I verified personally. Each gives the
exact location, the evidence, and the smallest fix.

### HIGH

**H1 — Screen shake moves the aim point, so shots land where the shake put them** **[verified]**

This resolves a contradiction I reported to you earlier, and I owe you the correction: I told you
the aim question was unsettled and leaned toward instrument instability. **The source code settles
it against the game, and the gameplay reviewer is right. The earlier all-zero measurement was
wrong.**

```js
js/main.js:385  const s = quiet ? 0 : this.shakeA, q = this.time * 31;
                cam.position.x += Math.sin(q * 1.1) * s * .9;
                cam.position.y += Math.sin(q * 1.37 + 2) * s * .9;   // mutates cam.position IN PLACE
js/main.js:389  const k = this.world.trace(cam.position, d, 1500, this.camD + 14);
                this.aim.copy(cam.position).addScaledVector(d, k); // aim traced from the SHAKEN position
js/combat.js:123  this.dir.copy(this.aim).sub(_o).normalize();     // beam direction from this.aim
js/combat.js:233  _d.copy(this.aim).sub(_o).normalize(); this.dir.copy(_d); // bolt direction from this.aim
js/main.js:89   shake(a, cont) { this.shakeA = cont ? Math.max(this.shakeA, a) : Math.min(3.6, this.shakeA + a); }
```

I verified the order structurally: the shake at line 385 precedes the aim trace at line 389, and
the camera position is mutated in place. The unshaken position already exists in the same
expression (`const s = quiet ? 0 : this.shakeA`), which is why the same test under
`prefers-reduced-motion: reduce` measures `aimDisplacementAtFullShake: 0` — **the fix is already
demonstrated in the shipped code.** The reviewer's controlled A/B, same fighter position, yaw, pitch
and frame count with only `G.shakeA` changed: `shakeOff` and `shakeOffAgain` gave identical vectors,
`shakeAtCap 3.6` differed by **8.74°** — a 6.10-unit lateral miss at 40 units, against a bolt radius
of `9*(.5+.5*sc)`. Smallest fix: trace the aim from the unshaken camera position; keep the shaken
one for `cam.lookAt` and rendering only.

**H2 — The world seed the menu shows is saved correctly but never used, so free-play worlds re-randomise on every load** **[verified]**

```js
js/main.js:109  if (id === 'random') return rollWorld(opt.seed);        // seed USED here …
                if (s.id === 'free') { … s = { ...o, id: 'free', name: s.name, place: s.place,
                  text: s.text, goal: s.goal, time: 0, army: s.army, targets: 0, rival: opt.riv }; }
                                                                          // … but NO seed key here
js/main.js:122  this.seed = sc.seed ?? (Math.random() * 1e9) | 0;       // so this falls to Math.random()
js/options.js:24 seed: Number.isInteger(seed) && seed>=0 && seed<0x7fffffff ? seed : newSeed()  // the SAVE half works
js/worlds.js:34  // … a bare seed always rolls the same world.          // true of rollWorld(seed) only
```

I extracted the complete `scenario(id)` body and confirmed the free branch's returned object has no
`seed` key. The seed is honoured in exactly two paths — `id === 'random'` and `opt.place === 'random'`
— and ignored for every fixed place. Measured by the reviewer with `opt.seed = 4242` across two
independent boots: `Gseed 384922161` then `307849354`, `identical world geometry: false`. The player
can copy the seed code out of the menu, share it, type it back in, and not get the world back.

Two things I found that the reviewer did not state, both of which matter for the fix:

1. **`tests/seed-roundtrip.mjs:11` cannot catch this.** It asserts
   `settings({seed},{},base).opt.seed` — the options store/parse half, which already works. The
   existing seed gate therefore gives false confidence: it covers the working half and misses the
   broken half.
2. **`tests/combat/terrain-rays.mjs:188` pins `g.seed!==782`** in city setup, so making `sc.seed`
   defined for free scenes needs checking against that gate.

Smallest fix: add `seed: opt.seed` to the object the free branch returns.

**H3 — Half-float render targets are created unguarded, so a GPU without float colour buffers gets a silent black frame** **[verified]**

```js
js/caps.js:7     PROBES = [ … 'EXT_color_buffer_float' … ];        // support IS detected
js/render.js:99  const HF = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }, …
js/render.js:101 this.sc = rt(w, h, { type: THREE.HalfFloatType, samples: this.q.msaa });
```

Verified across the whole codebase: `HalfFloatType` is used twice in `render.js`, and there is
**no guard on `EXT_color_buffer_*` in `render.js` or in `main.js`** — the extension is detected in
`caps.js` and read nowhere. The result on hardware lacking float colour buffers is not a graceful
downgrade but a black frame. This is the concrete cost of §1.1's unused detection.

**H4 — A rejected load leaves the game permanently frozen** **[verified]**

This one is rated higher than the reviewer rated it (they called it a read-only, unmeasured lead).
The source is unambiguous:

```js
js/main.js:553  let busy = false, again = false;
                async function preview() { if (busy) { again = true; return; } busy = true;
                  do { again = false; G.state = 'menu'; await G.load(sceneId(), true); } while (again);
                  busy = false; }
js/main.js:556  async function start() { if (busy) return; busy = true; … await G.load(sceneId(), false); busy = false; … }
js/main.js:563  async function opening() { if (busy) return; busy = true; … await G.load('title', true); … busy = false; … }
```

**`finally` occurs zero times in `js/main.js`.** Every `busy = false` is reached only if
`await G.load(…)` resolves, and all three entry points — plus `roll(n)` — begin `if (busy) return;`.
So one rejected load (a single failed texture fetch is enough) makes Play, Retry, scene change and
the opening all permanent no-ops, with no way out but a reload. The visual loading state is stuck
too: `document.body.classList.remove('busy')` appears only on the success path (line 137) and the
context-restore path (line 351). The game already knows a stuck-busy state is dangerous — it handles
it for context loss — but not for load rejection. Smallest fix: wrap each in `try { … } finally
{ busy = false; }` and clear the body class in the same `finally`.

### MEDIUM

**M1 — Tier rules misclassify both an integrated GPU and a strong discrete GPU** **[verified]** — and this is your iGPU question

```js
js/caps.js  export function gpuTier(caps) {
              if ((cores > 0 && cores <= 4) || (mem > 0 && mem <= 4)) return 'low';   // cores/RAM beat the GPU
              const gpu = String(c.renderer || '');
              if (MOBILE.test(gpu)) return 'medium';
              if (DISCRETE.test(gpu)) return 'high';                                   // matches iGPUs too
              return 'medium'; }
            export function highMsaa(caps) { return weakGpu(caps) ? 0 : 4; }
js/main.js:52  QUAL.high.msaa = highMsaa(detectSync());
```

So a **4-core RTX 4090 is classified `low`** — the core count overrides the renderer string — while
an **integrated Intel Arc or Apple M1 matches `DISCRETE` and is classified `high`**, which then
asks for `msaa: 4`. Measured cost of that resolve on an iGPU: **+7.10 ms median per frame**
(review-performance; taken under 79–90% background load, so treat the magnitude as indicative and
re-measure when quiet). Both directions are wrong: a strong GPU is held back and a weak one is
over-driven.

**This needs a decision from you, not just a patch.** `tests/browser/caps.mjs` explicitly pins the
current behaviour:

```js
// The tier mapping, including the low rules beating a discrete renderer.
assert.equal(gpuTier({ cores: 4, deviceMemory: 8, renderer: 'NVIDIA GeForce RTX 4090' }), 'low');
```

So fixing this means **changing a contract an existing gate deliberately asserts** — it is a
decision about what the tier rule should mean, not a bug fix. Note also that part of this is already
handled: the landed `highMsaa()` rule means `weakGpu()` true forces High to `msaa: 0`, and the
Graphics panel says so via `#msaanote`. That mitigation works for *this* machine; it does not fix
the misclassification for a 4-core discrete card, which still gets `low`.

**M2 — Camera collision is not tested during a transformation, so the camera and the aim point go inside buildings** **[verified]**

`js/direction.js:33-34` places the orbit camera with a terrain-height clamp only — a static check of
the whole 32-line `morphCam` body found `solid(` false, `.ray(` false, `.trace(` false,
`clearLine` false, `world.height` true — while the ordinary chase camera does run the collision ray
at `js/main.js:388`. Measured: with no transform, 0/200 frames with the camera inside solid geometry
and 0/200 with the aim point inside; **with a transform running, 39/200 and 83/200**. Independently
corroborated by the confirmation pass (`depthBelowTop: 61.6`, camera frozen inside a building at
`y 46.4` under a top of 108). Smallest fix: clamp the computed position with the occlusion query
`js/main.js:388` already performs.

**M3 — The Graphics panel never tells the player what was detected** **[verified, with a correction]**

Your request was about detecting WebGPU/NPU/GPU/iGPU — this is the player-facing half of it. The
reviewer's claim is right in substance but its wording is **too strong, so I am narrowing it**:

- Correct: there is **no element anywhere in `index.html` that names the detected GPU**, and nothing
  tells the player "Medium was chosen for you, and here is why."
- Too strong: "the panel names none of what the game detected." `index.html:90` *does* contain
  `<p id="msaanote" hidden>High runs without 4× MSAA on this machine — the detected hardware did not
  qualify for the 4× resolve.</p>`, which surfaces one detection outcome, and `js/main.js` does
  mention WebGPU, NPU and renderer internally.

So the finding stands — the detection is invisible to the player except for one negative case — but
the fix is to *extend* an existing honest pattern rather than invent one: name the renderer, state
the chosen tier and why, and say plainly when WebGPU or the NPU was detected but is not used.

**M4 — `prefers-reduced-motion` does not reach the reduced-flash path, and rumble is not suppressed** **[reported, unverified]** — `js/options.js:28`; and reduced motion suppresses the visual shake but not controller rumble, with no in-game shake control.

**M5 — The options record has no version field and silently accepts a future-version record** **[reported, unverified]**

**M6 — The state machine can reach a combination no transition leaves** **[reported, unverified]** — `state`, `over`, `outcome`, `ending` and `payout` can disagree about what `state = 'play'` means. The reviewer deliberately rated this medium, not high: no lost progress, no crash. Related and also unverified: the architecture reviewer's lead that shared scratch vectors `_a/_b/_c/_d` in `main.js` are used across functions that can interleave.

### LOW, and interface items worth taking

- **HUD text has no backdrop** and falls to ~1.0–1.5:1 over a bright city, although the game already
  ships the chip that fixes it elsewhere (`index.html:112`, `style.css:35`). **[reported, unverified]**
- **White on `#e5311d` is 4.39:1** on the primary action buttons, below the 4.5:1 threshold
  (`style.css:10`). **[reported, unverified]**
- **A controller player cannot reach "Crisp edges"** by navigating down the Graphics panel
  (`js/pad.js:150`, `index.html:92`). **[reported, unverified]**
- **The quality presets are not explained at all** (`index.html:89`). **[reported, unverified]**

---

## 3. Speed and optimisation

### 3.1 What has already landed and is proven

| Change | Evidence |
|---|---|
| **Skyline bake in `js/crowd.js`** — two-corner bounding, cheap `(W+D)/2` bound gating the exact titan cut, carry pass limited to written rings | **−16.4% to −19.7%** median bake time across scene sizes. Proven safe by `tests/destruction/skyline-bake.mjs`, which transcribes the old bake verbatim and requires **bit-identical output**: 9,040 bake samples, 226-bake replay, 5,323,752 floats with **0 differing**; `hides()` unchanged over 684,900 comparisons with 0 divergences |
| **Surface array textures capped at 512** (`9de4991`) | Level-0 texture memory **144 → 36 MiB**, 192 → 48 MiB with mips. Independently confirmed by probe: `totalLevel0MiB: 36, totalWithMipsMiB: 48` |
| **HUD selector match cached** in `js/markers.js` (`86b70d0`) | Selector matches down from 420/420 frames to 147/140/146/105/105, with **2,280 frames compared against a verbatim copy of the old algorithm and zero mismatches** |
| **MSAA honesty rule** `highMsaa()` in `js/caps.js` | Measured 4× resolve cost on the Adreno X1-45: **+8.0 to +9.3 ms per frame**. High now runs `msaa: 0` where the hardware did not qualify, and the panel says so |

### 3.2 The optimisation claim I disproved **[corrected]**

The performance reviewer's third finding was: *"`shadowMove()` rebuilds an 8,472-number array and
allocates ~117 KB every frame, 2,869 of whose 2,870 physics casters are asleep and measurably never
move."* **The direction is right and the mechanism is wrong.** The actual definition:

```js
js/main.js:358  shadowMove() {
                  const w = this.shW || (this.shW = []), n = this.shM || (this.shM = []); w.length = 0;
                  … w.push(…) …
                  this.shM = w; this.shW = n;   // double buffer: both arrays are REUSED
```

Both arrays are persistent and swapped, cleared with `w.length = 0`. **There is no 117 KB per-frame
allocation** after warm-up. What genuinely happens every frame is a few thousand `push` calls, an
element-wise comparison `Math.abs(w[i] - n[i]) > .01` over the whole list, and a walk of every
`army.meshes` instance matrix and every `W.phys.list` entry (filtered on `h.on && !h.pinned`, not on
sleep state — my check found no mention of sleep anywhere in the body). So there *is* avoidable
per-frame work here worth measuring, and the correct optimisation is to skip unchanged regions or
compare a cheap checksum first — but it should not be sold as a 117 KB/frame allocation win.

### 3.3 Other available optimisation, with honest caveats

- **Single-threaded on 8 cores** — zero workers, `mMaxWorkerThreads = 0`, no COOP/COEP so
  `SharedArrayBuffer` is undefined (overlaps backlog 39). **[reported, unverified]**
- **`detectAsync()` is awaited on the startup critical path and its result is thrown away**
  (`js/main.js:566-569`) — measured 22.9 ms at boot, rising to 207.5 ms on repeat loads. This is
  **corroborated**: I independently identified the same defect earlier in this session. Note the
  comment at `main.js:566-567` states the await is *deliberate*, so the finding is about discarding
  the result and paying 22.9–207.5 ms for it, not about the await being accidental. **[reported, corroborated]**
- **Every load re-transfers 26–28 MB with zero cache hits** because `serve.mjs:12` sends
  `cache-control: no-store`. Worth knowing, but note this is the **dev/test server**, so it slows
  iteration and test runs, not the shipped game on `gh-pages`. **[reported, unverified]**

### 3.4 The performance numbers in this run are unusable, and that matters

Every frame-time figure the reviewers produced was taken while **56–82 browser processes** were alive
on the same machine — the run's own reviewers were launching them. The performance reviewer said so
plainly and deserves credit for it: *"Did not measure frame times on a quiet machine; the 950 ms
over-budget run, the MSAA +7.10 ms and the input-latency tails were all taken at 79–90 % background
CPU load."* A `msToMenu: 11205` reading in the confirmation output is meaningless for the same
reason. **Any frame-time decision must be re-measured on a quiet machine.** See §7.

---

## 4. The QA pipeline

### 4.1 What exists

**89 runnable checks, 38 of them browser-driven**, discovered through `tests/run.mjs`. Families
include syntax, mixin contract, devtools globals and stats, seed round-trip, saves (browser,
progress, watch), skills (verify, live), combat gates (melee, rays, terrain-rays, ascension, duel,
held-mask), destruction gates (herd-cull, prop, impact, pair, rubble, street, tank, wall, aircraft,
debris-floor, pool-and-resize), fx-order, warm-hold, main/gates, and browser suites for buffers,
lighting, portraits, context-loss, context-restore, retries, quality-high, markers-cache,
render-targets, surfaces, caps, gpu-absent, surface-tex-clamp and frame-budget.

### 4.2 Gates added or repaired during this pass, each proven able to fail

| Gate | Protects |
|---|---|
| `tests/destruction/skyline-bake.mjs` | Bit-identical skyline bake + pinned `look()` thresholds + source-shape assertions |
| `tests/mixin-contract.mjs` | Item 43: the implicit mixin contracts — 3 prototype splices, 9 supplied, 21 required-from-this, 122 provided-by-target |
| `tests/devtools-globals.mjs` | Duplicate/lost global instruments in `devtools.js` |
| `tests/lib/extract.mjs` | Correct source-slice extraction — written after two silent false-passes were found (see below) |
| `tests/browser/markers-cache.mjs` | The HUD selector cache, with a verbatim copy of the old algorithm for pixel-identical comparison |
| `tests/browser/frame-budget.mjs` | Rendered-frame p95 — **written but NOT wired into the default run and never given a baseline** (§7) |

The most valuable lesson of the pass, and the reason several gates were rewritten: **exit code 0 is
not evidence.** Two separate gates passed while testing nothing, because `indexOf('shadowMove()')`
matched the *call site* on line 327 rather than the definition on line 351, and
`indexOf('  input(dt) {')` matched inside reindented source. Both were found by deliberately
mutating the source and requiring the gate to go red. Every new gate in this pass was mutation-proven
in both directions.

### 4.3 What the pipeline still does not cover

- **A frame-time regression gate that actually runs.** `frame-budget.mjs` exists, is not in the
  default run, and `docs/qa/frame-budget-baseline.json` has never been recorded.
- **Anything about load rejection** — no gate would have caught H4's permanently stuck `busy` flag.
- **Whether the saved seed drives the world** — `seed-roundtrip.mjs` covers only the options half (H2).
- **Float-colour-buffer absence** — no gate runs the game with `EXT_color_buffer_float` withheld (H3).
- **Hardware tier correctness on real device strings** beyond the six assertions in `caps.mjs` — and
  those assertions currently *pin* the misclassification (M1).
- **A corrupted-save and network-failure sweep.** The run started one (`corruptcamp.out`, 88 KB) but
  did not finish reporting it.

---

## 5. The fix pipeline — ordered, with risk

This is the part the workflow never reached. In the order I would take it, with the reason for each
position. Items marked **⚠ needs your decision** are not safe to "just fix" because an existing gate
pins the current behaviour.

| # | Fix | Why here | Risk |
|---|---|---|---|
| 1 | **H4** — `try/finally` around `G.load()` in `start()`, `preview()`, `opening()`, clearing the body `busy` class in the same `finally` | A single failed texture fetch currently freezes the game permanently. Smallest, highest-value, no gate pins it | Low. Add a gate that injects a rejection and asserts the game stays usable |
| 2 | **H1** — trace `this.aim` from the unshaken camera position at `js/main.js:389` | Shots demonstrably land up to 8.74° from the aim point. The unshaken position already exists on the same line | Low. Add a gate asserting aim displacement is 0 at full shake. Check no existing browser test depends on the shaken aim |
| 3 | **H3** — guard the `HalfFloatType` targets on the float-colour-buffer support `caps.js` already detects | Turns a silent black frame into a working downgrade on weaker hardware | Medium. Needs a fallback target type, and a gate that runs with the extension withheld |
| 4 | **H2** — add `seed: opt.seed` to the free branch of `scenario()` | Seed sharing is advertised in the menu and does not work | Medium. Must be checked against `tests/combat/terrain-rays.mjs:188`, which pins `g.seed!==782`. And extend `seed-roundtrip.mjs` to assert the seed actually drives the world |
| 5 | **M2** — clamp the morph camera with the occlusion query `js/main.js:388` already uses | 19.5% of transform frames render the camera inside solid geometry | Medium. 3.3 s morph, no progress at stake |
| 6 | **M3** — name the detected renderer and the chosen tier in the Graphics panel, extending the `#msaanote` pattern | This is your WebGPU/iGPU ask made visible to the player | Low |
| 7 | **M4, M5, HUD contrast, button contrast, controller focus order, preset explanations** | Real but bounded quality and accessibility gains | Low each |
| 8 | **M1 — ⚠ needs your decision** — correct the tier rules so a 4-core discrete GPU is not `low` and an iGPU is not `high` with `msaa: 4` | Largest frame-time win available on iGPUs (+7.10 ms) and the largest unearned restriction on strong cards | **High, and it is a contract change.** `tests/browser/caps.mjs:65` deliberately asserts the current mapping, so this needs your call on what the rule should mean before anyone edits it |
| 9 | **CRLF normalisation** (§7) | 47 working-tree files are entirely CRLF and 7 more are mixed, while committed blobs are LF and 14 test files read source text from disk | Medium, and **must be done in a quiet tree** because it rewrites every affected file |

**Explicitly do not do:** adopt WebGPU or NPU compute paths (§1.3 — both measured slower for this
game's workload); land `tests/browser/surface-texmem.mjs` (§7 — it asserts WebGL constants that do
not exist, so it can never pass under any implementation); or raise the skyline rebake thresholds
(the measurement showed every one of 116 rebakes genuinely changed the array, and the array is in
camera-relative coordinates, so raising them would put `hides()` in the wrong frame of reference).

---

## 6. Where the run's own claims needed correcting

Recording these because a report that only lists agreement is not worth much.

1. **`shadowMove()` does not allocate ~117 KB every frame** — the arrays are double-buffered and
   reused (§3.2). The direction of the finding stands; the mechanism did not.
2. **"The panel names none of what the game detected" is too strong** — `#msaanote` does surface one
   detection outcome (§M3).
3. **The aim contradiction is resolved in favour of the reviewer**, not the instrument — I had told
   you it was unsettled and probably instrument instability. Source reading proved otherwise (H1).
4. **Two of seven review angles produced no findings document** despite four hours each, so the
   destruction/effects and rendering/realism sections of your multi-agent review do not exist in
   written form. Their ~120 scratch scripts and outputs are in `qa-run/fx/` and `qa-run/rr/` and may
   contain usable measurements, but nobody consolidated them.

And five earlier backlog items were disproved by measurement during this pass, which is worth noting
as a pattern: **item 30** (the skyline rebake is not redundant — 116 of 116 rebakes changed the
array, and it costs 0.26 ms/frame); **item 31** (blocked, not deferred — both proposed fixes are
forbidden by assertions in `buffers.mjs:18,20`); **item 32** (this machine should not be auto-detected
as High — High already runs 36–39 ms calm here *without* MSAA, and 4× MSAA adds +8–9 ms); **item 45**
(its own verification note was false in both directions); **item 48** (a regex-based undefined-identifier
gate produced 923 false positives across 73 modules even after three rounds of fixing my own checker,
so it was deleted rather than shipped as noise).

---

## Update, 2026-12-31

Fixed on the `unify` branch: **H1**, **H2**, **H3**, **H4**, **M1**, **M3** and the first half of **M4** (Reduce flashes starts on when the system asks for reduced motion). **M2** needed no camera change: the blocking building is hidden, and aim no longer follows the camera shake. The `js/surfaces.js` work is committed. The sections below describe the state before this update.

## 7. What is still open, honestly

- **The workflow run is still going** (`dwfrun-0cba6223`, submitted 15:50). I have not stopped or
  amended it. Its fix pipeline, final gate and report phases have not run.
- **All performance numbers from this run are unusable.** Re-take the perf baseline and record the
  frame-budget baseline (`docs/qa/frame-budget-baseline.json`) on a quiet machine with no other
  browsers alive. Until then, no frame-time claim in this report should be treated as a baseline.
- **`js/surfaces.js` is modified and uncommitted** — 454 lines, agent L's work, 13 claimed green runs
  that I have not independently verified. Its own author noted that `swapOut` (`js/surfaces.js:207`)
  blanks every surface layer for several seconds on a window resize or monitor change, and no test
  covers it.
- **`tests/browser/surface-texmem.mjs` is untracked and must not be landed.** It asserts
  `gl.getParameter(gl.TEXTURE_WIDTH_2D_ARRAY)` — and `TEXTURE_WIDTH`, `TEXTURE_HEIGHT` and
  `TEXTURE_DEPTH` are all `undefined` on a real WebGL2 context (only `TEXTURE_IMMUTABLE_LEVELS`,
  `0x82df`, is exposed). **WebGL deliberately does not expose texture dimensions, so this test can
  never pass, under any implementation.** I A/B-verified that it fails identically under its own
  author's version, and separately fixed a real regression it had caused in `surfaces.mjs`.
- **The CRLF working-tree hazard**: 47 files entirely CRLF, 7 mixed, committed blobs LF,
  `core.autocrlf=true`, and 14 test files that read source text from disk. `.gitattributes` now pins
  `eol=lf`, which stops new damage; the existing 47 files need renormalising in a quiet tree.
- **The live game on `gh-pages` has not been updated** — your earlier choice was to wait for the
  workflow to finish. Everything in this PR is on `qa/hardware-quality-pass` and mergeable into
  `main`; merging to `main` would *not* change the live site, because there is no deploy workflow.
  Those remain two separate decisions.
- **`main.js:568` discards the `detectAsync()` result** and `gpuTier()` still misclassifies — both
  known, both in the fix table above (M1, §3.3).

---

## 8. How to reproduce everything here

```bash
cd "the repository root"

# The whole QA pipeline
node tests/run.mjs --list          # discover the 89 checks
node tests/run.mjs                 # run them (needs port 5178 free; do NOT run while other browsers are alive)

# The specific gates behind §3.1's claims
node tests/destruction/skyline-bake.mjs .
node tests/mixin-contract.mjs .
node tests/devtools-globals.mjs .
node tests/browser/markers-cache.mjs
node tests/browser/caps.mjs

# The hardware claims in §1
node tests/browser/gpu-absent.mjs  # the no-WebGPU path
# WebGPU / WebNN measurements and their raw JSON are in the workspace qa-run/ directory:
#   qa-run/webgpu-use.json, qa-run/out/webnn-perf.json, qa-run/out/webnn-exec.json, qa-run/out/npu-util.json

# The findings verified in §2 are all plain source reads:
sed -n '383,391p' js/main.js       # H1 shake -> aim
sed -n '108,122p' js/main.js       # H2 seed never used for free play
sed -n '96,103p'  js/render.js     # H3 unguarded HalfFloat targets
sed -n '553,563p' js/main.js       # H4 no try/finally around G.load()
sed -n '358,372p' js/main.js       # §3.2 shadowMove reuses two arrays
```

**Reviewer documents** (the raw material, ~164 KB, committed alongside this report in `docs/qa/`):
`review-architecture.md`, `review-gameplay.md`, `review-interface.md`, `review-performance.md`,
`review-robustness.md`, `findings-raw.md`.

**Standing caveat, stated once more because it is the most important one in this document:** every
frame-time number attributed to the review run was measured on a machine running 56–82 concurrent
browser processes. Re-measure before acting on any of them.
