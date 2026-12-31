# Interface and accessibility review — working notes

Reviewer: Interface and accessibility reviewer (subagent, review-only pass).
Game: `C:/Users/chads/Documents/Codex/2026-12-27/le/work/Ruinbringer-physics`
Branch `qa/hardware-quality-pass`, commit `9de49918` (`git log --oneline -3` printed `9de4991 Item 33: cap surface array textures at 512 (144->36 MiB level 0, 192->48 with mips)`).
Date: 2026-12-30. **Nothing was modified in the repository.** Scratch scripts and screenshots live in
`C:/Users/chads/.zcode/workspace/draft-09740a85-78c9-42bc-97af-d2301ff5295f/qa-run/` (`sizes.mjs`, `a1.mjs`–`a6.mjs`, `b1.mjs`, `c1.mjs`–`c3.mjs`, `d1.mjs`, `e1.mjs`–`e2.mjs`, `f1.mjs`, `g1.mjs`, `h1.mjs`–`h3.mjs`, `i1.mjs`, `shots/`).

Live-game method: the ask allowed `node serve.mjs`. Port 5178 was **already in use** (`EADDRINUSE` printed when I tried to start it), and I verified it serves this checkout before using it:
`curl -s http://localhost:5178/index.html | grep -c "msaanote"` → `1`; `curl -s http://localhost:5178/js/main.js | grep -c "highMsaa"` → `2`.
Driven with `playwright-core` (imported by absolute path `file:///C:/Users/chads/Documents/Codex/2026-12-27/le/work/node_modules/playwright-core/index.mjs`, since the scratch dir has no `node_modules`), Edge channel, `--ignore-gpu-blocklist --enable-unsafe-swiftshader --mute-audio`, against `http://localhost:5178/`. The whole test suite was **not** run.

---

## 0. Governing criteria, one by one

### 0.1 No emoji used as icons, avatars, placeholders or decoration — icons must be drawn

**SATISFIED.** Two searches, both run here:

- `grep -rnP "[\x{1F300}-\x{1FAFF}\x{FE0F}\x{1F000}-\x{1F2FF}]" js/ *.html *.css` → **no output at all** (zero matches in any pictographic range, including the variation selector U+FE0F).
- `grep -rhoP "[^\x00-\x7F]" js/ | sort | uniq -c | sort -rn` → `13 —`, `13 ·`, `4 •`, `2 í`, `2 °`, `1 →`, `1 ò`, `1 é`, `1 ã`, `1 ×`, `1 Ã`, `1 Â`, `1 ²`. No emoji among them.

In `index.html` the only non-ASCII are: `−` U+2212 (a minus sign, inside the drawn controller SVG at `index.html:83`), `×` in "4× MSAA" (`:90`), `©` (`:94`), `·` in the pause copy (`:105`), and `↕` U+2195 (`:145`). All the actual icons are **drawn SVG paths**, verified by reading the markup: the settings glyph (`index.html:63`), the eye (`:125`), the pause bars (`:127`), the plus (`:129`), the whole controller diagram (`:83`), and the rival chevrons as an inline `data:image/svg+xml` URI in CSS (`style.css:163`). The `↕` on `#movePanel` is a **text arrow character used as a button icon** — I considered raising it, but it is a plain arrow, not an emoji, and it carries `aria-label="Move editor panel"` and `title="Move editor panel"` (`index.html:145`), so it is not a finding under this criterion.

The one place a glyph is drawn with CSS rather than SVG is the phone disclosure chevron and the altitude arrow (`phone.css:30-34`, `phone.css:82-85`) — borders rotated into a chevron. That is a drawn icon, not a character.

### 0.2 Claim only what was actually checked

Every accessibility statement below is paired with the command that produced it. Where I could not measure something I have written "unmeasured" in place of a number.

### 0.3 Reply text, page copy, the `html lang` attribute and control labels follow the user's language

**SATISFIED for the page copy, the lang attribute and the control labels; the "user's language" half is not applicable because the game is single-language English throughout.** Evidence:
- `index.html:2` — `<html lang="en">`. Measured live (`a1.mjs`): `lang: "en" | [lang] elements: ["HTML:en"]`.
- `grep -rn "navigator.language\|i18n\|locale\|translat" js/*.js index.html` → no i18n mechanism; the only hits are `localeCompare` (`js/campaign.js:145`) and the English word "translation" in a comment (`js/collapse.js:211`). So there is no second language for the copy to disagree with, and every visible string, `aria-label` and control label I read is English.
- The ask's own reply text is in English, so this reply is in English.

### 0.4 Review-only pass

No file in the repository was written. `git status --short` at the start showed pre-existing modifications (`js/crowd.js`, `js/surfaces.js`, two untracked test files) that were there before I began and were left untouched.

### 0.5 game-systems cross-check: UI margins readable, reduced motion honoured

- **UI margins** — measured, see §2 below. The menu and the panels are fine; the **in-game HUD is the problem**.
- **Reduced motion** — **honoured, and thoroughly.** Measured, see §3.

### 0.6 game-effects rule: reduced-flash path, hazards legible at low settings and with the sound muted

- **Reduced-flash path — exists, but it is opt-in and is not connected to the OS preference.** This is finding 1. Measured, see §3.
- **Hazards legible at low settings and with the sound muted — SATISFIED.** Measured, see §5.

### 0.7 The project's own prior decision on touch targets (backlog item 22, "a 30 px drag target is too small") — verify whether it was fixed

**FIXED, verified by measurement, not restated.** Backlog item 22 said `js/layout-grid.js:32 timer:[W-150,4,54,30]` was below 44 px. The shipped source is now `js/layout-grid.js:34 goal:[0,4,goal,39],timer:[W-150,0,54,44]` with the comment "The timer is 44 tall like every other target". I did not take the comment's word for it. `sizes.mjs` calls the game's own `arrange()` with the same safe rectangle the project's own `tests/browser/layout-grid.mjs:10` uses, at all eight phone viewports the project tests:

```
915x375  pause=44x44 eye=44x44 more=44x44 attack=114x44 special=114x44 cue=106x44 vitals=178x44 goal=238x39 timer=54x44 lift=52x48 dive=52x48 wave=90x44 ... refill=90x44
   under 44 in either axis: goal 237.9x39.0
412x846  ... timer=54x44 ... under 44: goal 220.0x39.0
780x320  ... timer=54x44 ... under 44: goal 202.8x39.0
360x740  ... timer=54x44 ... under 44: goal 188.0x39.0
640x300  ... timer=54x44 ... under 44: goal 166.4x39.0
320x690  ... timer=54x44 ... under 44: goal 148.0x39.0
384x824  ... timer=54x44 ... under 44: goal 212.0x39.0
854x384  ... timer=54x44 ... under 44: goal 222.0x39.0
```

The timer is 54×44 everywhere — item 22 is genuinely closed. The only box under 44 in either axis is `goal`, which is the **mission readout** (a passive text label, 148–238 px wide), not a touch control. And in the running game at 390×844 with touch (`d1.mjs`), every actual control measured ≥44 px:

```
tattack 93x44 ok | tspecial 93x44 ok | toggleDisplay 44x44 ok | phonePause 44x44 ok
morePowers 44x44 ok | liftLabel 52x48 ok
layout-editor widgets: pause/eye/more 44x44, attack 93x44, special 93x44, cue 106x44, vitals 125x44,
  timer 54x44, lift 52x48, dive 52x48 (goal 218x39, a readout)
panel buttons: layoutLayer 69x44, movePanel 44x44, layoutReset 102x44, layoutCancel 102x44, layoutSave 102x44 — all ok
```

So touch target sizes and thumb reach are **not** a finding. Thumb reach is served by construction: the defaults put pause/eye/timer on the top edge, attack/special/lift/dive/more/vitals on the bottom corners (`js/layout-grid.js:27-39`), and the editor lets each be dragged and resized 75–160 %.

---

## 1. THE GRAPHICS PANEL — the specific question the ask poses

The ask asks "whether the graphics panel explains the quality presets and what the game detected about this machine". Measured answer: **it explains almost nothing about the presets, and it names none of what it detected.**

Verbatim text of the Graphics panel on this machine, read out of the live DOM (`i1.mjs`, `b1.mjs`) — identical to `index.html:87-95`:

> Graphics | Quality | Low | Medium | High | High runs without 4× MSAA on this machine — the detected hardware did not qualify for the 4× resolve. | Changing quality reloads the game. Your fighter, mission and controls are saved. | Crisp edges | Reduce flashes | Watch the opening again | Concrete, metal, panel and roofing textures adapted from NVIDIA SimReady assets, CC BY 4.0, …

`b1.mjs` also checked for any per-option explanation hook and found none:
`"hasPerOptionHelp": false, "titles": [], "describedby": []` — there is no `<small>`, no `.hint`, no `title`, no `aria-describedby` anywhere in `#graphics`, and `#quality`'s three `<option>`s carry only the words `Low`, `Medium`, `High` (`index.html:89`). `a1.mjs` confirmed `"preset keys: anis,debris,particles,ao,msaa,shadow,ground,dpr,max,phys,slabs"` — eleven real settings differ between presets (`js/main.js:38-42`) and the player is told none of them, nor which one the game picked for them and why.

What the game actually detected on this machine, read out of the live `detectSync()` / `detectAsync()` (`i1.mjs`):

```json
{"renderer":"ANGLE (Qualcomm, Qualcomm(R) Adreno(TM) X1-45 GPU (0x37314430) Direct3D11 vs_5_0 ps_5_0, D3D11)",
 "vendor":"Google Inc. (Qualcomm)","maxTexture":16384,"maxSamples":8,"cores":8,"deviceMemory":16,
 "ext":{"WEBGL_debug_renderer_info":true,"WEBGL_provoking_vertex":true,"EXT_color_buffer_float":true,
        "EXT_texture_filter_anisotropic":true,"WEBGL_lose_context":true},
 "tier":"medium","weakGpu":true,"highMsaa":0,
 "webgpu":{"api":true,"adapter":false,"device":false,"vendor":"","architecture":""},
 "ml":{"api":false,"device":null}}
```

versus what the player is told: the word "detected" appears exactly once in the whole document, and only inside `#msaanote` — `"WHERE_DETECTED_WORD_APPEARS": ["msaanote: High runs without 4× MSAA on this machine — the detected hardware did not qualify for the "]`. No renderer name, no tier, no core or memory figure, no mention that WebGPU was probed and returned no adapter, and **no statement that Medium was chosen automatically** (`AUTO_CHOSEN_QUALITY: "medium"`, `SELECT_SHOWS: "medium"`). A player cannot tell that the game auto-selected Medium rather than that Medium is simply the default.

This is finding 2 and finding 3 below.

---

## 2. Text contrast over a bright destroyed city

Method (`a3.mjs`, `a6.mjs`, `e1.mjs`, `e2.mjs`): enter play through the game's own code path, render one frame through the game's own `Pipeline`, `gl.readPixels` the drawing buffer (which is exactly the 3D backdrop, since the HUD is DOM on top of it), and compute the WCAG 2.x relative-luminance contrast between each element's computed `color` and the pixels actually behind its box. 24 camera poses in `a6.mjs`, in the brightest preset (`place:'noon'`), with the HUD in its busiest legitimate state (rival, toast, combo, call, transform prompt).

**Structural fact measured first (`a3.mjs`):** most HUD text paints **no background of its own** and relies solely on a text shadow. Verbatim results:

```
["#obj","20px","700","rgb(243, 234, 217)","textShadow=rgba(0, 0, 0, 0.85) 0px 1px 5px","NO own background: text sits directly on the 3D scene","visible"]
["#dmg","16px","500",...,"NO own background: text sits directly on the 3D scene"]
["#clock","46px","400",...,"NO own background: text sits directly on the 3D scene"]
["#rname","16px","700",...,"NO own background..."] ["#who",...] ["#pl",...] ["#rgt",...] ["#combon",...]
["#toast b","43.776px","400",...,"NO own background: text sits directly on the 3D scene","visible"]
["#toast span","19px","600",...,"NO own background: text sits directly on the 3D scene","visible"]
["#lvl p","15px","600",...,"NO own background: text sits directly on the 3D scene","visible"]
["#rsub","15px","600",...,"NO own background: text sits directly on the 3D scene","visible"]
["#keys p","14px","500",...,"own bg on <keys> rgba(20, 14, 12, 0.72) -> contrast 16.01"]
["#tech b","18px","700",...,"own bg on <tattack> rgba(20, 14, 12, 0.72) -> contrast 16.01"]
["#marks i span","14px","600","rgb(255, 217, 122)",...,"own bg on <> rgba(21, 15, 10, 0.75) -> contrast 13.99"]
```

The game already knows the fix — `#keys`, `#padkeys`, `#tech>div` and `#marks i span` all carry a dark chip (`style.css:47`, `style.css:67`, `style.css:161`) — and `tests/browser/tips-contrast.mjs` exists specifically to pin that for `#keys`/`#padkeys`. The HUD's own headline text never got the same treatment.

Measured contrast over the live scene, 24 poses (`a6.mjs`), "mean" = against the average of the pixels in the text's box, "brightest" = against the brightest pixel in that box (which is what actually sits under a stroke of a glyph):

```
#obj         n=24 size=20px | mean-bg min 2.72 med 5.18 <4.5 in 10/24 | brightest min 1.44 med 3.04 <4.5 in 20/24
#dmg         n=24 size=16px | mean-bg min 2.73 med 4.80 <4.5 in 10/24 | brightest min 1.47 med 3.57 <4.5 in 18/24
#clock       n=24 size=46px | mean-bg min 2.57 med 4.95 <4.5 in 10/24 | brightest min 1.36 med 3.71 <4.5 in 16/24
#rname       n=24 size=16px | mean-bg min 2.40 med 5.68 <4.5 in  9/24 | brightest min 1.31 med 3.52 <4.5 in 16/24
#rsub        n=24 size=15px | mean-bg min 2.60 med 5.37 <4.5 in  9/24 | brightest min 1.20 med 2.35 <4.5 in 22/24
#who         n=24 size=20px | mean-bg min 3.18 med 6.07 <4.5 in  6/24 | brightest min 1.13 med 1.30 <4.5 in 22/24
#pl          n=24 size=26px | mean-bg min 1.91 med 6.33 <4.5 in  7/24 | brightest min 1.14 med 1.70 <4.5 in 18/24
#rgt         n=24 size=15px | mean-bg min 2.57 med 10.90 <4.5 in 5/24 | brightest min 1.26 med 2.03 <4.5 in 15/24
#combon      n=24 size=52px | mean-bg min 1.88 med 3.79 <4.5 in 15/24 | brightest min 1.05 med 1.49 <4.5 in 22/24
#toast b     n=24 size=43.776px | mean-bg min 2.83 med 4.28 <4.5 in 14/24 | brightest min 1.03 med 1.35 <4.5 in 24/24
#toast span  n=24 size=19px | mean-bg min 2.53 med 4.09 <4.5 in 16/24 | brightest min 1.09 med 1.36 <4.5 in 23/24
#lvl p       n=24 size=15px | mean-bg min 2.52 med 7.02 <4.5 in  9/24 | brightest min 1.02 med 1.28 <4.5 in 22/24
```

Note the criterion is at its worst exactly where the ask points: `#toast b` — the large centred announcement ("Reactor destroyed", "Free Rampage") — is below 4.5:1 against the brightest pixel behind it in **24 of 24** poses, and below it against the mean of the box in **14 of 24**. `#clock` (the mission timer, up to 46 px) drops to 2.57 against the mean. The screenshot `shots/hud-noon.jpg` shows it plainly: white "Free Rampage" and "5:00" sitting directly on sunlit pale buildings.

For completeness I also measured the **menu** (`e1.mjs`, `e2.mjs`), where the ask's "UI margins must be readable" also applies. The menu is in much better shape because `#menu` paints a gradient scrim (`style.css:74`):
```
#logo 32px   no own bg | vs mean 6.53  vs brightest 2.03
#tname 59.904px | vs mean 2.62 (Lyra, campaign c1m1) | vs brightest 1.59
#forms li 14px | worst across all nine fighters: brightest 3.06–4.43
#traits li span 14px | worst across nine: brightest 9.63 (well protected by the scrim)
#brief/#scenes*/#mcamp/#mfree/#diff/#helpb  own bg -> 12.85 to 15.65
#go 24px, own bg rgb(229, 49, 29), white text -> contrast 4.39
```
So the menu's weak spot is `#tname` (the fighter's name, up to 60 px Anton) and `#forms li` (the transformation names, 14 px) against the bright building-letter title art, which measured as low as 1.59 and 3.06 respectively — but the scrim means these are much milder than the HUD. I am **not** raising the menu as a separate finding; the HUD is the one the ask names and the one that measures worst. `#go`'s 4.39:1 is raised as finding 6 instead, because it is a simple, exact, fixable number on the single most important button.

`shots/` also holds `hud-noon.jpg`, `hud-wrecked.jpg`, `menu-lyra.jpg`, `menu-titan.jpg`, `help-graphics.jpg`, `layout-editor-portrait.jpg`, `hazard-low.jpg`.

One thing I attempted and **could not** do, stated plainly rather than filled in: I tried to level the city programmatically so the background would be a genuinely *destroyed* bright city. `a4.mjs` returned `buildings 532 levelled 0` and `a5.mjs`, driving the real input path (`g.keys.KeyW`, `g.mouse[0]`, `g.yaw += …` over 6 passes of 40 frames), returned `{"levelled":0,"total":563,"dead":0,"score":0}` — my scripted beam did not destroy anything, so the destroyed-city variant of the background is **unmeasured**. The measurements above were taken over the intact bright `place:'noon'` city, which is a paler and therefore *harder* backdrop than rubble would be, so the direction of the finding is not in doubt, but I have not measured the rubble case.

---

## 3. Reduced motion and reduced flash

### Reduced motion — SATISFIED, verified by measurement

Two real browser contexts, `reducedMotion: 'reduce'` versus `'no-preference'` (`c1.mjs`, `c3.mjs`):

```
=== prefers-reduced-motion: no-preference ===
 mq false | B:anim=arrive/0.7s trans=0s | shakeDelta 4.2852 | uRush 0.933 (dim off)
 logoLetterAnim arrive/0.7s | tnameLetterAnim arrive/0.7s
 toastTransition 0.35s | comboTransition 0.3s | keysTransition 0.6s | rushTransition 0.2s
 loadBarTransition 0.2s | viewTransition 0.35s

=== prefers-reduced-motion: REDUCE ===
 mq true | B:anim=none/0s trans=0s | shakeDelta 0.0062 | uRush 0
 logoLetterAnim none/0s | tnameLetterAnim none/0s
 toastTransition 0s | comboTransition 0s | keysTransition 0s | rushTransition 0s
 loadBarTransition 0s | viewTransition 0s
```

Camera shake falls from a 4.29-unit displacement to 0.006 — i.e. off. `shakeDelta` was measured by holding `g.shakeA=3.6` for one `g.cam(1/60)` call and then `g.shakeA=0` for the next, and taking the distance between the two resulting camera positions, so it isolates shake from ordinary camera motion.

Source read to confirm the coverage is not accidental — every use of `quiet` in the codebase:
```
js/ascent.js:10     export const quiet=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches || ...motion==='quiet'
js/combat.js:52     if(!quiet)G.shake(t < .56 ? .12 + t * .42 : .1...)          <- transformation shake off
js/direction.js:10,47,55  if(quiet)return                                       <- reveal camera off
js/main.js:329      u.uRush.value = quiet || ... ? 0 : this.rush                <- speed-rush post effect off
js/main.js:380      portrait(this,P,cam,quiet)                                  <- menu portrait stills
js/main.js:382      reach=cast&&!quiet?...:0                                   <- technique camera swing off
js/main.js:385      const s = quiet ? 0 : this.shakeA                          <- camera shake off
js/main.js:387      if (P.morph && !quiet && this.state === 'play') morphCam(...) <- reveal camera off
js/preview.js:58    phase = quiet ? 0 : g.time
js/skill-fx.js:20   const limit=quiet?.48:1
js/pressure.js:445  if(quiet||...)  fx.root.visible=false                      <- transformation pressure fx off
style.css:54        @media(prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;animation:none!important}}
```
So reduced motion is honoured in CSS **and** in the game's JavaScript. I record this as a satisfied criterion.

One caveat, stated so it is not mistaken for a clean bill: the transformation reveal's own **camera travel** was measured at `camTotalTravel 222.98` vs `222.89` (`c3.mjs`) — but that 222-unit step is my test teleporting the fighter via `P.gain(200000)` from the spawn point, not the reveal animation, so **the reveal's camera motion under reduced motion was not isolated and is unmeasured**; the source guard at `js/main.js:387` is what I am relying on there, and I say so.

### Reduced flash — this is finding 1

The game has a genuine reduced-flash path, `opt.dim` ("Reduce flashes"), and it is effective when switched on. Measured (`c2.mjs`), driving the post uniforms directly with `g.flash=1; g.white=1; g.imp={x:0,y:0,k:1,s:1}; g.rush=1; g.bolt=1; g.player.hitT=1; g.player.hp=15%`:

```
--- reduced-motion NO, dim OFF ---        {"flash":0.6,"white":0.22,"imp":1,   "hurt":1,   "bolt":0.89,"env":2.424,"guard":0.44,"rush":0.933}
--- reduced-motion REDUCE, dim OFF ---    {"flash":0.6,"white":0.22,"imp":1,   "hurt":1,   "bolt":0.89,"env":2.424,"guard":0.44,"rush":0}
--- reduced-motion NO, dim ON ---         {"flash":0.07,"white":0.035,"imp":0.48,"hurt":0.48,"bolt":0.04,"env":1.064,"guard":1,  "rush":0.933}
--- reduced-motion REDUCE, dim ON ---     {"flash":0.07,"white":0.035,"imp":0.48,"hurt":0.48,"bolt":0.04,"env":1.064,"guard":1,  "rush":0}
```

Two facts, both measured:

1. **With `dim` OFF, `prefers-reduced-motion: reduce` changes nothing about the flashes.** `uFlash` 0.6, `uWhite` 0.22, `uImp` 1, `uHurt` 1, `uBolt` 0.89, `environmentIntensity` 2.424 are **identical** in the no-preference and the reduce runs; the only difference is `rush: 0.933 → 0`, which is the *motion* effect. The `Reduce flashes` checkbox stays unchecked (`"optDim":false, "checkbox":false` in both).
2. **`opt.dim` defaults to `false`** and nothing connects it to the OS setting. `js/options.js:28-29`: `for(const key of ['army','god','prac','riv','inv','clean','dim']) { opt[key]=typeof src[key]==='boolean' ? src[key] : key==='army'; }` — so `dim` is `true` only when the key is literally `'army'`, i.e. **always `false`** for a new player. `grep -rn "prefers-reduced-motion\|reducedMotion\|calm()" js/ *.css *.html` returns only three hits in the whole project — `js/ascent.js:10`, `js/main.js:471`, `style.css:54` — and none of them touches `opt.dim`.

And on-screen, not just in the uniforms (`g1.mjs`), measuring the mean luminance of the rendered frame via `readPixels` around a forced `g.flash=1; g.white=1; g.imp={…,k:1,s:1}`:
```
dim OFF, no reduced motion   {"base":0.0605,"peak":0.4273,"rise":0.3668,"pctRise":606.3,"uFlashPeak":0.6}
dim OFF, REDUCED MOTION      {"base":0.0416,"peak":0.445, "rise":0.4034,"pctRise":970,  "uFlashPeak":0.6}
dim ON,  no reduced motion   {"base":0.036, "peak":0.2548,"rise":0.2187,"pctRise":607.4,"uFlashPeak":0.07}
```
The screen brightens by a factor of roughly 7–11 in both `dim OFF` runs — including the run where the player has told their operating system they want reduced motion. (The `dim ON` percentage is similar in relative terms because the base frame is darker in that run; the absolute rise is 0.22 vs 0.37–0.40, and the source caps are what actually differ: `uFlash` is clamped to `0.07` instead of `0.6` and `uWhite` to `0.035` instead of `0.22`, `js/main.js:326-327`.)

This is the finding: **a player who has set `prefers-reduced-motion: reduce` still receives the full flash path**, and has to find and tick "Reduce flashes" themselves, in a panel that does not mention that the OS asked for it.

---

## 4. Keyboard and controller focus order

### Keyboard — works, one defect

`b1.mjs` tabbed through the Help sheet from the Graphics panel. Order observed:
```
after opening Help with Enter, focus = BUTTON#[panel=graphics]
BUTTON[panel=sound] «Sound»
BUTTON[panel=bindings] «Controller»
BUTTON[panel=keyboard] «Keyboard»
SELECT#quality «LowMediumHigh»
INPUT#clean
INPUT#dim
BUTTON#replay «Watch the opening again»
A × 10 (the credit links)
BUTTON#helpx «Done»
BODY[s=help] «Become the giant. Brea»        <-- focus leaves the sheet
BUTTON[panel=graphics] «Graphics»            <-- and re-enters at the top
```
Focus order itself is correct and matches the DOM. Escaping the sheet onto `BODY` is benign — there is nothing else focusable (`"focusablesInHelp":18, "focusablesInDocument":18`, `"menuHidden":true`).

The real defect is in the **Controller (gamepad) navigation**, `h2.mjs` + `h3.mjs`, driving the game's own `pad.nav()`:

```
controller-reachable controls in Help (Graphics panel):
 ["panel:graphics","panel:sound","panel:bindings","panel:keyboard","quality","clean","dim","replay","helpx"]
  first press down   -> quality «LowMediumHigh»
  down 1             -> dim «on»                <-- #clean was skipped
  down 2             -> replay «Watch the opening ag»
  down 3             -> helpx «Done»
```
and, isolated (`h3.mjs`):
```
"padDownFromQuality": "dim"      (D-pad down from Quality lands on "Reduce flashes")
"padUpFromDim":      "quality"  (D-pad up from "Reduce flashes" lands on Quality)
```
`#clean` ("Crisp edges") is in the reachable list and **is reachable going sideways** (`padDownFromClean` → `replay`, i.e. entering from `#clean` works), but the plain down-the-panel walk `quality → clean → dim → replay → Done` that a controller player performs **never visits "Crisp edges"** — it is skipped in both the down and the up direction, because `nav()` picks targets geometrically (`js/pad.js:150-158`) and the two checkboxes sit side by side in one flex row (`index.html:92`, `.set{display:flex;flex-wrap:wrap;gap:12px 24px}`, `style.css:32`). A controller-only player therefore cannot toggle "Crisp edges" by pressing down through the Graphics panel. This is finding 5.

The pad reach per panel was also measured and is otherwise complete:
```
graphics: [panel:graphics,panel:sound,panel:bindings,panel:keyboard,quality,clean,dim,replay,helpx]
sound:    [...,vol,mus,helpx]
bindings: [...,a:fire,a:deep,...,a:special,padreset,pnames,rum,helpx]
keyboard: [...,sens,inv,helpx]
```
So controller focus order is sound on three of the four panels and broken on the one the ask asks about. Keyboard focus order is sound throughout. `tests/browser/focus-order.mjs` covers only the **phone menu disclosure** tab order, so neither of these is currently gated — but note backlog item 53 already records "Nothing guards the three phone and pad fixes", so I flag the missing assertion only as overlap, not as a new finding.

Also measured (`h1.mjs`): the Help sheet has `"role":null, "ariaModal":null` — it is a `<section id="help" class="sheet" hidden>` (`index.html:67`) with no `role="dialog"` / `aria-modal="true"`, unlike `#layoutEditor` which does declare `role="dialog" aria-modal="true" aria-label="Edit touch controls"` (`index.html:139`). Since the sheet is visually modal (it covers the screen and Esc closes it) but is not exposed as a dialog, a screen reader gets no dialog boundary and no announcement. I have **not** raised this as one of my six findings because I did not test with a screen reader and cannot claim the real-world consequence — recorded here as an observation, unmeasured in effect.

---

## 5. Hazards legible at low settings and with the sound muted — SATISFIED

`f1.mjs`: loaded the real game twice, `quality:'low'` and `quality:'high'`, at `place:'harbor'` (night storm, the hardest visibility case), `army:true, riv:true, diff:2`, with `vol:0, mus:0`, then forced `g.audio.vol=0; g.audio.mvol=0` to be certain the sound was off.

```
--- quality low , volume 0 (muted) ---
{"quality":"low","qParticles":420,"qDebris":450,"qShadow":1024,"audioVol":0,"audioMuted":true,
 "aimRingVisible":true,"rivalBarShown":true,"rivalName":"Nhalos, abyssal leviathan","markers":1,"armyMeshes":4}
--- quality high , volume 0 (muted) ---
{"quality":"high","qParticles":1300,"qDebris":1700,"qShadow":3072,"audioVol":0,"audioMuted":true,
 "aimRingVisible":true,"rivalBarShown":true,"rivalName":"Lyra, lunar duelist","markers":1,"armyMeshes":4}
```
Visual hazard cues are drawn, not merely sounded, and they survive the Low preset and a muted mix: the aim ring is visible (`aimRingVisible:true`), the rival's name and health bar are shown (`rivalBarShown:true`), the off-screen target marker is present (`markers:1`, the drawn chevron at `style.css:163-166`), and the army's four instanced meshes exist. `shots/hazard-low.jpg` shows it: at Low quality in a night storm with the volume at zero, the rival bar, the red chevron distance marker ("380 m"), the aim ring and the technique panel are all legible. I also checked by reading that no hazard is conveyed by sound alone — the 51 `audio.*` call sites all accompany a visual effect (`js/combat.js:375` beam clash also calls `this.toast('Beam clash', …)`; `js/main.js:142-158` impact/collapse callbacks always call `this.shake(...)` and `this.fx.*` alongside `this.audio.*`). So this criterion is satisfied.

---

## 6. The phone control editor (js/layout.js, js/layout-grid.js, js/phone.js)

Read in full and driven live (`d1.mjs`, `shots/layout-editor-portrait.jpg`). It is in good order and I found no defect worth one of my six findings:

- `index.html:139` declares `role="dialog" aria-modal="true" aria-label="Edit touch controls"` — correct modal semantics, unlike `#help`.
- Focus on opening goes to `#layoutSize` (`d1.mjs`: `focus on open layoutSize`; source `js/layout.js:165`).
- Escape closes and is `stopPropagation()`d in the capture phase so it does not reach the game's own pause handler (`js/layout.js:182-186`).
- Every widget is a real `<button type="button">` with a spoken name from the `names` array (`js/layout.js:112-116`), arrow-key nudge is implemented with a 3 px / 10 px (Shift) step (`:145-154`), and the size slider has an `<output for="layoutSize">` (`index.html:147`).
- Save/Cancel/Reset are all ≥44 px and labelled in words, not icons (`d1.mjs`).
- `aria-pressed` tracks the selected widget (`js/layout.js:43`) and the tray toggle.
- Stored layouts are validated on read: `readLayout()` rejects `version!==1` and non-finite fields, clamps `u`/`v` to [0,1] and size to the 75–160 range in 5 % steps (`js/layout-grid.js:9-20`).
- When there is genuinely no room, it says so instead of failing silently: `'Enlarge the game window to edit controls.'` (`js/layout.js:52`).

Two observations I am recording but not raising, because both are minor and I could not show a real-world consequence:
- The mission/goal widget is 39 px tall in the editor (`goal 218x39` in `d1.mjs`, and `js/layout-grid.js:34 goal:[0,4,goal,39]`), the one box under 44 px. It is a **readout**, not a control the player presses — the backlog's own item 22 was about the *drag target*, and every drag target measured 44 px or more — so this does not contradict the project's prior decision.
- `js/layout.js:57-58` sets the lift/dive widget captions from `g.player.plan.fly`, and `js/layout.js:5-6` names that control `'Jump / rise'` — so the spoken name in the editor does not change with the fighter (a flying fighter still hears "Jump / rise"), while the visible caption does change to "Rise"/"Dive". Inconsistent but small.

Also checked and found correct: the `↕` move-panel button (`index.html:145`, `layout.css:56` gives it `width:44px`, measured `44x44`, `aria-label` and `title` both "Move editor panel").

---

## 7. Does the interface explain itself?

Reading every settings surface and the in-game prompts:

Explained well (recorded so coverage is visible):
- The Keyboard panel documents every key in prose and the whole combo system (`index.html:75-82`).
- The Controller panel has a drawn diagram that lights up live, a per-action rebind list, `#padhint` explaining menu navigation and rebinding, and `#padst` with `role="status"` (`index.html:83`, `js/main.js:466-468`).
- The pause sheet explains the phone gesture zones and updates `#flightHint` per fighter type (`index.html:105-107`, `js/phone.js:130-132` in `screenChanged`).
- Upgrades explain themselves: each row shows the name, what it does, `+N% now, +N% next`, a level meter with `aria-label="Level l of MAX"`, and the buy button's own `aria-label` spells out the cost (`js/main.js:537`). `Start the campaign over` turns into `Press again to erase all progress` (`:538`) — a real destructive-action guard. `#saveinfo` carries `role="status"`.
- `#layoutStatus` explains save failure honestly: `'Storage unavailable. Layout applies until you reload.'` (`js/layout.js:102`).

Not explained — findings 2 and 3:
- The Graphics panel says nothing about what Low/Medium/High do (§1).
- The Graphics panel names nothing it detected (§1).
- `Crisp edges` and `Reduce flashes` are bare labels with no description, no `title`, no `aria-describedby` (`index.html:92`; `b1.mjs` `"titles": [], "describedby": []`). "Crisp edges" in particular does not say it is a **chromatic-aberration / fringe** control — the code is `u.uFringe.value=opt.clean ? 0 : 1` (`js/main.js:324`), i.e. the box being *ticked* **removes** a fringe, and neither the label nor anything in the panel says so. "Reduce flashes" does not say what it reduces or that the system setting was not honoured (finding 1).

---

## 8. Findings I am submitting (six)

1. `js/options.js:28` — the reduced-flash path is opt-in and ignores `prefers-reduced-motion`. (criterion: game-effects reduced-flash path)
2. `index.html:89` — the quality presets are not explained at all. (criterion: none / "whether settings explain themselves")
3. `index.html:90` / `js/main.js:495` — the panel names none of what the game detected, and never says Medium was chosen for you. (criterion: none / ask's explicit question)
4. `index.html:112` + `style.css:35` — HUD text has no backdrop and falls to ~1.0–1.5:1 over a bright city, while the game already ships the chip that fixes it elsewhere. (criterion: game-systems — UI margins must be readable; ask's "text contrast over a bright destroyed city")
5. `js/pad.js:150` / `index.html:92` — a controller player cannot reach "Crisp edges" by navigating down the Graphics panel. (criterion: none — focus order)
6. `style.css:10` — white on `#e5311d` is 4.39:1 on the game's primary action buttons, below 4.5:1 for normal-size text. (criterion: none)

Severity reasoning: none of these is "high" under the ask's definition (lost progress, crash, wrong result, frame-time regression). Finding 1 is the most consequential in human terms — a photosensitivity-relevant setting that is off by default and ignores the OS preference — so it is `medium`; the rest are `low` or `medium`.

## 9. Backlog overlap check

Read the full backlog (`docs/qa/Backlog.md`, 717 lines) and the full heading list of the earlier audit (`outputs/Ruinbringer-Review/Engineering Handoff.md`, 81 tickets) first, as instructed. Relevant prior items and why my findings are not restatements of them:

- **22** (30 px drag target) — **verified fixed**, recorded in `stillOpen`? No: it is fixed, so it is not in `stillOpen`; it is in `criteriaSatisfied`.
- **21** (Difficulty label collapsed to nothing) — verified fixed: `phone.css:90-93` now stacks the caption above the select with a comment explaining the earlier `font-size:0`, and `d1.mjs` confirms the label renders. Not restated.
- **53** ("Nothing guards the three phone and pad fixes") — still true, in `stillOpen`. My finding 5 is **not** that item: item 53 is about missing *assertions*, my finding is a measured *defect* in controller navigation.
- **54** (fonts approximated locally) — still true, in `stillOpen`. I confirmed the online path really loads the real fonts (`a1.mjs`: five real `fonts.gstatic.com` woff2 requests, `document.fonts.check('400 40px Anton')` → `true`), so item 54 remains about the offline fallback only. Not restated.
- **61** ("Let players soften lightning independently of the camera") — old-audit ticket, unverified in the appendix. My finding 1 is about the **flash path and the OS preference**, which that ticket does not cover; I note the adjacency rather than claiming it.
- **60** ("Put quality and primary actions within reach") and **59** ("Show roster stats on an honest scale") — old-audit tickets about layout/reach, not about whether the presets are described. My findings 2 and 3 are new.
- The disproved items **14, 27, 30, 49** were not raised.
