# Ruinbringer — gameplay systems review (working notes)

Reviewer: gameplay-systems subagent. Date: 2026-12-30.
Repo: `C:/Users/chads/Documents/Codex/2026-12-27/le/work/Ruinbringer-physics`, branch `qa/hardware-quality-pass`, commit `9de49918`.
Read-only. No file in the repository was changed. No test suite was run.

## How this was done

Source read directly (absolute paths below are in the repo unless stated). Behavioural claims were
measured by starting the game with `node serve.mjs` on `http://127.0.0.1:5178` (it was already
listening; `curl -s http://127.0.0.1:5178/js/main.js | head -3` returned
`// Ruinbringer: game loop, camera, controls, scenarios and menus.` and `wc -c js/main.js` = 75367,
byte-identical to the checkout) and driving it with playwright-core 1.66.1 against Edge
(`channel:'msedge'`, `--enable-unsafe-swiftshader --ignore-gpu-blocklist --mute-audio`) from scratch
scripts in `C:/Users/chads/.zcode/workspace/draft-09740a85-78c9-42bc-97af-d2301ff5295f/qa-run`.
Every probe exited 0 with `errors: []` (no page errors, no console errors) unless stated.

Probes written and run in this session (all in `qa-run/`, all outside the repository):

| script | what it measured |
|---|---|
| `boot.mjs` | shared driver (browser launch, route blocking, `ruin.opt` injection, `ruin.direct`) |
| `probe-aim-input.mjs` | aim spread vs `shakeA`; single-press buffering; pause/focus-loss clearing |
| `probe-saves.mjs`, `probe-saves2.mjs` | campaign save: load twice, bad data, interrupted save, loss then win, reload |
| `probe-corrupt-lockout.mjs` | is a corrupt save a lockout? is the recovery button reachable? |
| `probe-stale-mirror.mjs` | boot with IndexedDB newer than the localStorage mirror |
| `probe-mirror-get.mjs`, `probe-mirror-get2.mjs` | `browserCampaign().get()` outside a transaction; storage call trace at boot |
| `probe-ai-fairness.mjs` | human vs rival AI melee input parity |
| `probe-ai2-camera.mjs` | AI input stream field-by-field; widest human input stream |
| `probe-ai3-real.mjs` | the same on the **live** update path (this one overturned an earlier reading — see "self-corrections") |
| `probe-camera.mjs` | camera collision, moving occluders, turn rate, HUD margins, reduced motion |
| `probe-final.mjs` | camera collision done properly; angular aim error under shake; difficulty ladders; traversal |
| `probe-rm-close.mjs` | hold vs tap on jump; close-range aim error; a real reduced-motion context; phone viewport HUD |
| `probe-shot-phone.mjs` | where a fired bolt actually goes, shake off vs on; tap vs hold on fire; phone HUD at three viewports |
| `probe-quality.mjs` | the skill's cross-check: one control sequence on Low vs High, and effects on vs off |
| `probe-optver.mjs` | is `ruin.opt` versioned; future version, garbage, non-JSON, truncated JSON |
| `probe-seed.mjs` | does the world seed round-trip and does it determine the world |
| `probe-roster.mjs` | measured size of all nine fighters, and the form scale ladders |
| `probe-morphcam.mjs` | camera collision during a transformation |

## Orientation documents read

- `docs/qa/Backlog.md` (717 lines, both pages) — 50+ numbered items; the ask says the still-true ones
  are 10, 19, 35, 37, 38, 39, 42, 48, 50, 51, 52, 53, 54, 55, 56 and that 14, 27, 30, 49 are disproved.
- `outputs/Ruinbringer-Review/Engineering Handoff.md` — heading list read first
  (`grep -n "^#"`): "Protect progress" (110), "Make hits reliable" (182), "Character findings" (467),
  "Fighter by fighter" (679) with per-fighter headings 710–1052, "Graphics review" (1503),
  "Graphics tickets" (1584), "Campaign art notes" (1768), "Associated pieces"/"Machines"/"Street"/
  "Destruction"/"Interface" (1811–1862), "Destruction review" (1863). Concentrated on what neither
  document covers.
- `README.md` and `tests/README.md` — module and gate purposes.

## Source read (files and line ranges)

`js/main.js` 1–674 (whole file, in two pages), `js/pad.js` 1–160 (whole), `js/options.js` 1–38
(whole, re-read with line numbers), `js/moves.js`, `js/melee.js`, `js/rival.js`, `js/army.js`,
`js/techniques.js`, `js/combat.js` (incl. 100–139), `js/campaign.js`, `js/saves.js`, `js/duel.js`,
`js/ascent.js`, `js/phone.js` (1–60, 185–215), `js/direction.js` (whole, 71 lines), `index.html`
(difficulty select).

## Verified against the game's own claims (README.md)

`README.md:34` — "Each has four forms and two moves per form, for **72 signature and special attacks**."
Measured by importing the shipped modules in Node:
`node --input-type=module -e "import {BOOK} from './js/techniques.js'; ..."` printed
`fighters in BOOK: 9 titan, astral, harbinger, orren, kest, lyra, hrimnar, vespera, nhalos`,
forms per fighter `4` for all nine, `rows: 36 => total attacks 72`, `PLANS keys: 9`, `anomalies: none`.
**Confirmed exactly.**

`README.md:34` — "Gorrath, Vael, Ixion, Hrimnar, Vespera and Nhalos tower over the streets. Orren,
Kest and Lyra fight at a smaller scale."
The **plan table alone is misleading here** and my first reading from it was wrong: `PLANS` gives
orren h=64/r=11.5, kest h=63/r=8, lyra h=64/r=7.7 against astral 64/8.5 and vespera 66/8.8 — from the
table Orren looks like one of the biggest. The live measurement settled it (`probe-roster.mjs`,
instantiating each fighter in the running game and reading `f.plan.h` after the constructor):
titan 70/11, astral 64/8.5, harbinger 74/9, hrimnar 70/12.3, vespera 66/8.8, nhalos 74/10 (the six that
"tower"), against **orren 19/3.41, kest 16/2.03, lyra 18/2.17** (the three that "fight at a smaller
scale"). The reduction is applied at construction, not in the plan table. **Confirmed.**

Form scale ladders (`FORMS`), measured: titan 1 / 1.14 / 1.3 / 1.52; astral 1 / 1.1 / 1.24 / 1.4;
harbinger 1 / 1.12 / 1.28 / 1.46; hrimnar 1 / 1.11 / 1.24 / 1.39; vespera 1 / 1.12 / 1.27 / 1.43;
nhalos 1 / 1.12 / 1.26 / 1.43; orren 1 / 1.1 / 1.2 / 1.32; kest and lyra the same as orren.

Campaign, measured in Node: `chapters 4, missions 16, upgrades 8, MAX levels 5, COSTS 80,160,260,380,520`.

`README.md:42` (phone vertical controls) — "Flying fighters get Rise and Dive just above the move
buttons. Tap for a small height change, hold to keep going." `js/phone.js:27-40` `altitude()`:
`remaining = g.player.plan.fly && !g.player.fling ? .14 : Number.EPSILON` — a tap between two frames
still registers, and `movementLabels()` (`js/phone.js:23-33`) sets the label to `'Rise'`/`'Jump'` from
`g.player.plan.fly`. Confirmed by reading; the live phone layer was active in `probe-shot-phone.mjs`
(`htmlPhoneClass: true`, `Gphone: true`).

## Controls and input buffering — measured

`probe-aim-input.mjs`:
- One keydown+keyup of each of `KeyT` (signature), `KeyR` (change), `KeyX` (rage) produced **exactly
  one** `signature`, one `change`, one `rage` edge event. One left mousedown produced **one** `fire`
  and **one** `melee`. So a single press is buffered once. (This is the criterion's "buffer a single
  press once" — satisfied for these.)
- Pause cleared every key, mouse button and edge flag; resuming did not re-trigger the held key.

`probe-shot-phone.mjs` (probe 15) — tap vs hold on fire:
`tap: {shotsCreated: 0, beamActive: false, energy: 99.2}`; `hold 1.2 s → duringHold: {charge: 0.21,
beamActive: false}`, `afterRelease: {beamActive: true, energy: 82.5}`. So a tap fires one bolt and a
hold charges and releases a beam, exactly as `README.md` documents. **Tap/hold distinction works.**

`probe-rm-close.mjs` (probe 13a) — jump, for a grounded (non-fly, non-hover) titan:
`holdUp3s: {takeoffs: 1, landings: 0, groundedFramesOf180: 0, firstTakeoffFrame: 0, peakRise: 45.1}`,
`singleFrameTap: {takeoffs: 1, firstTakeoffFrame: 0}`, `hundredMsTap: {takeoffs: 1}`. A one-frame tap,
a 100 ms tap and a three-second hold all give exactly one take-off. (I had expected a bunny-hop from
`js/combat.js:165` `else if (I.up && !this.air …)`; measurement disproved that within the 3 s window —
the fighter lands at ~3.1 s because `vel.y = 56` against gravity 36. Not a defect; recorded so nobody
re-raises it.)

Controller (`js/pad.js`, read): dead zone `DZ = .22` (line 25), per-action button map with 15 actions,
`brand()` detection, `LITE` hat reorder, binding capture with `cancelBinding()`, `releaseFirst()`,
`forget()` on DOM mutation, rumble with `quakeT` debounce. `tests/browser/pad.mjs` reports coverage of
60 distinct actions, reconnect, migration, reset and short pads (from its own output line; **I did not
run it**).

## Camera — measured

**Collision works on the normal chase camera.** `probe-final.mjs` (12a): with the player placed so the
chase ray had to cross a building, `framesInsideBuildingBox: 0` of 120 and `framesInsideSolid: 0`.
Teleporting the camera straight into solid building geometry (`before: {inSolid: true, pos:
[-270.5, 8, -270.5]}`) and calling the shipped `cam()` once put it at `after: {inSolid: false, pos:
[-292.9, 64.4, -245.1]}`. `probe-morphcam.mjs` baseline: `noTransform: {frames: 200,
framesCameraInsideSolid: 0, framesAimPointInsideSolid: 0}`. **Satisfied.**

**Moving occluders: not measured.** `probe-camera.mjs` 11b returned `bodies: 0` in the scene I used, so
I could not place a debris body between the camera and the player. Unmeasured.

**Camera collision during a transformation fails** — finding 5 below.

**Turn rate, measured** (`probe-camera.mjs` 11c): controller right stick yaw `2.9 rad/s` = **166.2°/s**
at `opt.sens` 1, and **415.4°/s** at the `sens` maximum 2.5 (`js/main.js:271` `this.yaw -= cv(p.rx)*2.9*sl*dt`
with `sl = opt.sens*(beam?.55:1)*(lockOn?.6:1)`); pitch `1.9 rad/s` = 108.9°/s. Mouse look is clamped
**per event** at ±200 px (`js/main.js:671`) = **26.4° per event** at `sens` 1 and **65.9° per event** at
`sens` 2.5. Pitch clamped to `[-0.85, 1.3]`. `camera.fov` 58 in landscape. Reported as numbers; the
skill states no numeric threshold, so no finding is raised on the rate itself.

**UI margins, measured.** Desktop 1366×768 (`probe-camera.mjs` 11d): all 15 HUD elements in the
viewport, `inViewport: true` for every one. Phone layer active (`probe-shot-phone.mjs` 16) at
**844×390, 390×844 and 640×300**: `htmlPhoneClass: true`, `Gphone: true`, `clipped: []`,
`overlaps: []` at all three. Note this does **not** reproduce the residual noted in backlog item 53
("at 640×300 the placed `#clock` box touches the transient `#toast` by 1 px") — `#clock` was not visible
in my free-play scene, so I neither confirmed nor refuted it. `tests/browser/phone.mjs`,
`layout-grid.mjs` and `pad.mjs` were **not run**.

**Input remapping: not measured live.** `js/pad.js` `bindings(saved, count)`, `wait`/`bindBack`
capture and `KINDS`/`NAMES` per brand were read only; `tests/browser/pad.mjs` covers 60 actions per its
own output but was not run.

## Reduced motion — measured

`probe-rm-close.mjs` (13c) in a real `reducedMotion: 'reduce'` context:
`matchMediaReduce: true`, `quietConstant: true`, `aimDisplacementAtFullShake: 0`,
`cameraDisplacementAtFullShake: 0` — so under reduced motion both the camera **and** the aim are
perfectly stable at `shakeA = 3.6`. But `rumbleRequestsIn30Frames: 5` with
`lastRumbleMagnitudes: [1, 1, 140]` — full-magnitude rumble continues. `settingsControls` in the
help sheet: `sens, inv, pnames, rum, vol, mus, quality, clean, dim` — there is no camera-shake control.
See finding 4.

## Combat rules and hit resolution — measured

**The rival AI and the human use the same legal melee actions.** `probe-ai3-real.mjs`, on the **live**
update path, rival held 26 units from the player for 4 s, hooking `R.brain.think` to record the input
object it actually returns:
`aiThinkCalls: 79`, `aiStream.melee = {true: 3, maxRun: 1}`, `aiStream.meleeHold = {true: 0, maxRun: 0}`,
`aiStream.run = {true: 3, maxRun: 2}`, `aiStream.signature = {true: 1, maxRun: 1}`, all other fields 0.
Human, every bound key and both mouse buttons held for 4 s on the live path (`humanFrames: 140`):
`melee = {true: 1, maxRun: 1}`, `meleeHold = {true: 134, maxRun: 134}`, `fire/power/bomb/deep/run/up/down`
all `{true: 134, maxRun: 134}`, `nova/rage/change/signature/special` all `{true: 1, maxRun: 1}`.
Both streams have the same shape: edge fields true for at most one consecutive frame, held fields
true for as long as the input is held. **Satisfied.**

**Camera shake displaces where shots go** — finding 1 below.

**Hit feedback is tied to committed events.** Read: `js/main.js:143` `W.onGroan` → `audio.creak` +
`shake`; `js/main.js:144-158` `W.onImpact` → `shadowDirty`, distance-scaled fx; `js/combat.js:107-113`
— `G.impact(...)` and `launch(...)` are called **inside** the `if (!point || !this.landed(...))
continue;` guard, i.e. only after the hit is committed; `js/combat.js:116` applies `this.hp -= d`
before any feedback. Telegraphing is not colour-only: `js/main.js:403-419` builds the cue as text plus
a key/button id (`KeyE`, `Space`, `m2`, `KeyT`) and passes it to `phoneHud(this, action)`; wind-up and
strike poses come from `js/moves.js` `POSES`; audio from `G.audio.beam/boom/gun`. **Satisfied by
reading.**

**Beam clash, launch/dash combos, techniques** — read (`js/combat.js:370-390` clash with win
thresholds `t < .08 || t > .92` and a 9 s timeout; `js/combat.js:55-98` launch/fly/dash;
`js/techniques.js` BOOK/stepTech/absorbTech). Not exercised live beyond the melee comparison above.

## Difficulty — measured

Ladders read straight out of the shipped source by regex in `probe-final.mjs` (12c):
`this.armor = [.6, 1, 1.45][opt.diff] * (sc.hit || 1)` (player damage taken, `js/main.js`);
`this.diff = [.7, 1, 1.35][opt.diff]` (rival think rate);
rival `hp: 2.1 * [.75, 1, 1.4][opt.diff]` and `power: [.5, .7, 1.05][opt.diff]`;
boss `const h = [.75, 1, 1.35][opt.diff]`; king `power: [.45, .6, .95][opt.diff]` (`js/main.js:132`).
Live at `opt.diff = 1`: `G.armor = 1`, `G.diff = 1`, `playerMaxHp 1300`, `rivalMaxHp 2583`,
`rivalPowerField 0.7`, `playerPowerField 1`. So difficulty **is** applied, and `index.html`'s
`<select id="diff">` offers 0 Easy / 1 Normal / 2 Brutal. **The README describes no difficulty curve**,
so there is no stated behaviour to contradict — no finding is raised. Note for whoever writes one:
Easy→Brutal multiplies the rival's outgoing damage by 2.1 and the player's damage taken by 2.42,
together 5.08×, while the king's outgoing damage spreads 2.11× — four separate ladders, not one.

**Development duels are deliberately difficulty-free and it is consistent.** `js/duel.js:57`
`input = f.brain.think(dt, target, 1);` — a literal 1, not `G.diff` — and `prepareDuel` sets `f.ai = true`
on **both** fighters so `js/combat.js:116` `if (!this.ai) d *= this.G.armor;` skips the damage-taken
ladder for both. That matches `js/duel.js:1-2`'s own comment ("Both slots use rival combat rules so
controller choice cannot grant player damage reductions, upgrades, extra XP, Surge or a faster
special"). **Satisfied by reading.** I did not run `tests/main/duel.mjs`.

## Campaign progression, checkpoints and save state — measured

All of `probe-saves.mjs`, `probe-saves2.mjs`, `probe-corrupt-lockout.mjs`, `probe-stale-mirror.mjs`,
`probe-mirror-get.mjs`, `probe-mirror-get2.mjs`, `probe-optver.mjs`, `probe-seed.mjs`. Summary:

- **Loading twice.** Two `Progress` objects over the same store agree: `{"agree":true,
  "firstSees":{},"secondSees":{"hide":1},"issue1":"","issue2":""}`; a second boot keeps the record
  (earn 465, done c1m1–c1m3, next c1m4, `pointsShownOnMenu: "145"`). **Satisfied.**
- **Bad data.** `ruin.opt` as garbage (`{"body":123,"mode":"nope","scene":"zzz","place":null,
  "seed":"abc","diff":99,"vol":"loud","sens":-4,"god":"yes","army":0,"quality":"ultra","mission":"c9m9"}`),
  as non-JSON (`{{{not json`) and truncated (`{"body":"titan","mode":"free","scene":"free","place":"noon","seed":777`)
  each booted to the menu with `errors: []` and sane clamped defaults (`diff 99→1`, `sens -4→0.3`,
  `vol "loud"→0.8`, `quality "ultra"→medium` detected, `mission "c9m9"→c1m1`, `god "yes"→false`,
  `army 0→true`). `js/options.js` is fully defensive — whitelist picks, clamped sliders, finite checks,
  real booleans. **Satisfied.**
- **Bad campaign data.** A corrupt `ruin.camp` payload is kept untouched and reported
  (`issue: "Campaign change was not saved. Check browser storage and try again."`), a `v:3` record is
  refused with `"This save is from a newer version of the game. It is kept untouched. Update the game to
  continue your campaign."`, and the "Start the campaign over" button in the Upgrades sheet is reachable
  and recovers (measured: after `restart()` a win awards normally, `earn 150`, `issue ""`). So a corrupt
  save is **not** a lockout. **Satisfied.**
- **Interrupted save.** IndexedDB newer than the localStorage mirror: boot reads IndexedDB and recovers
  the full record (earn 465, done c1m1–c1m3) with no data loss. IndexedDB empty + stale mirror: boot
  starts fresh (earn 0, done [], next c1m1) with no issue message — the stale mirror is discarded, which
  is correct but silent. **Satisfied, no lost progress found.**
- **Restarting after a loss.** A loss awards 0 and unlocks nothing (`award(false) === 0`, `openC1M2:
  false`); a win after a loss awards 115 and unlocks c1m2; reload keeps it. `settle()` is guarded at
  `js/main.js:218` `if (this.payout) return this.payout;` and `lockResult` at `js/main.js:200` by
  `this.payout` plus a same-tick check, so a duplicate award cannot occur even though `frame()` calls
  `this.settle()` on every frame while `this.outcome` is set (`js/main.js:310-311`). **Satisfied.**
- **Versioned checkpoint.** The campaign record **is** versioned (`v:2` in `fresh()`,
  `js/campaign.js:71-73` NEWER/newer/newerNote, v1 migration) and survives all four bad-data cases
  above. The **options/best-score record is not** — finding 3. The record holds no in-level checkpoint
  or inventory because the game has neither; mission seeds are derived from the mission id
  (`stage('c1m1')` → seed 11; measured `G.seed === sc.seed === 11`) so campaign missions are
  deterministic. **Seed/RNG state is saved but, for free play, not used** — finding 2.

## Cross-check: effects disabled vs enabled, and Low vs High — partially run, inconclusive on exact equality

`probe-quality.mjs`, one deterministic 6 s control sequence (walk, jump, fire-and-hold) sampled every
60 rAF frames, run in four separate browser instances.

- Presets really applied: Low `{"debris":450,"particles":420,"shadow":1024,"ground":160,"phys":130,
  "slabs":60}`, High `{"debris":1700,"particles":1300,"shadow":3072,"ground":320,"phys":420,"slabs":220}`
  (matching `js/main.js:39-41`). `errors low: [] errors high: []`, `errors on: [] errors off: []`.
- **The boolean signalling fields never differed**: `beam`, `shots`, `cue`, `lockOn` are absent from
  both difference lists. Collision-relevant `x/y/z` and `energy` differences were small and grew with
  time, and `air`/`grounded` differed at exactly one of six sample points in the Low/High pair.
- **But this comparison is frame-indexed, not simulation-time indexed.** The sequence advances on
  `requestAnimationFrame`, and Low and High ran at different frame rates on this host, so sample *i* is
  a different simulated instant in each run. The `y`/`z`/`cam`/`aim` divergences are consistent with that
  offset and **cannot be attributed to the quality setting.** So: run, and inconclusive on exact
  equality — reported as such rather than as a pass. `shakeA` differed at 4 of 6 samples between
  effects-on and effects-off, which is likewise a timing artefact (`opt.clean`/`opt.dim` do not write
  `shakeA`; `shake()` returns early on `quiet || this.outcome` only).
- **Not run at all:** collision under destruction across presets, and camera readability across
  presets beyond "the HUD elements were in the viewport on both".

## Profiling — NOT RUN

The ask's criteria require profiling to report p95, p99, peak and the longest over-budget run, and to
measure cold load, first effect, demanding play, retries and steady state separately. **I did not run
any of that**, and I did not run `tests/browser/frame-budget.mjs`. I did not measure frame times in a way
that would support a claim about the 16.67 ms budget. Two incidental observations, recorded only as
caveats and **not** as a performance finding: this host's headless Edge with `--enable-unsafe-swiftshader`
ran `gameFrames: 79` in 4 s (~20 fps) in `probe-ai3-real.mjs` and `humanFrames: 140` in 4 s (~35 fps) in
the same run, and the game defaults to the Low preset on a weak GPU (`options.js:21`). The repository's
own backlog already records real frame-time figures (item 29, `docs/qa/Backlog.md:290-291`). No frame-time
regression is reported here.

## Self-corrections made during this review (recorded deliberately)

1. **AI melee spam — retracted.** `probe-ai2-camera.mjs` printed `melee: {true: 299, maxRun: 184}` for
   the rival AI, which looked like a decisive "AI uses an action the human cannot". That loop called
   `R.brain.think()` 300 times **without running `brawlTick()`**, so `f.meleeT` never decayed and the AI
   kept re-setting `I.melee = true`. Re-measured on the live path (`probe-ai3-real.mjs`): `true: 3,
   maxRun: 1` in 79 frames — the same shape as the human's `{true: 1, maxRun: 1}`. The 184 figure was an
   artefact of my harness, not a property of the game. The finding was dropped.
2. **Bunny-hop on held jump — retracted.** Inferred from `js/combat.js:165`; `probe-rm-close.mjs`
   measured `takeoffs: 1` for a 3 s hold. Dropped.
3. **Roster "smaller scale" — reversed.** The `PLANS` table suggested the README was wrong; the live
   measurement showed the README is right and the plan table is not the whole story. Recorded as
   satisfied, with the caveat that the plan table alone misleads.
4. **Camera collision "passes" — re-run properly.** The first attempt (`probe-camera.mjs` 11a) reported
   `framesInsideSolid: 0` but `minCamD` never moved off 99.4, so the test may never have put the camera
   in a colliding position. Re-done in `probe-final.mjs` 12a by teleporting the camera into solid and by
   placing the player so the ray had to cross a building. Only the second run is cited as passing.
5. **Phone HUD overlap — false positive.** My first overlap detector flagged `who`/`lvl` and
   `rg`/`ascend` as overlapping; both are parent/child in `index.html`. Re-run in `probe-shot-phone.mjs`
   16 with leaf-only boxes: `overlaps: []`.
6. **`document.body.classList.contains('phone')` was the wrong selector.** `js/phone.js:203` does
   `document.documentElement.classList.toggle('phone', phone)` — the class is on `<html>`. The first
   phone run therefore reported `phoneClass: false` while the phone layer was in fact active. Re-run
   with the correct selector.

## Things I could not do

- Run the full regression suite, or any single repository test file — explicitly excluded by the ask.
- Measure moving occluders for the camera (`bodies: 0` in the scenes used).
- Verify input remapping live (read only).
- Run the effects-on/off cross-check on a simulation-time-indexed basis (frame-indexed only).
- Profile anything against the 16.67 ms budget.
- Confirm or refute the 640×300 `#clock`/`#toast` 1 px residual from backlog item 53.

---

## The six findings, in full

### 1 — high — Screen shake moves the aim point, so shots land where the shake put them

- **Where:** `C:/Users/chads/Documents/Codex/2026-12-27/le/work/Ruinbringer-physics/js/main.js:389`
  (with `js/main.js:385`, `js/main.js:89`, `js/combat.js:123`, `js/combat.js:233`)
- **What is wrong:** `this.aim` is traced from the *shaken* camera position, and both the beam
  (`js/combat.js:123` `this.dir.copy(this.aim).sub(_o).normalize();`) and the bolt
  (`js/combat.js:233` `_d.copy(this.aim).sub(_o).normalize();`) derive their firing direction from
  `this.aim`, so the visual recoil changes where the shot goes.
- **Code:** `js/main.js:385` `const s = quiet ? 0 : this.shakeA, … cam.position.x += Math.sin(q*1.1)*s*.9;
  cam.position.y += Math.sin(q*1.37+2)*s*.9; … cam.updateMatrixWorld();` then `js/main.js:389`
  `const k = this.world.trace(cam.position, d, 1500, this.camD + 14); this.aim.copy(cam.position)
  .addScaledVector(d, k);`. `js/main.js:89` caps it: `shake(a, cont) { this.shakeA = cont ?
  Math.max(this.shakeA, a) : Math.min(3.6, this.shakeA + a); }`.
- **Measured (`probe-shot-phone.mjs` 14), same fighter position, same yaw, same pitch, same frame
  count, only `G.shakeA` changed:**
  ```
  shakeOff:      aimBefore [-22.4, 60.2, 14]      dir [-0.95422, -0.29375, -0.05632]  speed 270
  shakeAtCap 3.6: aimBefore [-25.3, 61.93, 14]     dir [-0.98821, -0.14540, -0.04798]  speed 270
  shakeOffAgain: aimBefore [-22.4, 60.2, 14]      dir [-0.95422, -0.29375, -0.05632]  speed 270
  ```
  Node arithmetic on those two vectors: `dot 0.9883832297999999`, **`angle deg 8.7418`**,
  `off vs off-again identical: true`, `lateral miss at 40 units: 6.10 units`,
  `lateral miss at 100 units: 15.24 units`. The bolt radius is `9*(.5+.5*sc)` (`js/combat.js:233`), so
  at 40 units the 6.10-unit miss is well inside the "should have hit" range.
- **Second measurement of the same defect:** `probe-final.mjs` 12b, fixed emitter, fixed target 216.7
  units away: `shakeA_1` 0.210°/0.795 units, `shakeA_2` 0.426°/1.612 units, `shakeA_3.6`
  **0.771°/2.918 units**. `probe-rm-close.mjs` 13b at a shorter range: `shakeA_3.6` **2.229°/3.167 units**.
- **The fix is already demonstrated in the shipped code:** in a real `reducedMotion: 'reduce'` context
  (`probe-rm-close.mjs` 13c) the same test gave `aimDisplacementAtFullShake: 0` and
  `cameraDisplacementAtFullShake: 0` — because `js/main.js:385` already has an unshaken branch
  (`const s = quiet ? 0 : this.shakeA`). The unshaken position is available every frame; only the
  shaken one is used for the aim trace.
- **Smallest fix:** at `js/main.js:389`, trace the aim from the unshaken camera position (keep the
  shaken position for `cam.lookAt` and rendering only).
- **Skill criterion:** "test camera collision, moving occluders, worst-case turn rate, readable UI
  margins, input remapping and reduced motion, keeping aim stable while adding visual recoil."
- **Backlog overlap:** "" (not in `docs/qa/Backlog.md`; not in the Engineering Handoff heading list).
- **Severity:** high — a wrong result. The ask reserves high for lost progress, a crash, a wrong
  result, or a frame-time regression; the shot demonstrably goes 8.74° away from where it is aimed.

### 2 — high — The world seed the menu shows is saved but never used; free-play worlds re-randomise on every load

- **Where:** `C:/Users/chads/Documents/Codex/2026-12-27/le/work/Ruinbringer-physics/js/main.js:122`
  (with `js/main.js:109`, `js/main.js:524`, `js/main.js:645`, `js/worlds.js:35`)
- **What is wrong:** `this.seed = sc.seed ?? (Math.random() * 1e9) | 0;` falls through to
  `Math.random()` for every fixed scene, because the object the free branch of `scenario()` returns
  carries no `seed` unless `opt.place === 'random'`. So the seed the menu displays and lets the player
  re-enter has no effect on the world.
- **Code:** `js/main.js:109` — the free branch builds `s = { ...o, id: 'free', name, place, text, goal,
  time: 0, army, targets: 0, rival: opt.riv }`, no `seed`. `js/main.js:122` — `this.seed = sc.seed ??
  (Math.random() * 1e9) | 0;`. The menu advertises it: `js/main.js:524` `$('code').value =
  toCode(opt.seed);` and `js/main.js:645` `$('code').onchange = e => { const n = fromCode(e.target.value);
  if (n >= 0) roll(n); … }`. And `js/worlds.js:35` says in its own comment "a bare seed always rolls
  the same world" — true of `rollWorld(seed)`, but that path is only reached for `id === 'random'` or
  `opt.place === 'random'`.
- **Measured (`probe-seed.mjs` 19a), `opt.seed = 4242` in `ruin.opt`, two independent boots:**
  ```
  run1 {"optSeed":4242,"Gseed":384922161,"sceneId":"free","worldBuildings":534,"worldProps":5912,
        "firstFourBuildings":[[-603.5,-608.5,…],[-603.5,-573.5,…],[-608.5,-512.5,…],[-608.5,-477.5,…]]}
  run2 {"optSeed":4242,"Gseed":307849354,"sceneId":"free","worldBuildings":542,"worldProps":5449,
        "firstFourBuildings":[[-601,-608.5,…],[-606,-573.5,…],[-608.5,-477.5,…],[-573.5,-512.5,…]]}
  identical world geometry: false
  opt.seed honoured: true | G.seed == 4242: false | G.seed == sc.seed: false
  ```
  Run with `opt.seed = 999999`: `Gseed 444870051`, 526 buildings / 5442 props, `differs from 4242 run:
  true`.
- **The save itself is fine, which narrows the defect:** `optSeed: 4242` in both runs — `options.js:24`
  parses and stores it correctly. Only the *use* is missing.
- **The campaign half of the criterion is satisfied, measured (`probe-seed.mjs` 19c):** booting with
  `mission: 'c1m2'` in a fresh campaign fell back to the unlocked mission (correct) and gave
  `Gseed: 11, sceneId: "c1m1", scSeed: 11, mission: true` — deterministic from the mission id, matching
  `stage('c1m1')`'s seed 11.
- **Smallest fix:** add `seed: opt.seed` to the object the free branch of `scenario()` returns at
  `js/main.js:109`, so `sc.seed` is defined and `this.seed` becomes the saved seed.
- **Skill criterion:** "save a versioned checkpoint of persistent state including seed or RNG state,
  inventory, puzzle state, level and claimed rewards."
- **Backlog overlap:** "".
- **Severity:** high — a wrong result. The player can copy the six/seven-character seed code out of
  the menu, share it and type it back in, and the world does not come back.

### 3 — medium — Camera collision is not tested during a transformation; the camera and the aim point go inside buildings

- **Where:** `C:/Users/chads/Documents/Codex/2026-12-27/le/work/Ruinbringer-physics/js/direction.js:34`
  (called from `js/main.js:387`, immediately before the aim trace at `js/main.js:389`)
- **What is wrong:** `morphCam()` places the camera on an orbit of radius `R` with only a terrain floor
  clamp and no solid-geometry test at all, and it runs before `this.aim` is traced from `cam.position`.
- **Code:** `js/direction.js:33-34`
  `const floor = g.world.height(p.pos.x+Math.sin(a)*R, p.pos.z+Math.cos(a)*R)+3.5;`
  `c.set(p.pos.x+Math.sin(a)*R+…, Math.max(floor, …), p.pos.z+Math.cos(a)*R);`
  — `floor` is terrain height only. `R` is up to `h*wide*1.12/cam.aspect` with `wide` up to 2.02
  (`js/direction.js:5`) and `h` up to 74, i.e. a ~140-unit orbit. Static check over the whole
  `morphCam` body (32 lines): `{"mentions":{"solid(":false,".ray(":false,".trace(":false,
  "clearLine":false,"world.height":true}}`. By contrast the normal chase camera does run the collision
  ray at `js/main.js:388` `const k = this.world.trace(cam.position, d, 1500, this.camD + 14);`.
- **Measured (`probe-morphcam.mjs` 21a), city scene, fighter standing against a building, 200 rAF
  frames each:**
  ```
  no transform:      frames 200, framesCameraInsideSolid 0,  framesAimPointInsideSolid 0,  maxOrbitRadius 101.1
  transform running: frames 200, framesCameraInsideSolid 39, framesAimPointInsideSolid 83, maxOrbitRadius 139.5
  ```
  `morphStarted: true`, so the transform really ran. 39/200 = 19.5% of frames with the rendered camera
  inside solid world geometry; 83/200 = 41.5% of frames with `this.aim` inside solid world geometry.
- **Smallest fix:** after `js/direction.js:34` computes `c`, clamp it with the same occlusion query
  `js/main.js:388` already uses (trace from the fighter's chest to `c` and pull `c` in), or run that
  ray once in `cam()` after `morphCam` returns.
- **Skill criterion:** "test camera collision, moving occluders, worst-case turn rate, readable UI
  margins, input remapping and reduced motion, keeping aim stable while adding visual recoil."
- **Backlog overlap:** "".
- **Severity:** medium. The ask reserves high for lost progress, a crash, a wrong result or a frame-time
  regression. The aim point landing inside solid geometry is arguably a wrong result, but it is bounded
  to the 3.3 s morph (`js/ascent.js:5` `seconds = 3.3`) and no progress is at stake, so I have not
  claimed high; a reader who treats a bad aim point as a wrong result should raise it.

### 4 — medium — Reduced motion suppresses the visual shake but not the controller rumble, and there is no in-game shake control

- **Where:** `C:/Users/chads/Documents/Codex/2026-12-27/le/work/Ruinbringer-physics/js/pad.js:122`
  (with `js/ascent.js:10` and `js/main.js:89`)
- **What is wrong:** `Pad.feel()` scales the rumble straight from the raw shake amplitude and never
  consults the reduced-motion flag, so a player who has asked the OS for reduced motion still gets
  full-magnitude haptics for the very shake that was suppressed on screen. There is also no in-game
  control for camera shake, and `quiet` is sampled once at module load, so changing the OS setting
  mid-session does nothing until a reload.
- **Code:** `js/ascent.js:10` `export const quiet = globalThis.matchMedia?.('(prefers-reduced-motion:
  reduce)').matches || new URLSearchParams(globalThis.location?.search).get('motion')==='quiet';`
  (evaluated once). `js/pad.js:121-122`
  `// Follow the camera shake, a few updates a second.`
  `feel(dt, shake, buzz) { if ((this.quakeT -= dt) > 0) return; this.quakeT = .1; const s = clamp(shake *
  .42), w = clamp(shake * .25 + buzz * .35); if (s > .04 || w > .05) this.rumble(s, w, 140); }` — no
  `quiet` term, and its caller passes the raw `this.shakeA`.
- **Measured (`probe-rm-close.mjs` 13c) in a real `reducedMotion: 'reduce'` browser context:**
  ```
  matchMediaReduce true, quietConstant true,
  aimDisplacementAtFullShake 0, cameraDisplacementAtFullShake 0,
  rumbleRequestsIn30Frames 5, lastRumbleMagnitudes [1, 1, 140],
  settingsControls ["sens","inv","pnames","rum","vol","mus","quality","clean","dim"]
  ```
  So the camera and aim are correctly stable under reduced motion, but rumble still fired 5 times in
  30 frames at `strongMagnitude 1, weakMagnitude 1` for the same `shakeA = 3.6` that produced zero
  camera movement.
- **Smallest fix:** return early from `Pad.feel()` when `quiet`, and drop the now-stale `shake` term
  (keep the `buzz` term for continuous events).
- **Skill criterion:** "test camera collision, moving occluders, worst-case turn rate, readable UI
  margins, input remapping and reduced motion."
- **Backlog overlap:** "".
- **Severity:** medium — an accessibility option that is half applied.

### 5 — medium — The options record, which holds the world seed, has no version field and silently accepts a future-version record

- **Where:** `C:/Users/chads/Documents/Codex/2026-12-27/le/work/Ruinbringer-physics/js/options.js:20`
  (contrast `js/campaign.js:96-100` and `js/campaign.js:71-73`)
- **What is wrong:** the campaign save is versioned and refuses a newer record; `ruin.opt`, which holds
  the world seed and every setting, is not versioned and accepts a record claiming any version, with no
  message.
- **Code:** `js/options.js:20-30` builds `const opt = { body:…, quality:…, scene:…, place:…, mode:…,
  mission:…, diff:…, seed:…, vol:…, mus:…, sens:… };` — no `v` key anywhere in the file (39 lines,
  read in full). The campaign path does it properly: `js/campaign.js:71-73` defines `NEWER`,
  `newer()`, `newerNote` and `checked()` throws for `v > 2`.
- **Measured (`probe-optver.mjs`):**
  - 18a, the shipped game's own write: `"hasVersionField": false`, and the written object is
    `{"body","quality","scene","place","mode","mission","diff","seed","vol","mus","sens","replay","army",
    "god","prac","riv","inv","clean","dim"}` — no `v`.
  - 18b, a `ruin.opt` of `{"v":99,"body":"titan","mode":"free","scene":"free","place":"noon",
    "seed":12345,"quality":"low"}`: `{"accepted": false, "seed": 874083677, "sceneId": "free",
    "body": "titan", "errors": []}` — the game booted normally on a record claiming to be from the
    future. The stray `v` was ignored rather than refused, no message was shown, and the supplied seed
    was not used (see finding 2). Contrast the campaign path, measured in `probe-saves2.mjs` 3b:
    `"This save is from a newer version of the game. It is kept untouched. Update the game to continue
    your campaign."`
  - 18c/18d/18e are the good news and belong in the satisfied list: garbage, non-JSON and truncated
    `ruin.opt` all boot cleanly with clamped defaults and `errors: []`.
- **Smallest fix:** add `v: 1` to the object `settings()` returns at `js/options.js:20`, and refuse
  `src.v > 1` by returning the defaults plus a note the way `checked()` does for the campaign save.
- **Skill criterion:** "save a versioned checkpoint of persistent state including seed or RNG state,
  inventory, puzzle state, level and claimed rewards, and test loading twice, bad data, an interrupted
  save and restarting after a loss."
- **Backlog overlap:** "" (item 54 is about fonts; item 40 is about *where* the newer-save message
  renders; neither covers the unversioned options record).
- **Severity:** medium. No progress is lost today — the record is validated field by field and survives
  corruption — but the version guard the campaign save has is missing for the record that carries the
  seed.

### 6 — low — Measured turn-rate and fixed-step-sampling numbers for look input, reported because the skill asks for the test but names no threshold

- **Where:** `C:/Users/chads/Documents/Codex/2026-12-27/le/work/Ruinbringer-physics/js/main.js:271`
  (controller look, inside `input(dt)`) and `js/main.js:671` (mouse look, inside the `mousemove`
  handler)
- **What is wrong:** nothing I can call a defect from measurement, but two measured facts belong on the
  record because the skill requires the test and states no numeric threshold, and because the two look
  inputs are sampled on different paths.
- **Measured (`probe-camera.mjs` 11c):**
  ```
  mouseRadiansPerSingleEvent 0.46        -> mouseDegreesPerSingleEvent 26.36   (opt.sens 1)
  mouseDegreesPerEventAtMaxSens 65.89                                          (opt.sens 2.5)
  padYawRadiansPerSecond 2.9             -> padYawDegreesPerSecond 166.2       (opt.sens 1)
  padYawDegreesPerSecondAtMaxSens 415.4                                       (opt.sens 2.5)
  padPitchRadiansPerSecond 1.9           -> padPitchDegreesPerSecond 108.9
  pitchClamp [-0.85, 1.3], cameraFovLandscape 58
  ```
- **The two paths differ:** stick look is applied per frame inside `input(dt)` and multiplied by `dt`
  (`js/main.js:271` `this.yaw -= cv(p.rx) * 2.9 * sl * dt`), so it is fixed-step sampled and
  frame-rate independent. Mouse look is applied directly in the DOM `mousemove` handler
  (`js/main.js:671` `G.yaw -= clamp(e.movementX, -200, 200) * k;`), i.e. per event, not per fixed step;
  the only limit is the ±200 px per-event clamp, which is 65.9° per event at maximum sensitivity.
  **I did not measure the consequence of that difference** (e.g. the per-frame yaw lurch at the ~20 fps
  this host ran at), so I am reporting the numbers and the code paths, not asserting a defect.
- **Smallest fix, if one is wanted:** accumulate mouse deltas into pending fields on `this` and apply
  them inside `input(dt)` under the same per-frame clamp as the stick, so both look inputs are sampled
  at the fixed step.
- **Skill criterion:** "sample intent independently of draw rate, buffer a single press once and sample
  held axes at a fixed step" and "test camera collision, moving occluders, worst-case turn rate…".
- **Backlog overlap:** "".
- **Severity:** low.
