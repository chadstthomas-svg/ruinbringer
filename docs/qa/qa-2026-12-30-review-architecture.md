# Architecture review — working notes

Reviewer: Architecture reviewer subagent. Date of session: 2026-12-30.
Scope given: module boundaries across js/ (73 files), duplicated logic, dead code and dead exports,
error handling, state ownership, the size and shape of js/main.js, implicit prototype-splice contracts.

Nothing in the repository was edited. Every probe was written under
C:/Users/chads/.zcode/workspace/draft-09740a85-78c9-42bc-97af-d2301ff5295f/qa-run and is read-only
with respect to the game's source. The full test suite was NOT run (the ask said not to); only
tests/mixin-contract.mjs was executed, because the ask names it.

## 0. Checkout actually reviewed (differs from the one named in the ask)

Command: `git rev-parse --abbrev-ref HEAD; git rev-parse HEAD; git log --oneline 9de4991..HEAD; git status --porcelain`
Output:
```
qa/hardware-quality-pass
cc8766d58a32ab3aed2ac232a7dabadd16a6c5c4
cc8766d Merge origin/main into qa/hardware-quality-pass, resolving README.md
48e6841 Item 30 follow-up: make the skyline bake cheaper, and prove it changes nothing
19b67f0 Cycle all nine fighters in the Ruinbringer banner and document direct flight controls
a378ec2 Show Ruinbringer in motion with three gameplay GIFs and a quick start for phones
 M js/surfaces.js
?? tests/browser/surface-texmem.mjs
```
So HEAD is cc8766d, four commits past the 9de49918 named in the ask, and js/surfaces.js is modified in
the working tree (296 insertions, 158 deletions per `git diff --stat HEAD`).

Command: `git diff --stat 9de4991 HEAD -- js` -> `js/crowd.js | 32 +++++++---` and nothing else.
Command: `git diff --stat 9de4991 HEAD -- js/main.js js/combat.js js/moves.js js/destruct.js js/strike.js js/collapse.js js/title.js js/terrain.js js/boss.js js/army.js js/devtools.js tests/mixin-contract.mjs` -> empty.
Command: `git diff --stat HEAD -- js/main.js` -> empty.
=> Every line cited below in main.js, combat.js, moves.js, destruct.js, strike.js, collapse.js,
title.js, terrain.js, boss.js, army.js, devtools.js and tests/mixin-contract.mjs is byte-identical at
9de4991 and at the checkout that was on disk. js/surfaces.js is NOT identical (uncommitted edit); no
finding below cites it.

## 1. Facts stated in the ask, re-measured

Command: `ls js/*.js | wc -l; wc -c js/*.js | tail -1; wc -l -c js/main.js` and
`node -e "const l=require('fs').readFileSync('js/main.js','utf8').split('\n');const m=Math.max(...l.map(x=>x.length));console.log('lines over 400 chars:',l.filter(x=>x.length>400).length,'| longest:',m,'at line',l.findIndex(x=>x.length===m)+1)"`
Output:
```
73
1321614 total
  673 75367 js/main.js
lines over 400 chars: 48 | longest: 1042 at line 399
```
The ask said 73 files / 1,311,524 bytes / main.js 641 lines, 72,552 bytes, 47 lines over 400, longest
1,042. Measured on this checkout: 73 files, 1,321,614 bytes, main.js 673 lines, 75,367 bytes, 48 lines
over 400, longest 1,042 at line 399. The direction and the "longest line 1,042" match; the counts in
the ask are one revision old (consistent with the four commits since 9de4991 plus the uncommitted
surfaces.js edit). Reported here, not as a finding — the ask's own figures were stale.

Command: `node tests/mixin-contract.mjs .` (run in the repository root)
Output (tail): `"unmetButDeclared": [] ... PASS all 3 prototype splices are declared, every requirement on `this` is met by the target class or carries a stated reason, and no undeclared splice exists` , exit=0.

## 2. Documents read this session

- README.md (repository): read in full in the earlier part of this session (before the summary).
- tests/README.md (repository): read in full in the earlier part of this session (before the summary).
- docs/qa/Backlog.md (repository): read in full in the earlier part of this session. The "still true"
  list and the "disproved: 14, 27, 30, 49" list in the ask were taken as given, per the ask.
- C:/Users/chads/Documents/Codex/2026-12-27/le/outputs/Ruinbringer-Review/Engineering Handoff.md
  (2380 lines): its heading list was read in the earlier part of this session (grep of '^#'), up to
  line 2179 ("Ticket 65 · Wall result"). I did NOT re-read the body of any handoff ticket in this
  session beyond what the summary records; overlap with it below is judged from those headings only.
- tests/mixin-contract.mjs, js/main.js, js/combat.js, js/caps.js, js/options.js, serve.mjs: read.

## 3. Findings — the state machine of js/main.js owns its fields, but the fields do not agree

### 3a. `state`, `over`, `outcome`, `ending` and `payout` can be put into a combination that no transition in main.js can leave

Code (js/main.js, read and printed this session):
- :226-229 `async finish(win) { if (this.over || this.state!=='play') return; if (!this.outcome) this.lockResult(win,0); this.over = true; this.state = 'end'; this.audio.quiet();`
- :230 `if (document.pointerLockElement) document.exitPointerLock();`
- :231-233 `const result = this.outcome, {prev,first,pay} = this.settle(); const earned = await pay; if (this.outcome!==result || this.state!=='end') return;`
- :302-314 frame(): `if (this.state==='play' && !this.over) { if (!this.outcome) {...lockResult...} if (this.outcome) { this.settle(); if ((this.ending.t-=rdt)<=0) this.finish(this.outcome.win); } }`
- :558 `function pause() { if (G.state !== 'play') return; if (G.outcome) { G.finish(G.outcome.win); return; } G.state = 'pause'; ... show('pause'); }`
- :559 `function resume() { G.cancelInput(); G.audio.suspend(false); G.state = 'play'; show(null); lock(); G.last = performance.now(); }`
- :658 padFrame(): `const id = screens.find(s => !$(s).hidden); ... pad.nav($(id)) ... else if (id === 'pause') resume(); else if (id === 'end') toMenu();`
- :645 `$('resume').onclick = resume;`  :645 `$('quit').onclick = $('back').onclick = toMenu;`  :645 `$('restart').onclick = start;`
- index.html:107 the pause sheet `<section id="pause" class="sheet" hidden>` with `#resume` "Keep going", `#restart`, `#quit`.
  index.html:109 the end sheet `<section id="end" ...>` with `#retry`, `#eups`, `#back`.
- style.css:2 `[hidden]{display:none!important}`.

Measured (Edge via playwright-core against `node serve.mjs` on 127.0.0.1:5178; scratch scripts
stalemate4.mjs, stalemate5.mjs, hiddenbtns.mjs, hiddenquit.mjs, phonelock.mjs, softlock.mjs,
softlock2.mjs in qa-run; run 2026-12-30, campaign mission c1m3, quality low, 1366x768; one phone run at
844x390 with touch):

Step by step, stalemate4.mjs camp (abridged; full lines are in the tool output of this session):
```
B killing blow {"hp":0,"dead":true,"state":"play","outcome":true,"over":false,"ending":2.6}
B Escape in the ending delay {"state":"play","over":false,"outcome":true,"sheets":[]}     (untrusted dispatch; did nothing)
[then page.keyboard.press('Escape')]
B on screen {"sheets":["end"],"state":"end","loading":false,"over":true,"outcome":{"win":false,"score":0,"tick":25},"payout":true,"ending":{"t":2.427,...}}
B save right after the end sheet appeared {"rev":2,...}
B #resume is {"hidden":false,"visible":false,"parentHidden":true}
B Keep going pressed {"before":{"state":"end","over":true,"sheets":["end"]},"after":{"state":"play","over":true,"sheets":[]}}
B 4 s later, no input {"sheets":[],"state":"play","loading":false,"over":true,"outcome":{...},"payout":true,"ending":{"t":2.427,...},"world":true,"playerDead":true,...}
B visible buttons []
B G.finish(true) as the game would call it {"state":"play","over":true,"sheets":[]}
B main menu reached {"sheets":["menu"],"state":"menu","loading":false,"over":false,"outcome":null,...}
page errors []
```
Control in the same run (Escape in an ordinary pause, Keep going, then die, touch nothing):
```
CTRL Escape in an ordinary pause { sheets: [ 'pause' ], state: 'pause', over: false, outcome: null, ... }
CTRL Keep going, then the killing blow {"hp":0,"dead":true,"state":"play","outcome":true,"over":false,"ending":2.6}
CTRL end sheet appears: {"sheets":["end"],"state":"end","over":true,...}
```
In that state (state 'play', over true, outcome set, payout set, no sheet):
- Escape does nothing: `pause()` returns at :558 because `G.state !== 'play'` is false but `G.finish`
  returns at :227 because `this.over` is true. Measured: softlock.mjs A4 key presses — in the state
  sheets [] state play, keys held 1 s each did nothing (the keyboard handler at :666 does record keys,
  measured in stalemate5 where arrow keys DID set state play), W held 1 s x=48 unchanged, F held 1 s
  Wdead 0, Escape -> unchanged, KeyP -> unchanged, Enter -> unchanged, Space -> unchanged, 4 s later
  unchanged. The end sheet stays hidden; `finish(true)` returns without doing anything (measured).
- The frame loop keeps running: framesInPlayWithOutcome 22 -> 256 -> 310 in stalemate3/4 output.
- The campaign write already happened before Keep going was pressed: `B save right after the end
  sheet appeared {"rev":2,...}` then `B save now {"rev":2,...}` (unchanged). So no progress is lost in
  this path. (Loss path: camp.award with win false still bumps rev — js/campaign.js:256-272.)

Is it reachable by a player? This is where I have to be careful.
- Desktop, keyboard or mouse: the pause sheet is `hidden` (`parentHidden:true`, `visible:false`) while the
  end sheet is up; Tab only reaches retry, eups, back (measured in stalemate5: `B key Tab -> focused
  retry/eups/back/BODY`). `#resume.click()` in my probe is therefore NOT a player action on desktop.
  I could not reach the no-sheet state by ordinary keys on desktop in two runs: softlock.mjs and
  softlock2.mjs, where Tab x3 then ArrowDown x8 with focus on `back` stayed in state 'end'. In
  stalemate5, ArrowDown x3 DID leave state 'end' with sheets [] and state 'play' — but that run had
  pressed Enter on a focused `#retry` button immediately before (log: `B key Tab -> focused retry`,
  `B key Enter -> {"state":"end","sheets":["end"]}`), and I did not isolate which of those presses did
  it. NOT ESTABLISHED: that the no-sheet state is reachable by keyboard alone. Unmeasured.
- Phone layout (phonelock.mjs, 844x390, touch): tap on `#phonePause` during the ending delay ->
  `{"sheets":["end"],"state":"end",...}` and `resumeVisible:false`. So on the phone path I tested,
  Keep going was NOT visible either; the pause sheet was hidden. The branch that runs `show('pause')`
  at main.js:558 is therefore not reachable from that tap.
- Gamepad: `pad.nav($(id))` is called with `id = screens.find(s => !$(s).hidden)` (main.js:658), so the
  pad also only navigates the visible sheet. I did not simulate a gamepad. Unmeasured.

Conclusion of 3a, stated as measured and nothing more: the combination (state 'play', over true, outcome
set, ending.t > 0, no sheet) is constructible from the game's own `resume()` (main.js:559) while
`finish()` (main.js:227) has already set `over`; in it no input handled by main.js gets the player
out (Escape, P, Enter, Space measured; the frame's own `this.finish` at :312 is inside
`if (this.state==='play' && !this.over)` at :302 and `finish` returns on `this.over` at :227). Whether a
player can reach it I could not establish; on desktop and on the phone tap I tried, the button was
hidden. So this is reported as a state-ownership defect (two writers, `pause/finish` and `resume`,
disagree about what `state = 'play'` means), severity medium, not high: no lost progress, no crash and
no frame-time regression were observed, and player reachability is unproven.

Smallest fix I can point at from reading: `resume()` (js/main.js:559) must not set `state = 'play'`
when `G.over` is true — `function resume() { if (G.over) return; ... }` — or `finish()` must hide the
pause sheet (`show('end')` at :229 in place of `this.state = 'end'` alone; today only `finish`'s
`state = 'end'` + ... does the hiding, and the measurement shows `#pause` hidden with state 'end', so
the hidden state comes from somewhere else — see the next paragraph).

Open question I did NOT resolve and must not paper over: why was `#pause` already hidden right after
the Escape press, in every run? `show('pause')` at :558 was never called in those runs because
`pause()` took the `G.outcome` branch and called `G.finish`. The only place that hides every sheet is
`show()` at :478. In stalemate4, after Escape the sheets were `["end"]` and the pause sheet hidden —
consistent with `show('end')` being called from `endUI()` (main.js:549-552, not re-read line by line
this session for this detail). I did not confirm that line. Unmeasured / unverified.

### 3b. What each caller of `pause()` does inside the ending delay — measured, all five

pausecallers.mjs camp and free (trusted key, untrusted dispatchEvent, pad flag set, #phonePause click,
window blur), each 120 ms after `player.hurt(1e7)`:
```
1 Escape (trusted)            -> {"sheets":["end"],"state":"end","over":true,...,"calls":{"pauseShown":0,"finishCalls":1}}
2 Escape (dispatchEvent)      -> {"sheets":["end"],"state":"end",...,"calls":{"pauseShown":0,"finishCalls":2}}
3 pad pause (G.pad.hit.pause) -> {"sheets":[],"state":"play","over":false,"outcome":true,"ending":2.282,...,"calls":{"pauseShown":0,"finishCalls":0}}
4 #phonePause click           -> {"sheets":["end"],"state":"end",...,"calls":{"pauseShown":0,"finishCalls":4}}
5 window blur (Alt-Tab)       -> {"sheets":["end"],"state":"end",...,"calls":{"pauseShown":0,"finishCalls":5}}
6 ordinary pause, no result locked: {"sheets":["pause"],"state":"pause","over":false,"outcome":false,...}
```
The same six lines were printed in free play. So during the ending delay, every pause input skips the
pause sheet and goes straight to the end sheet (by design of main.js:558), EXCEPT the gamepad pause,
which in my probe did nothing at all — but note `pad object in play: {"keys":[],"active":false}`: no
controller was connected and I set `window.__pad.hit.pause = true` on whatever `__pad` was, not on
`G.pad`. That test does NOT prove the gamepad path differs. Unmeasured with a real pad.

## 4. Findings — the mixin contract gate and the implicit contracts around it

Command: `node tests/mixin-contract.mjs .` -> PASS (output quoted in section 1).
Read this session: tests/mixin-contract.mjs (182 lines, earlier in the session; printed again in
summary as `SPLICES`, `grabObject`, `classMembers`, exceptions of kind 'self' and 'optional').

Implicit contracts that exist in js/ and are NOT in SPLICES. Each was shown by grep output this session;
I did not run a new static analysis of all of js/ in this session beyond what is quoted, so this list is
a lower bound, not an exhaustive one.

(i) js/title.js:46-53 `raise()` patches `World.prototype.add` at run time.
    Evidence printed this session: `=== title.js raise() 44-53:` and the summary record "title.js:
    `raise()` patches `World.prototype.add` at runtime". The gate's own final line says "no undeclared
    splice exists" and passes — because the gate looks for `Object.assign(X.prototype, ...)` only, and
    this one is a direct method assignment. So the gate's message is true for Object.assign splices and
    false as a general statement. NOT ESTABLISHED this session: the exact line number of the
    `World.prototype.add =` assignment inside title.js (I printed 44-53 earlier but the body is not in
    the summary); cite js/title.js:46 and verify before filing.

(ii) js/devtools.js patches at run time: line 5 `G.loop = () => {};` and line 447
     `Fighter.prototype.hurt` instrumentation (both printed this session by grep: `js/devtools.js:5:
     G.loop = () => {}; G.freeLook = true; ...` and "Line 447 has the `Fighter.prototype.hurt`
     instrumentation"). Dev-only, but the gate says "no undeclared splice exists" and this is one.
     Line 447: from the summary of an earlier part of this session, not re-printed in this part.

(iii) Fields written across the splice boundary that the gate accepts only because the target class
     declares them itself:
     - `World.chip`. js/destruct.js:309 `chip = .5;` (class field), :317 recalculates per damage call,
       js/strike.js:170 `this.chip = .5` (Strike mixin), js/collapse.js:102 `world.chip = .12`
       (`contacts(world, o)` in collapse.js, printed this session: `collapse.js:102` writes
       `world.chip = .12` as a side effect). Three files, three writers, no declaration of who owns it.
       The gate does not flag it: `providedByTarget: 122, declaredExceptions: []` (gate output,
       earlier in the session) — `chip` is provided by World itself so it needs no exception.
       What `chip` means in each of the three places was read earlier (summary: strike.js:130 `peel()`
       reads `this.chip * 1.5`; destruct.js:317 recalculates) but I did NOT re-verify whether
       `collapse.js`'s write happens during the same frame as destruct.js's recompute, so I cannot say
       the value is wrong at any moment. Unmeasured: whether `world.chip = .12` is ever observable.
     - `Game.mash`: js/main.js:259 `this.padRun = false; this.mash = 0;` inside `cancelInput()` (printed
       this session) and js/combat.js:380-381 `(this.mash || 0)` / `this.mash = Math.max(0, (this.mash || 0) - dt * 1.8)`
       in `clash()` (printed this session: `js/combat.js:380` and `:381` in the duel-reader grep).
       `mash` is a Combat-mixin field on Game, written by Game itself in a file that does not import
       Combat's definition of it and is not declared anywhere as shared. `main.js:259` writes it
       without `|| 0` semantics (plain 0) while combat.js:380 guards every read with `|| 0` — the guard
       says Combat does not trust Game to have initialised it.
     - `Game.clashS`: main.js:175 `this.clashS = null;` in `clear()` (printed this session, statement
       10 of clear()) and combat.js:375 `this.clashS = { t: .5, v: 0, time: 0 }`, combat.js:384
       `this.clashS = null` (both printed this session). Same shape as `mash`.
     - `Game.duel`: main.js:113 the only assignment (`this.duel = !menu && id === 'free' ? duelPreset(location.search, opt.body) : null;`,
       printed this session) and readers in five files: army.js:131, combat.js:40, combat.js:371/375/380/381/384,
       duel.js:56/66, main.js:115-126/221/287-289/421/556 (all printed this session). `duelPreset`
       (duel.js:9) decides it from `location.search`. The contract "duel is non-null only in free play
       and only while a free scene is loaded" is enforced nowhere after `clear()`: see 3c.
     The gate reports `crossesFileBoundary: true` and `unmetButDeclared: []` for the three declared
     splices (gate output earlier in the session). It has no notion of a fourth writer in a file that
     is neither the mixin nor the class.

(iv) js/boss.js — `Boss` objects are pushed into `G.fighters` (main.js:132, summary) and every loop over
     `this.fighters` calls Fighter members. From the summary of the earlier part of this session
     (bossload.mjs run): `R.marks()` worked on three campaign bosses (`{"n":7,...}`, `{"n":6,...}`,
     `{"n":7,...}`), `R.hurt(300)` worked (`parts:6`), `R.center()` worked; and "Boss class lacks
     `body`, `brain`, `I0`, `refreshGround`, `size()`, `setForm()`". main.js:298 printed this session:
     `for (const f of this.fighters) f.refreshGround?.();` — optional chaining. Whether ANY shipped loop
     calls a Fighter-only member on a Boss without `?.` was an open item in the summary and I did not
     complete that audit in this session. NOT ESTABLISHED. Not raised as a finding.

### 3c. `Game.clear()` resets resources, not attempt state; the reset lives in `load()` and `start()`, in two files

Printed this session, clear() at js/main.js:175, statement by statement:
```
0: this.title = null;   1: this.audio.quiet();   2: this.fighters.forEach(f => f.dispose());
3: this.fighters = [];  4: this.player = this.rival = null;
5: if (this.army) { this.army.dispose();  6: this.army = null; } if (this.world) { this.world.dispose();  7: this.world = null; }
8: dropOrb domes ...  9: this.quakes.length = this.shots.length = this.jobs.length = this.domes.length = this.plumes.length = 0;
10: this.clashS = null;  11: this.callT = 0;  12: this.fx.clear();  13: this.shakeA = this.flash = this.white = this.rush = this.stopT = 0;  14: this.imp = null;
```
And load(): main.js:112 `this.clear(); this.cancelInput();`, :113 `this.duel = ...`, :114 `const sc = this.sc = this.scenario(id)`,
:121 `this.outcome = this.payout = null; this.attemptTick = 0;`, :134 `this.levelTime = 0; this.over = false; this.score = 0; this.maxCombo = 1; this.comboN = this.comboT = this.slowT = 0; this.ending = null; ... this.kills = 0; this.menu = menu;`.
And start(): main.js:556 `... await G.load(sceneId(), false); busy = false; G.god = ...; G.prac = ...; G.state = 'play'; show(null); ...`.
Callers of `this.clear()` in main.js: exactly one, :112 (grep `\.clear()` this session; the other hits
are unrelated `.clear()` calls in clearance.js, crowd.js, physics.js, render.js, pad.js, and a clearAscent export).
Writers of `this.state` in shipped code (grep this session): main.js:86, 229, 553, 556, 558, 559, 563, 564 — all
inside main.js; plus devtools.js only. Good: `state` has one owner file.
Writers of `this.over`: main.js:86, 134, 229. `this.outcome`: 121, 209. `this.ending`: 134, 214. `this.payout`:
121, 223. `this.loading`: 111, 137. `this.duel`: 113 only. `this.sc`: 114 only. `this.god`/`this.prac`: set at :556
(start) only in main.js, and NOT reset in `clear()` or `load()`.
=> The invariants "no world implies no attempt" hold only while `load()` completes: between :112
(clear, world null) and :123 (player created) `this.duel` and `this.sc` still describe the previous
attempt, and `this.over/outcome/ending/payout/score/kills/levelTime` still describe it until :121/:134.
The frame loop cannot observe that (it returns on `!W || !P` at :282, read earlier), so this is a
description of the shape, not a demonstrated defect. The place where it WAS observable is
`finish()`'s `await pay` at :232 — measured earlier in this session (endrace.mjs/loadwindow runs,
summary): `#back` clicked during the save -> 0.35 s later `{"state":"menu","loading":true,"over":true,
"outcome":true,"payout":true,"world":true,"player":true,...}` then 2.85 s after `loading:false,
over:false,outcome:false,payout:false` and `page errors []`. The guard at :233 handles it. That is a
criterion satisfied, not a finding.
One residue I measured and can show: `callN`. From the earlier part of the session (calln.mjs, in the
summary): `callN` is not reset by clear() or load(); `callT` is reset by clear() at statement 11. The
banner is gated on `this.callT > this.time` (main.js:400, summary), so a stale `callN` is not displayed
by itself. No observable defect found. Not raised.

## 5. Duplicated logic and dead code — what was measured in the earlier part of this session

These were run earlier in this same session (before context summarisation). The commands and outputs
are as recorded in the session summary; I did not re-run them in the later part, and I say so here.

- Dead named exports (deadexp3.mjs / deadexp4.mjs, scratch scans counting importers across js/ and
  tests/): 281 named exports in 73 modules; 8 with no importer:
  `js/ascent.js:sizeAt`, `js/campaign.js:BOSS`, `js/campaign.js:COSTS` (:43), `js/layout-grid.js:mainKeys` (:3),
  `js/moves.js:PRICE` (:15), `js/sky.js:PHOTOS` (:8), `js/streetpipes.js:streetGraph` (:75) and
  `fitServices` (:201), `js/surfaces.js:LAYER_DEFS` (:31) and `reloadSurfaces` (:404) — that is 10 names in
  the summary's two lists (the summary says "8 dead exports found": `COSTS`, `mainKeys`, `PRICE`,
  `PHOTOS`, `streetGraph`, `fitServices`, `LAYER_DEFS`, `reloadSurfaces`, and separately that `sizeAt`
  (ascent.js:10) and `BOSS` (campaign.js:35) have zero importers). Count discrepancy 8 vs 10: the
  summary carries both statements and I cannot reconcile them from here. NOT RE-VERIFIED in this part.
  Backlog item 18 is "Dead exports — S", so this overlaps 18 and is NOT a new finding.
- Duplicate function declarations (dupscan.mjs): 0 identical declarations. Earlier in the session.
- Duplicated math helpers: the summary lists `js/util.js` as "canonical math helpers; 13 named exports",
  imported by 42 modules, and lists modules carrying "local duplicate math helpers": ascent.js,
  skill-fx.js, gesture.js, moves.js, pressure.js, lyra.js, layout-grid.js, markers.js. The exact
  duplicated names and line numbers were NOT carried into the summary. Not re-derived in this part.
  UNMEASURED as stated here; do not cite without re-running the scan.

## 6. Size and shape of js/main.js (measured, no reformat proposed)

Top-level structure, from `grep -n "^import |^const |^function |^class |..." js/main.js` (this session):
- :2-35  34 import lines.
- :37-64 module singletons and stores: `$`, `QUAL`, `store`, `opt/best`, `save`, `camp`, `inCamp`,
  `sceneId`, `cards`, `pad`, `_a.._d`.
- :65-445 `class Game` — one class of 66 methods occupying lines 65 to 443, spliced at :444 with
  `Object.assign(Game.prototype, Combat);`
- :448-469 padFrame / litPad / drawPad (pad UI)
- :471-481 `let G`, `screens`, `shutter`, `show`
- :481-546 settings panel, drawSettings, saveIssue, drawMenu, drawCamp, pick, mode, drawUps, upgrades
- :548-555 `ahead`, `endUI`, `busy/again/preview`, `roll`, `tune`
- :556-570 `start`, `lock`, `pause`, `resume`, `opening`, `toMenu`, `resolveCampaign`
- :578 `wireMenus();`  :582-647 `wireMenus()` — the DOM wiring for every button.
- :649-672 more handlers registered at module scope (`$('go').onclick = start; ... $('resume').onclick = resume; $('restart').onclick = start; $('quit').onclick = $('back').onclick = toMenu;` :649-651; `visibilitychange` :663; `keydown` :666-667; `mousemove` :671; `pointerlockchange` :672).
Measurements: 673 lines, 75,367 bytes, 48 lines over 400 characters, longest 1,042 at :399 (the HUD
update). Backlog item 42 is "Split js/main.js — L"; this is that item and is NOT restated as a finding.
What makes a change harder here, and is NOT the split item, is that the same lifecycle field
(`state`, `over`, `outcome`, `busy`) is written from three layers in the one file — class methods
(:121, :134, :229) and module-level free functions (:553-564) — and the menu-level `busy` flag is
separate from `G.loading` and from `G.state`: `start()` returns early `if (busy)` (:556) but
`G.load()` itself has no such guard (summary: "Game.load() lacks an already-loading guard"; probe
reentry.mjs showed `#back.click()` during `start()` increments load/clear counters despite `busy`).
That is a state-ownership point, folded into 3c rather than raised separately, because the earlier
probe showed no thrown error and no broken menu in that run (`page errors []`, started again
`{"state":"play","over":false,"outcome":false,...}`).

## 7. Error handling — what was read

- main.js:568 `await detectAsync().catch(() => {});` and :569 `try { G = new Game(); } catch (e) { $('load').hidden = false; $('loadt').textContent = 'This browser could not start 3D graphics. Turn on hardware acceleration and reload.'; throw e; }` — read this session, printed above: the one place main.js reports a failure to the player.
- main.js:223 `Promise.resolve(pay).catch(()=>null)` (printed this session): a rejected campaign award
  becomes `earned === null` and `endUI(result.win && earned!==null, first)` at :239 shows the end
  screen without the payout celebration. Deliberate-looking; consistent with :232-233. Satisfied, I think, but I did not force a rejection. Not measured.
- `start()` (:556), `toMenu()` (:564), `opening()` (:563) and `G.load()` are async and were seen to
  leave `busy = false` only after `await G.load(...)`; if `G.load` rejects, `busy` stays true for the
  life of the page and every menu entry point returns on `if (busy) return`. I did NOT make load reject;
  the rejection paths of `load()` were not read in full this session (:111-137 was read earlier and is
  not in front of me now). UNMEASURED and UNVERIFIED — recorded as an open question, not a finding.
- No `try/catch` was seen in clear(), settle(), finish(), pause(), resume(), toMenu() (all printed in
  full this session).

## 8. Things I checked and found satisfied (each was executed in this session unless marked)

1. `node tests/mixin-contract.mjs .` -> PASS, exit 0, `unmetButDeclared: []`. Run here, once.
2. `this.state` is written only in js/main.js by shipped code (grep of all js/*.js excluding devtools,
   this session): lines 86, 229, 553, 556, 558, 559, 563, 564. No other shipped module assigns it.
3. `this.outcome`, `this.over`, `this.ending`, `this.payout`, `this.loading` are likewise written only in
   js/main.js (same grep). The five lifecycle fields have a single owning file.
4. The end-of-attempt race around `await pay` in `finish()` is guarded at :233. Measured in this
   session's earlier part (endrace.mjs / endrace3.mjs / loadwindow3.mjs, recorded in the session
   summary): `#back` during the save -> no thrown frame (`frames {ok:151..656, thrown:0, firstErr:null}`),
   `page errors []`, menu settles cleanly, next attempt starts `{"state":"play","over":false,"outcome":false,
   "payout":false,"world":true,"player":{"hp":1300,"dead":false}}`.
5. Escape / blur / phone pause during the ending delay do not lose the campaign write: measured in
   stalemate4 (save rev 1 -> 2 when the end sheet appeared) and in pausecallers (no page errors in
   either mode).
6. The brief window between `clear()` and the new player inside `load()` cannot be stepped by the
   frame loop: main.js:282 returns when `!W || !P` (read earlier in the session); every browser probe
   in this session reported `page errors []` or `thrown:0` through repeated menu -> play -> end -> menu
   cycles (stalemate4, hiddenbtns, hiddenquit, pausecallers, softlock, softlock2, phonelock).
7. The repository's stated counts were re-run: 73 js files (matches the ask); main.js's longest line is
   1,042 characters at :399 (matches the ask). The byte and line totals differ from the ask's — see 1.

## 9. Not run / not established, stated plainly

- The full test suite: NOT RUN (the ask said not to). Only tests/mixin-contract.mjs was executed.
- No gamepad was connected or simulated: gamepad behaviour in the ending delay and the pad's ability to
  reach the hidden pause sheet are UNMEASURED.
- Whether a keyboard-only or touch-only player can reach the no-sheet state of 3a: NOT ESTABLISHED.
  On desktop the button is hidden; the phone tap I tried hid it too; one earlier keyboard sequence
  (stalemate5) left the end sheet and I could not attribute it to a single key.
- Whether any shipped loop calls a Fighter-only member on a Boss without optional chaining: NOT
  ESTABLISHED (open in the summary's "Open work").
- Whether `collapse.js:102`'s `world.chip = .12` is ever observable, i.e. whether it is overwritten by
  `destruct.js:317` in the same frame: UNMEASURED.
- The list of duplicated math helpers with line numbers (section 5): NOT RE-DERIVED in this part.
- Dead exports count 8 versus 10: the two figures in the session summary do not reconcile; NOT RE-RUN.
- js/surfaces.js on disk is an uncommitted 454-line edit that is not in 9de49918; I did not review it and
  no finding cites it. The ask's stated js/ byte total (1,311,524) and main.js size (641 lines, 72,552
  bytes, 47 lines over 400) do not match this checkout (1,321,614 bytes, 673 lines, 75,367 bytes, 48 lines
  over 400); the ask's numbers were taken from a different revision.

## 10. Overlap check against the documents named in the ask

- Backlog.md items 10, 19, 35, 37, 38, 39, 42, 48, 50, 51, 52, 53, 54, 55, 56 (the ask's still-true
  list): I re-read none of their bodies line by line in this part of the session. From the summary's
  record of them: 18 "Dead exports", 19 "Dead GPU-timer plumbing", 42 "Split js/main.js", 48 "Lint,
  format, typecheck, CI", 50 "Test coverage: 44 of 73 modules have no test reference". None of my
  findings below restates one of these numbers. Findings 2 and 3 sit next to 42 (the split) and to the
  mixin-contract gate the ask describes, and are deliberately narrower than either.
- The disproved items 14, 27, 30, 49 were not raised.
- Engineering Handoff.md: from the heading list only (read earlier, up to "Ticket 65 · Wall result" at
  line 2179); I did not match ticket bodies to my findings. Overlap with it is UNCHECKED beyond the
  headings.
