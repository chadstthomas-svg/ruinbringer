# Ruinbringer Full QA Report — Hardware, Quality and Fix Pipeline

> **Revision note — 2026-12-30.** Two things in this report are now out of date, and one new document supersedes its open list.
>
> 1. **The git end-state below is wrong.** It states HEAD is still `cd945512` with nothing committed. The run's commit step silently did nothing because no git identity was configured; the work was committed afterwards as **`efc9257`** — *"Detect graphics capability honestly, cut the frame cost and prove each fix"* — 27 files, 1,692 insertions, 115 deletions, on `qa/hardware-quality-pass`. The tree is clean. Nothing was pushed; the branch still has no upstream. The original text is left below unaltered so the run's own record stays intact.
> 2. **Section 8's ordered to-do has been superseded.** It has been re-verified line by line against `efc9257` and expanded into the full triage list — blockers, quick wins, enhancements and structural debt, plus an appendix for the prior 81-ticket audit — in **[`Backlog.md`](Backlog.md)**. Several items section 8 lists as open are confirmed still open there; a few are now recorded as partial rather than open.
> 3. Section 8 also says the report's own git state must be reconciled before pushing. Item 1 above resolves that.

- **Repo:** `C:/Users/chads/Documents/Codex/2026-12-27/le/work/Ruinbringer-physics`
- **Branch:** `qa/hardware-quality-pass`, started at commit `cd945512` with a clean tree (`clean at the start: true`)
- **Git end-state (checked this revision with `git log -1`, `git status --short`, `git status -sb`, `git remote -v`, `git stash list`):** HEAD is still `cd945512d9e62d6d9322a557b6318177585f1578` (2026-12-28 20:20:49) — **no commit was made during the run; all changes are uncommitted working-tree changes** (12 modified files + 15 untracked entries, listed in section 4). The branch has **no upstream configured** and was **not pushed**; `origin` is `https://github.com/chadstthomas-svg/ruinbringer.git` and `git stash list` is empty. I did not query the remote, so "not pushed" rests on the run's own statement plus the missing upstream, not on a remote listing.
- **Source thread:** Codex thread `01a2bac5-4e28-7db3-8d99-a9b586eee4af`
- **Report date:** 2026-12-29 (this revision adds checks run in this revision; every pre-existing number and finding is unchanged)
- **Final verdict:** **amber** (final verification of this run) — defined in section 2

---

## 1. What this run did, in five sentences

This run took the full game from commit `cd945512` and pushed it through one workflow: a browser capability probe (WebGPU, WebNN/NPU, WebGL2, threading, video), a hardware inventory of the machine, a three-preset performance baseline, seven independent area reviews, a ten-task fix plan with an independent critique of that plan, implementation of all ten fixes with a test per fix, an independent review of the diff, and a final verification with a re-run of the performance baseline. Everything ran on this machine — Snapdragon X X126100 with an Adreno X1-45 iGPU and a Hexagon NPU — under Microsoft Edge 159.0.4402.78, the same browser and server (`node serve.mjs`) a player would use. The plain hardware answer the probe produced: **WebGPU is blocklisted on this machine under default browser flags and the NPU is unreachable from any page**, so WebGL2 is the only proven GPU path, and the capability layer added by this run now reads those facts at runtime (its only in-game effects are the no-stored-quality default tier and the high-preset MSAA clamp — the renderer stays WebGL2 and nothing in-game uses WebGPU or the NPU; see section 3). Ten fixes landed (server crash, HUD contrast, phone tab order, input-mask duplication, transform freeze, context restore, capability detection, WebGPU-gated timing, main-loop speed/recovery, docs): a test exists per fix, and a "fails without the fix" negative run was actually executed for **F1–F7 and for F9's load-stall check** — F8's test fails structurally because it imports `js/gpu.js` (argued from the import, not run as a negative) and F10's gate is a grep chain over documentation, so those two have no executed negative. The final verification recorded only booleans — `simPassed: true`, `browserPassed: true` — with **no numeric post-change suite counts anywhere in the run's material** (the 6/6 and 22/22 figures are the *pre-change* baseline; the most recent full execution recorded is the independent diff review's re-run of the F9 union chain: **51 PASS lines, `VERIFY_EXIT=0`**), and the verdict is amber because the high preset is still GPU-bound, a transform still leaves a ~244–267 ms hitch, one reading of end-of-run heap at low preset rose 163 MB unexplained, and the open list in section 8 remains.

## 2. Where the game stands now

**Verdict: amber** (final verification of this run, field `verdict`).

**What "amber" means here.** The run's material records the verdict word and nothing else — no numeric shippability gate was produced by any check. The gate below is **this report's recommendation for the owner, not a run output**: call the branch green when (a) section-8 items 1–6 are closed with their tests extended, (b) a full suite run is recorded with numeric counts including `tests/serve.mjs` and `tests/combat/held-mask.mjs` (neither is in the F9 union chain — section 7), (c) the low-preset heap question is settled by three repeat performance runs, and (d) the work is committed. Nothing in the run's output asserts these criteria.

| Check | Result | Where from |
|---|---|---|
| Simulation suite, **pre-change baseline** | **pass — 6/6**, no failures | run material `{"sim":{"passed":6,"total":6},"failures":[]}` |
| Browser suite, **pre-change baseline** | **pass — 22/22**, no failures | run material `{"browser":{"passed":22,"total":22},"failures":[]}` |
| Simulation/browser suite, **final run** | `simPassed: true`, `browserPassed: true` — **booleans only; the final verification produced no numeric counts**, and this revision did not re-run the suite | final verification object in the run material |
| Full union chain, most recent recorded execution | **51 PASS lines, `VERIFY_EXIT=0`** (nine new tests + `duel-gate` + a 28-file loop + `portraits --quiet`) | independent diff review's re-run of F9's verify command |
| New tests vs the baseline counts | **additional, not included in 6/6 or 22/22**: nine new browser tests (F2, F3, F5, F6, F7, F8, F9×3) plus `tests/serve.mjs` (F1) and `tests/combat/held-mask.mjs` (F4). `tests/README.md` now lists **39 `node tests/` command lines** (counted this revision: `grep -n "node tests/" tests/README.md \| wc -l` → 39); the pre-change README listed 6 sim + 23 browser per the plan critique, while the executed pre-change baseline was 6 sim + 22 browser. `tests/serve.mjs` and `held-mask.mjs` are **not** in `tests/README.md` (grep this revision: no match) and not in the F9 union chain | F10's grep chain; tests/README count this revision; F9 verify string |
| Cold load to first playable frame | low 13370 → **6845 ms** (−49%), medium 13714 → **7109 ms** (−48%), high 15467 → **7313 ms** (−53%) | `node probe/perf-baseline.mjs`, same method before and after |
| Median rendered frame, Free Rampage | low 13.9 → 13.4, medium 16.1 → 14.9, **high 32.5 → 25.1 ms (−23%)** | `window.med('titan','free',null,60)` (js/devtools.js:38-41), same probe both runs |
| High-preset blast frames >50 ms | **47/130 → 4/130**; blast median 48.5 → 38.3 ms | `window.perf('free')` blast sample (js/devtools.js:75-77) |
| Rendered-frame p95 | **not measurable** — `med` (js/devtools.js:40) and `perf` (js/devtools.js:76) emit median/p90/max only; p90 used as nearest | instrument limitation, same in baseline and after |
| WebGPU usable under default flags | **no** — `requestAdapter()` null, `forceFallbackAdapter:true` null | probe, this run (section 3) |
| NPU reachable from a page | **no** — `navigator.ml` absent in every config | probe, this run (section 3) |
| Context-loss handling | **added** — pause, frozen clock, auto-resume; picture restored on restore | `tests/browser/context-loss.mjs`, `tests/browser/context-restore.mjs`, both pass |

What is better than the start: loads are about half, the worst sustained frame in the game (high-preset deep blast) lost 43 of its 47 over-50 ms frames, the transform freeze dropped from 529–743 ms to 244–267 ms, the game detects its real GPU and picks a tier from it, a malformed URL no longer kills the dev server, and a lost GPU context no longer leaves the player on a black frame with the clock running. What is not solved: 60 fps at high is not reached (25.1 ms ≈ 40 fps median), the residual transform hitch, the low-preset heap reading of 426.9 MB vs 263.8 MB baseline (one GC-dependent reading, flagged not proven, **not re-measured in this revision**), and the open list in section 8.

## 3. Hardware: what this machine has, what the browser gives a page, and what it means

### The machine (hardware inventory, this run — PowerShell CIM/PnP, in-memory C# DXGI probe, file-version reads, `edge://gpu` shadow-DOM walk)

| Component | What it is | Evidence |
|---|---|---|
| CPU | Snapdragon X X126100, Qualcomm Oryon, 8 cores / 8 logical, max 2956 MHz, ARM64 | `Win32_Processor`; `edge://gpu` Hardware Concurrency: 8 |
| iGPU | **Qualcomm Adreno X1-45**, driver 31.0.170.0 (2026-07-24), 128 MiB dedicated + 8381652992 B shared, D3D11 max FL 11_1, D3D12 created at FL 12_1, DirectML feature level 5.0 | `Win32_VideoController`, DXGI probe, `edge://gpu` GPU0 *ACTIVE* |
| NPU | **Qualcomm Hexagon NPU**, driver 30.0.224.10000, service `qcnspmcdm`, enumerated by Edge as NPU0 (VENDOR=0x4d4f4351 DEVICE=0x41304430) | `Win32_PnPEntity`, `edge://gpu` |
| Software adapter | Microsoft Basic Render Driver (WARP), DXGI adapter 1, Flags=2 | DXGI probe |
| RAM | 16763305984 bytes (~15.6 GiB) | `Win32_ComputerSystem`; `navigator.deviceMemory` = 16, see the deviceMemory note below |
| Display | internal 1920×1200 @ 60 Hz, sRGB 8 bpc, no discrete GPU | `Win32_VideoController`, `edge://gpu` |
| OS / browser | Windows 11 Home 10.0.26300 ARM64 (HP OmniBook 3), Microsoft Edge 159.0.4402.78, fresh temp profiles, no flag switches | `edge://gpu` command line shows empty `--flag-switches-begin/end` |

### What a page actually gets (browser capability probe, this run — `node probe/probe.mjs`, `probe2.mjs`, `probe3.mjs` against the game's own `index.html` on `http://localhost:62358/` and `http://localhost:5178/`)

| Capability | Available? | Detail |
|---|---|---|
| Secure context + `navigator.gpu` presence | **yes** | `isSecureContext = true`, `gpuPresent = true` in all four configs (headless/headed × default/WebGPU flags); `probe/results.json` lines 22-23, 69-70, 185-186, 233-234 |
| `requestAdapter()` under **default** flags | **no** | resolves null (`obtained:false`) headless and headed; `results.json` lines 24-26, 188-190 |
| `requestAdapter()` with `--enable-unsafe-webgpu --enable-features=Vulkan --ignore-gpu-blocklist` | **yes** | vendor `qualcomm`, architecture `adreno-7xx` — real hardware Adreno, not software; `results.json` lines 72-79, 236-243 |
| Fallback adapter (`forceFallbackAdapter:true`) | default: **null**; with flags: **yes** | with flags: vendor `google`, architecture `swiftshader`; `results.json` lines 27-29, 147-149, 191-193, 311-313 |
| `requestDevice()` | default: **cannot run** (no adapter); with flags: **yes** | features `['core-features-and-limits']`; limits include maxTextureDimension2D 8192, maxComputeInvocationsPerWorkgroup 256, maxBufferSize 268435456; adapter exposed 26 features (shader-f16, timestamp-query, texture-formats-tier1/2, subgroups, …); `results.json` lines 108-146, 272-309 |
| `isFallbackAdapter` | **absent in this build** | `'isFallbackAdapter' in adapter === false` (`probe2.mjs` → `results2.json`) |
| **`navigator.ml` (WebNN / NPU)** | **no** | absent in all four configs; also absent with `--enable-features=WebNN` and `--enable-features=WebNN,WebNNDeveloper` (`results.json` lines 30-31, 150-151, 194-195, 314-315; `results2.json`, `results3.json`) — so no `createContext` for `npu`/`gpu`/`cpu` was even runnable |
| WebGL2 | **yes, all four configs, identical** | unmasked renderer `ANGLE (Qualcomm, Qualcomm(R) Adreno(TM) X1-45 GPU (0x37314430) Direct3D11 vs_5_0 ps_5_0, D3D11)`, vendor `Google Inc. (Qualcomm)`; MAX_TEXTURE_SIZE 16384, MAX_SAMPLES 8; all five extensions true: `EXT_disjoint_timer_query_webgl2`, `EXT_color_buffer_float`, `EXT_color_buffer_half_float`, `WEBGL_multi_draw`, `KHR_parallel_shader_compile` |
| `navigator.deviceMemory` | **16** (probe, all four configs) | `results.json` lines 46-54, 166-174, 210-218, 330-338: `deviceMemory 16` |
| Threads / memory | WebAssembly SIMD **yes** (v128.const and v128 local both validate — v128Local first read false was malformed test bytes, corrected in `probe2.mjs` → `results2.json` `webgpu-flags-wasm-fixed`); **SharedArrayBuffer undefined**, `crossOriginIsolated = false`; `hardwareConcurrency` 8 | `results.json` lines 46-54 etc.; server sends no COOP/COEP (`serve.mjs:10` — only content-type and cache-control) |
| Why WebGPU is blocked | `edge://gpu` Dawn Info: Adreno D3D12 adapter **Blocklisted by vendor/device/driver string pattern on Qualcomm Windows**, Adreno D3D11 blocklisted (crbug 41479539), both CPU adapters blocklisted (crbug 40057808) — so no hardware *and* no software fallback; status line still says "WebGPU: Hardware accelerated" (discrepancy unresolved from outside; a page cannot pick a backend) | hardware inventory notes, this run |
| Why the NPU is blocked | `WebNN: Disabled`, workaround `disable_webnn_for_gpu` (crbug 325123735 — "Qualcomm GPUs have driver bugs preventing WebNN from working correctly"); `navigator.ml` undefined in Edge 159; `edge://flags` has `#web-machine-learning-neural-network` and `#webnn-onnxruntime` but they are off by default | hardware inventory notes, this run |

**deviceMemory contradiction, resolved by a check run in this revision.** The probe above records `navigator.deviceMemory = 16`; the F7 fix task's note says "Edge here reports no navigator.deviceMemory" (its justification for `gpuTier` not treating unknown memory as small). Both are quoted from this run, and they disagree. This revision re-measured live: `node probe/devmem-check.mjs` (playwright-core, headless Edge, `http://localhost:5178/`, reading the page and importing the game's own `/js/caps.js`) printed `raw.deviceMemory: 16`, `caps.deviceMemory: 16`, `caps.cores: 8`, `tier: "medium"`, `weak: true`, `pageErrors: []`. So **on this machine `js/caps.js` does read 16 GB**, and the F7 note's premise does not match measurement; the guard itself (`js/caps.js:84-88`: only `cores > 0 && cores <= 4` or `mem > 0 && mem <= 4` counts as small) is unaffected either way — 16 and 8 never trigger the low rule, so the tier here is `'medium'` from the renderer match regardless of which statement about absent `deviceMemory` was meant. Why the F7 note claimed absence is **not established by any check in this run**.

### Does the game detect any of this? (checked this run, and again in this revision)

**At the start of the run it detected none of it.** Grep over `js/` and `index.html` for `navigator.gpu|requestAdapter|navigator.ml|WebGPU|deviceMemory|hardwareConcurrency|isSecureContext|SharedArrayBuffer|crossOriginIsolated|WebAssembly\.` returned **zero hits**. `js/main.js:53` unconditionally did `new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false })` — WebGL only, no WebGPU path. Quality was a user Low/Medium/High select only: `QUAL` table at `js/main.js:36-40`, default `'medium'` at `js/options.js:20`, saved at `js/main.js:530` — never chosen from measured device capabilities. (Browser capability probe, this run.)

**After the run, exactly what the detection controls (grep of the consumers, this revision):** `js/options.js:21` uses `gpuTier(detectSync())` only as the fallback when **no quality is stored** (a stored choice always wins); `js/main.js:45` sets `QUAL.high.msaa = weakGpu(detectSync()) ? 0 : 4`; `js/main.js:539` awaits `detectAsync()` before `new Game()` but **nothing reads the returned WebGPU/ML fields** — they are recorded, not consumed; `js/main.js:35` imports only `initGlTimer` from `js/gpu.js`, wired at `:63` (`this.gpuMs = initGlTimer(r)`) and sampled at `:326` (`this.gpuFrame = this.gpuMs?.() ?? null`), feeding `stepRes` at `:419`. `benchmarkGpu`/`initGpuTimer` appear only in `js/gpu.js` and `tests/browser/gpu-timer.mjs` — **never called by game code**, so the WebGPU rung is inert in-game. The renderer remains WebGL2; no WebGPU path and no NPU path runs in the game.

### The plain answer, and what it means for the game

- **WebGPU on this machine: no, not under default settings.** `navigator.gpu` exists (secure context on localhost is true), but `requestAdapter()` returns null headless and headed, and `forceFallbackAdapter:true` also finds nothing — so `requestDevice()` can never run. WebGPU only comes alive with the non-default flags `--enable-unsafe-webgpu --enable-features=Vulkan --ignore-gpu-blocklist`, where it yields the real Adreno X1-45 (`qualcomm`/`adreno-7xx`) plus a swiftshader fallback. A player's default Edge gets neither. (Browser capability probe, this run.)
- **NPU on this machine: no, not from any page.** The Hexagon NPU physically exists, is enumerated by Edge as NPU0 with driver 30.0.224.10000, and DirectML 5.0 is present — but WebNN is disabled platform-wide and `navigator.ml` is undefined in every configuration tested, including both WebNN flag variants. There is no NPU context for `npu`/`gpu`/`cpu` and no fallback path the page can take. (Browser capability probe + hardware inventory, this run.)
- **What the game must use: WebGL2, which is fully present** — ANGLE on Direct3D11 over the real Adreno X1-45, ES 3.0, 16384 texture ceiling, 8× MSAA ceiling, all five useful extensions. That is the API the game already hard-codes, so the launch path was never broken; it just knew nothing about the machine. (Both probes, this run.)
- **Threading:** `SharedArrayBuffer` needs COOP/COEP; the game's own server sends neither (`serve.mjs:10`, verified by reading the file this run). The claim that GitHub Pages also sends neither comes from the run's F10 task note, which itself says it "comes from the ask's material, not re-verified here" — **no command in this report checks GitHub Pages headers, so treat that one claim as unverified from this report.**
- **Performance budget:** iGPU with 128 MiB dedicated + shared memory, 15.6 GiB RAM, 8 cores, 1920×1200@60 — cap at 60 fps, keep internal render scale at or below 1080p-class, medium shadow/particle budgets, texture atlases well under 16384. Video (if ever added): H.264/VP9/AV1 yes, HEVC no. (Hardware inventory notes, this run.)

## 4. What was changed in the game, file by file, with the test that proves each change

All ten fix-plan tasks were implemented and reported `fixed`. **Nothing was committed** (git evidence in the header and at the end of this section).

| Task | Files changed | The change | Test that proves it (run and its output) |
|---|---|---|---|
| **F1** server crash | `serve.mjs`, `tests/serve.mjs` (new) | `serve.mjs:6` wraps `decodeURIComponent` in try/catch, answers `400 bad request` on malformed percent-encoding; traversal guard/content types untouched (git diff: 3 insertions, 1 deletion) | Named curl chain run exactly: `root=200 pct=400 main=200`, exit 0 (pre-fix: `root=200 pct=000 main=000`, exit 1). New `node tests/serve.mjs .` passes post-fix, and fails pre-fix with `AssertionError: malformed percent-encoding must answer 400, 0 !== 400` (proven on a reverted file). **Scope: proven for the `curl --path-as-is` vector only; the browser `<img src="…/%">` vector was never tested** (section 7 gaps) |
| **F2** HUD contrast | `style.css`, `tests/browser/tips-contrast.mjs` (new) | `style.css:47` gives `#keys`/`#padkeys` `padding:7px 10px 10px;background:var(--dim);border-radius:3px` — the same chip `#tech>div` already uses (`style.css:67`) | `node tests/browser/tips-contrast.mjs . && node tests/browser/interface.mjs .` → `PASS tip blocks on a dim chip {"keys":"rgba(20, 14, 12, 0.72)","padkeys":"rgba(20, 14, 12, 0.72)"}` + interface PASS ×4. Non-vacuity proven: with `git checkout -- style.css` the test fails `AssertionError: keys: 'rgba(0, 0, 0, 0)'` (exit 1); restored and re-verified |
| **F3** phone tab order | `index.html`, `tests/browser/focus-order.mjs` (new) | moved `nav#phoneChoices` (index.html:22-25) above `div.pick#fighters` (index.html:21) so each disclosure button precedes its panel; no CSS change needed (both blocks are explicitly grid-placed, `phone.css:75/96-101`; `.handheld` display:none off-phone, `phone.css:2`) | `node tests/browser/focus-order.mjs .` → `PASS tab order on the phone menu` — first Tab from the Fighter toggle = Mission toggle, **second Tab = first `#bodies` button inside `#fighters`**, Tab from Mission toggle still lands in `#missions`. Counter-proof: restoring the original order fails `AssertionError: Second Tab should reach the fighter list`. Also ran `phone.mjs`, `interface.mjs`, `flight.mjs` — all pass (no visual change) |
| **F4** input masks | `js/combat.js`, `js/moves.js`, `tests/combat/held-mask.mjs` (new) | shared 13-field `const HELD` spread by all three `fire:false` masks (morph, fling/dash, dead — the fix task's note says the dead mask previously cleared 11 fields and now clears 13, adding `deep` and `meleeHold`; the plan critique read the same line as 12 fields with `meleeHold` already present and only `deep` missing — the two run sources disagree on the old count, the end state of 13 is not in dispute); `Fighter.resetHeld()` covering held/charge/bomb/deep/wind/gripT/wantHit for F9; `moves.js:152` partial reset left as an intentional commented partial; `techniques.js:340` untouched | `node tests/combat/held-mask.mjs .` → `{"masks":3,"heldFields":13,"resetHeld":7}` (errors `HELD const missing` pre-fix); plus `melee-gate.mjs` (`{"rushes":576,…}`), `ascension.mjs` (`{"morphs":432,…}`), `duel-gate.mjs`, `skills/verify.mjs` (671 pass / 0 fail) — all exit 0. **Plan defect recorded:** the plan's own static verify was unpassable (parsed `m[0]` including the `const HELD = ` prefix) — it was escalated, the corrected assertion (`m[1]` object body) exits 0, and `held-mask.mjs` is the real gate |
| **F5** transform freeze | `js/creature.js`, `tests/browser/transform-stall.mjs` (new) | idle warm-up from the Body constructor (`creature.js:187`, guarded on `globalThis.__game`): builds temp SkinnedMeshes for every addable form, compiles skin **and** customDepthMaterial (three r186 `compile()` reads `object.material` only, so the depth material is swapped in for a second pass; depth needs `side=BackSide` at warm because the shadow pass rewrites it — diagnosed inside the test), holds materials in `warmHeld` so programs stay linked. Growth math untouched | `node tests/browser/transform-stall.mjs .` → `PASS transform without a stall titan` (`formProgramsAdded:0`, `maxLongTaskMs:244`) and `… lyra` (267 ms). Removing the `warmIdle(this)` call makes it fail `AssertionError: titan: form skin and shadow programs linked before any transform` — proven both directions. Also `ascension.mjs`, `lightning.mjs`, `reveal.mjs` pass |
| **F6** context restore | `js/surfaces.js`, `js/sky.js`, `tests/browser/context-restore.mjs` (new) | `reloadSurfaces()` clears the stale `loading` marker and `have` cache, refetches all 18 `LAYERS` slots into fresh neutral-filled arrays (never routed through `loadSurfaces`, which early-returns at `surfaces.js:196-198`); `watchRestore()` registers `webglcontextrestored` on the first `loadSurfaces()` call (never module scope — three registers its handler in the `WebGLRenderer` constructor, `three.module.js:16441`, and wipes `WebGLProperties` on restore at :16479-16498); Sky caches its last `environment()` args and re-runs the PMREM on restore, assigns the new texture and sets `renderer.shadowMap.needsUpdate = true` | `node tests/browser/context-restore.mjs .` → `EXIT:0` with `{"freshEnv":true,"shadows":true,"rebuilt":true,"released":true}`, frame luminance and centre pixel back at pre-loss baseline (`bottomMean 46.2 → 46.3`, centre `[130,130,127,255] → [130,130,127,255]`). Without the fix it stops at `AssertionError: scene.environment was not regenerated` (line 57). `node tests/browser/surfaces.mjs .` also passes (`stable:true, packed:true`). One earlier run timed out in session `ready()`; did not reproduce |
| **F7** capability detection | `js/caps.js` (new), `js/options.js`, `tests/browser/caps.mjs` (new) | `detectSync()`: throwaway WebGL2 context for unmasked renderer/vendor, MAX_TEXTURE_SIZE/MAX_SAMPLES, five extensions, deviceMemory/hardwareConcurrency/crossOriginIsolated/isSecureContext, then `loseContext()`; `detectAsync()`: `navigator.gpu.requestAdapter()` → `adapter.info` → `requestDevice()` with per-step try/catch, plus `navigator.ml.createContext` trying npu→gpu→cpu, API presence recorded apart from success; `gpuTier()` (`js/caps.js:83-92`): low only for **known** `>0 && <=4` cores or GB — a zero/absent reading is deliberately *not* evidence of a small machine (this is the F7 note's rationale; on this machine `deviceMemory` is 16 and `cores` is 8, measured in section 3, so the guard changes nothing here) — Adreno/Mali/PowerVR/Intel UHD-HD → medium, RTX/Radeon RX/Apple M/GeForce/Arc → high, unknown → medium; `weakGpu()` (true unless tier high) for F9's MSAA clamp; `options.js:21` no-stored-quality fallback now `gpuTier(detectSync())` — stored choices still win | `node tests/browser/caps.mjs .` → `PASS capability read, tier mapping, WebGPU and ML fallbacks, stored quality wins {"renderer":"ANGLE (Qualcomm, Qualcomm(R) Adreno(TM) ","tier":"medium","lost":1}`. Fails without the change (import error without `caps.js`; original fallback returns `"medium"` where the test asserts `"low"`). `interface.mjs` re-run passes (its `old.opt.quality==='medium'` assertion still holds on this machine) |
| **F8** WebGPU-gated timing | `js/gpu.js` (new), `tests/browser/gpu-timer.mjs` (new) | `benchmarkGpu()` runs a timestamp-query compute bench **only** when adapter and device both really create (fallback `onSubmittedWorkDone` latency); every failure returns null; `initGlTimer(renderer)` wraps `EXT_disjoint_timer_query_webgl2` into a smoothed `gpuMs()` or null; `initGpuTimer()` chain: WebGPU bench → GL timer → null, never an API-name test. **No renderer swap** — the game stays WebGL2 (its look is GLSL `onBeforeCompile` shaders). **Currently game-inert:** only `initGlTimer` is imported by `js/main.js:35` (grep, this revision) | `node tests/browser/gpu-timer.mjs .` → `PASS gpu bench runs only on a created device, the GL timer smooths or answers null, the chain falls back {"webgl2":true,"bench":null,…}` exit 0. Ladder proven in Node: no navigator / no gpu / throwing or null adapter / throwing or null device → null with zero dispatches; created device + timestamp-query → `{score:209715, ms:5}`; refused requiredFeatures retries (`asked===2`); disjoint and pending readings handled. Live half accepts a null `gpuMs()` (as required — `session.mjs:26` launches with only `--ignore-gpu-blocklist --enable-unsafe-swiftshader --mute-audio`) and asserts `renderer.isWebGLRenderer===true`. **No executed negative run** — "fails without `js/gpu.js`" follows from the test's import, not from a revert run |
| **F9** main loop | `js/main.js`, `tests/browser/frame-loop.mjs`, `tests/browser/context-loss.mjs`, `tests/browser/load-stall.mjs` (all new tests) | `bindWorld(W)` extraction of load()'s world wiring with `shadowDirty` set from `onCollapse`/`onImpact`; `wireMenus()` extraction moving `syncCampaignUI`/`connectCampaign`/`let connecting` as whole units (`from`/`sure`/`ahead` stay module-level); comment naming the ~20 Game fields Combat reads; `cancelInput` uses `p.resetHeld()`; `warmShaders()` awaits `renderer.compileAsync` over scene+fx (with depth-material swap) before the warm render; shadow gate replaced by `shadowMove()` movement detection **plus** `f.morph?.grown`; inline scaler replaced by `stepRes(t)` (~500 ms gate, `ft` prefers `gpuFrame`, 0.7 step when `ft>50`); `QUAL.high.msaa = weakGpu(detectSync()) ? 0 : 4`; `await detectAsync()` before `new Game()`; `initGlTimer` in constructor; `webglcontextlost/restored` listeners that preventDefault, pause via `pause()` with the `#load` overlay + Reload button, freeze `frame()` while lost, auto-resume only when `pausedByLoss` | The ask's exact union chain run to completion: **51 PASS lines, `VERIFY_EXIT=0`** — including `frame loop {"still":0,"turn":{"passes":48,"frames":48},"drive":{"slow":{"ms":2040,…,"seq":[0.86,0.74,0.518,0.5]}…}}`, `PASS shadows follow movement and the resolution steps on the clock`, `PASS high tier MSAA follows the detected GPU {"msaa":0,"expect":0,"tier":"weak"}`, `context loss {…clock frozen 0.8626… back to play…}`, `PASS a lost context pauses, freezes the clock and hands the pause back`, `cold load long tasks {"max":649…}` / `PASS load without a first-render stall`. Before/after on load-stall: **9025 ms → 649 ms**. `node --check js/main.js` OK. Scope note carried honestly: only load-stall has a true before/after run — frame-loop and context-loss were written against the fixed tree and argued from pre-fix code quotes, not counter-run against a reverted `main.js` |
| **F10** docs | `README.md`, `tests/README.md`, `docs/hardware-notes.md` (new) | README Files table gains `js/caps.js`/`js/gpu.js` rows and links `docs/hardware-notes.md`; tests/README lists all **nine** new commands (plan said seven — corrected per the critique) plus their launch modes; `docs/hardware-notes.md` records the probe findings (ANGLE-D3D11 Adreno string, null `requestAdapter` under default flags, `navigator.ml` absent, the five extensions, no SharedArrayBuffer without COOP/COEP) | The ask's exact grep chain: `grep -q` over all nine test files in tests/README.md + `js/caps.js`/`js/gpu.js` in README.md + `WebNN` in docs/hardware-notes.md → `exit=0`. Also `node tests/browser/caps.mjs .` → PASS. **No negative run** — this is a documentation gate. One disclosed deviation: the notes say the layer *now* reads these numbers (true after F7) instead of "the game detects none of this today" — accurate against `js/caps.js` being wired at `js/main.js:34-35,45,539` and `js/options.js:3,21` |

**Independent review of the changes: verdict `approve`.** The reviewer ran the F9 union chain (`VERIFY_EXIT=0`, 51 PASS), F1's curl chain (`root=200 pct=400 main=200`), F2's pair, F10's grep chain, `held-mask.mjs` and `tests/serve.mjs` (both exit 0), and confirmed the tree matches the reported file list. It recorded six problems, none blocking: dead field `this.gpuT` (`js/main.js:63`), now write-only `this.fc` (`js/main.js:77,419,421`), `initGpuTimer`/`benchmarkGpu` never imported by game code so F8's chain never runs in-game (and its WebGPU rung would return a constant anyway, `js/gpu.js:128`), `shadowMove()` misses non-fighter casters (army `js/army.js:28`, herd `js/crowd.js:72`, debris `js/destruct.js:610`), `options.js:21` making `interface.mjs:194`'s `'medium'` assertion machine-dependent (passes here), and `warmHeld` (`js/creature.js:90,112`) never cleared — ~6 materials per spawn, unbounded growth.

**Git end-state, checked in this revision** (commands in section 9): `git log -1` → `cd945512…` — HEAD is the run's starting commit, so **the run's plan line "the workflow commits" did not happen**. `git status --short` shows **12 modified files** (`README.md`, `index.html`, `js/combat.js`, `js/creature.js`, `js/main.js`, `js/moves.js`, `js/options.js`, `js/sky.js`, `js/surfaces.js`, `serve.mjs`, `style.css`, `tests/README.md`) and **15 untracked entries** (`docs/hardware-notes.md`, `docs/qa/` — this report's copy — `js/caps.js`, `js/gpu.js`, and 11 new test files: the nine browser tests plus `tests/combat/held-mask.mjs` and `tests/serve.mjs`). `git status -sb` → `## qa/hardware-quality-pass` with no upstream; `git stash list` empty. **Practical answer to "is this safe to merge": not yet — commit it first; it has not been pushed and I did not push it.**

## 5. Speed and optimisation: before and after, by method

Method identical both sides: `node probe/perf-baseline.mjs` (playwright-core 1.66.1, headed Edge 159.0.4402.78, `--ignore-gpu-blocklist`, 1366×768, fresh profile per preset, game served by its own `node serve.mjs` on `:5178`, cold cache; `addInitScript` sets `localStorage ruin.opt={quality:…,mode:'free',scene:'free'}` and `sessionStorage ruin.direct=1`). Rendered frames sampled by the game's own instruments (`window.med`/`perf`/`bench` in `js/devtools.js`), all with `readPixels` sync, after `setup()` disabled the rAF loop and `G.res=1`, so numbers are at full preset resolution. Baseline file backed up to `perf-baseline-before.json` (2026-12-29T05:13:34.245Z) before the after-run overwrote it. Single-run point measurements — small deltas are noise.

| Metric | Before (cd945512) | After | Change |
|---|---|---|---|
| Cold load → first playable, low | 13370 ms | **6845 ms** | −49% |
| Cold load, medium | 13714 ms | **7109 ms** | −48% |
| Cold load, high | 15467 ms | **7313 ms** | −53% |
| Median frame, Free Rampage (med, 60 f) low / med / high | 13.9 / 16.1 / 32.5 ms | 13.4 / 14.9 / **25.1 ms** | high −7.4 ms (−23%); low/med within noise |
| p90 frame, high (nearest to p95 — no rendered p95 instrument exists) | 45.5 ms | **35.6 ms** | −9.9 ms (−22%) |
| Blast sample, high (perf, 130 f) | med 48.5, p90 52.8, max 260, **47/130 >50 ms** | med **38.3**, p90 43.7, max 240, **4/130 >50 ms** | −10.2 ms median; over-50 frames 47→4 |
| Blast, low / medium | med 22.0 / 25.1 ms, over50 1 / 1 | 20.4 / 24.1 ms, over50 1 / 1 | small, noise-level |
| GPU means (bench, seed 370000000), high | calm 30.8 / heavy 42.5 ms | **calm 25.1 / heavy 37.0 ms** | −5.7 / −5.5 ms |
| Logic-only p95 (soak, rendering disabled — not on-screen) low/med/high | 6.5 / 8.2 / 11.8 ms | 6.1 / 8.5 / 12.1 ms | within ±0.4 ms — noise |
| JS heap at end of run, low | 263.8 MB | **426.9 MB** | **+163 MB — unexplained**, one GC-dependent reading; medium 372.5→373.1, high 207.5→218.7; flagged as a possible symptom of unbounded `warmHeld` (`js/creature.js:90,112`), not proven; **not re-measured in this revision** |
| Draw calls / triangles (kinds) low/med/high | 136/394k, 137/501k, 132/980k | 134/400k, 136/497k, 137/996k | within ~1–2% — no material change |
| Render buffers | 1093×614 / 1366×768 / 2049×1152 | identical | confirms same-state comparison |

Also from this run's baseline (before numbers, all presets measured, no failures, `window.errs` empty): worst scenes were the high-preset deep blast (47/130 >50 ms, max 260 ms) and one-time warmup hitches of 210–237 ms on first sampled frames; draw-call/triangle budgets held (132–137 calls, ≤996k tris vs the 3.4M cap); shadow redraw costs per fixed view (high: 31.9/29.2 ms with/without); `costs()` breakdown at high (trim 5.1, ground 5.1, titans 6.9 ms); CPU logic 0.33–0.44 ms/frame.

**The cold-load cause correction (attribution, with the commands).** One review first attributed the 10–13 s stall to the first `phys.step`; that was **refuted as stated** — wall-clock instrumentation (`probe/verify-stall2.mjs` and `probe/verify-combined.mjs`, run twice each plus three earlier runs; 7 cold loads total, no game files edited) showed `pipe.render` 9083–9608 ms vs one-shot `frame` 42.6–66.4 ms vs first `phys.step` 14.4–15.8 ms. The profiler evidence was then diagnosed as an aggregation bug: `node probe/verify-raw.mjs` dumped a raw CDP profile showing `nodes[k].id = k+1` while samples are node ids, so the original `qa-profile.mjs` mapped every sample to the *next* node; the corrected aggregation — `node probe/verify-profile.mjs`, a verbatim copy of the run's `qa-profile.mjs` writing to a separate OUT file so the reporter's `qa-profile-results.json` was not overwritten (the exact OUT filename is not recorded in this run's material) — put **9501 ms on the three.js first-use leaf `onFirstUse@three.module.js:7022`** under `render@render.js:104 ← load@main.js:86`, with `step`/wasm only in the 60 ms frame. The original `node qa-profile.mjs` was deliberately **not** re-run (it would overwrite the evidence file). F9 targeted the corrected diagnosis (`compileAsync` before the warm render), which is why load-stall went 9025 → 649 ms.

## 6. Quality findings from the seven reviews, ordered by what a player would notice

**Labels used below.** **Verified (impact)** — a check run during this run reproduced the behaviour. **Presence verified / impact unconfirmed** — the source line exists exactly as quoted (read or greped during this run or this revision) but no check measured its effect; the severity is the reviewing node's judgement. **Refuted as stated** — a check contradicted the claim as written (the underlying defect, if any, is noted). Every item is from this run's seven area reviews unless marked otherwise.

**1. Transformation freezes the game mid-growth — VERIFIED (impact), high** (rendering review). New SkinnedMesh layers compile on first draw: reproduced stalls of 529 ms (Gorrath) / 743 ms (Lyra), +5/+6 programs (`node probe/render-probe.mjs` → `render-results.json`; re-run 558/591 ms). *Fixed by F5:* 244–267 ms residual, from morph-impact FX compiles (`pressure.js` Pulse rig + world debris) that were outside F5's file list — documented in `tests/browser/transform-stall.mjs`. The review's "growth uniforms jump ahead" sub-claim was **refuted** (dt clamped at `main.js:342`).

**2. Cold load freezes the load bar for ~10–13 s — VERIFIED (stall), cause as stated REFUTED** (speed review). Every cold load had one 9.1–10.3 s long task between "Lighting the sky" and "Ready" (`qa-perf-results.json` loadPhases `[3701,'Lighting the sky']→[13999,'Ready']`; 7 cold loads instrumented). Cause is first-render shader compile at `main.js:127`, not the first `phys.step` (commands in section 5). *Fixed by F9:* load-stall test 9025 → 649 ms.

**3. On-screen control tips unreadable over a bright scene — VERIFIED (impact), medium** (interface review). `#keys` ink at 243,234,217 over median scene 202,120,103 = **2.81:1**, 79% of ink below 4.5:1 (probe); independent reproduction 1.79:1/85.5% and 3.16:1/69.2% in two fresh noon frames, while `.goal b` 9.4:1 and `#who` 11.5–12.1:1 pass in the same frames. *Fixed by F2:* both blocks now `rgba(20,14,12,0.72)`, test asserts the exact colour.

**4. Tab skips the fighter list on the phone menu — VERIFIED (impact), medium** (interface review). DOM indices fighters=24, phoneChoices=73, missions=81; 6th Tab reached "Gorrath" (`probe/probe.js` t2, reproduced twice). *Fixed by F3:* second Tab now lands in `#fighters` (6th → 2nd).

**5. GPU context loss = black frame while the clock runs — VERIFIED (impact), medium** (robustness review). `grep webglcontextlost` over `js/`+`index.html`: zero hits; after `forceContextLoss()` in play, `blindSeconds 3.07` / `simSeconds 3.07`, no pause, no message; independent screenshots confirm black frame during play. *Fixed by F6+F9:* pause with `#load` overlay, frozen clock (0.8626 s held for 1.2 s), auto-resume; picture restored (environment regenerated, shadow refresh, fresh surfaces, luminance back to baseline).

**6. Surfaces stay black / world darkens after context restore — line-150 cause REFUTED as stated, defect real** (robustness review). `surfaces.js:150` does discard the only CPU copy (`t.image.data = null`) and there is no restore listener — but a control (in-memory no-op rewrite of that line) darkened identically; the real causes are the lost PMREM environment and lost shadow map, both needed to return to baseline. *Fixed by F6* (which does both env and shadow-needsUpdate). Residual: ~33% pixel difference at one sampled centre pixel with black tC/tD.

**7. Shadow map redraws on a frame-parity timer, ignoring motion — VERIFIED (impact), medium** (rendering review). `main.js:288` parity expression confirmed by `node -e` precedence test; runtime: 90–91 of 181 rAF frames redrew on a still spawn view (~30/s), 17 renderer passes/frame (`probe/render-probe3.mjs` → `render-results3.json`). *Fixed by F9's `shadowMove()`*, but the diff review found a **new gap** (open, section 8 item 2): non-fighter casters (army, crowds, loose debris) can now leave stale shadows while the camera is still.

**8. High preset is iGPU-bound (~30–40 fps) and MSAA 4× costs ~7 ms — VERIFIED (impact), medium** (speed review). GPU timer 32.66 ms (heavier run 47.56) vs CPU logic 10.7–18.8 ms at 2049×1152; msaa4→0 same-state 33.2→26 ms; independent reproduction 32.47→25.36 ms (7.1 ms) plus a live A/B 52.5→36.2→52.1 ms. `WEBGL_multisampled_render_to_texture: false`. *Partially fixed by F9:* `weakGpu` clamps high MSAA to 0 on this machine (after-run median 25.1 ms) — resolution remains open.

**9. Adaptive resolution takes ≥12 s to reach its floor — VERIFIED (impact), medium** (speed review). `++this.fc > 70` gate at `main.js:344`; live samples: 0.74 only at t=7013 while ft EMA climbed 36→93; 71×33.3 ms = 2.36 s/step, 5 steps = 11.8 s. *Fixed by F9's `stepRes`*: frame-loop test shows first step within 700 ms and 1.0→0.5 within 2.5–4 s (`seq:[0.86,0.74,0.518,0.5]`).

**10. Dev server dies on a URL containing a bare `%` — VERIFIED (impact), medium** (robustness review). `curl --path-as-is /%` → process exits with `URIError` at `serve.mjs:6`, port dead for all later requests; reproduced twice independently. *Fixed by F1* (400 + survival, regression test added; curl vector only).

**11. "Reduce flashes" misses the red hurt vignette — VERIFIED (impact), low** (interface review, re-verified in the final verification). `uHurt` written unconditionally at `js/main.js:320` while `soften` (`opt.dim`, main.js:314) gates only uGuard/uFlash/uWhite/uBreak/uImp; pulsing `0.35+0.15*sin(time*5)` below 25% HP. **Not fixed — open (section 8 item 5).**

**12. Everything else, still open, ordered by player impact.** Status column uses the labels above; "presence verified" means the exact line was read or greped (during this run or this revision), with no behavioural check of its effect.

| # | Finding | Where | Status |
|---|---|---|---|
| 13 | Particle pool evicts a uniformly random live slot at capacity — new bursts erase unrelated particles | `js/fx.js:47` (`i = (Math.random() * this.N) \| 0`) | presence verified (final verification grep); impact unconfirmed (low) |
| 14 | Instanced debris draw counts pinned to high-water mark; post-battle draw floor never recovers | `js/destruct.js:70` (`count() { this.mesh.count = this.high; … }`) | presence verified (final verification); impact unconfirmed (low) |
| 15 | Baked-fighter decode runs on main thread in 68–264 ms chunks — source of the 266.7 ms worst live hitch | `js/cast.js:39-40` (await yields only between groups) | presence verified (final verification); impact unconfirmed (low) |
| 16 | `KHR_parallel_shader_compile` present but `compileAsync` never called — ~0.8–1.4 s of synchronous program work in the load's PMREM generation and warm-up render | recorded against pre-fix `js/main.js:127` | **superseded by F9**: `warmShaders()` now awaits `renderer.compileAsync` (F9 row, section 4) and load-stall went 9025 → 649 ms; the final verification's open list does not repeat this item. Whether any PMREM-phase compile time remains was **not separately measured** |
| 17 | LOD swaps pop at 170/420 units, no dead-band | `js/creature.js:156` | impact unconfirmed (low); not re-read in this revision |
| 18 | Flat pale strip in one baseline capture, never attributed | `probe/render-probe.mjs:72` PNG `gorrath-1-baseline.png` | impact unconfirmed (low); present in only one capture |
| 19 | Controller menu nav filters with `e.offsetParent` (null for fixed elements) — phone settings button unreachable by gamepad | `js/pad.js:125` | presence verified (final verification); impact unconfirmed (low) — no physical gamepad was tested |
| 20 | Phone launch-row label `font-size:0` — "Difficulty" invisible | `phone.css:90` | presence verified (final verification); impact unconfirmed (low) |
| 21 | "Crisp edges" / "Reduce flashes" checkboxes unexplained in UI | `index.html:61` | presence verified (final verification); impact unconfirmed (low) |
| 22 | Phone control-editor Timer widget 30 px drag target vs 44 px standard | `js/layout-grid.js:32` (`timer:[W-150,4,54,30]`) | presence verified (final verification); impact unconfirmed (low) |
| 23 | `serve.mjs` root check is a raw string-prefix test (dev server only) | `serve.mjs:7` (`!p.startsWith(root)`) | presence verified (final verification); impact unconfirmed (low) |
| 24 | Seed range mismatch: options accepts ≤0xffffffff, `fromCode` does `% 0x7fffffff` | `js/options.js:24` / `js/worlds.js:32` | presence verified — both lines read in the final verification; impact unconfirmed (low) |
| 25 | Google Fonts fetched every load despite offline play | `index.html:5` | presence verified (final verification); impact unconfirmed (low) |
| 26 | Dead exports `sizeAt`, `BOSS` (second name table) | `js/ascent.js:10`, `js/campaign.js:35` | presence verified — grep found zero uses (final verification); impact unconfirmed (low) |
| 27 | `main.js` still has 47 lines >400 chars, 6 >800, longest 1042 (grew from 66,438 → 72,552 bytes during the pass; F9 extracted functions but didn't split lines) | `js/main.js` | **verified** — measured in the final verification |
| 28 | `melee-gate.mjs` still rebuilds production code by slicing source text (`indexOf('  input(dt) {')`) | `tests/combat/melee-gate.mjs:198` | **verified** — read during the reviews |
| 29 | Prototype splices still have no declared interface (F9 added only a comment) | `js/main.js:347` | **verified** — read during the architecture review; the comment is the only change |
| 30 | README Files guide still omits 22 of 73 js modules | `README.md:67` | **verified** — measured in the final verification. (The architecture review read **71** js files at the pre-change commit; the final count of **73** is after F7/F8 added `js/caps.js` and `js/gpu.js` — the only `js/` files the run added, confirmed by `git status` this revision) |
| 31 | Half the input pipeline's state lives on Game but is written by phone.js | `js/phone.js:111-133` | presence verified (`phone.js:111` read); impact unconfirmed (low) |
| 32 | Distance attenuation re-implemented per call site (review said 8 places; a loose grep found 19 matches — exact count not re-confirmed) | `js/main.js:99` etc. | impact unconfirmed (low); count disputed, not re-counted |
| 33 | Host-profile separation acceptance ("clean B profile sees only B's progress") never run — needs a live second host | code present at `campaign.js:271-284, :340-351` | **not run** — cannot be executed from this checkout (architecture review's only stillOpen item) |
| 34 | Regression gates that slice source (melee-gate, duel-gate's `Body` splice) break silently on rename/re-indent | `tests/combat/duel-gate.mjs:58-62` | **verified** — read during the architecture review |
| 35 | Stale capture artifact `gorrath-1-baseline.png` bright strip | probe PNG | impact unconfirmed (low); not regenerated by this pass |

## 7. The QA pipeline: every check that ran, what it covers, what passed/failed, and what it still does not cover

### Checks that ran in this run

| Stage | Check / command | Covers | Result |
|---|---|---|---|
| Capability probe | `node probe/probe.mjs` → `probe/results.json` (4 configs: headless/headed × default/WebGPU flags), `probe2.mjs` → `results2.json`, `probe3.mjs` → `results3.json` (WebNN,WebNNDeveloper flags) | secure context, `navigator.gpu`, adapter/fallback/device, WebNN, WebGL2, SIMD/SAB/COI, game-code grep | ran; results in section 3 — WebGPU/NPU **unavailable** to pages under defaults, WebGL2 fully available |
| Hardware inventory | PowerShell CIM/PnP, in-memory C# DXGI/D3D probe, file versions, `edge://gpu` shadow-DOM walk (headless + visible, all instances stopped, ports 9333/9334/9335 closed, no files edited) | CPU/GPU/NPU/RAM/display/driver reality vs what pages get | ran; section 3 |
| Performance baseline | `node probe/perf-baseline.mjs` × 3 presets against `node serve.mjs` :5178, machine idle | cold load, med/p90/max frames, blast, bench, soak, kinds, costs, heap, scene load | ran, **all three presets, no failures, `window.errs` empty**; p95 explicitly unavailable |
| Seven area reviews | Architecture (read all 71 js files at the pre-change commit + `node tests/combat/melee-gate.mjs .` exit 0 + `probe/arch-probe.mjs` menu→play→pause→quit, 0 errors); Playable systems (905/905 skills verify + 12 named test commands + 8 scratch probes: input-buffer, grab-life, missions-dump, readme-claims, code-roundtrip 0/4000, content-count, menu-cost); Destruction (`cd tests/destruction && node verify.mjs` 27 groups exit 0 incl. street-gate/prop-gate tickets 80/81 + retries 20 + 3 playwright probes); Rendering (render-probe1–3, offline PNG stats); Interface (probe.js/probe2.js contrast + tab-order, plus own probe-contrast.mjs ×2); Speed (qa-profile/qa-high/qa-high2 JSONs + own timer reproductions); Robustness (robust-a/robust-b probes, serve crash repro ×2, 500/500 replay round-trip, ~70 s soak) | module structure, playable systems, destruction chain, rendering, a11y/UI, perf, save/network robustness | ran; findings in section 6. Several old tickets spot-checked fixed (04, 05, 06, 20, 24, 53-56, 80, 81); the other ~76 old behavioural tickets **not** re-verified |
| Pre-change suite | 6 sim + 22 browser invocations (tests/README list) + duel-gate at cd945512 | full regression baseline | **all exit 0** (`sim 6/6`, `browser 22/22`); also re-ran melee-gate (exit 0) and duel-gate (exit 0, runs=360) during the plan critique |
| Fix plan critique | read every file the plan names + `which pkill` (not found) + `curl :5178` (000) + greps (no context listeners, LAYERS=18, session.mjs:41 always stores quality) + `melee-gate` re-run | plan soundness | **approved: false** — 6 problems (F3 assertion wrong, F6 registration point unspecified, F9 verify loop incomplete, F10 "seven" vs nine, F5 shadow morph term, F1 pkill not portable) and 8 missing items; all addressed in implementation (F3 test asserts 2nd Tab; F6 registers post-renderer; F9 verify = full union incl. duel-gate + all nine new tests; F10 greps nine; shadowMove keeps `morph?.grown`; F1 uses netstat/taskkill; F6's restore listener sets shadow needsUpdate) |
| Per-fix verification | F1 curl chain + `tests/serve.mjs`; F2 pair (with revert negative); F3 focus-order (with revert negative) + phone/interface/flight; F4 held-mask + melee-gate + ascension + duel-gate + skills (plan's own static check was **unpassable** — escalated, corrected); F5 transform-stall (with disabled-warm negative) + ascension/lightning/reveal; F6 context-restore (fails on untouched game) + surfaces; F7 caps (fails without change) + interface; F8 gpu-timer (**no negative run** — structural import dependency); F9 **exact union chain** → 51 PASS, `VERIFY_EXIT=0` + load-stall before/after + `node --check`; F10 grep chain + caps (**no negative run** — docs gate) | each fix | **all ran, all pass**; executed negatives: F1, F2, F3, F4, F5, F6, F7, F9(load-stall) only |
| Independent diff review | re-ran F9 chain, F1 chain, F2 pair, F10 chain, held-mask, tests/serve.mjs; greps for dead code | the changes | **approve** with 6 non-blocking problems (section 4) |
| Final verification | full suite re-run + `probe/perf-baseline.mjs` re-run (after) | end state | `simPassed: true`, `browserPassed: true` — **booleans only, no numeric counts recorded**; perf table in section 5; **verdict amber** |

### Checks run in this revision (2026-12-29, for this report's clarifications)

| Command | Purpose | Output |
|---|---|---|
| `git log -1 --format='%H %ci %s'` (game repo) | settle the git end-state | `cd945512d9e62d6d9322a557b6318177585f1578 2026-12-28 20:20:49 -0700 Put jump and flight within thumb reach and showcase all nine fighters on GitHub` — no new commit |
| `git status --short` | what is uncommitted | 12 modified + 15 untracked entries (listed in section 4) |
| `git status -sb`, `git remote -v`, `git stash list` | push/stash state | `## qa/hardware-quality-pass` (no upstream); origin `https://github.com/chadstthomas-svg/ruinbringer.git`; no stashes |
| `node probe/devmem-check.mjs` (new script in the workspace `probe/`; headless Edge, `http://localhost:5178/`, imports the game's `/js/caps.js`) | resolve the deviceMemory contradiction | `raw.deviceMemory 16`, `caps.deviceMemory 16`, `caps.cores 8`, `tier "medium"`, `weak true`, `pageErrors []` |
| `grep -n "node tests/" tests/README.md \| wc -l` | how many commands the suite index now lists | `39` |
| `grep -n "serve.mjs\|held-mask" tests/README.md` | whether the two non-union tests are indexed | no match |
| `grep -rn "detectAsync\|weakGpu\|gpuTier\|detectSync" js/main.js js/options.js` and `grep -n "initGlTimer\|gpuFrame\|benchmarkGpu\|initGpuTimer" js/main.js js/gpu.js` | what the capability layer actually drives | `options.js:21` tier fallback; `main.js:45` MSAA clamp; `main.js:539` awaited-but-unread `detectAsync()`; `main.js:35` imports only `initGlTimer`; `benchmarkGpu`/`initGpuTimer` appear only in `js/gpu.js` and `tests/browser/gpu-timer.mjs` |

**The full suite was not re-run in this revision** — no suite command appears above, so every suite pass/fail in this report is from the run's own records as quoted.

### What the suite still does not cover

- **Final numeric suite counts do not exist in the run's material** — the final verification recorded `simPassed`/`browserPassed` booleans only; the 6/6 and 22/22 figures are pre-change. This revision did not re-run the suite to produce a number.
- **`tests/serve.mjs` and `tests/combat/held-mask.mjs` are outside both the tests/README index and the F9 union chain** (greps this revision); their only recorded executions are their own tasks' verifies and the diff review's re-runs (exit 0 each).
- **Rendered-frame p95** cannot be reported at all — `js/devtools.js:40` (med) and `:76` (perf) emit median/p90/max only. p90 is used as the nearest percentile; soak's p95 is logic-only (rendering disabled at `:91`).
- **Physical gamepad** never tested (`pad.js:125` filter applied to live DOM instead).
- **Host/two-profile acceptance test** (section 6, row 33) never run — needs a live second host.
- **Destruction vertical-slice playtest** and **visual/screenshot comparison of effects** — not run.
- **Frame-loop.mjs and context-loss.mjs have no true before/after** — written against the fixed tree; failure-without-fix argued from pre-fix code quotes only (F9's own scope note).
- **Old audit's ~76 behavioural tickets** (of 81) not re-verified this run; the old audit explicitly declined to certify performance/accessibility/multiplayer fairness.
- **Memory bandwidth** not isolated (no dedicated bandwidth run); GPU cost does not scale purely with pixels (4× pixel reduction moved only 32.66→18.8 ms).
- **Page-level WebCodecs VideoEncoder probe** and hardware-vs-software image decode — not determinable/not run.
- **Browser vector for the serve crash** (`<img src="…/%">`) not tested — only the curl vector (a browser may percent-encode to `%25`); F1 is therefore proven for curl, not for browser-encoded URLs.
- **Full WebGPU path in-game**: `initGpuTimer`/`benchmarkGpu` are never imported by game code — F8's chain is inert by design of that task (grep this revision).
- **Single-run point measurements** throughout perf — no repeats, so small deltas are noise; heap readings are GC-timing dependent. The three-repeat heap check was **not run in this revision**.

## 8. What is still open, and the order you would take it in

**Direct answers to the questions this report can answer from the run** (recommendations are labelled; everything else is quoted from checks above):

- **Is it safe to merge / what is the git state?** Nothing is committed — HEAD is still `cd945512`, 12 modified + 15 untracked entries (section 4). Commit first. Not pushed; I did not push and did not query the remote.
- **What does amber mean / what makes it green?** The run produced only the word `amber`; the gate in section 2 is this report's recommendation.
- **deviceMemory 16 or absent?** 16 on this machine, measured twice (probe and this revision's `devmem-check.mjs`); `caps.js` reads 16. The F7 note's "no deviceMemory" premise does not match measurement and its origin is not established.
- **Final suite counts?** Only booleans exist for the final run; 6/6 and 22/22 are pre-change; the most recent full execution recorded is 51 PASS / `VERIFY_EXIT=0` (diff review's re-run of the union chain).
- **Is the +163 MB heap a leak?** Unknown — one GC-dependent reading, `warmHeld` is a plausible contributor (never trimmed, `js/creature.js:90,112`), and **the three-repeat check has not been run** (item 3 below).
- **F8: wire or delete?** *Recommendation:* wire it only if `stepRes` can get a per-frame value from it — the diff review notes its WebGPU rung would return a constant (`js/gpu.js:128`), which `stepRes` cannot use; otherwise delete `benchmarkGpu`/`initGpuTimer`. Keeping them costs a test-only module and documentation that overstates an inert path.
- **Will closing items 1–6 reach 60 fps?** The run does not establish that. Its own forced-floor measurement (resolution 0.5) was **18.8 ms GPU median**, still above the 16.7 ms budget of one 60 Hz frame, so by the run's numbers high preset does not reach 60 fps on this Adreno at *any* resolution step without further work; GPU work is the binding constraint in every measurement here. *Recommendation:* treat item 6 as measurement-led, not a promise.
- **Pull the hurt-vignette fix forward?** *Recommendation:* yes — it is a one-line gate on `uHurt` (`js/main.js:320`) plus a test, it is a photosensitivity issue (item 5), and it is cheaper than any perf item. This is advice, not a run result.
- **Does F7 change anything a player on this Adreno laptop sees?** Not through the tier: `gpuTier` returns `'medium'` here, which was already the hard-coded default, and stored quality always wins anyway (section 3). The visible change on this machine comes from F9 consuming `weakGpu`: high preset MSAA 4→0, part of the measured high-preset gain (section 5). On other hardware the no-stored-quality default can now be low or high instead of always medium.
- **Is F1 proven for the browser's `%` encoding?** No — curl only (section 4 F1 row, section 7 gaps).

Ordered to-do (unchanged from the run's findings; numbering as in section 6):

1. **Kill the residual transform hitch (244–267 ms).** Pre-compile the morph-impact FX programs (`pressure.js` Pulse rig, world debris material) in the same idle warm-up F5 already built — they were outside F5's file list. Highest player-facing annoyance left; one file group + extend `transform-stall.mjs`'s threshold.
2. **Fix the shadow gate's caster gap (diff-review P4).** `shadowMove()` (`js/main.js:348-357`) tracks only camera/sun/fighter roots — army machines (`js/army.js:28`), herd meshes (`js/crowd.js:72`), falling debris (`js/destruct.js:610`) keep stale shadows while the camera is still. Add those casters to the dirty set or a cheap periodic fallback refresh; extend `frame-loop.mjs`.
3. **Prove or dismiss the +163 MB low-preset heap.** Trim `warmHeld` (`js/creature.js:90,112` — never cleared, ~6 materials per spawn) and re-run `perf-baseline.mjs` three times to see if 426.9 MB was GC timing or a real leak. Not run in this revision.
4. **Wire or delete F8's dead code** (recommendation above). Also remove the write-only `this.gpuT` (`js/main.js:63`) and `this.fc` (`js/main.js:77,419,421`) either way.
5. **Reduce-flashes covers the hurt vignette** — gate `uHurt` at `js/main.js:320` with `opt.dim` like its siblings; photosensitivity issue, one line + a test. Candidate to pull forward (recommendation above).
6. **Push high preset toward 60 fps.** MSAA clamp landed; next levers are the resolution step aggressiveness and the 0.5 floor trade-off — measure first with the GL timer (`initGlTimer` already exists), don't guess. Per the numbers in section 5, the floor itself (18.8 ms) is above the 60 Hz budget, so this is GPU-work reduction, not just scaling.
7. **The two low-severity effects items** — age-biased particle eviction (`js/fx.js:47`) and high-water instanced counts (`js/destruct.js:70`); both are contained and testable.
8. **Mobile/gamepad a11y pack** — `pad.js:125` offsetParent, `phone.css:90` font-size:0, unexplained checkboxes (`index.html:61`), 30 px Timer drag target (`js/layout-grid.js:32`); batch, small, each with a DOM assertion.
9. **Robustness leftovers** — serve.mjs prefix containment, seed range mismatch (`options.js:24` vs `worlds.js:32`), self-host the fonts, dead exports (`sizeAt`, `BOSS`).
10. **Structural debt when there's appetite** — split `main.js` long lines (642 lines / 47 >400 chars), declare the Combat/World/Under interface instead of a comment, de-slice melee-gate/duel-gate from source text, finish the README module map (22 modules missing).
11. **Two checks nobody can do from this checkout** — host-profile separation acceptance (row 33; needs a live second host) and the destruction playtest/visual comparison (needs a human).
12. **Housekeeping before any merge** — commit the working tree, record a numeric full-suite run (including `tests/serve.mjs` and `held-mask.mjs`), and decide whether `docs/qa/` ships with the branch.

## 9. How to reproduce everything in this report, with the exact commands

All commands run from the paths shown; the game repo is `C:/Users/chads/Documents/Codex/2026-12-27/le/work/Ruinbringer-physics`, the workspace is `C:/Users/chads/.zcode/workspace/draft-09740a85-78c9-42bc-97af-d2301ff5295f`. Playwright-core 1.66.1 (imported by absolute file URL from `C:/Users/chads/Documents/Codex/2026-12-27/le/work/node_modules/playwright-core/index.mjs`) and Edge at `C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe` are required for every browser test (per `tests/README.md:6`).

**Git end-state (run in this revision):**
```
cd C:/Users/chads/Documents/Codex/2026-12-27/le/work/Ruinbringer-physics
git log -1 --format='%H %ci %s'
git status --short
git status -sb
git remote -v
git stash list
```

**Capability probe (section 3):**
```
node C:/Users/chads/.zcode/workspace/draft-09740a85-78c9-42bc-97af-d2301ff5295f/probe/probe.mjs
node C:/Users/chads/.zcode/workspace/draft-09740a85-78c9-42bc-97af-d2301ff5295f/probe/probe2.mjs
node C:/Users/chads/.zcode/workspace/draft-09740a85-78c9-42bc-97af-d2301ff5295f/probe/probe3.mjs
```
Outputs: `probe/results.json`, `probe/results2.json`, `probe/results3.json`. WebGPU flags used inside the probe: `--enable-unsafe-webgpu --enable-features=Vulkan --ignore-gpu-blocklist`; WebNN: `--enable-features=WebNN` / `WebNN,WebNNDeveloper`.

**deviceMemory / caps check (this revision; script written in this revision):**
```
node C:/Users/chads/.zcode/workspace/draft-09740a85-78c9-42bc-97af-d2301ff5295f/probe/devmem-check.mjs
```
Requires the game server already listening on `:5178` (a listener was present when this revision ran it). Expected output as quoted in section 3: `deviceMemory 16`, `tier "medium"`, `weak true`.

**Performance baseline (sections 2 and 5):**
```
cd C:/Users/chads/Documents/Codex/2026-12-27/le/work/Ruinbringer-physics
node serve.mjs            # leaves a server on :5178
node C:/Users/chads/.zcode/workspace/draft-09740a85-78c9-42bc-97af-d2301ff5295f/probe/perf-baseline.mjs
```
Runs low/medium/high, one fresh profile per preset, and writes `probe/qa-perf-results.json` (the baseline copy is `perf-baseline-before.json`).

**Cold-load stall attribution (section 5):**
```
node C:/Users/chads/.zcode/workspace/draft-09740a85-78c9-42bc-97af-d2301ff5295f/probe/verify-stall2.mjs
node C:/Users/chads/.zcode/workspace/draft-09740a85-78c9-42bc-97af-d2301ff5295f/probe/verify-combined.mjs
node C:/Users/chads/.zcode/workspace/draft-09740a85-78c9-42bc-97af-d2301ff5295f/probe/verify-raw.mjs
node C:/Users/chads/.zcode/workspace/draft-09740a85-78c9-42bc-97af-d2301ff5295f/probe/verify-profile.mjs
```
Caveats carried from the run: `verify-profile.mjs` is a verbatim copy of the run's `qa-profile.mjs` writing to a **separate OUT file** (its exact output filename is not recorded in this run's material); the original `node qa-profile.mjs` was **not** re-run because it would overwrite the reporter's `qa-profile-results.json` evidence file. The 9501 ms `onFirstUse` figure comes from the corrected aggregation these scripts produced.

**F1 — server survival (exact chain from the fix plan):**
```
cd C:/Users/chads/Documents/Codex/2026-12-27/le/work/Ruinbringer-physics
pid=$(netstat -ano | grep ':5178' | grep LISTENING | head -1 | awk '{print $NF}'); [ -n "$pid" ] && taskkill //F //PID "$pid"
(node serve.mjs >/tmp/serve-fix.log 2>&1 & echo $! >/tmp/serve-fix.pid); sleep 1
a=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5178/)
b=$(curl -s --path-as-is -o /dev/null -w '%{http_code}' 'http://127.0.0.1:5178/%')
c=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5178/js/main.js)
kill $(cat /tmp/serve-fix.pid); echo "root=$a pct=$b main=$c"   # expect: root=200 pct=400 main=200
node tests/serve.mjs .
```
(Note: `pkill` does not exist on this win32 Git Bash — `which pkill` exits 1 — hence the netstat/taskkill pre-check.)

**F2–F10, each new/changed test, exact commands:**
```
cd C:/Users/chads/Documents/Codex/2026-12-27/le/work/Ruinbringer-physics
node tests/browser/tips-contrast.mjs .        # F2
node tests/browser/focus-order.mjs .          # F3
node tests/combat/held-mask.mjs .             # F4
node tests/browser/transform-stall.mjs .      # F5
node tests/browser/context-restore.mjs .      # F6
node tests/browser/caps.mjs .                 # F7
node tests/browser/gpu-timer.mjs .            # F8
node tests/browser/frame-loop.mjs .           # F9
node tests/browser/context-loss.mjs .         # F9
node tests/browser/load-stall.mjs .           # F9  (pre-fix 9025 ms → post-fix 649 ms)
```

**The full union gate (what F9's verify ran; re-run by the independent diff review — 51 PASS, `VERIFY_EXIT=0`):**
```
cd C:/Users/chads/Documents/Codex/2026-12-27/le/work/Ruinbringer-physics
node tests/browser/tips-contrast.mjs . && node tests/browser/focus-order.mjs . && node tests/browser/transform-stall.mjs . && node tests/browser/context-restore.mjs . && node tests/browser/caps.mjs . && node tests/browser/gpu-timer.mjs . && node tests/browser/frame-loop.mjs . && node tests/browser/context-loss.mjs . && node tests/browser/load-stall.mjs . && node tests/combat/duel-gate.mjs . && for t in tests/destruction/verify.mjs tests/combat/rays.mjs tests/combat/ascension.mjs tests/combat/melee-gate.mjs tests/skills/verify.mjs tests/saves/progress.mjs tests/saves/browser.mjs tests/browser/pad.mjs tests/browser/controls.mjs tests/browser/results.mjs tests/browser/interface.mjs tests/browser/phone.mjs tests/browser/phone-layout.mjs tests/browser/layout-grid.mjs tests/browser/gestures.mjs tests/browser/flight.mjs tests/browser/campaign.mjs tests/browser/duel.mjs tests/browser/portraits.mjs tests/browser/rivals.mjs tests/browser/reveal.mjs tests/browser/buffers.mjs tests/browser/lighting.mjs tests/browser/impacts.mjs tests/browser/lightning.mjs tests/browser/retries.mjs tests/browser/surfaces.mjs tests/skills/live.mjs; do node "$t" . || exit 1; done; node tests/browser/portraits.mjs . --quiet; echo "VERIFY_EXIT=$?"
```
Note what this chain does **not** include: `tests/serve.mjs` and `tests/combat/held-mask.mjs` (run separately by F1/F4 and re-run by the diff review).

**F10 docs check and the suite-index count (this revision):**
```
cd C:/Users/chads/Documents/Codex/2026-12-27/le/work/Ruinbringer-physics
grep -q tips-contrast.mjs tests/README.md && grep -q focus-order.mjs tests/README.md && grep -q transform-stall.mjs tests/README.md && grep -q context-restore.mjs tests/README.md && grep -q caps.mjs tests/README.md && grep -q gpu-timer.mjs tests/README.md && grep -q frame-loop.mjs tests/README.md && grep -q context-loss.mjs tests/README.md && grep -q load-stall.mjs tests/README.md && grep -q js/caps.js README.md && grep -q js/gpu.js README.md && grep -q WebNN docs/hardware-notes.md; echo exit=$?
grep -n "node tests/" tests/README.md | wc -l     # 39 (this revision)
grep -n "serve.mjs\|held-mask" tests/README.md   # no match (this revision)
```

**Reproducing a specific finding:**
- Transform stall (pre-fix): `node probe/render-probe.mjs` and `render-probe2.mjs` → `probe/render-results.json` / `render-results2.json` (529–743 ms long tasks, +5/+6 programs).
- Shadow parity gate (pre-fix): `node probe/render-probe3.mjs` → `probe/render-results3.json` (`shadowRedraws 90–91 / rafFrames 181`).
- Context loss (pre-fix behaviour): `node probe/robust-b.mjs` → `probe/robust-b.json` (`blindSeconds ≈ simSeconds ≈ 3`, black frame).
- HUD contrast: `node probe/probe.js` and `probe/probe2.js` (backup of the cited original numbers: `probe/results.reporter-backup.json`), or write `probe-contrast.mjs` against `tests/browser/session.mjs` as one reviewer did (1.79:1 / 85.5% fail in a noon frame).
- Serve crash on the unfixed file: `git stash`/`git checkout -- serve.mjs`, then the F1 curl chain above (`pct=000`), restore afterwards.
- The capability grep that found zero detection at baseline: `grep -rn -i -E 'navigator\.gpu|requestAdapter|navigator\.ml|WebGPU|deviceMemory|hardwareConcurrency|isSecureContext|SharedArrayBuffer|crossOriginIsolated|WebAssembly\.' js/ index.html` (now returns hits only from the new `js/caps.js`/`js/gpu.js`).
- What the capability layer drives (this revision): `grep -rn "detectAsync\|weakGpu\|gpuTier\|detectSync" js/main.js js/options.js` and `grep -n "initGlTimer\|gpuFrame\|benchmarkGpu\|initGpuTimer" js/main.js js/gpu.js` — outputs quoted in section 7.

**Git state:** branch `qa/hardware-quality-pass`, HEAD still `cd945512`, **all changes uncommitted in the working tree, not pushed** (checked in this revision; commands above).

---

*Every number in this report comes from this run: the capability probe (`probe/results*.json`), the hardware inventory (CIM/DXGI/`edge://gpu`), the before/after performance probes (`perf-baseline.mjs`, `qa-*.json`), the seven area reviews' own commands, each fix task's named verification command, the independent diff review's re-runs, the final suite + perf verification, and — in this revision — the git commands, `probe/devmem-check.mjs`, the tests/README greps and the consumer greps, each quoted in section 7. Checks were run only where this report says they were; the full suite and the three-repeat heap check were **not** run in this revision, and everything else unrun is marked as such.*
