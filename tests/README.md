# Ruinbringer regression checks

Run from a trusted checkout. The game itself needs no npm install. Automated checks were exercised with Node 26.15.0 and Microsoft Edge. Install test dependencies at the project root with the following command.

```sh
npm install --no-save --no-package-lock --ignore-scripts three@0.186.1 jolt-physics@1.0.0 playwright-core@1.66.1
```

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
node tests/skills/live.mjs .
```

The nine hardware-pass checks cover tip-block contrast over the live scene, Tab order through the phone menu, the transform and cold-load stalls, GPU context loss and restore, the capability layer in `js/caps.js`, the GPU timer in `js/gpu.js`, and the frame loop. All nine take the checkout as the final argument: `caps.mjs` runs in Node against a stub WebGL2 context, `gpu-timer.mjs` runs its stub ladder in Node and its live half in Edge, and the other seven launch Edge through `session.mjs`.

Set `RUIN_SCREENSHOTS` to a writable scratch directory to retain the visual comparisons from the lighting, impacts and reveal checks. The ice replay starts at 43.532 metres and repeats with a controlled short camera ray to simulate an obstruction. A beam and a transformation cannot be active on the same fighter simultaneously. The lightning check interrupts a clash during a storm and follows the transformation from the same simulation.
