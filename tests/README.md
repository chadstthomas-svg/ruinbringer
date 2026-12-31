# Ruinbringer regression checks

Run from a trusted checkout. The game itself needs no npm install. Automated checks were exercised with Node 26.15.0 and Microsoft Edge. Install test dependencies at the project root with the following command.

```sh
npm install --no-save --no-package-lock --ignore-scripts three@0.186.1 jolt-physics@1.0.0 playwright-core@1.66.1
```

`npm install` inside the checkout also works now that `package.json` declares the same three versions as devDependencies, but it is not required: the game loads Three from `./vendor/` through the import map in `index.html`.

## One command

`tests/run.mjs` runs every check in the repository in sequence and reports a real result — "N of M passed" — and exits nonzero if any failed, so it can gate a commit. This is the command to use.

```sh
node tests/run.mjs .
npm test                 # the same thing
node tests/run.mjs . --list                 # show every test it found, and what it skips
node tests/run.mjs . --only browser/        # run a subset by path substring
node tests/run.mjs . --only lighting --bail # stop at the first failure
node tests/run.mjs . --timeout 600000       # per-test budget in ms (default 420000)
node tests/run.mjs . --out results.json     # write a machine-readable record
```

Exit codes: `0` everything passed, `1` at least one test failed or timed out, `2` nothing matched `--only`.

Two files are deliberately skipped, and the runner says so with a reason rather than silently omitting them:

- `browser/session.mjs` — a helper imported by every browser test, not a test itself.
- `combat/duel-report.mjs` — a report generator that needs one or more duel logs as arguments.

Browser tests dominate the runtime. A full serial run takes roughly 33 minutes on a Snapdragon X / Adreno X1-45 machine; `--only` a substring when iterating.

**A caution about load.** Two browser gates are timing-sensitive and fail under sustained load while passing consistently alone: `transform-stall.mjs` (a long-task budget, observed at 427 ms inside a full run and 257–262 ms alone) and `retries.mjs` (a renderer-resource plateau across reloads). If either fails inside a full run, re-run it on its own before treating it as a regression — `node tests/browser/transform-stall.mjs .` and `node tests/browser/retries.mjs .`. Both have passed 3/3 in isolation at every commit measured so far.

## Simulation

Each command uses the checkout passed as the final argument. Some tests use a controlled lane with scripted inputs or a substitute audio or rendering layer.

```sh
node tests/destruction/verify.mjs .
node tests/combat/rays.mjs .
node tests/combat/ascension.mjs .
node tests/combat/melee-gate.mjs .
node tests/skills/verify.mjs .
node tests/saves/progress.mjs .
```

For the paired city comparison, run `node tests/combat/terrain-rays.mjs .` in a full Git clone with commit `c99fead` available and Edge installed. This test checks repeated steps on four surfaces and compares rays against the same meshes for all three methods.

See [destruction checks](destruction/README.md) for the individual gates. See [developer duels](combat/duels.md) for the seed sweep and [the results](combat/duel-results.md) for pilot differences. These simulations do not establish human match balance.

## Browser

Each test launches a new, muted Edge profile on a loopback origin. The game uses the shipped renderer and physics libraries. Sound checks use an offline audio context. The hosted account and controller cases use test doubles. The campaign check accelerates objectives and damage to exercise the real mission sequence, rewards, retry, victory and reloading.

```sh
node tests/saves/browser.mjs .
node tests/browser/pad.mjs .
node tests/browser/controls.mjs .
node tests/browser/results.mjs .
node tests/browser/interface.mjs .
node tests/browser/phone.mjs .
node tests/browser/phone-layout.mjs .
node tests/browser/layout-grid.mjs
node tests/browser/gestures.mjs .
node tests/browser/flight.mjs .
node tests/browser/campaign.mjs .
node tests/browser/duel.mjs .
node tests/browser/portraits.mjs .
node tests/browser/portraits.mjs . --quiet
node tests/browser/rivals.mjs .
node tests/browser/reveal.mjs .
node tests/browser/buffers.mjs .
node tests/browser/lighting.mjs .
node tests/browser/impacts.mjs .
node tests/browser/lightning.mjs .
node tests/browser/retries.mjs .
node tests/browser/surfaces.mjs .
node tests/browser/tips-contrast.mjs .
node tests/browser/focus-order.mjs .
node tests/browser/transform-stall.mjs .
node tests/browser/context-restore.mjs .
node tests/browser/caps.mjs .
node tests/browser/gpu-timer.mjs .
node tests/browser/frame-loop.mjs .
node tests/browser/context-loss.mjs .
node tests/browser/load-stall.mjs .
node tests/browser/auto-quality.mjs .
node tests/browser/no-late-shaders.mjs .
node tests/browser/float-targets.mjs .
node tests/browser/hardware-info.mjs .
node tests/browser/load-recovery.mjs .
node tests/browser/aim-shake.mjs .
node tests/browser/free-seed.mjs .
node tests/browser/devices.mjs .
node tests/skills/live.mjs .
```

`devices.mjs` plays a short fight on a slow phone (portrait and landscape), a tablet, a computer with no graphics chip, and a high resolution desktop. `tests/lighting-bake.mjs` compares the partial street light rebake with a full one.

The nine hardware-pass checks cover tip-block contrast over the live scene, Tab order through the phone menu, the transform and cold-load stalls, GPU context loss and restore, the capability layer in `js/caps.js`, the GPU timer in `js/gpu.js`, and the frame loop. All nine take the checkout as the final argument: `caps.mjs` runs in Node against a stub WebGL2 context, `gpu-timer.mjs` runs its stub ladder in Node and its live half in Edge, and the other seven launch Edge through `session.mjs`.

Set `RUIN_SCREENSHOTS` to a writable scratch directory to retain the visual comparisons from the lighting, impacts and reveal checks. The ice replay starts at 43.532 metres and repeats with a controlled short camera ray to simulate an obstruction. A beam and a transformation cannot be active on the same fighter simultaneously. The lightning check interrupts a clash during a storm and follows the transformation from the same simulation.

## The rest of the suite

The lists above are the checks that existed when this file was first written. The runner finds all 78 entries; these are the ones not named above, so nothing in the suite is invisible.

Simulation, no browser:

```sh
node tests/syntax.mjs .             # every module and test parses, and every relative import resolves
node tests/lib/extract.mjs .        # the source extractor finds real definitions and never a call site
node tests/devtools-stats.mjs .     # the frame-time reporters declare med/p90/p95/max and compute them correctly
node tests/devtools-globals.mjs .   # no console instrument in devtools.js is assigned twice, so none is unreachable
node tests/seed-roundtrip.mjs .     # one seed range: store -> world code -> parse -> same value
node tests/fx-order.mjs .           # the particle hot loop keeps its depth order and reuses its buffers
node tests/warm-hold.mjs .          # warmHeld keeps at most one material per form program cache key
node tests/saves/watch.mjs .        # the watch callback reaches atomic through the store itself
node tests/serve.mjs .              # the play server rejects traversal, NUL bytes and bad percent-encoding
node tests/combat/held-mask.mjs .   # the three input masks and the partial dash reset
node tests/combat/duel-gate.mjs .   # joint animation, guards, hit stops and beam origins, on production code
node tests/main/gates.mjs .         # hurt-vignette dimming, shadow snapshot slots, storage-quota fallback
node tests/main/frame-loop-gates.mjs .  # shadow scratch-list reuse and its one-draw behaviour
```

`syntax.mjs` is the cheapest gate in the suite and needs no browser. The project has no linter, formatter or typechecker, and `js/main.js` contains 48 lines longer than 400 characters, so a typo in one of those lines used to be invisible to review and to the suite alike. It parses all 153 files with `node --check` and confirms every relative import resolves — including the 53 specifiers that run inside `page.evaluate()` and so resolve against the served root rather than against the test file on disk. One import is deliberately unresolvable, `terrain-rays.mjs`'s `./js/review-strike.js`, and the gate carries it in a declared allow-list with its reason, so the exception is visible instead of surprising. Adding another requires editing that list, which is the point.

Two gates here exist to stop other gates from lying. `lib/extract.mjs` finds a method by name and counts its braces, because two gates used to slice source with `indexOf` and pass while examining the wrong text — `indexOf('  input(dt) {')` still matches inside `'      input(dt) {'`, and `indexOf('shadowMove()')` matched the call site rather than the definition. It is not an untested helper: run directly it executes its own assertions, so the runner counts it as a gate. `devtools-stats.mjs` reads the percentile expressions out of `js/devtools.js` and evaluates the shipped text rather than a paraphrase of it, and pins the two reporters that deliberately still return a bare median so the exception cannot rot unnoticed. Note its limit: `devtools.js` is never imported by the game, so this proves the statistics are declared and computed correctly — not that any scene is fast.

Destruction gates not covered by the handoff table in [destruction checks](destruction/README.md), which describes gates by handoff number and behaviour rather than by filename:

```sh
node tests/destruction/prop-gate.mjs .            # six stock prop models against the authored street
node tests/destruction/street-gate.mjs .          # the street lane
node tests/destruction/ground-mesh-gate.mjs .     # ground mesh reconstruction
node tests/destruction/ground-soil-gate.mjs .     # soil support and cut behaviour
node tests/destruction/ground-contact-gate.mjs .  # crater and contact support
node tests/destruction/ground-jolt-gate.mjs .     # Jolt volume coverage on cut ground
node tests/destruction/debris-floor-gate.mjs .    # debris floor clearance
node tests/destruction/herd-cull.mjs .            # instanced prop draw distance and the cached instance scale
node "tests/destruction/Check leak budgets.mjs" .
node "tests/destruction/Debris trials.mjs" .
node "tests/destruction/Prop budget.mjs" .
node "tests/destruction/Terrain Jolt.mjs" .
node "tests/destruction/Vehicle probes.mjs" .
node "tests/destruction/Pool and resize.mjs" .
```

Quote the paths of those last six, which contain spaces. They are older than the `*-gate.mjs` family and are written in a different style, but five of the six do assert and do gate — `Check leak budgets` (13 assertions), `Prop budget` (5), `Pool and resize` (4), `Debris trials` (3) and `Vehicle probes` (2). They never call `process.exit`, so a failure surfaces as a thrown assertion and a nonzero exit, which the runner reads correctly. `Terrain Jolt` is the exception: it contains no assertions and only prints, so treat it as a diagnostic rather than a gate.

`tests/combat/duel-report.mjs` is not a test — it reads duel logs passed as arguments and renders a comparison report.

If you add a test, name it `*.mjs` under `tests/`. The runner discovers it automatically; no registration step exists, and none is needed. If a file is a helper or a generator rather than a test, add it to the `SKIP` map at the top of `tests/run.mjs` with a reason, so the skip is visible in `--list` output instead of silent.
