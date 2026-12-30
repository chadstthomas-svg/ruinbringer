# Ruinbringer backlog — what is still open, and what can be enhanced

**Basis:** `efc9257` on `qa/hardware-quality-pass` — the tree as the multi-agent QA run left it, every line below re-checked against the source after the run.
**Date:** 2026-12-30
**Companion:** [`Ruinbringer-Full-QA-Report.md`](Ruinbringer-Full-QA-Report.md) records what the run *measured*; this file is what remains *to be done*.

**Effort:** **S** under half an hour · **M** about half a day · **L** days
**Batch:** items sharing a file are numbered together so they can land as one commit.

Nothing here is a confirmed defect unless it says so. Items were verified by reading the source at `efc9257`; where a claim rests on a measurement rather than a read, the measurement is named.

---

## Status

**Updated 2026-12-30.** **Tier 1 items 1–9 are closed** in `7f0add3`, each verified by a test that fails without the fix. Items 10 and 11 are the run's own remaining gates; item 12 needs a person or a second machine.

| Item | State |
|---|---|
| 1 · hurt vignette gate | **Done** — `uHurt` now rides the `soften` gate (`main.js:322`); `tests/main/gates.mjs` |
| 2 · shadow caster set | **Done** — army, debris, bodies and props now in the snapshot; `tests/browser/frame-loop.mjs`, `tests/browser/campaign.mjs` |
| 3 · `warmHeld` bound | **Mechanism done, measurement still open** — keyed by program (`creature.js:113`), `tests/warm-hold.mjs` fails at `30 !== 6` without it. The **+163 MB heap delta was not re-measured**, so the prime-suspect claim above is still unproven |
| 4 · path containment | **Done** — separator boundary plus NUL rejection; `tests/serve.mjs` |
| 5 · seed range | **Done** — one range, `[0, 0x7fffffff)`; `tests/seed-roundtrip.mjs` |
| 6 · future-version saves | **Done** — kept, reported via `issue`, never merged down; `tests/saves/progress.mjs` |
| 7 · quota fallback | **Done** — memory fallback, `QuotaExceededError` warned once, private mode silent; `tests/main/gates.mjs` |
| 8 · hide/show | **Done** — suspends audio, resumes only the pause it took; `tests/main/gates.mjs` |
| 9 · `watch()` binding | **Done** — scope captured in a named `store`; `tests/saves/watch.mjs`. *The original mechanism wording in item 9 was imprecise — corrected below* |
| 10, 11 | Open — the run's own gates |
| 12 | Open — needs a human or a second host |

**Tier 2, worked 2026-12-30 against `7f0add3`:**

| Item | State |
|---|---|
| 13 · particle hot loop | **Done** — comparator and index buffer reused, no per-frame array or closure; `tests/fx-order.mjs` proves instance-attribute order bit-exact against a verbatim pre-change loop, mutation-checked |
| 14 · "no dead zone" | **Closed — item was wrong, nothing landed.** See the item and item 51 |
| 15 · shadow wrapper allocation | **Done** — `on` hoisted to `this.shOn` (`main.js:75`); `tests/main/frame-loop-gates.mjs` |
| 16, 17 · herd `sqrt` and draw distance | **Done** — `SC` cache stores the three matrix components *and* the length, so staleness from direct `instanceMatrix.array` writes is **detected**, not assumed; trees keep 1000, non-leaf props cut to 500. `tests/destruction/herd-cull.mjs` |
| 18, 20 · dead exports, README table | **Done** — `sizeAt` and `BOSS` removed after a repo-wide importer check; README now documents **73 of 73** modules |
| 19 · dead GPU-timer plumbing | **Half done** — `this.gpuT` and `this.fc` deleted. `benchmarkGpu`/`initGpuTimer` kept, as instructed: `tests/browser/gpu-timer.mjs` is their only caller and "wire it or delete it" remains an open decision for the owner |
| 21–23 · phone label, touch target, pad layout | **Done** — the caption stacks above the select (`phone.css:91`), and the auto column is now 5 px *narrower* so `#go` is wider than shipped; timer raised to 44 px **and moved from y 4 to y 0**, because at y 4 the taller box intersected `#rivalbar` by 2 px in all four portrait sizes and `#toast` by 5 px at 640×300 (measured live, not guessed); `nav()` returns `null` when idle, so 200 idle calls went from **6000 `offsetParent` reads and 200 `querySelectorAll` to 0 and 0**, with the reachable list cached and invalidated by `MutationObserver`, `takeRecords()`, focus events and resize |
| 24–27 · fonts, anisotropy, PMREM, bloom | **In progress** |
| 28 · lighting warning assertion | **Done** — `tests/browser/lighting.mjs` now fails on an unapplied patch, proven by a negative run in which Three's `getPointLightInfo` was renamed in a scratch copy: all 8 scenes still rendered with no shader errors and pixel counts within 1–3 of ~71,000, and this assertion was the only failure. See item 52 for what it still does not cover |

**New items 51 and 52** were added below in Tier 5.

**Tier 2, batches E and F, 2026-12-30:**

| Item | State |
|---|---|
| 24 · fonts | **Done** — the blocking `<link rel=stylesheet>` to `fonts.googleapis.com` held the document `load` event open even with `media="print"` (proved on a minimal page: `goto` timed out at 30 s). Replaced with a CORS `fetch` under a 3 s `AbortController` deadline plus five `@font-face` rules with `local()` stand-ins declared first, so the late-arriving sheet still wins. Four network modes now reach first paint at 68–88 ms; online A/B against the original head gives identical boxes with first paint 88 ms vs 224 ms. **See item 54 — this is a metric approximation, not true self-hosting** |
| 25 · anisotropy | **Done** — gated on `detectSync().ext.EXT_texture_filter_anisotropic` via `anisOf` (`surfaces.js:145`); the arrays record 0 rather than claiming a value when the extension is absent. Hardware-present behaviour byte-identical to before |
| 26 · PMREM generator | **Done** — one generator cached and rebuilt only if the renderer differs (`sky.js:131`), with `dropGenerator()` (`:139`) called from the existing restore listener *first*, because three's `onContextRestore` recreates `properties`/`textures` and would otherwise leave a dead cached object (`:108`). Reuse-vs-fresh picture difference was ≤ the render's own repeat noise |
| 27 · bloom tail | **Closed — item was wrong, nothing landed.** See the item |
| 21–23 · phone and pad | **Done** — see above. Missing guards recorded as item 53 |

**A note on this document's own reliability.** Items **14** and **27** were both disproved by measurement once an agent was sent to implement them, and **nothing was shipped for either**. The pattern is the same in both: the original text named a specific defect, the line numbers were accurate, and the *claim* was not. Whoever wrote this document (2026-12-30) verified citations against source but took the defect descriptions on trust from earlier passes. **Treat every remaining item as a claim to re-verify before implementing, not a confirmed defect** — which is what the preamble already said, and which two for two disproofs now make concrete.

**Item 11 — the recorded full-suite run, 2026-12-30, at `1121ffb` (wave 2).** Every `*.mjs` under `tests/` except the `session.mjs` helper, run serially, one at a time, in 1981 s (33 min). Per-test results are in `docs/qa/suite-2026-12-30.txt`.

**74 pass, 3 fail.** All three failures were investigated individually, and **none of them is a regression in the game**:

| Reported failure | What it actually is |
|---|---|
| `tests/combat/duel-report.mjs` (0 s) | **Not a test.** It is a report generator: line 7 is `assert.ok(entries.length,'Pass one or more duel logs')`, so invoking it with `.` reaches `fs.readFileSync('.')` → EISDIR. The run's file glob wrongly included it |
| `tests/browser/transform-stall.mjs` | **A flaky gate** — item 55. Passes 3/3 alone at HEAD and 3/3 at wave 1 |
| `tests/browser/retries.mjs` | **Load-sensitive** — passes 3/3 alone at HEAD, passed at wave 1, failed only inside the sustained 33-minute run |

So the honest summary of the wave-2 tree is: **no regressions**, but the suite cannot currently produce a clean aggregate exit, because two of its gates are timing-sensitive and one of the files in the glob is not a test. Both of those are defects in the QA pipeline rather than in the game, which is what items 55 and 56 record.

**56 · `retries` plateau assertion is load-sensitive, and five shader programs are recompiled on every load — M**
`tests/browser/retries.mjs:111` asserts that `[geometries, textures, programs]` is identical across repeated `load()` calls. It passes **3/3 alone** and passes after `lightning.mjs`, but fails **2/2 when run after sustained heavy load** — once inside the 33-minute suite, once after `impacts.mjs` + `lighting.mjs`. The failure is `no plateau … [336,32,49]` against an expected `[336,32,47]`: **two extra programs** that do not come back.

A dedicated probe (`info.programs` per reload, alone *and* after the same heavy load) found:

- **No leak.** `info.programs.length` is stable at **47** across 12 reloads alone and 6 under load. The count does not grow.
- **But there is real churn.** Every single `load()` destroys **5 programs and compiles 5 new ones** — cache keys `51,52 → 73,74 → 95,96 → …`. Count-stable, work-repeated, and it contributes to load time. Nothing documented this.
- The **47 → 49 jump was never captured in the act**, so whether those two are a transient overlap of the churning programs or genuinely retained ones is **not established**. Do not assume either.

HEAD's steady-state is 47 where wave 1's was 45; that +2 is the `PMREMGenerator` now retaining its materials, which is the *intended* effect of item 26, not a defect.

*Fix:* two separate things. (a) Make the assertion tolerate the transient — assert the plateau on the count *after* a settle frame, or assert no monotonic growth across many reloads rather than exact equality across five. (b) The churn is the real find: five programs are rebuilt on every scene load, and item 26 fixed exactly this pattern for the PMREM generator. Find which five and why their materials are rebuilt, and stop it.

**47 · a test runner — DONE 2026-12-30.** `tests/run.mjs` now exists. `node tests/run.mjs .` runs the whole suite serially and **exits nonzero on failure**; `--only <substring>`, `--list`, `--bail`, `--timeout <ms>` and `--out <file>` are supported. Verified: 74 tests and 2 skips listed with reasons, a passing run exits 0 with `1 of 1 passed`, a forced failure exits 1, a no-match filter exits 2, and `--list --only combat` filters correctly. The two skips are `browser/session.mjs` (the helper every browser test imports) and `combat/duel-report.mjs` (a report generator, not a test) — which is the file that made the 2026-12-30 aggregate run report a phantom failure. **Remaining from item 47:** `tests/README.md` still lists 6 simulation and 33 browser commands individually instead of the runner, and the six capitalised destruction diagnostics plus `tests/serve.mjs` are still absent from every documented command list. **Remaining from item 46:** still no `package.json`, so `npm test` does not exist and dependencies are still installed with `npm install --no-save`.

**Withdrawn — `pad.js` observer during play.** A claim was raised on 2026-12-30 that item 23's cached control list is invalidated every frame during gameplay, because `pad.js:139` observes `document` with `{subtree, childList, attributes, characterData}` and `main.js:328` runs `hud()` every frame in play. **This is false and was retracted after measurement.** `main.js:448` returns from `padFrame` during play before reaching `pad.nav()` at `:451`, so `controls()` and its observer are never active in play at all — and `hud()` only runs in play. Measured with the observer attached on the menu screen, where `nav()` is actually called: **0 mutations in 121 frames**, and 0 in play state as well. Item 23 stands and `pad.js` needs no fix. The observation that `attributes`/`characterData` are broader than strictly necessary is true but measured to cost nothing, so it is not a defect.

---

## Tier 1 · Blockers

Correctness, data loss, safety, accessibility, plus the report's own stated gate. Nothing in Tier 2 or 3 matters until these are closed.

**1 · Reduce flashes does not cover the hurt vignette — S**
`js/main.js:320` writes `u.uHurt.value` unconditionally while its siblings on the same line are gated by `soften`; `js/render.js:57` applies it with no dim term. Below 25% HP the red edge pulses at `0.35 + .15*sin(time*5)` regardless of the player's photosensitivity setting.
*Fix:* gate with `opt.dim` like `uImp`/`uFlash`/`uWhite`/`uBreak`/`uGuard`; assert it.

**2 · Shadow map misses army, herd and debris casters — M**
`js/main.js:348-356` `shadowMove()` snapshots only camera, sun and fighter positions. `js/army.js:28`, `js/crowd.js:70` and `js/destruct.js:610` cast shadows but are not in that vector, so a still camera leaves them stale. They are covered only incidentally by `shadowDirty` from `onCollapse`/`onImpact` (`main.js:133,136`), so a debris body sliding without a new impact never redraws the map.
*Fix:* add those casters to the dirty set, or a cheap periodic fallback; extend `tests/browser/frame-loop.mjs`.

**3 · `warmHeld` grows without bound — M**
`js/creature.js:90` declares it, `:112` pushes skin and child materials on every `Body` construction, nothing ever clears it. It exists to keep shader programs linked, but it accumulates roughly six materials per spawn. It is the prime suspect for the **+163 MB** low-preset heap the run measured and never explained (263.8 → 426.9 MB).
*Fix:* clear after warm-up or key by program; re-run `probe/perf-baseline.mjs` three times to prove it either way.

**4 · `serve.mjs` path containment is a raw prefix test — S**
`serve.mjs:9` is `if (!p.startsWith(root))` with no trailing separator, so a sibling directory named `Ruinbringer-physics-evil` passes. `serve.mjs:7` also does not reject a null byte. Localhost-only, so low risk — but it is the kind of check that gets copied.
*Fix:* `p === root || p.startsWith(root + path.sep)`; reject `\0`. `tests/serve.mjs` already exists — extend it.

**5 · Seed range mismatch breaks round-tripping — S**
`js/options.js:24` accepts `seed <= 0xffffffff`; `js/worlds.js:32` `fromCode` returns `parseInt(t,36) % 0x7fffffff`. A stored seed above `0x7fffffff` survives options but cannot return through the world code field, so a shared or replayed seed silently differs.
*Fix:* one range used in both places, plus a round-trip assertion.

**6 · Campaign saves from a future version are rejected, not preserved — M**
`js/campaign.js:82` `(raw.v!==1 && raw.v!==2)` throws `Invalid progress`; callers fall back to the other store (`campaign.js:153-154`), so a save written by a newer build is dropped rather than kept. `saves.js` writes a `.backup` key on migration, but nothing ever restores it.
*Fix:* an explicit "this save is from a newer version" path that preserves the payload. Pair with item 40.

**7 · Settings stop persisting silently when storage is full — S**
`js/main.js:46` `store.set` is `catch { /* private mode */ }` — a `QuotaExceededError` is indistinguishable from private mode, and settings quietly stop saving. The campaign store has a real in-memory fallback (`saves.js:33-38`); `store` does not.

**8 · Hiding the tab pauses but never resumes, and audio keeps playing — S**
`js/main.js:631` calls `pause()` on `visibilitychange` and never resumes, and never calls `G.audio.suspend(true)`. Music keeps running in a hidden tab — battery cost, and the tab throttles while audio plays.
*Fix:* suspend audio on hide and resume on show only if we paused ourselves — the same pattern `onLost`/`onRestored` already uses for context loss.

**9 · `this` inside an arrow in `saves.js` `watch()` — S**
`js/saves.js:83` `this.atomic(fn).catch(...)` sits inside the `refresh` arrow. *Correction:* `this` there is the **receiver of the `watch` call** — which today is the store object, via `campaign.js:173` `local.watch?.(...)` — **not** `scope()`'s `this` (which is `undefined` in a module, so the original wording described a different failure than the real one). The real hazard is a **destructured or unbound call**: `const {watch} = store; watch(fn)` makes `this` `undefined` and line 83 throws `TypeError: Cannot read properties of undefined (reading 'atomic')`. Still one refactor from a crash, and the fix below is the right one.
*Fix:* object-literal method, or capture the scope in a named const.

**10 · Counter-run the F9 tests against reverted code — M**
`tests/browser/frame-loop.mjs` and `context-loss.mjs` were written against the *fixed* tree and argued from pre-fix code quotes. Neither has a real negative run, so neither proves it would fail without the fix.

**11 · One recorded numeric full-suite run — M**
The last recorded run predates `tests/serve.mjs` and `tests/combat/held-mask.mjs`. Run the whole suite once and record the numbers, including those two.

**12 · Decide the three items that cannot be instrumented from this checkout — M**
Host-profile separation (needs a live second host), destruction playtest and visual comparison (needs a human), and the WebGPU/NPU/WebNN note (needs hardware that is not blocklisted). The report ends "amber" until these are decided.

---

## Tier 2 · Quick wins

All **S**. High value per minute; every line verified against source at `efc9257`.

**Batch A · `fx.js`**

**13 · Per-frame allocation and sort in the particle hot loop — S**
`js/fx.js:162` builds `const O = []`, pushes every live index and sorts with a closure comparator **every frame** (1300 particles on High), and uses `** 2` for squared distance.
*Fix:* hoist a `Uint16Array` index in the constructor, sort a typed slice or bucket by depth, `dx*dx`.

**Batch B · `main.js` frame loop**

**14 · Adaptive resolution has no dead zone — NOT A DEFECT, CLOSED**
~~`js/main.js:418-423` steps at most every 500 ms with `.7` / `.86` multipliers. Around 27 ms it oscillates between down and up steps forever, and a full 1.0 → 0.5 descent takes ~3.5 s of visibly wrong resolution.~~

**This item was wrong and is closed.** The shipped `stepRes` ladder is:

```js
if (this.ft > 50) this.res = Math.max(.5, this.res * .7);
else if (this.ft > 27) this.res = Math.max(.5, this.res * .86);
else if (this.ft < 17.5 && this.res < 1) this.res = Math.min(1, this.res * 1.1);
```

Evaluated directly, resolution is **unchanged** for every `ft` in `[17.5, 27]` — there is a dead zone, it is intentional, and the comment above `stepRes` documents it. The hysteresis band is what *prevents* the oscillation claimed here. The "~3.5 s descent" half is stale too: the 71-frame gate it describes was already replaced by the 500 ms gate, and `tests/browser/frame-loop.mjs` now asserts a 700 ms first step.

Applying the thresholds this item specified (`down >33, up <15`) was simulated against the shipped ladder and would have: broken `tests/browser/buffers.mjs:35` (on the rAF fallback `ft` converges to exactly 15, and `15 < 15` is false, so resolution sticks at 0.5), broken `frame-loop.mjs:78`, and made the descent **slower** (2040 → ~3120 ms at 60 ms frames). It was not landed. The real defect in this area is item 51.

**15 · Shadow wrapper allocates per pass — S**
`js/main.js:73` creates `const on = []` and a fresh arrow inside `sm.render` on every invocation, and runs `f.body.shade(true/false)` twice per pass.
*Fix:* hoist `on` to a member array.

**Batch C · `crowd.js`**

**16 · Double `sqrt` per instance per frame — S**
`js/crowd.js:98` `Herd.cull` recomputes a scale length for every instance every frame although it only changes at `setMatrixAt`.
*Fix:* cache it in a parallel `Float32Array` when the matrix is written.

**17 · Herd draw distance — S**
`js/crowd.js:68` defaults `far` to `Math.min(1000, …)` and every `InstancedMesh` is `frustumCulled = false`, so herds render to 1 km across three LOD levels.
*Fix:* ~500 for non-leaf props.

**Batch D · dead code and docs**

**18 · Dead exports — S**
`js/ascent.js:10` `sizeAt` and `js/campaign.js:35` `BOSS` have zero importers across `js/` and `tests/`.

**19 · Dead GPU-timer plumbing — S**
`this.gpuT` (`js/main.js:63`) is write-only; `this.fc` is written at `:77`, `:419` and reset at `:421` and never read; `benchmarkGpu` and `initGpuTimer` in `js/gpu.js` are never called from game code — only by `tests/browser/gpu-timer.mjs`. Either wire the benchmark path for real or delete it.

**20 · README Files table is missing 22 modules — S**
`README.md:65` onward references 51 of the 73 modules on disk. Missing: `clearance`, `collapse`, `duel`, `flight`, `fx`, `markers`, `materials`, `melee`, `models`, `options`, `preview`, `props`, `rays`, `render`, `saves`, `streetpipes`, `surfaces`, `terrain`, `tracks`, `util`, `vehicles`, `wreckage` — including `fx.js` and `render.js`, the two most load-bearing omissions.

**Batch E · phone and controls**

**21 · Difficulty label collapsed to nothing — S**
`phone.css:90` sets `font-size:0` on `.phone .launch label`, so the `Difficulty` text (`index.html:32`) has zero height.

**22 · Timer drag target is 30 px tall — S**
`js/layout-grid.js:32` `timer:[W-150,4,54,30]` while every other control in the same object uses 44. Below the 44 px minimum for a touch target.

**23 · Forced layout on every pad frame — S**
`js/pad.js:125` reads `e.offsetParent` inside a `.filter()` on every `nav()` call, which runs per pad frame (`main.js:441`).

**Batch F · network and rendering trivials**

**24 · Google Fonts fetched on every load — S**
`index.html:5` loads Anton and Barlow from `fonts.googleapis.com` with no local fallback. Offline the request hangs; the UI then renders in metrics that do not match `layout.css`/`style.css`.
*Fix:* self-host, or a `local()` fallback stack plus a load timeout.

**25 · Anisotropy ignores the extension probe — S**
`js/surfaces.js:148` sets `t.anisotropy` straight from the preset. `js/caps.js` already probes `EXT_texture_filter_anisotropic`.
*Fix:* `caps.ext.EXT_texture_filter_anisotropic ? anis : 0` so Low is genuinely cheaper.

**26 · PMREM generator rebuilt per call — S**
`js/sky.js:126` constructs `new THREE.PMREMGenerator(renderer)` on every `environment()` call. → hoist.

**27 · Bloom chain runs full on every preset — NOT A DEFECT, CLOSED**
~~`js/render.js:113` always runs 6 downsample and 5 upsample passes. On Low and at `msaa: 0` the last two mips are bandwidth with no visible return.~~

**The premise was measured and is false — nothing was shipped.** Frozen-frame A/B of the full chain against the deepest two mips dropped, with a repeat-noise floor of max 0–3 and mean 0:

| preset / buffer / scene | max Δ / 255 | mean Δ | %px > 2 | %px > 8 |
|---|---|---|---|---|
| low 1093×614 night `c3m2` | 55 | 2.48 | **13.0** | 2.12 |
| low 1520×855 night `c3m2` | 75 | 2.73 | **14.8** | 2.39 |
| low 312×675 night `c3m2` | 37 | 0.71 | 0.81 | 0.05 |
| low 1093×614 day `free` | 41 | 0.39 | 0.26 | 0.02 |

Even dropping only the **single** deepest mip on low 1093×614 `c3m2`: max Δ 65, 2.68% of pixels > 2. Controls were sound (repeat max 0–4; restored max 0–3). The tail is therefore **not** invisible on Low at any resolution tried, and the saving is 0.1–0.4% of the chain's pixels — two render-target binds per frame, which is not free at this price.

**Batch G · an assertion that pays for itself**

**28 · `lighting.js` string surgery fails silently — S**
`js/lighting.js:7-15` patches Three's shader chunks by exact string match and only `console.warn`s on failure. A Three upgrade that changes `lights_fragment_begin` silently disables the optimisation and nobody notices.
*Fix:* assert in `tests/browser/lighting.mjs` that the warning never fired. This is the cheapest test in the document and it guards a silent-failure path.

---

## Tier 3 · Enhancements

**29 · HUD label placement forces layout every frame — M**
`js/markers.js:8-18` `blocked()` runs `querySelectorAll` over a ~200-char selector, then `getBoundingClientRect()` and `getComputedStyle(...).opacity` per hit, from `Game.hud()` which `js/main.js:325` calls every frame in play. That is a synchronous layout each frame — invisible in a GPU-bound profile, real on an Adreno.
*Fix:* cache the element list, recompute rects only when the HUD text changed (the `txt`/`set` helpers already track that), throttle to about six frames.

**30 · Skyline bake fires far too often — M — REJECTED 2026-12-30, the proposed fix is a correctness regression**
`js/crowd.js:132` re-bakes when `distanceToSquared > 2.2` or `|dot| < .99985` or fov/aspect changes — in a translating chase camera that is most frames. `skyline()` (`crowd.js:138`) then clears a 512×46 array with `.fill(-1e9)` and walks every building's every volume. (The "(~0.6°)" this line originally carried was wrong; see the correction below — `.99985` is 1.98°, not 0.6°.)
*Fix:* raise to ~9 units and ~2°; rebuild only the affected rings when `W.dead` changes rather than everything.

*Measured 2026-12-30. The frequency claim is roughly right, the cost is small, and the proposed fix is wrong.*

Method, because the first two attempts were both wrong and the reasons matter. 300 frames at 1366×768 medium, seed 370000000, `titan`, 111 buildings / 156 volumes / 12 herds, driven by the **real input path** (`G.keys.KeyW`, as `window.soak()` does) with `G.yaw` drifting 0.004 rad/frame, so the camera genuinely translated: 316.6 units total, median 0.687 units/frame, max 34.7. Instrumented by wrapping the shipped `Sight.look`, `Sight.skyline` and every `Herd.cull`.

- **Frequency — right in direction, and it depends strongly on frame rate and shake.** Measured 39% (117/300) here at 60 fps with a translating chase camera on 111 buildings. A second independent measurement on a much larger scene — New York, 972 buildings / 993 volumes / 47 herds, 479-frame scripted runs on the real input path — found **43% at 60 fps running, 63% turning, 77% running at 30 fps, 96% turning at 30 fps, 78% in a fight at 30 fps, and 80% under a 2.5 shake with no translation at all**. So the item's "most frames" **is** true at 30 fps and under screen shake, and is not true at 60 fps. Saying "39%, milder than claimed" was too narrow a reading of a single condition.
- **A second independent correction: the item's "(~0.6°)" is wrong, and it makes half the proposed fix a no-op.** `2 * Math.acos(0.99985)` is **1.98°**, not 0.6°. So the shipped `|dot| < .99985` already *is* about 2°, and "raise to ~9 units and ~2°" would change only the distance half. I had copied the wrong figure into this entry and into the comment in `js/crowd.js`; both are corrected.
- **Disproved — the rebakes are not redundant.** `identicalToPrevious: 0, changed: 116`. **Every one of the 116 repeat bakes produced a skyline different from the one already in the array.** This is not incidental: `skyline(P)` opens `{ x: cx, y: cy, z: cz } = this` and `look()` had just set `this.x/y/z = cam.position`, so the array is held in **camera-relative coordinates** (`x0 = v.x - v.W / 2 - cx`). The trigger watches precisely the thing the data is expressed relative to, which is the correct design — and is why each rebake genuinely differs.
- **Cost is small:** 78.4 ms over 300 frames = **0.26 ms/frame average** on the 111-building scene, and **0.18–0.24 ms/frame at 60 fps** (0.43–0.55 ms per bake) on the 972-building scene, i.e. **2–8% of the frame** there. `skyline()` itself is 11.4 ms total (0.038 ms/frame) here; the herd re-cull that `look()`'s `true` return triggers at `destruct.js:87` is 51.9 ms (0.17 ms/frame), 1813 calls. One 258.8 ms GC outlier was seen in a 30 fps fight run. `look()`'s own p95 is 0.3 ms.
- **The proposed fix rejected on correctness grounds, not just cost.** Simulating each rule the way the shipped code actually works — keeping a last-fired pose that is replaced **only when the rule fires** — the shipped 2.2u/.99985 rule reproduces the instrumented truth exactly (**117 fired / 183 skipped**, matching the measured 117/183, which is what validates the simulation). On identical poses the proposed 9u/2° rule fires **71** and a 4u/1° rule fires **109**. Since every rebake changes the array, cutting 117→71 does not remove wasted work — it leaves the array expressed in a **previous frame's origin**, so `hides()` would answer from the wrong place. The saving would have been 39% of 0.26 ms ≈ **0.10 ms/frame**.
- **Confirmed by decision-level and pixel-level testing, not only by argument.** A forced full recompute at identical poses was scored decision by decision in `hides()`: shipped **1.03** wrongly-hidden per frame, naive 3 m **2.32**, naive 9 m **4.31**. Dose-response with the skyline baked N metres behind the true pose, 12 poses, pixels differing by more than 8/255: 1.48 m → 0/12 poses (max diff 1), 2 m → 0/12, 3 m → 1/12 (44), 4 m → 2/12 (83), 6 m → 4/12 (108), **9 m → 6/12 with max diff 169 — a tree visibly disappears.** So the predicted failure mode is real and it is visible.

One refinement to the mechanism, offered and accepted: the argument above says a lagged bake is "expressed in a previous frame's origin". More precisely, `hides()` reads `this.x/y/z`, not the live camera, so a lagged bake is **displaced rather than inconsistent** — and displacement is exactly what the dose-response above measures. A variant that keeps the origin with the bake rather than with the camera measured 295 → 163 bakes per 12 s (−45%) with the herd re-cull unchanged and wrongly-hidden 1.03 → 0.97 per frame, and 46 of 48 rendered frames at identical poses pixel-identical (max diff ≤ 2/255). It is **not** proposed here — the item is closed — but it is the distinction that would matter if this were ever revisited.

So nothing in `js/crowd.js` was changed except a comment at the thresholds recording this measurement and the reason not to raise them, which is where a future editor will look. `tests/destruction/herd-cull.mjs .` exits 0, as do `prop-gate.mjs`, `browser/portraits.mjs` and `browser/buffers.mjs`.

*The second half of the proposed fix — "rebuild only the affected rings when `W.dead` changes" — is now measured, and it is not worth doing.* It was recorded above as unmeasured because no building collapsed in these 300 frames; a targeted run has since exercised the `fell` path (`this.dead !== this.W.dead && this.age > 5`). Under a translating chase camera it fires only **2–5 times in 479 frames**, because the `moved` term masks it; it reaches its shipped cap of once every 6 frames only with a pinned camera plus destruction every frame, at 0.5–0.6 ms each, i.e. **0.5–0.7% of the frame**. An upper bound on any saving comes from the structure itself: `ring` derives from `cx, cz`, so any camera move invalidates every ring regardless, and `s[o] = max(s[o], s[o-BINS])` propagates outward, so a dead volume at ring *k* invalidates rings *k*..45 — with the median contributor sitting at ring 23 of 46, an ideal per-ring rebuild would still redo about half. Realistically the saving is ≈0.25% of the frame, and doing it properly needs per-(ring, bin) contributor bookkeeping or a `destruct.js` hook. Both are redesigns, for a quarter of one percent.

**31 · Render targets reallocated on each resolution step — M**
`js/render.js:96-101` disposes and rebuilds 11 targets (sc, fx, aoT, full, ldr plus 6 bloom mips) whenever dimensions change, each time dropping the depth texture.
*Scope correction:* this is **bounded, not continuous** — the guard at `render.js:96` early-returns on unchanged dimensions and `main.js:422` only calls `resize()` when `|Δres| > .01`, so it is roughly seven reallocs during a full 1.0 → 0.5 descent, not a per-frame cost. It still lands a driver reallocation exactly when the player is already seeing a hitch.
*Fix:* allocate at maximum size once and use viewport/scissor, or quantise `res` to discrete steps so dimensions stop moving between them.

*Measured 2026-12-30, and the proposed fix is **forbidden by the existing test suite** — so this is blocked, not deferred.*

The reallocation is real and it is cheap: with every target bound, cleared and the GPU drained with `readPixels`, a rebuild costs **1.1 ms median / 2.1 ms p90** at 1366×768 medium and **1.8 ms median / 7.9 ms p90** at 1920×1080 high, against an identical steady frame. `renderer.setSize()` inside `Game.resize()` (`js/main.js:97`) is the larger half of the hitch at **2.7 ms median / 3.8 ms p90** and **3.7 ms / 13.6 ms** — and it is in a different file from the one this item names.

Both proposed fixes break assertions that already exist:

- "allocate at maximum size once and use viewport/scissor" breaks `tests/browser/buffers.mjs:18`, which requires `p.w===W && p.h===H && p.sc.width===W && p.sc.height===H` — the scene target must be exactly the drawing buffer.
- "quantise `res` to discrete steps" breaks the same line and changes the rendered resolution, which the post chain cannot absorb.
- Any cache that reuses already-allocated targets is impossible while `buffers.mjs:20` holds, because it requires `gone===(area===W*H?0:old.length)` — **every** outgoing target disposed. Disposing the outgoing bundle is precisely what would free the GL objects a cache wants to keep.

`tests/browser/render-targets.mjs` now pins the three properties that do hold, so they cannot regress silently: the targets are exactly the drawing buffer's size at every step of a real `stepRes()`/`resize()` descent, they are rebuilt once per distinct dimension set and never per frame, and the rebuild stays cheap (ceiling 20 ms against a measured 2.4-4.4 ms net median, set roughly 5x the worst so ordinary load cannot fail it). **Closing this item properly means first deciding whether `buffers.mjs:18` and `:20` are the right contract**, which is a design decision, not a coding task.

**32 · The high preset is unreachable by auto-detect on this machine — M — DONE 2026-12-30, and the item's own conclusion disproved**
`js/main.js:45` sets `QUAL.high.msaa = weakGpu(detectSync()) ? 0 : 4`, and `weakGpu` (`js/caps.js:94-96`) is `gpuTier() !== 'high'`. The Adreno string `ANGLE (Qualcomm, … Adreno(TM) X1-45 …)` never maps to high, so High is reachable only by a manual pick — and then MSAA is silently zeroed anyway. Separately, `high.dpr = 1.5` is dead on a 1080p screen because `max: 3.4e6` binds first (`sqrt(3.4e6/2073600) = 1.28`).
*Fix:* make the tier mapping honest about this class of hardware, then decide what High should mean here. This is the single biggest quality lever available on the machine that was measured.

*Measured 2026-12-30 (agent K), and the "biggest quality lever" claim is false.* Three of the item's four statements hold and one does not:

- **Holds:** `gpuTier()` → `'medium'`, `weakGpu()` → `true`, so auto-detect never reaches High, and a manual High pick really does run `q.msaa === 0` / `pipe.sc.samples === 0`.
- **Holds, but only at a maximised 1080p window:** at 1920×1080 CSS, dpr 1, `max:3.4e6` binds first — `sqrt(3.4e6/2073600) = 1.2798 < 1.5`, observed backing 2459×1383 = 3,400,797 px. At this machine's real Edge window (1028×802, dpr 1.25) `dpr` binds at 1.875 instead, backing 1928×1504 = 2.90e6. So "dpr is dead" is true of a fullscreen 1080p window, not of the machine in general.
- **Contradicted:** "the single biggest quality lever available on the machine that was measured". Interleaved A/B with `res` pinned to 1, `downfall` running, median of 40 frames, two runs each — High already costs **36.3–39.1 ms calm / 54.7–60.5 ms under destruction without MSAA**, and **44.7–46.7 / 63.6–69.8 ms with 4×**. Medium is 23.1–23.9 / 37.4–38.1 ms; Low 18.4–19.6 / 33.7–39.8. **4× MSAA costs +8.0–9.3 ms on High.** Raising this hardware to High would move the default frame from ~23 ms to ~38 ms for every player with this class of GPU. The repo's own `docs/qa/Ruinbringer-Full-QA-Report.md:154,258` already says High is iGPU-bound.

*What was changed:* the tier mapping is **unchanged**, because measurement says it is honest. The one real defect in the item — that MSAA is *silently* zeroed — is fixed by making it visible: `js/caps.js:98-106` gains `highMsaa(caps)` = `weakGpu(caps) ? 0 : 4` so the rule is single-sourced and assertable without a document, `js/main.js:34,43-52` calls it and shows `#msaanote` (`index.html:90`, unhidden at `main.js:496-500`) in Graphics when the clamp fires. `js/main.js:43`'s comment claimed the resolve cost ran "33.2 -> 26 ms", which is the measured direction **backwards**; rewritten. Tier mapping pinned as a table in `tests/browser/caps.mjs:84-117` covering Adreno X1-45 / Adreno 740 / Mali-G715 / PowerVR / Intel UHD 630 / Intel HD 530 / SwiftShader → `medium, weakGpu true, highMsaa 0`; Arc A770 / RTX 3080 / RX 6800 XT / Apple M2 Pro → `high, weakGpu false, highMsaa 4`; 4-core RTX 4090 → `low`; integrated Arc → `high`. New gates `tests/browser/quality-high.mjs` and `tests/browser/newer-save.mjs`; six reverted runs, all exit 1, including the notice forced unconditional and the clamp hardcoded.

*Known and deliberately not fixed here:* `weakGpu({cores:4, deviceMemory:8, renderer:'RTX 4090'})` returns `true`, so a discrete card is clamped to `msaa 0` on CPU-core grounds alone, contradicting its own comment — but `tests/browser/caps.mjs:62` already asserts that behaviour, so changing it means first deciding which of the two is intended. Integrated Intel Arc maps to `high` because `DISCRETE = /arc/i`.

**33 · Texture memory scales with `q.tex²` — M — DONE 2026-12-30, capped at 512 in `surfaces.js`**
`js/surfaces.js:142` builds one `DataArrayTexture` of 18 layers × N² × RGBA. At `q.tex = 1024` that is **144 MB** before mipmaps, on a 16 GB machine where the iGPU shares system memory. `tex/` on disk is 17 MB of JPEG.
*Fix:* 512 on Medium, or keep full resolution only for the layers nearest the camera.

*Measured 2026-12-30 (`probe/texmem.mjs`), which confirms the number but corrects the description twice.* The call is `main.js:104` — `loadSurfaces(this.q.tex || 1024, …)` — and `QUAL` (`main.js:39-42`) sets `tex: 512` **only on `low`**. `medium` and `high` have **no `tex` key at all**, so both take the `|| 1024` fallback. Measured in Edge, `deviceMemory` 16, 18 layers, RGBA, mipmaps on, `TEXTURE_2D_ARRAY` format 1023:

| preset | `q.tex` | `tC` + `tD` | with mipmaps | renderer textures |
|---|---|---|---|---|
| low | 512 | 36 MiB | 48 MiB | 34 |
| medium | *absent → 1024* | **144 MiB** | **192 MiB** | 35 |
| high | *absent → 1024* | **144 MiB** | **192 MiB** | 35 |

So (a) there are **two** array textures, `tC` (sRGB colour) and `tD` (linear detail), each 72 MiB — the item's "**one** `DataArrayTexture` … is 144 MB" gets the total right and the count wrong; and (b) "at `q.tex = 1024`" reads like a setting but is the **default path for Medium and High**, 4× what Low allocates. The exposure is therefore wider than the item states, and the item's proposed fix — "512 on Medium" — is aimed at the right tier for a reason the item did not give. Mipmaps add a further ~48 MiB, so the real figure in play is closer to **192 MiB**.

*Coverage gap found while measuring:* `tests/browser/session.mjs:9` defaults to `{quality='low'}`, where `q.tex` is 512. **No existing browser test exercises the 1024 path**, which is the one Medium and High actually take. Any change here needs a test that passes `quality:'medium'` explicitly.

*Landed 2026-12-30.* `js/surfaces.js` now caps the per-layer size at `TEX_MAX = 512` (`texSize()`), with `TEX_BUDGET = 2 * TEX_MAX² * 4 * 18 = 37,748,736` bytes as the single declared budget for both arrays at level 0, and a `resize()` path so a caller asking for a different size repacks all eighteen layers from source instead of leaving the old arrays in place. The cap lives in `surfaces.js` rather than in `QUAL`, so **no `tex` key was needed in `main.js` and it is unmodified** — one call site, `main.js:111`, hands over `this.q.tex || 1024`, which the cap now brings down to 512 for every preset. Measured after the change (`node tests/browser/probe-surfaces-memory.mjs .`, exit 0): `perLayerBytes 1048576`, `totalLevel0MiB 36`, `totalWithMipsMiB 48`, `mipLevels 10`. That is **144 → 36 MiB and 192 → 48 MiB on Medium and High** — a saving of 108 MiB of level 0 and 144 MiB including the mip chain, on a machine whose iGPU shares system RAM.

*The item's second suggested fix is rejected on measurement, not on taste.* "Keep full resolution only for the layers nearest the camera" means per-layer residency machinery. Counting `S_*` references in the shaders, 16 of the 18 layers are reachable and `grass` reaches them via `S_NAT` after `setNature(renderer,'grass','rock')`; only `scales` is unreachable, through a `skinTex || 'scales'` fallback no body triggers. Two unused layers is about 11% of the 144 MiB, which does not pay for that machinery. The flat cap is what shipped.

*The quality cost of the cap was measured against a noise floor rather than a guess.* Fixed seed 478, frozen cameras rendered through the game's own pipeline, every material rebound to the arrays under test, Medium at anisotropy 2 / 1280×720: six gameplay camera angles differ by **0.07–0.11 levels out of 255** on average (0.04–0.12 inside the ground, 0.04–0.11 inside the buildings), twelve fixed camera positions by **0.01–0.37** (0.14 with the detail array alone halved, 0.40 with both). High at anisotropy 4 / 1920×1080 drawn into 2459×1383: gameplay angles differ by 0.07–0.16. Controls: the same frozen frame rendered twice with identical arrays differs by 0.00–0.13 per view, and a frame through the game loop itself — grain, dither, moving particles — differs by about 2 between frames of the same state. **A/B against that control, 1024 vs 512 measured 0.1496 mean abs diff, p99 2, 11 pixels over 8, while 512 vs 512 measured 0.1529, p99 5, 206 pixels over 8** — the change is inside the run-to-run noise. There is no visible sharpness to lose from where the camera is allowed to go.

*Landed with the fix: `tests/browser/surface-tex-clamp.mjs`*, which passes (exit 0) and asserts the invariant rather than the implementation — every preset at or under 512, and neither `loadSurfaces(1024)` nor `loadSurfaces(4096)` able to grow the array. Reverting the cap makes it fail at 1024 on medium, so it is not vacuous. Regression-checked after the change: `surfaces.mjs`, `context-restore.mjs`, `lighting.mjs`, `buffers.mjs`, `render-targets.mjs`, `portraits.mjs` all exit 0.

**Two corrections to the in-flight work, both found by running the pre-existing gate rather than the new one.** Two agents implemented this item concurrently and one overwrote the other mid-task. The surviving implementation reached the same 512 cap but carried a resize path that turned `tests/browser/surfaces.mjs` **red** (exit 1, at `assert(nature.stable && varied(nature.maps.nat))`, line 72). The cause is precise: `loadSurfaces(size, onStep, anis = 4)` gave the parameter a **default of 4**, so the bare `loadSurfaces(512)` that the test and callers use to retry a missing layer counted as "a caller that names the anisotropy" and called `setAnis(4)`, which sets `needsUpdate = true` on both arrays. The game is on Medium at anisotropy 2, so that forced a re-upload and **replaced both arrays' WebGL handles**. Measured, not inferred: `sameAsFirst [C, D, GPU(C), GPU(D), leaf] = [true, true, false, false, true]` — the texture objects were identical and only their `__webglTexture` handles changed. The game itself always names the anisotropy (`main.js:111` passes `this.q.anis`, 1/2/4 by preset), so the default was only ever reached by bare calls, where the pristine code was a true no-op. Fixed by dropping the default and gating `setAnis` on whether the caller actually named one, while still handing 4 to a fresh load as before. A/B verified on absolute paths (the first attempt used `/tmp`, which means different things to bash and Node here and silently tested the same file twice): under the other agent's version `surfaces.mjs` **exit 1**; under the fix **exit 0**.

*`tests/browser/surface-texmem.mjs` was NOT landed, and not because it was inconvenient.* It fails identically under **both** implementations, so the regression was not what broke it. The reason is that it asks WebGL for something WebGL does not expose: its `slot()` helper reads `gl.TEXTURE_WIDTH_2D_ARRAY`, `gl.TEXTURE_HEIGHT_2D_ARRAY` and `gl.TEXTURE_DEPTH_2D_ARRAY` (tests/browser/surface-texmem.mjs:45), and all three are `undefined` on the context, so `getParameter` returns `[null, null, null]`. Verified on the live context, which **is WebGL2** — `VERSION "WebGL 2.0 (OpenGL ES 3.0 Chromium)"`, `instanceof WebGL2RenderingContext` true, renderer `ANGLE (Qualcomm, Qualcomm(R) Adreno(TM) X1-45 GPU (0x37314430) Direct3D11 vs_5_0 ps_5_0, D3D11)` — `TEXTURE_2D_ARRAY` is defined (`0x8c1a`) but `TEXTURE_WIDTH`, `TEXTURE_HEIGHT` and `TEXTURE_DEPTH` are not exposed on `WebGL2RenderingContext`; the 27 `TEXTURE_*` constants present are the WebGL1-era set, and the one WebGL2 pname that *is* exposed is `TEXTURE_IMMUTABLE_LEVELS` (`0x82df`), which is a supported `getTexParameter` pname. WebGL exposes no way to query a texture's dimensions, so this assertion cannot pass under any implementation. That was checked at all three presets, before and after forcing two full renders through the game's own pipeline: `[null, null, null]` every time. Its intent is sound and its other assertions are worth having, but landing a gate that cannot pass would have been worse than not landing it.

**34 · No rendered-frame p95 — M — DONE 2026-12-30, scope corrected and widened**
The rendered-frame instruments emit median/p90/max only — `window.med` (`js/devtools.js:38`) and `window.perf` → `sample` (`js/devtools.js:75-76`, returning `{med, p90, max, over50}`). The only `p95` in the file is `window.soak`'s (`js/devtools.js:93`), and `soak` is explicitly *logic only* (`js/devtools.js:90`, rendering disabled), so it does not substitute. p95 is the number that actually describes hitches.
*Fix:* emit it from `perf`/`med` alongside p90.

*Implemented 2026-12-30, and the item understated the problem twice.* `js/devtools.js` contains **six** frame-time sampling helpers, not three, in **three different return shapes**:

| helper | was | indexed percentiles by |
|---|---|---|
| `window.med` (`:38`) | `{median, p90, max}` | the requested count `n` |
| `window.perf` → `sample` (`:79`) | `{med, p90, max, over50}` | the requested count `n` |
| `window.soak` (`:96`) | `{med, p95, max, …}` — **had p95 but no p90** | the collected length, already correct |
| `window.cost` → `T` (`:83`) | **a bare median number** | the requested count `n` |
| `window.beamCost` → `med` (`:338`) | **a bare array `[median, p90]`** | the requested count `n` |
| `window.split` → `med` (`:340`) | **a bare median number** | the requested count `n` |

So the claim that "the only p95 is in `soak`" was right, but the shapes were more inconsistent than "median/p90/max only", and the same latent defect — indexing a percentile by the *requested* count rather than the number of samples actually collected — was present in **five** helpers, not two. On a short run that reads `undefined.toFixed(1)` and throws. Proven rather than asserted: with 7 samples collected and 60 requested, indexing by `n` throws and indexing by the collected length returns 7.

Changed:

- `med`, `perf`'s `sample` and `soak` now all report the full set `med`/`median` + `p90` + `p95` + `max`. `med` and `sample` also report `n`, the number of frames actually timed, so a short run is visible in the result rather than implied.
- All six helpers now index by the collected length. Identical results on a full run, no throw on a short one.
- `beamCost` now returns `[median, p90, p95]`. Safe because the array is stored whole in the returned object as `calm`, `beamFar` and `beamDown` and is never destructured by position.

**Deliberately not changed, and recorded as such:** `cost`'s `T` and `split`'s `med` still return a bare median with no p90 or p95. Their callers store the result *as a number* — `out.full`, `out.noShadow`, `out.noPre`, `out.noProps`, `out.noBuild`, `out.noGround`, `out.all`, `out.game`, `out.noTrace`, `out.all2` — so widening the return to an object would change what these console instruments print. That is a real limitation of this item, not an oversight, and `tests/devtools-stats.mjs` asserts the current shape positively so that if the statistics are ever added there the gate says so instead of the note rotting.

New gate `tests/devtools-stats.mjs` (part of item 36 as well, since the measurement API had no test at all). It reads the shipped expressions out of `js/devtools.js` and evaluates *those*, rather than a paraphrase: it asserts the full statistic set in each reporter, hand-checks all 14 percentile expressions against a known 60-element sorted array, proves the short-sample behaviour both ways, and pins the two documented exceptions. Mutation-proven with eight separate edits, all eight applied, all eight caught, zero silent passes, source restored byte-identical afterwards.

Its honest limit, stated because it would be easy to overclaim: `devtools.js` is never imported by the game, so this is a **source-level gate**. It proves the statistics are declared and computed correctly — it does **not** prove any scene is fast. Item 35, the frame-budget gate, is still the missing piece.

**35 · No performance regression gate — M**
`tests/browser/frame-loop.mjs:48-50` asserts the resolution scaler's *arithmetic* — never a frame budget, draw-call count or render-target count. The numbers in `docs/hardware-notes.md` ("33.2 → 26 ms") were taken by hand and are not reproducible from any command.
*Fix:* wire the existing `window.bench()`/`med()` into a browser test with a threshold. This is the cheapest real perf gate available.

*Verified 2026-12-30.* The core claim holds: `frame-loop.mjs` gates shadow redraw counts (`:30-31`, `:50-52`) and the scaler's step sequence (`:56-70`), but asserts **no frame budget, no draw-call count and no render-target count**. Note it is broader than "only arithmetic" — it also covers the shadow gate and army casters — so the gap is specifically the absence of a *budget*, not of coverage generally.

*Gate written 2026-12-30: `tests/browser/frame-budget.mjs`.* It reuses the two instruments the report's existing numbers came from — `window.kinds()` for draw calls and triangles, and the report's own bench seed `370000000` — so its output is meant to be read next to the existing draw-call and GPU-means tables rather than being a second, unrelated measurement. Per preset (`low`, `medium`, `high`) at 1366×768 it records, then asserts against `docs/qa/frame-budget-baseline.json`:

- **Work submitted — asserted tightly.** Draw calls, triangles, shadow draw calls and triangles within **3%**; geometries, textures and program count within **4 objects**; and the drawing buffer, `msaa` and `ao` **exactly**, because a change there is a quality regression. These are exact integers from a fixed seed and this branch measured them stable and load-independent (134/400k, 136/497k, 137/996k across runs).
- **Frame time — asserted loosely, on purpose.** Median, p90 and p95 of a whole `G.frame()` including game logic, with the GPU drained by `readPixels` before the clock stops, ceiling **1.4× the baseline on the best of three samples**. The looseness is not laziness: this branch already measured `transform-stall.mjs` at 427 ms and 940 ms under sustained suite load versus 257–261 ms run alone, and `retries.mjs` failing after heavy tests and passing 3/3 alone. A tight frame-time gate on this machine is a flaky gate; taking the best of three samples is the defence against exactly that. 1.4× still catches the 22% regression the hand-noted "33.2 → 26 ms" figures describe, once it is real and repeatable rather than a spike.

`node tests/browser/frame-budget.mjs . --record` writes the baseline; without the flag it compares. **Status: written and parsing, baseline not yet recorded** — the recording run needs the machine quiet, and it is recorded here as pending rather than claimed done.

**36 · The measurement API itself is untested — M**
All performance work depends on `perfRun`, `kinds`, `costs`, `worldTour`, `med`, `soak` in `js/devtools.js`. Nothing tests them, so a regression in the harness silently invalidates every before/after comparison the project makes.

*Verified 2026-12-30, and stronger than stated.* Searching `tests/` for each name: `perfRun`, `kinds`, `worldTour`, `med` and `soak` appear in **no test file at all**. `bench` does appear twice, but neither is `window.bench()` — `prop-gate.mjs` means the park-bench *prop* (`benchGeo`), and `gpu-timer.mjs` means `benchmarkGpu` in `js/gpu.js`. So the entire `js/devtools.js` measurement surface — `run`, `gpu`, `bench`, `med`, `perf`, `soak`, `kinds`, `costs`, `perfRun`, `worldTour`, `shotMs` — has **zero** test coverage.

**37 · Particle eviction can overwrite a live particle — S**
`js/fx.js:47` `else i = (Math.random() * this.N) | 0;` picks a random slot when the pool is full, which can clobber a particle mid-flight.
*Fix:* age-biased or dead-first eviction.

**38 · Debris draw counts pinned to a high-water mark — S**
`js/destruct.js:70` `count() { this.mesh.count = this.high; … }` and `slot()` (`:71`) only ever increments — `high` never decays, so the draw count stays at the historical peak.
*Fix:* decay toward the live count.

**39 · Fighter decoding blocks the main thread — L**
`js/cast.js:39-40` runs `atob`, `DecompressionStream`, `decode()` and the `simplify` loop synchronously, yielding only `setTimeout(0)` between geometries — measured at 68–264 ms.
*Fix:* move decode and simplify off the critical path, or chunk against a frame budget.

**40 · Tell the player when a save is from a newer version — M**
Companion to item 6: once the payload is preserved, say so rather than failing silently.

*Verified 2026-12-30 — and the item's premise is out of date in a useful way.* The message **already exists and is correctly wired**; what is missing is *where it appears*. `campaign.js:71-73` defines `NEWER`, `newer()` and `newerNote` ('This save is from a newer version of the game. It is kept untouched. Update the game to continue your campaign.'). `campaign.js:184`, `:200` and `:335` each set `this.issue = newer(e) ? newerNote : …`, and `main.js:591-600` renders `camp.issue` into `#saveinfo`, unhiding it when non-empty. So this is **not** silent.

The gap is placement and timing. `#saveinfo` (`index.html:97`) lives inside `<section id="ups" class="sheet" hidden>` — the **Upgrades screen**, hidden by default. And `main.js:53` builds `const camp = new Progress(browserCampaign())` at module load, whose constructor calls `this.refresh()` with `notify=false` (`campaign.js:176-186`), so `camp.issue` **is** set at boot but `onchange` is not invoked and nothing renders it. A player whose campaign was rejected because the save is from a newer build therefore sees a campaign that merely looks reset, and finds the explanation only if they happen to open Upgrades.

*Fix, restated:* surface `camp.issue` on the title screen at boot, not only inside the hidden Upgrades sheet. The string, the detection and the preservation are already done — this is a placement change, much smaller than the item implies. Also outstanding from the same area: `campaign.js:157-158` still rethrows a `NEWER` error from the merge path (`further`), as noted under item 6.

**41 · Scoped project: a WebGPU rendering path — L, preconditioned**
Capability detection is done and correct (`js/caps.js`, `js/gpu.js`): `navigator.gpu` exists on this machine but `requestAdapter()` returns **null** under default Edge flags, and `navigator.ml` is absent — so neither WebGPU nor the NPU is reachable from a page, and the game correctly falls back to WebGL2.
**A WebGPU renderer therefore cannot be verified on this hardware as configured.** Taking it on requires one of: (a) accepting permanent `--enable-unsafe-webgpu` flags for your own play, or (b) a second machine where the adapter enumerates. Until one of those exists this is an unverifiable project, not a task — which is why it is recorded here rather than in Tier 1 or 2.

---

## Tier 4 · Structural debt

**42 · Split `js/main.js` — L**
641 lines / 72,552 bytes; 47 lines over 400 characters, 6 over 800, longest 1,042. `load()` (`:101-129`) does surfaces, physics, world, cast, army, lighting, shader warm-up and the progress bar; `frame()` (`:271-327`) does simulation, camera, uniforms, HUD and render. Nothing is diff-able at line granularity and `git blame` is useless past line granularity.
*Note:* the deeper problem is long *lines*, not big files — `landmarks.js` is 292 B/line, `boss.js` 183, `fx.js` 132. A line-length convention would do more than a file split.

*Re-measured 2026-12-30 — slightly worse, not better.* `js/main.js` is now **653 lines / 74,017 bytes**, with **48** lines over 400 characters, **6** over 800, longest **1,042**. It grew by 12 lines and ~1.5 KB across this branch's first two waves, which is itself the evidence for the item: every fix lands inside this one file. Any line numbers cited above are from before those waves and have shifted — `Object.assign(Game.prototype, Combat)` is now at `js/main.js:437`, not `:427`.

**43 · Declare the spliced interfaces — M — DONE (2026-12-30)**
`Object.assign(Game.prototype, Combat)`, `(Fighter.prototype, Brawl)` and `(World.prototype, Strike)` have no declared contract. F9 added a comment above the splice at `js/main.js:427`; a comment is not an interface. These modules read fields only their owner builds.

*Verified 2026-12-30.* All three splices exist exactly as described — `js/combat.js:288` `Object.assign(Fighter.prototype, Brawl)`, `js/destruct.js:766` `Object.assign(World.prototype, Strike)`, `js/main.js:437` `Object.assign(Game.prototype, Combat)` — and there is **no `@typedef`, `@interface` or `@contract` annotation anywhere in `js/`**. Confirmed: no declared interface.

*Worked 2026-12-30.* Confirmed, and worse than the item states in two ways, and better in one. Measured by extracting each mixin's method list and every `this.x` it reads, and comparing against what the target class declares — methods, `this.x` assignments **and bare class fields**:

| mixin | defined | applied to | target declared in | supplies | needs from `this` | target provides | unaccounted |
|---|---|---|---|---|---|---|---|
| `Brawl` | `moves.js:61` | `Fighter.prototype`, `combat.js:288` | `combat.js:24` | 23 methods | **52** | 116 | `holdBlocked`, `wantMv` — self-initialised by `Brawl` |
| `Strike` | `strike.js:49` | `World.prototype`, `destruct.js:766` | `destruct.js:81` | 9 methods | **15** | 114 | `stamp` — self-initialised; `wrecks` — optional, injected by a third file |
| `Combat` | `combat.js:291` | `Game.prototype`, `main.js:444` | `main.js:65` | 9 methods | **21** | 122 | none |

**Worse:** the item reads as though each splice were one file's local problem. **All three cross a file boundary** — in every case the methods are written in one file and applied to a class declared in another, so no single file holds both halves. `Brawl` needs 52 members from a class declared elsewhere, the largest implicit contract in the codebase. And `Strike.wrecks` is a **three-file runtime contract**: read behind `if (this.wrecks)` at `strike.js`, set by `wreckage.js:37` (`G.world.wrecks = this.batches.hull.items`) and cleared at `:130`, and `army.js:31` keeps its own. Nothing anywhere stated that.

**Better:** the item says these have *no* declared contract, but one already did. `main.js:443` carries "Combat is spliced into Game and reads the fields only main.js builds: world, camera, fx, audio, army, shots, quakes, jobs, plumes, domes, clashS, mash, duel, flash, stopT, imp, impC, time and fighters" — which names **19 of the 21** members `Combat` actually reads. It omits `shake` and `toast`. So a hand-written contract existed and had already drifted by two, which is the concrete argument for enforcing rather than writing one.

Done: `tests/mixin-contract.mjs` is a gate, not a comment. For each splice it asserts the `Object.assign(Target.prototype, Mixin)` line still exists exactly once, derives the required `this` surface **from the source**, and requires every unmet member to be either provided by the target class or listed in a declared-exception table carrying a reason and, for `wrecks`, the file that supplies it. It fails in both directions — an undeclared new requirement, and a declared exception that has stopped being real, so the table cannot rot. It also fails if a fourth prototype splice is added anywhere in `js/` without being declared, which is how these went undeclared in the first place.

The declarations are now in the source too, in the file where each mixin is written: `js/moves.js` above `Brawl`, `js/strike.js` above `Strike`, `js/combat.js` above `Combat`. Each names the target, the file it is declared in, the member count and the exceptions.

Mutation-proven with eight edits confined to unowned files — `js/main.js` was being edited by a running agent, so it was never written. All eight applied, all eight noticed, zero silent passes, all four files restored byte-identical:

| mutation | result |
|---|---|
| `Combat` reads a member `Game` lacks | NOTICED, named `zzzNotOnGame` |
| `Strike` reads an undeclared member | NOTICED, named `zzzNotOnWorld` |
| `Brawl` reads an undeclared member | NOTICED, named `zzzNotOnFighter` |
| the `World ← Strike` splice removed | NOTICED, "found 0 — removed or duplicated" |
| `World` now declares `stamp` | NOTICED, "remove the stale entry" |
| a fourth splice added (`World ← Combat`) | NOTICED, "exist but are not declared" |
| the splice duplicated | NOTICED, "found 2" |
| `Brawl` stops reading `wantMv` | NOTICED, "remove the stale entry" |

Two things deliberately left. The `main.js:443` comment still omits `shake` and `toast` — that file was owned by a running agent when this was written, and the gate does not read the comment, it derives the list, so the drift is harmless but the comment should be corrected next time `main.js` is free. And an early version of this analysis reported `World.hit` as missing: it is declared at `destruct.js:289` as a bare class field, `hit = { v: null, id: 0, b: null };`, with no `this.` prefix. The gate handles both forms and that case is why.

*Limit:* this is a source-level gate. It proves the members are declared, not that they hold sensible values at the moment a blast or a ray runs.


**44 · Replace source-slicing tests — M — DONE 2026-12-30 (`e813d59`)**
`tests/combat/melee-gate.mjs:198-199` does `main.indexOf('  input(dt) {')` … `new Function` over the slice. Any reindent or rename breaks it — and breaks it *silently*, by testing nothing. `duel-gate` has the same shape. The old handoff warns about this directly: "Do not infer success from a test that no longer executes."

*Verified 2026-12-30, with one addition the item missed.* Three tests slice source text rather than importing a module:

- `tests/combat/melee-gate.mjs:198-201` — `main.indexOf('  input(dt) {')` … `new Function` over the slice. Confirmed verbatim.
- `tests/main/gates.mjs:29,41` — `main.indexOf('shadowMove()')` to `main.indexOf('// Reset the portrait lens')`, then `new Function`. **Not named in the item, and the more fragile of the two**: it depends on a *comment* as its end marker, and it slices `shadowMove()` — a function that changed in this very branch's first wave.
- `tests/combat/duel-gate.mjs:32` — slices `creature.js` at `constructor(key, tint) {` via `indexOf`, but does not build a `new Function` from it, so it is a milder case than the item implies.

*The "silently" claim was then measured, and it is half wrong and half worse than stated.* Five breaks were applied to a full copy of the checkout one at a time:

| break | gate | exit | |
|---|---|---|---|
| rename `input(dt)` | melee-gate | 1 | loud, `AssertionError` |
| reindent `input(dt)` two spaces to six | melee-gate | **0** | **silent false-pass on a wrong slice** |
| rename `shadowMove()` definition only | main/gates | **0** | **silent false-pass** |
| reword `// Reset the portrait lens` | main/gates | 1 | loud, `shadowMove missing` |
| rename `store = { get(k, d)` | main/gates | 1 | loud, `store definition missing` |

So the anchor assertions did exist and three of four breaks were loud — the item's "breaks it silently" is wrong as a general statement. But two breaks really were silent, for two distinct reasons. `indexOf('  input(dt) {')` still matches *inside* `'      input(dt) {'`, so a reindent moved the slice while the assertion still held. And `indexOf('shadowMove()')` matched the `this.shadowMove()` **call** on line 327 rather than the **definition** on line 351, so renaming the definition changed nothing the gate could see and it never examined the method at all.

Fixed with `tests/lib/extract.mjs`, which finds a method by name, requires the definition to start its own line with an opening brace so a call cannot be mistaken for one, tolerates any indentation, accepts `async`/`static`/`get`/`set`, and locates the closing brace by counting braces while skipping strings and comments. It is self-testing when run directly, so the runner treats it as a real gate rather than an untested helper. Both gates now use it, and `main/gates.mjs` uses `lineWith()` for the store and `visibilitychange` lookups.

Re-measured after the fix: both silent false-passes are gone — renaming `shadowMove` now fails with `no definition of shadowMove` — and the two cases that still exit 0 were checked by comparing the extracted text rather than the exit code: reindenting `input` extracts a byte-identical 2327-character body, and rewording the portrait comment extracts a byte-identical 1020-character body, so both now pass because they genuinely examined the real method. Rewording an unrelated comment used to break this gate; it no longer can. `duel-gate.mjs:32` was left alone deliberately — it slices without building a function from the text, so it cannot produce this failure mode.

**45 · Move `devtools.js` out of `js/` — S — DONE 2026-12-30, premise corrected, move rejected**
112 KB / 436 lines, 8.7% of all JavaScript bytes, never shipped (`index.html:144` imports only `main.js`) — but it writes globals (`window.tour`, `bench`, `med`, `go`, `run`, `gpu`) that will eventually collide with something. → `tests/devtools.js`.

*Verified 2026-12-30, and both halves of the original note were wrong in opposite directions.*

**What was right:** the shipped game does not load it. `grep -c devtools index.html` returns **0**.

**What was wrong:** `js/main.js` does not import it either, and never did. `grep -c devtools js/main.js` returns **0**, and `grep -c "import(" js/main.js` returns nothing at all — there is no dynamic import in `main.js`, so the previous note's "`js/main.js:9` does dynamically `import('./js/devtools.js')` inside a devtools guard" was false. devtools.js is loaded by the **test suite**, not by the game: **23 files under `tests/`** do `(await import('./js/devtools.js')).setup()` or `.ready()` from inside `page.evaluate()`, where the specifier resolves against the served root. It is the browser test harness.

**So the proposed move is rejected, not deferred.** Moving it to `tests/devtools.js` would break 23 test files, and `js/` is arguably the correct home for a module that in-page code imports by served-root path. Nothing was moved.

**The stated risk is closed, and it had already happened — internally.** The item worried that devtools "writes globals that will eventually collide with something". It collides with nothing in the game: comparing the set of names devtools assigns against every `window.X` the game writes gives **0 collisions**. But it collided with *itself*. `window.tour` was assigned twice, at line 18 (`async (body, scene, hit) => …`, "frame four close-ups: a car, a tree, the titan, the street") and line 112 (`async (list) => …`, "one frame of every scenario as played … in a grid"). Both are top-level statements — line 16 ends in `;` and line 110 ends in `};` — so the second assignment always won and the first instrument was **unreachable by any caller**. It is renamed `window.closeups` rather than deleted, because it does something the other does not, and `window.tour` still returns exactly what it always has.

`tests/devtools-globals.mjs` now fails if any function instrument in the file is assigned twice, and pins the eight instruments items 34 and 45 depend on to exactly one assignment each plus their signatures. Mutation-proven in both directions, 7 of 7 applied with the expected outcome and the source restored byte-identical: two shapes of real duplicate and two signature/rename changes are caught, while three false-positive guards stay silent — a declarator continued across lines (`const gl = …, px = …,` then `med = …` declares `med` in the same list and does not touch `window.med`), an object literal spanning lines, and an 18th assignment to the shared `window.CS` result slot.

*Two wrong turns worth recording, because both were mine.* A first ad-hoc analyser reported `med` as a bare global write inside `beamCost` and `split`, and I reported to the user that calling them destroyed the `window.med` instrument. **That was false.** Both lines continue the `const gl = …` declaration list started on the previous line, so `med` there is a block-scoped local; running the verbatim statement against a fake `window` leaves `window.med` untouched. And the first version of the new gate failed its own mutation proof twice: it treated a trailing `{` as a continuation, which hid a duplicate placed directly under a function header, and it flagged all 17 `window.CS = …` assignments as lost instruments when `window.CS` is a deliberate shared result slot. It also would not have been sound to check bare `name = …` writes at all: in `window.moveSheet = async (body = 'astral', names, …) => { … names = names || … }` a parameter assignment is indistinguishable from a global write without scope information, so the gate deliberately makes no such claim.

**46 · Add a `package.json` to the repo — M**
There is none. Dependencies are installed ad hoc with `npm install --no-save` per `tests/README.md`, and `jolt-physics` is not even declared in the parent manifest. The parent's `scripts.test` is the npm placeholder that exits 1.

*Verified 2026-12-30.* Absent, confirmed — and so is every other project-hygiene file: `eslint.config.js`, `biome.json`, `.eslintrc`, `.prettierrc`, `tsconfig.json`, `jsconfig.json`, `.editorconfig`, `.github/` and `.husky/` are **all** absent (item 48).

**47 · A test runner with a real exit code — M**
`tests/README.md` lists 6 simulation and 33 browser commands individually — no single command, no "N of M passed". The workspace `probe/run-suite.mjs` is the only orchestrator anywhere and **does not exit nonzero on failure**, so it cannot gate anything as written. Also: `tests/serve.mjs` is orphaned from every documented command list, as are six capitalised destruction diagnostics (`Check leak budgets`, `Debris trials`, `Prop budget`, `Terrain Jolt`, `Vehicle probes`, `Pool and resize`).

**48 · Lint, format, typecheck, CI — L**
No eslint/biome/prettier, no tsconfig/jsconfig, no `.github/`, no git hooks. Nothing type-checks ~1.29 MB of `js/` or the 80 test files. Given item 42 this is partly deliberate style — but it also means no editor can help and no check catches a typo in a 600-character line.

*Hygiene half done 2026-12-30 (`32f387b`).* `.editorconfig` now exists, carrying only what cannot argue with how this code is written: `charset = utf-8`, `end_of_line = lf`, `insert_final_newline`, `trim_trailing_whitespace` (off for Markdown). `indent_style`, `indent_size` and `max_line_length` are **deliberately absent and the file says why** — imposing a width on `js/` would fight every existing line, and item 42 records the long lines as a choice rather than an oversight. `.gitattributes` also gained the missing `eol=lf`: it had `* text=auto` with no eol directive while this machine has `core.autocrlf=true`, so git warned "LF will be replaced by CRLF the next time Git touches it" on **every commit**. The working tree and the committed blobs were already both LF, so the warning described a conversion that had not happened yet — but several gates slice source text and compare it byte for byte (item 44), so a tree that flipped to CRLF underneath them would break them with no visible cause. Verified before committing: none of the 205 tracked text files was marked modified by the change, and the warning is gone. The lint/typecheck/CI half remains open and is the owner's decision, for the reason below.

*Attempted 2026-12-30, and the "catch a typo in a 600-character line" half was **measured and abandoned rather than shipped**.*

A hand-rolled undefined-identifier gate was written and run over all 73 modules. It is not in the tree. Reported honestly, including the three bugs found in the checker itself, because the number is the finding:

| version | names flagged across 73 files |
|---|---|
| first run | 1669 |
| after fixing numeric literals read as identifiers (`0xffffff` → "xffffff", `1e9` → "e9") | 932 |
| after fixing the stripper eating digits inside identifiers (`Float32Array` → "Float0rray") | 923 |
| after adding unparenthesised arrow parameters (`v => …`) | 923 |

The residue is not typos. The representative cases are ordinary parameters of nested arrow functions — `dz` in `js/creature.js`, `I` in `js/army.js` — in a codebase where `js/main.js` has 48 lines over 400 characters and 6 over 800. A regular expression cannot recover scope at that nesting density, so a gate built this way would either cry wolf 923 times or be tuned by special case until it happened to be quiet on today's code, which is worse. **This needs a real parser.** `eslint` with only `no-undef` would do it correctly; `devDependencies` already exist for the tests (item 46), so the step is small — but the first run would produce a triage list over 1.29 MB of deliberately dense code, and adopting a linter to a codebase whose style is a deliberate choice is the owner's decision, not a repair.

**49 · Dangling import in `terrain-rays.mjs` — S**
`tests/combat/terrain-rays.mjs:155` and `:277` import `./js/review-strike.js`, which does not exist; the test stubs it via `page.route`. Possibly intentional baseline capture, but nothing documents it and it is absent from the README's simulation list.

*Disproved 2026-12-30 — both claims are wrong, and the test passes.* Run it: `node tests/combat/terrain-rays.mjs .` exits **0** with `PASS 2160 attempted paths, 1659 eligible` across Philadelphia, Tokyo and New York City.

- **It is not dangling, it is a deliberate substitution.** `terrain-rays.mjs:148` fetches the historical narrow phase with `git show c99feada4a8e701fd2e724b8c0a0d0cb7ad0eca2:js/strike.js`, and `:277` serves it under the name `review-strike.js` via `page.route`. The file's absence on disk is the mechanism, not a defect — that is how the old narrow phase is swapped into the current game while every building, camera, voxel and spatial bucket stays identical.
- **It is documented in both places the item says it is not.** In the code, immediately above the fetch: *"Swap only the old narrow phase into the current game, leaving every building, camera, voxel, spatial bucket and attempted ray identical."* And in `tests/README.md`'s Simulation section, which names the command and states the `c99fead` requirement — now at line 49 of the rewritten file, previously line 22.

*One real weakness found while checking, and fixed.* If the pinned commit is absent — a shallow clone, a rewritten history, a tarball export — `execFileSync` threw a bare `Command failed: git show …` with no explanation. Worse, the obvious fix of exiting 0 would have been exactly the trap item 44 quotes from the old handoff: *"Do not infer success from a test that no longer executes."* So the test now exits **3** with a clear reason, and `tests/run.mjs` treats exit 3 as "precondition missing": it prints `SKIP` with the reason, counts the test as **neither passed nor failed**, and the summary line reads `0 of 0 passed, 1 skipped (… — precondition missing, nothing verified)`. Verified both ways: the normal path still passes in 31 s, and a scratch copy with a bogus commit ref reports a skip and never a pass.

**50 · Test coverage: 44 of 73 modules have no test reference — L**
Only 27 modules are named anywhere in `tests/`. Hot and critical paths with nothing: `crowd.js` (the entire culling and LOD system — nothing asserts `Sight.hides` rejects correctly or that `Herd.cull` repacks instances in order), `render.js` (the whole post chain — no test asserts pass count, RT count, or that `size()` disposes), `fx.js` (particle pool), `army.js`, `worldgen.js`, `sky.js`, `saves.js`, `options.js`, `flight.js`, `duel.js`, `rival.js`, `worlds.js`, `pressure.js`, `collapse.js`, `vehicles.js`.
*Start with item 28* — one assertion, and it guards the only silent-failure path in the set.

*Verified 2026-12-30 — the headline number is wrong, the body is right, and the named list is partly wrong.* Counted against all 73 files in `js/`:

| measure | count | note |
|---|---|---|
| `js/` modules | 73 | |
| imported by some test | **27** | this is the number the body quotes |
| therefore **not** imported by any test | **46** | 73 − 27 |
| basename not mentioned anywhere in `tests/`, not even a comment | **35** | |

So the title's "44 of 73" matches **neither** measure, and contradicts the item's own body: if only 27 are imported then 46 are not, not 44. The correct headline is **46 of 73 are never imported by any test**, and **35 of 73 are not mentioned at all**.

The "nothing" list of 15 modules, checked one by one:

- **Confirmed zero mention anywhere (7):** `crowd.js`, `render.js`, `fx.js`, `sky.js`, `flight.js`, `duel.js`, `collapse.js`. The item's three most important examples — `crowd.js`, `render.js`, `fx.js` — are exactly right.
- **Mentioned but never imported (5):** `army.js`, `worldgen.js`, `rival.js`, `pressure.js`, `vehicles.js`. Referenced only in comments or strings, so the item's verdict is substantively right but not literally true.
- **Genuinely imported and exercised by tests (3):** `saves.js` (`tests/saves/watch.mjs`), `options.js` (`tests/seed-roundtrip.mjs`, `tests/browser/caps.mjs`), `worlds.js` (`tests/seed-roundtrip.mjs`). These three should come **off** the list.

Modules with no mention at all, for whoever works this item — 35 in total: `cities`, `collapse`, `crowd`, `detail`, `direction`, `duel`, `flight`, `flood`, `fx`, `gesture`, `gestures`, `hrimnar`, `kest`, `layout`, `lineage`, `loadout`, `lyra`, `machine-detail`, `melee`, `nhalos`, `phone`, `pipejets`, `real`, `render`, `scenarios`, `skill-fx`, `sky`, `streetpipes`, `terrain`, `titans`, `title`, `tracks`, `underground`, `vespera`, `wreckage`.

---

## Tier 5 · Found while working the tiers above

New, correctly-scoped items that replaced misdiagnosed ones. Verified 2026-12-30 by simulation against the shipped ladder; the arithmetic below was re-checked independently.

**51 · The resolution controller limit-cycles on the no-timer path — M**
Found while disproving item 14. On the path where the GPU timer is absent, `ft` is the rAF delta — and a 60 Hz display can only report `16.67 ms` or `33.33 ms`. **The dead zone `[17.5, 27]` sits strictly between those two quanta**, so the frame time can never *rest* inside it; it converges to one quantum or the other and the controller never settles. Re-checked directly: no multiple of `16.67` lands in `[17.5, 27]`.

Two further findings, both measured by driving the shipped ladder verbatim:

- **The `1.1` up / `.86` down mismatch is a causal aggravator.** An up-then-down cycle multiplies resolution by `1.1 × .86 = 0.946`. With feedback closed, that converts a neutral oscillation into a downward drift that reaches and **holds the `0.5` floor**: 1.0 → 0.5 in **26 s**, never recovering in 600 s, 596 direction reversals and 772 `resize()` calls (~1.3/s). With `up = 1/.86 = 1.1628` the same trace **never reaches 0.5 in 600 s** — a clean 2-cycle. On a forced square-wave trace the floor is reached at **20.2 s**.
- **The quantisation, not the multipliers, is the root cause.** Causal control: identical feedback, multipliers and EMA, with `raw` simply not quantised → **settled, 0 reversals, `res` parked at 0.86, 99.7% of frames inside `[17.5,27]`**. With the timer present → **also settled, 0 reversals**.

**Blast radius is bounded:** this machine *has* the disjoint timer (`gpu-timer` run reports `direct:"function"`; live `ft` median 12.16 ms, `res` pinned at 1.0, 0 reversals in play), so the cycle is confined to the rAF-delta fallback. It will hit players on browsers without `EXT_disjoint_timer_query_webgl2`, which is most Safari and some Firefox builds — and item 31's render-target reallocation on every `resize()` makes each reversal a hitch, so the two compound.
*Fix, in preference order:* make the up multiplier the exact inverse of the down one (`1/.86`) so cycles are neutral; then widen the dead zone to cover the vsync quanta, or detect quantised `ft` and hold. **Note the counter-intuitive result:** widening the dead zone alone does not fix it — the threshold must either straddle a quantum or the quantisation must be detected.

**52 · `lighting.js` has two more silent-failure patches — S**
Item 28's assertion (landed) catches the `console.warn` from the three `swap()` patches at `js/lighting.js:6,8,14`. But `:10` and `:12` are inline `if (i > 0 && j > i) …` blocks, not `swap()` calls — they emit **no warning at all** when they do not apply. So the assertion guards 3 of the 5 patches. Separately, it matches the literal message text `Lighting shortcut not applied`, so rewording that string would silently disarm it again.
*Fix:* have `swap()` and the two inline blocks share one failure signal, and assert on the patched chunk content in-page rather than on the message text.

**53 · Nothing guards the three phone and pad fixes — S**
Items 21–23 landed with no assertion of their own. Nothing checks that the `Difficulty` caption is visible and measurable, that the timer box is 44 px tall, or that an idle `nav()` performs no layout. Item 23's whole point was a per-frame forced layout, so a regression there is silent and expensive.
*Fix:* add the three assertions to the existing `tests/browser/phone.mjs`, `layout-grid.mjs` and `pad.mjs` rather than a new file. Known residual to include: at 640×300 the placed `#clock` box still touches the transient `#toast` by 1 px (bottom 51 vs top 50) — transparent boxes, no text collision. Fixing it needs a `#toast {top}` nudge in `phone.css`.

**54 · The fonts are approximated locally, not self-hosted — M**
Item 24 removed the blocking request, but the `local()` stack it falls back on is a **metric approximation, not a match**: Anton→Impact and Barlow→Segoe UI. On a machine that has neither — most Linux and Android hosts, and the game targets phones — the faces fall through to whatever the browser picks, so the metrics that `layout.css` and `style.css` were tuned against do not hold. Argued, not tested: no such host was available.
*Fix:* commit the four latin-subset woff2 files (Anton 400; Barlow 400/500/600/700, ≈90–120 KB), place each family's SIL OFL text alongside them, and replace the `local()` sources with `src:url()` so the metrics are exact offline everywhere.

**55 · `transform-stall` is a flaky gate, and it fails the aggregate run — S**
`tests/browser/transform-stall.mjs:55` asserts `maxLongTaskMs < 400`. Measured on 2026-12-30 it failed the full serial suite run at **427 ms**, and failed an isolated re-run at **940 ms** against the wave-1 commit — but then passed **3/3 at HEAD (261, 257, 259 ms) and 3/3 at wave 1 (257, 257, 262 ms)**. The typical value sits near 260 ms, so the 400 ms budget leaves only ~1.5× headroom and ordinary machine noise crosses it. Nothing in the game regressed; the gate itself is unreliable, and because it exits non-zero it makes any aggregate suite run red.
*Fix:* run the transform several times and assert on the median rather than the max of one sample, or raise the budget with a recorded justification and keep the median as the tracked number. Do not simply raise the threshold — the point of the gate is to catch a real stall.

---

## Appendix · The prior 81-ticket audit — unverified against `efc9257`

`outputs/Ruinbringer-Review/Engineering Handoff.md` (2,380 lines, 81 numbered tickets) predates this branch. The QA report spot-checked **11 as fixed — 04, 05, 06, 20, 24, 53, 54, 55, 56, 80, 81** — and records the remainder as not re-verified (it describes them as "~76"; the arithmetic from 81 gives 70 either way the bulk was not re-checked). Everything below is therefore an **open question, not a confirmed defect**. Ticket detail, reproduction steps and acceptance tests live in the handoff.

**Verified on the handoff's own branch (`7da1341`), not on this one** — these need a *merge check*, not a from-scratch re-verification: **06, 63, 64, 65, 69, 70, 71, 76, 77**.

### Protect progress — P0 (save integrity)
| # | Ticket |
|---|---|
| 09 | Propagate a reset even when earnings are zero |
| 10 | Prevent an older tab from erasing a completed mission |
| 11 | Keep wins when offline and hosted saves diverge |
| 12 | Lock the result when the objective is completed |
| 13 | Start the mission shown on the menu |
| 16 | Verify save ownership on shared browser profiles |

### Make hits reliable — P1
| # | Ticket |
|---|---|
| 01 | Make beam damage independent of frame rate |
| 02 | Let a tap hit a machine directly |
| 03 | Resolve clashes at the visible beam ends |
| 04 | Keep quick taps and cancel stale charges on pause · *spot-checked fixed* |
| 07 | Stop damage where the visible beam stops |
| 23 | Let shots pass through open sky beside a gable |

### Match the move descriptions
| # | Ticket |
|---|---|
| 17 | Return Dark Relay and Event Mirror shots to their sender |
| 18 | Award the return heal anywhere on the blade path |
| 19 | Line up Fault Maw and Caldera Break vents with their damage |

### Fix high ground and long sessions
| # | Ticket |
|---|---|
| 21 | Stop ordinary footsteps cutting trenches on hills |
| 22 | Keep loose debris on the local ground surface |
| 05 | Choose a flight ceiling the player can predict · *spot-checked fixed* |
| 06 | Bound the renderer's resize bookkeeping · *spot-checked fixed; also verified on `7da1341`* |

### Restore player preferences
| # | Ticket |
|---|---|
| 08 | Cancel a pending controller rebind when Help closes |
| 14 | Display saved controls immediately in Campaign |
| 15 | Migrate custom D-pad bindings without double inputs |

### Resolve before sign-off — design choices and host checks
| # | Ticket |
|---|---|
| 20 | Decide whether an evade also prevents launch · *spot-checked fixed* |
| 24 | Define whether distant scenery earns combat rewards · *spot-checked fixed* |
| 16 | Verify save ownership on shared browser profiles *(also listed above — the handoff lists it twice)* |

### Character findings
| # | Ticket |
|---|---|
| 25 | Keep a stable camera in reduced motion |
| 26 | Anchor the beam to the current pose |
| 27 | Play the shared release sound once |
| 28 | Start impact streaks on the chosen contact |
| 29 | Pay only for fresh contact, including killing blows |
| 30 | Define which attacks a slow can interrupt |
| 31 | Keep Continental Rift's launch on the ground |
| 32 | Give the ninth feather a reachable destination |
| 33 | Give a perfectly centered collapse an outward direction |
| 34 | Define what Blackwater actually transfers |
| 35 | Make a defensive rival cast in time |
| 36 | Let allied helicopter missiles keep their lock |
| 37 | Give the smaller fighters their own transformation gestures |
| 38 | Keep the reveal clear of props and foreground debris |

### Live combat and fairness
| # | Ticket |
|---|---|
| 39 | Measure rush distance between both bodies |
| 40 | Aim ordinary strikes at a reachable height |
| 41 | Let a held attack reach the grab decision |
| 42 | Credit the fighter who earned a chase |
| 43 | Separate fighters only when their bodies overlap |
| 44 | Choose when a rival may transform out of a grab |
| 45 | Separate automatic transformation refill from Surge input |
| 46 | Separate campaign rules from a fair duel |
| 47 | Keep small fighters competitive at every tier |
| 48 | Keep close-range attacks readable on the small camera |

### Graphics and interface
| # | Ticket |
|---|---|
| 49 | Keep the chosen fighter visible in the menu |
| 50 | Reserve room for the target, tips and technique status |
| 51 | Keep small fighters readable on a dark street |
| 52 | Grow the shadow with the transformation |
| 53 | Keep one missing image from flattening the whole scene · *spot-checked fixed* |
| 54 | Make automatic resolution actually reduce work at 4K · *spot-checked fixed* |
| 55 | Keep crisp edges available during combat · *spot-checked fixed* |
| 56 | Release the private mesh used for a charged orb · *spot-checked fixed* |
| 57 | Show damage on explosive street props |
| 58 | Make visible hillside props respond where they stand |
| 59 | Show roster stats on an honest scale |
| 60 | Put quality and primary actions within reach |
| 61 | Let players soften lightning independently of the camera |
| 62 | Give each rival a consistent role cue |

### Destruction, terrain and utilities
| # | Ticket |
|---|---|
| 63 | Let undermined foundations lose support · *verified on `7da1341`* |
| 64 | Carry the weight of all stories through the support chain · *verified on `7da1341`* |
| 65 | Keep intact wall sections solid during and after a breach · *verified on `7da1341`* |
| 66 | Apply collapse force at the actual contact |
| 67 | Include detached sections in collisions and area damage |
| 68 | Delay rubble deposits until small pieces land |
| 69 | Restore mass and inertia when reusing debris · *verified on `7da1341`* |
| 70 | Let props launch before testing for landing · *verified on `7da1341`* |
| 71 | Wake parked cars when road support changes · *verified on `7da1341`* |
| 72 | Preserve vehicle momentum and distinguish vehicle weight |
| 73 | Keep aircraft outside solid buildings |
| 74 | Let tanks pitch over a lip and leave a wreck |
| 75 | Align the visible crater with the walkable surface |
| 76 | Separate flood sources from visible sprays · *verified on `7da1341`* |
| 77 | Prevent offscreen spray from catching up in one frame · *verified on `7da1341`* |
| 78 | Give each broken pipe end a stable identity |
| 79 | Keep water out of sealed wall cells |
| 80 | Follow the streets in authored cities · *spot-checked fixed* |
| 81 | Give trees, street fixtures and rocks distinct failure modes · *spot-checked fixed* |

---

## Not in this backlog, by decision

- **A WebGPU renderer** — recorded as item 41 with its precondition, not scheduled, because it cannot be verified on this hardware under default flags.
- **Re-verifying the 81 old tickets now** — recorded above as an explicitly unverified appendix rather than re-checked.
- **Human and second-host checks** — item 12; they need a person or another machine, not code.
