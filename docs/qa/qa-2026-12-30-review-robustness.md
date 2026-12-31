# Robustness and data integrity review — working notes

Reviewer: "Robustness and data integrity reviewer" (subagent, Ruinbringer-physics hardware/quality pass, 2026-12-30)
Game under review: `C:/Users/chads/Documents/Codex/2026-12-27/le/work/Ruinbringer-physics`, branch `qa/hardware-quality-pass`, commit `9de49918`.
Everything below was read or run in this session unless it says otherwise. Nothing in the repository was edited.

## 0. Read this first — what this review did NOT do

- **I did not complete the review.** The session was cut off before I could run the three checks the ask names
  (`tests/browser/context-restore.mjs` as the WebGL context-loss gate, `tests/browser/surfaces.mjs` as the failed-texture-fetch
  gate, and the full-suite question of what happens when WebGPU is absent / `requestAdapter()` returns null or rejects).
  Each of those is reported as **not run**. I also did not finish reading `js/saves.js`, `js/campaign.js`, `js/worlds.js`,
  `js/duel.js` (`duelPreset`), `js/caps.js` beyond its header, `js/surfaces.js` in full, the earlier audit's heading list in
  `Engineering Handoff.md`, or the rest of `docs/qa/Backlog.md` (it was shown truncated at line 500 of 717). The title and
  first ~1000 lines of `js/main.js` were read in an earlier, truncated part of this session (the harness summarises long
  conversations); everything I cite below was re-read in full view in the last few minutes unless marked "(earlier, truncated part)".
- **The scratch directory is shared.** `C:/Users/chads/.zcode/workspace/draft-09740a85-78c9-42bc-97af-d2301ff5295f/qa-run` contains
  ~250 files written by several sibling agents at the same time (their mtimes run up to the minute I stopped, 19:48 MST).
  Some "measurements" in the truncated part of my own history were produced by those shared files. I did not read them and
  I do not rely on them. **Only one behavioural result in this document is mine and in full view: the `probe-A.out` run
  described in §3.** Everything else is code reading, clearly marked as such.
- `npm` cannot be spawned here, as the ask said. I used `node` directly (Node v26.15.0).

## 1. What I read (in full view, this session)

| File | Lines read | Why |
|---|---|---|
| `js/main.js` | 37, 60, 76–86, 110–138 (`load()`), 140–149 (`bindWorld`), 156, 160–176, 183–195 (`onDown`), 196–231 (`lockResult`, `settle`, `finish`), 240–243, 257–263, 266–279, 281–336, 342–352 (`onLost`, `onRestored`), 371–383 (`shadowMove`, camera), 423–438 (`loop`, `stepRes`), 474–480 (`show`), 519–521, 525–527, 545–566 (`endUI`, `preview`, `roll`, `start`, `lock`, `pause`, `resume`, `onTitle`, `titleUI`, `opening`, `toMenu`), 567–584 (boot, `wireMenus`), 600–612, 631–674 | failure paths, context loss, long-session reload, DOM input |
| `index.html` | 1–42, 58–72, 92–119, 156–172 | importmap (line 39), fonts fetch (lines 19–25), `loadFailed` and `unhandledrejection` (156–172) |
| `js/lighting.js` | 1–32 | `StreetLight` (the "sky light map"), `dispose()` |
| `js/render.js` | 28–36 | the combine pass is the only consumer of `tSkyMap` / `uSkyMap` |
| `js/destruct.js` | 113, 121–125, 746, 764 | `W.streets.dispose()` |
| `js/physics.js` | 1–34, 68–93, 115–122, 154–196, 249–293 | Jolt load failure, `pin`/`unpin`, `dispose` |
| `js/sky.js` | 1–6, 20–30, 52–54, 60–66, 80–99, 120–122 | `Sky.load` error path |
| `js/surfaces.js` | 60–96, 254–256, 274–306, 356–364 | texture load failure, `setNature`, `isLost` |
| `js/cast.js` | 36–42 | model load failure |
| `js/army.js` | 64–84 | unit update (`T.dead` guard), `dispose` |
| `js/caps.js` | 1–15 | header only |
| `js/campaign.js` | 7, 33–44, 162 | exports only (grep) |
| `docs/qa/Backlog.md` | lines 1–500 of 717 | the backlog I must not restate |
| `tests/README.md` | (earlier, truncated part) | gate list |
| `README.md` | (earlier, truncated part) | module list |

Commands used were plain `sed -n …p FILE | cut -c1-N` and `grep -n`. Note for anyone re-running them: several lines of
`js/main.js` are 800–1800 characters long, and `cut -c1-300` silently drops the rest. Where a quote below is cut off, the
rest of the line was not in front of me.

## 2. Governing criteria from the ask — status

| Criterion (from the ask) | Status | Evidence |
|---|---|---|
| `node_modules` must not be in the repo root | **Satisfied, checked** | `ls: cannot access 'node_modules': No such file or directory` (run from the repo root, earlier in this session, output in history). The importmap at `index.html:39` points `three` → `./vendor/three/build/three.module.js` and `three/addons/` → `./vendor/three/examples/jsm/`. |
| "the game makes no network request that would break that" (i.e. none that needs the network to boot) | **Not fully checked.** One real exception is in the source. | See §2a. I did not re-run a request-recording load in the part of this session that is in full view; the request lists in the truncated history are not trusted. |
| `requestAdapter()` returns null (default on this machine) | **Not run** in the part of the session in full view. | The only direct evidence I have is one console line from the `probe-A.out` run: `"warning: No available adapters."` with `page errors: 0` over 14 s of play (§3). That shows the null path did not throw during that run. I did not force it, did not read the code that logs it, and did not find its line. |
| `requestAdapter()` rejects instead of resolving null | **Not run, and the code path is unread.** | `js/caps.js` was read only to line 15 (header). `detectAsync` itself and the catch at `js/main.js:568` were not read in full view. |
| `navigator.ml` undefined | **Not run, and the code path is unread.** | same |
| could `detectAsync`'s catch at `js/main.js:568` hide a real fault | **Unmeasured.** | `js/main.js:568` is `await detectAsync().catch(() => {});` (read). What `detectAsync` contains is unread, so I cannot say what it could swallow. |
| WebGL context loss via `tests/browser/context-restore.mjs` | **Not run.** | The ask names it as the gate; I did not execute it and did not read it. |
| failed texture fetch leaves a stable varied result (`tests/browser/surfaces.mjs`) | **Not run.** | I read the load-failure code in `js/surfaces.js` and `js/sky.js` (§5) but did not run the gate. |
| save / campaign data integrity, corrupt or hostile stored values | **Not reviewed.** | `js/saves.js` and `js/campaign.js` bodies were not read in full view. |
| replay code and world seed parsing | **Not reviewed.** | `js/worlds.js` (`toCode`, `fromCode`, `newSeed`) and `duelPreset` in `js/duel.js` were not read in full view. |
| untrusted input reaching the DOM | **Partly, by reading only.** | The only assignment I saw in full view that puts fetched text into the page is `s.textContent=css` at `index.html:21` — `textContent`, so no markup interpretation. The `innerHTML` call sites in `js/main.js` (lines 520, 524, 528, 529, 534, 577 seen in grep output) were not traced to their inputs. No attack was run. |
| error paths when a model or texture fails to load | **Read, not run.** | §5 |
| long session stability | **Not run.** | §6 says what I saw by reading. |
| any network request the game makes | **Partly, by reading.** | §2a |

### 2a. Network requests visible in the source

What I saw in `index.html` (read in full view):

- `index.html:19–24`: an inline block fetches `https://fonts.googleapis.com/css2?family=Anton&family=Barlow:wght@400;500;600;700&display=swap`
  with an `AbortController` that aborts after 3000 ms (`index.html:20`–`21`). The returned text is put in a `<style>` through
  `textContent` (`index.html:21`). A rejection is swallowed by `.catch(()=>{clearTimeout(timer);})` (`index.html:22`). So a
  machine with no network makes one request to a host that is not the local server, waits up to 3 s for it, and carries on.
  Whether that 3 s delays first paint is not measured (the comment at `index.html:28` claims it does not wait; I did not
  verify).
- `index.html:23` has a preconnect to the same host (seen as a grep hit in history; the line text itself was not re-read).
- `js/physics.js:5`: `const URL_ = '../vendor/jolt/dist/jolt-physics.wasm-compat.js';` and `js/physics.js:23` `const m = await import(URL_)` —
  local. (`js/physics.js:4` and `js/physics.js:23` are the lines in my read; the file as printed shows `URL_` on the line
  `const URL_ = ...` which is line 5 of the file, and the import on line 23.)

Nothing else that is an absolute `http(s)` URL was read. That is not the same as "there is none": I did not grep the whole
`js/` tree for `fetch(`, `XMLHttpRequest`, `WebSocket`, `navigator.sendBeacon` or absolute URLs in the part of the session in
full view.

## 3. The one behavioural run in full view: `probe-A.out`

A sibling of mine in this session (or an earlier part of it — the script `probe-robust.mjs` was on disk at 19:37 and was
syntax-checked) ran one part of a six-part probe. I read its whole output file. Exact command, as issued earlier in this
session and echoed in the history:

```
cd "C:/Users/chads/.zcode/workspace/draft-09740a85-78c9-42bc-97af-d2301ff5295f/qa-run" && node --check probe-robust.mjs && echo SYNTAX_OK && (curl -s -o /dev/null -w "serve.mjs on 5178 answers %{http_code}\n" http://127.0.0.1:5178/); node probe-robust.mjs A > probe-A.out 2>&1 &
```

(`node --check` printed `SYNTAX_OK`; the curl printed `serve.mjs on 5178 answers 200`.) The probe launches Edge through
playwright-core, serves the game from the repository's own `node serve.mjs` on `127.0.0.1:5178`, and is read-only with
respect to the game's source. Its output, lines 1–14 of `probe-A.out` (mtime 19:43, 8476 bytes; I read all 14 lines,
`cut -c1-7000` then `grep`):

- A1 (play, low quality, player idle at the spawn point, Jolt loaded): 110 frames in 5 s, `frameCallsThatThrew: 0`,
  `shadowPassWanted: 0`, `page errors: 0 []`.
- **A1 after `G.player.hurt(1e6, null, false, false)` and 6 s:**
  `{"byState":{},"stateNow":"play","endScreenHidden":true,"endHeading":"","rank":"","statsText":""} | page errors: 30`
  (line 4 of `probe-A.out`; the identical line appears for A3 on line 13). Before the kill: `page errors: 0`.
- A1 console, line 5: `["error: Failed to load resource: net::ERR_INTERNET_DISCONNECTED","warning: No available adapters.","warning: THREE.WebGLProgram: Program Info Log: (210,66-102): warning X4122 …","warning: THREE.WebGLProgram: Program Info Log: (891,1): warning X4000: use of potentially uninitialized variable (f_stoneCol)"]`

What the output does **not** contain, and what I therefore cannot say:

- The **text of the 30 page errors is not in the file.** My own one-line read of `js/combat.js` showed the method is
  `hurt(d, dir, heavy, autoLaunch)` (`js/combat.js:115`), so the call was made with a real method; I did not read the
  probe's call site in full view, and I did not see the error messages.
- I did **not** establish why the player did not reach the end screen. There are at least two explanations and the output
  does not separate them: (a) the probe's own way of killing the player (a synthetic call, possibly under `god` or
  `prac` options it stored in `localStorage`, possibly while the player is in a morph) is not how a player dies, and the
  30 errors are caused by that call; (b) a real fault on the death path. The probe's init script was not read in full
  view. **So: observed but unexplained.** If (b) is the truth this is a crash ("high" by the ask's own definition) and
  probably the most important finding of this review; I could not prove it, so it is returned as a finding with the
  measurement I have, severity "medium" on what was actually observed (no end screen, game frozen in `play`), and with
  the cause stated as unknown.
- A1/A3 also report `stateNow: "play"` six seconds after a lethal hit with the end sheet still hidden. By the code, a dead
  player is supposed to lock the result (`js/main.js:305` `if (P.dead) this.lockResult(false,2.6);`) and reach
  `finish()` → `state = 'end'` (`js/main.js:227–229`) about 2.6 s later. So whatever the probe did, the shipped path did
  not complete in that run. A sibling agent's scripts in the shared folder (`stalemate5.mjs`, `softlock.mjs`,
  `shot-camp-L1-softlock-no-sheet.png`, timestamps 19:44–19:47) are about a soft lock on the end path and are not mine;
  whether that is the same thing I saw is **unverified**.

The other parts of that probe (B context loss, C long session, D network, E Jolt, F shadows) were **not run**; `probe-B…`
outputs do not exist in the folder (the folder listing at 19:48 shows only `probe-A.out`).

## 4. Findings I can support by reading the code (not measured)

### 4.1 If `G.load()` rejects, `start()` and `preview()` never release `busy` — the game is dead until reload

Code read in full view:

- `js/main.js:553`:
  `let busy = false, again = false; async function preview() { if (busy) { again = true; return; } busy = true; do { again = false; G.state = 'menu'; await G.load(sceneId(), true); } while (again); busy = false; }`
- `js/main.js:556`: `async function start() { if (busy) return; busy = true; G.audio.start(); lock(); await G.load(sceneId(), false); busy = false; …`
- `js/main.js:554`: `function roll(n) { if (busy) return; … preview(); }`
- `js/main.js:645` (first 300 chars): `$('go').onclick = start; $('retry').onclick = () => { if (busy) return; … start(); }; $('roll').onclick = () => roll(newSeed()); … $('restart').onclick = start; $('quit').onclick = $('back').onclick = toMenu;`
- `js/main.js:575`: `resolveCampaign();`
- `js/main.js:576` (last 300 chars): `… requestAnimationFrame(t => G.loop(t)); { let direct = false; … if (direct) { show('menu'); preview(); } else opening(); }`
- `js/main.js:566`: `async function opening() { if (busy) return; busy = true; … show('title'); await G.load('title', true); G.title.onPhase = titleUI; busy = false; titleUI(); }` (line 563 in my second read of the same file: `opening()` is the line that begins `async function opening()`; it was printed under "560–566" as the fourth line, so it is `js/main.js:563`.)

`busy` is set to `true` before `await G.load(...)` and set back to `false` only on the next statement, which a rejected
promise skips. There is no `try`/`finally` on any of the three functions. Consequences by reading, if `G.load()` rejects
once:

1. `start()` (`#go`, `#retry`, `#restart`) returns immediately on every later click (`if (busy) return;`).
2. `roll()` and `preview()` (every menu control that reloads the preview scene: place, scene, body, mission, world code —
   each calls `preview()` or `roll()`) return immediately.
3. If the rejection happened inside the boot-time `opening()` / `preview()` at `js/main.js:576`, the title/menu never
   appears, and `busy` is already `true` before the player has clicked anything.
4. What the player sees then depends on the page-level handlers. `index.html:172` `addEventListener('unhandledrejection',event=>{ … })`
   ends with `if(window.__game?.loading)loadFailed(event.reason);`, and `loadFailed` (`index.html:157–169`) replaces the load
   label with "Could not load the game. Check your connection or reload to retry." and a "Reload game" button
   (`index.html:165` `retry.className='alt';retry.textContent='Reload game';retry.onclick=()=>location.reload();`) — but
   only if the load overlay already has **no** button (`index.html:159` `if (load.querySelector('button')) return;`) and only
   while `G.loading` is still `true`. In `G.load()` (`js/main.js:110–137`) `this.loading` is set `true` first and `false` in
   the last statement (`js/main.js:137`), so a rejection thrown anywhere in `load()` leaves `loading` true and the handler
   fires — provided the browser routes the rejection of `await G.load(...)` in `start()`/`preview()`/`opening()` to
   `unhandledrejection` (an `async` function whose awaited call rejects produces a rejected promise that nothing handles, so
   yes, by the language rules).

So the design intent seems to be "any fault during load → full-page error with a reload button". That is a controlled
failure, **not** a finding by itself. What makes it worth reporting is (i) how easy the rejection is to provoke (§4.2) and
(ii) a second thing read in `loadFailed`: its text branch at `index.html:161–164` leaves whatever the label said if the
label text already contains "3D graphics", and it replaces the whole load overlay with "Could not load the game. Check
your connection or reload to retry." even when the game was on screen and running (the overlay is un-hidden by
`load.hidden=false`, `index.html:160`), i.e. one rejected `preview()` while the player is in the menu takes the menu away
and demands a reload. **Not measured. No load failure was injected in this review.**

### 4.2 `load()` has no error handling around any `await`, and several of the awaited steps are able to throw on ordinary conditions

`js/main.js:110–137`, read in full (long lines partly truncated by my `cut`; the statements named below were each visible):

- `js/main.js:111` `await loadSurfaces(this.q.tex || 1024, …, this.q.anis)` — `surfaces.js`'s `load()`/`build()`; its internal
  handling of a missing file was **not** fully read, so I do not claim it can throw; the ask's own gate for this
  (`tests/browser/surfaces.mjs`) was not run.
- `js/main.js:112` `if (!joltReady()) await Promise.race([loadJolt().catch(e => console.warn(…)), new Promise(r => setTimeout(r, 15000))]);`
  — handled. Good.
- `js/main.js:119` (in the line that begins `if (bio) { await setNature(…)` — the printed text of this line was lost to a
  `sed` pattern in my last command and I am not able to quote it verbatim here; it is the line that contains `this.nature(bio`,
  `this.seed = sc.seed ?? (Math.random() * 1e9) | 0`, `const W = this.world = buildWorld(this.scene, sc, this.seed, this.q, this.renderer, real); this.bindWorld(W);`
  and `if (joltReady()) try { W.startPhysics(); } catch (e) { console.warn('Physics failed to start; using the simple solver.', e); W.phys = null; }`).
  Physics start is handled. `setNature`, `this.sky.load`, `gather`, `buildWorld` are not.
- `js/main.js:123` `await loadCast(opt.body, opt.quality); this.player = new Fighter(this, opt.body, …)` — `loadCast`
  catches a failed fetch itself (`js/cast.js:41` `catch (e) { asked.delete(key); console.warn('No baked model for ' + key + ', sculpting it here instead.', e); }`,
  read in full view) — so a missing baked model is handled. Good.
- `js/main.js:134` `this.army = this.duel ? null : new Army(this, sc.army)` … `if (!W.org && W.buildings.length) W.streets = new StreetLight(W);`
  — not wrapped.

What I can **show** from the code about a throw on an ordinary condition is limited, because I did not measure. One concrete
chain I did read end to end, though:

- `js/sky.js:86–88`: `async load(name) { const f = name && PHOTOS[name]; if (!f) return null; if (this.name === name) return f;`
  then `try { const t = new THREE.Texture(await image('sky/' + name + '.jpg')); … } catch (e) { console.warn('Sky picture missing: ' + name, e); return null; }`.
  A missing sky picture is handled. **But** on the failure path `this.name` is not reset (it is still the *previous* name),
  and `this.u.tSky.value` keeps the previous texture while `look()` is called with `null` — I read
  `js/main.js:119` contains `this.look(sc.look, sc.kind === 'city', await this.sky.load(chooseSky(sc.look, sc.seed ?? 0)));`
  (seen in the earlier, truncated part of this session as part of that line; the call itself is not re-verified in full
  view). Whether `look()` handles `null` correctly was **not read**.

So 4.2 is not a finding. It is the reason I think 4.1 deserves a measurement: every unhandled throw inside `load()` has the
same global consequence.

### 4.3 Context loss during the ending delay: `onRestored()` can put a finished round back into `play`

Read in full view:

- `js/main.js:342–346` `onLost() { this.lost = true; this.pausedByLoss = this.state === 'play'; if (this.pausedByLoss) pause(); … }`
- `js/main.js:558` `function pause() { if (G.state !== 'play') return; if (G.outcome) { G.finish(G.outcome.win); return; } G.state = 'pause'; … show('pause'); }`
- `js/main.js:347–351` `onRestored() { this.lost = false; this.last = performance.now(); … if (this.pausedByLoss) { this.pausedByLoss = false; if (this.state === 'pause') resume(); } if (!this.loading) { load.hidden = true; … } }`
- `js/main.js:559` `function resume() { G.cancelInput(); G.audio.suspend(false); G.state = 'play'; show(null); lock(); G.last = performance.now(); }`
- `js/main.js:426` `… if (this.state === 'pause' || !this.world || raw <= 0) return; …`

Two observations, by reading:

1. During the window in which a result is locked but the ending delay is running (`this.outcome` set, `this.ending.t`
   counting down, `this.state === 'play'`; `js/main.js:302–311` and `js/main.js:227–229`), a context loss sets
   `pausedByLoss = true` and calls `pause()`, which — because `G.outcome` is set — calls `G.finish()` and returns
   **without** setting `G.state = 'pause'`. `finish()` sets `state = 'end'`. `onRestored()` then sees `state !== 'pause'`,
   so it does not call `resume()`: that part is consistent. This reading finds no fault. (A sibling agent's
   `pausecallers.mjs` header, which I read in the shared folder at 19:50, says it was written to ask which caller of
   `pause()` opens the pause sheet in that window; I did not read its output.)
2. `onRestored()` calls `resume()` whenever `this.pausedByLoss` is true and the state is `'pause'`, and `resume()` sets
   `state = 'play'` unconditionally. If the player, while the context was lost, pressed something that changed state —
   during a loss the page still receives input (nothing in `onLost` removes listeners) — the only handlers that act in
   `pause` are `#resume`, `#restart` (`start`), `#quit` (`toMenu`) and `KeyP` (`js/main.js:668` region, read as
   `if (G.state === 'pause' && (e.code === 'KeyP') && !e.repeat) resume();`). None of them leaves `state === 'pause'`
   except a failed `start()`. I could not build a concrete sequence that breaks, so this is **not** returned as a
   finding.

### 4.4 `shadowDirty` is set only by events; a context restore does not re-mark it — but the texture is re-uploaded anyway

Read in full view: `shadowDirty = true` appears at `js/main.js:136` (warm render in `load()`), `:142` (`W.onCollapse`),
`:145` (`W.onImpact`), `:373` (`shadowMove` when something moved by more than .01) and nowhere else in `js/` (grep
`shadowDirty = true\|shadowDirty=true js/*.js`). The comment at `js/main.js:341` says "the environment, the surfaces and
the shadow map are F6's side of the same event", but `onRestored()` (`js/main.js:347–351`) sets no flag on `renderer.shadowMap`
and no `shadowDirty`. After a real WebGL context loss every GL object of the shadow map is gone. Three.js rebuilds render
targets lazily and, as far as I know, a rebuilt shadow target starts with `needsUpdate` satisfied by its own first-use path —
**I did not verify that in `vendor/three` and I did not run the named gate.** Unmeasured. This is exactly what
`tests/browser/context-restore.mjs` exists to check and it was not run.

### 4.5 The street light map ("sky light map") is baked once at load and only re-baked when a building falls, but it is baked from a world whose buildings may not have settled

`js/main.js:134`: `{ if (!W.org && W.buildings.length) W.streets = new StreetLight(W); … }` is inside `load()` at the "Lighting
the sky" tick, i.e. after `buildWorld` and `startPhysics` and after `player.spawn`. `js/lighting.js:22` constructor runs
`this.heights(); this.bake(0, N);` immediately, `N×N` = 128×128 with 8 directions × 9 steps per texel
(`js/lighting.js:25`), synchronously, inside `load()`. `js/lighting.js:31` `step()` re-bakes only when `this.W.levelled !== this.seen`.
`js/render.js:35` is the single consumer I found by grep (`tSkyMap`/`uSkyMap` appear only in `js/lighting.js:19,22,32` and
`js/render.js:28,29,35` in `js/`), so the map only darkens deep streets in the combine pass.

This is the thing the truncated part of my history spent a long time on ("does the street-level sky light map ever get
drawn during play"). The `probe-A.out` run answers part of it by measurement and I can quote that: in A1/A2/A3 after
`G.world.streets` existed, `skyLightMapVersion: 1`, `bakeRow: 128`, `cellsWithAlpha255: 16384` of `totalCells: 16384`, i.e.
the whole 128×128 map was baked at load. What I did **not** measure is whether `uSkyMap` is 1 at the time the combine pass
runs during play and whether the texels change after a building falls. The backlog already lists "52 `lighting.js` has two
more silent-failure patches — S"; I did not read item 52's text (it is beyond line 500 of `Backlog.md`, which I did not
finish) so I cannot say whether this overlaps it.

### 4.6 `index.html`'s `unhandledrejection` handler re-uses `loadFailed` and so can throw away the screen

Covered in 4.1 (second half). The handler is installed at `index.html:172`; I read the line in a grep of `index.html` in the
earlier part of this session and the statement `if(window.__game?.loading)loadFailed(event.reason);` in full view later.

## 5. Error paths when a model or a texture fails to load — what the code does (read, not run)

- Baked fighter model: `js/cast.js:37–41` — a failed `fetch`/`decode` is caught, the key is removed from `asked`, a warning
  is logged, and the caller sculptes the model procedurally. `asked.delete(key)` means the next `loadCast(key)` retries.
- Sky photograph: `js/sky.js:88` — caught, warning, `return null`. But `this.name` is left at the previous sky's name and
  the previous texture stays bound (same line). Consequence unmeasured.
- Leaf texture: `js/surfaces.js:299` — `catch (e) { console.warn('Leaf texture missing', e); return null; }`.
- Surface layers: `js/surfaces.js` keeps `missing = freshMissing()` (line 306) and an `incomplete` map (read only in the
  earlier, truncated part). Not verified.
- Jolt: `js/physics.js:25` — `})().catch(e => { console.warn('Jolt physics did not load; using the simple solver.', e); return false; }));`
  Handled. In `load()` it is raced against a 15 s timeout (`js/main.js:112`). Note by reading: `job` (`js/physics.js:20`, read
  earlier) caches the promise, so a failed first attempt is never retried in that page unless the cache is cleared — I did not
  re-read lines 20–25 in full view and mark this **unverified**.
- Jolt world start: `js/main.js:119` — `try { W.startPhysics(); } catch (e) { console.warn('Physics failed to start; using the simple solver.', e); W.phys = null; }`.
- Missing `import` of the whole game: `index.html:171` `import('./js/main.js').catch(loadFailed);` — handled with a reload
  button. But `index.html:159` `if (load.querySelector('button')) return;` means that if a "Reload game" button from a
  context loss already sits in the overlay (`js/main.js:343–344`), a subsequent boot failure changes nothing on screen.

## 6. Long-session stability — what I have (weak)

- I ran **no** soak test. (`soak.mjs` / `soak.out` in the shared folder were written by someone else in this session; I did
  not read them in full view and do not rely on them.)
- By reading: `load()` calls `this.clear()` (`js/main.js:112`; `clear()` at `js/main.js:175`, first 400 chars read: it
  disposes fighters, army, world, drops orbs from `this.shots`/`this.domes`, empties `quakes/shots/jobs`). `W.dispose()`
  (`js/destruct.js:764`) disposes physics, underground, herds, `streets` and traverses the group disposing geometry and
  material. Whether every round returns to the same program/geometry/texture counts is unmeasured by me.
- The end-of-round path `settle()` writes a new `best` to `localStorage` (`js/main.js:221`) the first frame after the result
  is locked (`js/main.js:310` `this.settle();`), i.e. **before** the round visually ends. If `store.set` throws (quota
  exceeded, private mode) it throws inside `frame()` → `loop()` (`js/main.js:426` has no `try`) on every frame from then on
  if `payout` was not assigned. In `settle()` (`js/main.js:217–223`) the assignment `return this.payout = …` is the last
  statement, so a throw in `store.set` (line 221) happens before `payout` is set: **every subsequent frame would throw at
  the same line** — but `loop()` re-registers the next `requestAnimationFrame` as its first statement (`js/main.js:426`),
  so the page keeps looping and keeps throwing: the round freezes visually and the console fills. This is a code-reading
  result; I did not reproduce it. Whether `store.set` in `js/saves.js` already catches exceptions was **not read** — and if
  it does, this is not a finding at all. Treat as unverified.
- `js/main.js:575` `resolveCampaign()` and `js/main.js:576` `sessionStorage…` are wrapped in `try` in some places
  (`js/main.js:650–654`); the `localStorage` reads at boot were not read.

## 7. Backlog

I read `docs/qa/Backlog.md` lines 1–500 of 717 in the earlier (truncated) part of this session. The ask itself lists the
items that are still true (10, 19, 35, 37, 38, 39, 42, 48, 50, 51, 52, 53, 54, 55, 56) and the disproved ones (14, 27, 30,
49). I did not open the Engineering Handoff's heading list in the part of the session in full view and I could not re-read
it before stopping, so I **cannot say whether any of my findings overlaps an item in that list**; every finding therefore
carries `backlogOverlap: ""` and that field should be read as "unknown", not as "checked and new".

## 8. Findings returned (max six were allowed; these are the ones I could support)

1. Player killed in a real play session leaves the game in `play` with no end screen and 30 uncaught page errors — measured
   once, cause unknown (§3).
2. `busy` is not released when `G.load()` rejects in `start()`, `preview()` and `opening()` — read, not measured (§4.1).
3. (Not returned: `onRestored` / `resume`, §4.3 — no concrete sequence found.)
4. (Not returned: `shadowDirty` after context restore, §4.4 — unmeasured and likely already covered by the named gate.)
5. `store.set('best', …)` inside `settle()` before `payout` is assigned, with no `try` — unverified, and I may not return it
   as a finding since the saver may already catch; kept here as a lead only.
6. (Not returned: the sky light map, §4.5 — backlog item 52 may already cover `lighting.js` silent failures.)

## 9. What the next pass should run, in this order

1. Reproduce finding 1 with a visible error message: run the same kill in a page that logs `page.on('pageerror', e => e.message + e.stack)`
   and the `console` messages, with the player in a normal state (god/prac off, no morph) and with the kill done by a real
   hit (an army unit's missile, or `hurt` with `god` off) — and say whether the 30 errors come from the probe's call.
2. `node tests/browser/context-restore.mjs` from the repo root (or as `tests/README.md` says) — report what it prints.
3. `node tests/browser/surfaces.mjs` — report what it prints, then repeat with the network blocked for `tex/` in a scratch script
   to see what "stable varied result" means in practice.
4. Read `js/caps.js` in full, then force, in an init script, `navigator.gpu.requestAdapter` to (a) resolve `null`, (b) return
   a rejected promise, (c) throw synchronously, and (d) `navigator.ml` undefined, recording page errors and what quality tier
   the game chose in each case. The console line `"No available adapters."` already appears in a normal run (§3), which
   suggests case (a) is the live one on this machine.
5. Inject one rejection into `G.load()` (e.g. abort one `tex/*.jpg` and make `loadSurfaces` reject) to confirm or refute §4.1.
6. Read `js/saves.js`, `js/campaign.js`, `js/worlds.js`, `js/duel.js` (`duelPreset`) and fuzz stored values and `?…` parameters.
7. Read the rest of `docs/qa/Backlog.md` (lines 501–717) and the heading list in `Engineering Handoff.md` before finalising
   `backlogOverlap` on every finding.
