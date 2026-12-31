# Working notes — architecture review, Ruinbringer @ 9de49918 (working tree with uncommitted js/crowd.js, js/surfaces.js)

## Observations so far (to be verified / trimmed)

- `js/main.js:52` `QUAL.high.msaa = highMsaa(detectSync())` evaluated at module top level, BEFORE `await detectAsync()` at `js/main.js:568`. Read caps.js to confirm what detectSync knows vs detectAsync.
- `js/main.js:52` vs backlog item 32 text says "main.js:34,43-52 calls it and shows #msaanote"; line now 52 (shifted) — ok.
- `js/main.js:443` contract comment still omits shake/toast (backlog 43 known) — do not raise.
- mixin-contract gate: classMembers() regex requires `^  name(` i.e. 2-space indent methods; classes inside other classes? Check for prototype splices not via Object.assign (e.g., `X.prototype.y =`, defineProperties, `Object.assign(X, ...)`), `this.foo = fn` closures assigned onto other objects, `G.x = fn` callback contracts (bindWorld) — implicit contracts not in mixin-contract.mjs.
- Gate derives `this.x` reads by regex over text, including inside strings/comments? Check.
- Error handling: count catch blocks. Look for silent catches (known: item 52 lighting.js). Find others new.
- `js/main.js:223` `pay:Promise.resolve(pay).catch(()=>null)` — camp.award may return a promise; check.
- `js/main.js:577` block; globals window.__game/__pad/__camp — test hooks.
- `js/main.js:576` `installPhone(G,canvas,opt,pause)` — globals.
- main.js functions read globals G/pad/camp/opt/store directly (module-level singletons) — state ownership: how many modules hold mutable module-level state shared? e.g. `quiet` in ascent.js, `forwards`?
- duplicated logic candidates: HUD `set`/`txt` `_v` caching pattern vs markers.js; `clamp(n / 500)` vs clamp(v,...); dedupe `opts` diff tables `[.75,1,1.35]` repeated in main.js 130/132/134 and campaign? Search for `[.75, 1, 1.35]` / `[.6, 1, 1.45]` / `[.7, 1, 1.35]`.
- `[.5,.7,1.05]` etc difficulty tables duplicated between main.js and duel.js/campaign.js?
- `progress()` goal types list duplicated: main.js:306 `['rival','boss'].includes`, main.js:225, campaign.js checks? Check where goal types are enumerated.
- `scenario()` place map duplicated with index.html option values and worlds/biome lists?
- LEAK colors main.js:61 vs flood.js/underground.js water colors?
- `_a/_b/_c/_d` shared scratch V3 at module level in main.js AND used across functions that can interleave (onImpact uses _a inside a loop calling fx.dust; cam uses _a/_b/_c; frame uses _a for sun then cam() reuses _a — check ordering bugs). Also other modules have their own scratch V3 — shared mutable module scratch across await boundaries (load() has awaits, bindWorld closures) — find a real reentrancy bug if any.
- `main.js:159` `un.boom = (p, r) => { this.blast(p, r, 130, this.player, {}); }` — arity mismatch? blast signature check (combat.js).
- main.js:150 onImpact uses this.fx ... ok.
- main.js:582 wireMenus 90 lines of `$('x').onclick = ...` — menu code touches opt/save/show/G — split suggestion overlaps 42; find specific thing that makes a change harder: `busy` flag vs `G.loading` two flags; `G.state` string machine values 'menu','play','pause','end','title' set from two places.
- Dead exports candidate list from deadexp.mjs: campaign COSTS/fresh/further; combat COST; moves PRICE; title NAME/glyph; sky PHOTOS; real RN/coord; streetGraph/fitServices; detail pad; pad bindings; cast WIDE/decode; ascent seconds; lineage height; landmarks near/quad/ring; layout-grid mainKeys; saves browserCampaign/cloud imported by main so fine; surfaces LAYERS/TEX_MAX/LAYER_DEFS used by tests; hero `install` exported in 6 fighter modules but never imported (check how titans.js uses them — maybe dynamic import() or side-effect import); boss.js Boss unused (makeBoss used?) — verify each by reading.
- `warmHeld` exported but only used in creature.js + test (known item 3 closed-ish).
- Check unused local declarations (dead code inside files): look for functions defined never called, e.g. in main.js `saveIssue`, `drawPad`, `litPad`, ... all used? `Game.prototype.call` used? `this.callN`? `this.ending`? Check.
- Check `this.gpuMs`, `this.gpuFrame` usage (item 19 dead GPU timer — still open, don't restate).
- Check duplicate DOM id lookups / two sources of truth for quality: QUAL in main.js vs presets elsewhere (render.js bufferSize uses q) — options.js validates quality keys.
- State ownership: `opt` mutated directly from many files? grep `opt\.` in other js files.
- window.__game used by devtools/tests, and by game code? grep.
