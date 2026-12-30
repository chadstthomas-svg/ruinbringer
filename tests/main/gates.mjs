// Four gates in js/main.js: Reduce flashes dims the hurt vignette the way it
// dims its sibling uniforms, the shadow snapshot reads its caster slots off the
// objects that own them, a full storage quota keeps the setting in memory
// instead of dropping it, and hiding the tab gives back only what the hide took.
// node gates.mjs <checkout>
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {method, lineWith} from '../lib/extract.mjs';

const root = process.argv[2];
if (!root) throw Error('Provide a trusted game checkout');
const main = readFileSync(resolve(root, 'js/main.js'), 'utf8');

// 1 — uHurt rides the same soften gate as uImp/uFlash/uWhite/uBreak/uGuard, and
// it still reads above zero so the vignette survives as a dimmed effect.
const line = lineWith(main, 'u.uHurt.value = play', 'js/main.js');
const hurt = line.match(/if\(soften\)u\.uHurt\.value\*=(\.\d+);/);
assert(hurt, 'uHurt is not gated by soften like its siblings');
const k = +hurt[1];
assert(k > 0 && k < 1, 'the soften gate must dim the vignette without blanking it: ' + hurt[1]);
assert(/if\(soften\)u\.uImp\.value\.z\*=/.test(line), 'uImp lost its soften gate on the same line');
assert(/if\(soften\)u\.uBreak\.value\.w\*=/.test(main), 'uBreak lost its soften gate');

// 2 — every caster slot is read off the object that owns it. The debris arrays
// are world fields (destruct.js:612); W.dm is only the InstancedMesh that draws
// them, so reading dp/da off it survives a still scene and throws on the first
// frame a chunk spawns.
//
// The body is now taken by locating the definition and counting its braces, not
// by searching for 'shadowMove()'. indexOf matched the this.shadowMove() call on
// line 327 rather than the definition on line 351, so renaming the definition left
// this gate passing while it examined a region that was not the method. It also
// depended on the literal text '// Reset the portrait lens' to know where to stop.
const shadow = method(main, 'shadowMove', 'js/main.js');
assert.equal(shadow.header, 'shadowMove() {', 'shadowMove was not extracted from its own definition: ' + shadow.header);
const body = shadow.body;
assert(/W\.da\[i\]/.test(body) && /W\.dp\[i \* 3 \+ 2\]/.test(body), 'debris slots must be read off the world');
assert(!/\bd\.da\[|\bd\.dp\[/.test(body), 'debris slots were read off W.dm, which has no arrays');
assert(/A\.meshes/.test(body) && /W\.phys\.list/.test(body) && /W\.props/.test(body), 'the army, body and prop casters left the snapshot');

// 7 — the store is rebuilt against a stand-in localStorage so the two failures
// can be told apart: a full quota and a blocked store both keep the value.
const def = lineWith(main, 'store = { get(k, d)', 'js/main.js');
const store = mode => {
  const data = new Map(), log = [], build = new Function('localStorage', def + '\nreturn store;');
  const ls = {
    getItem: k => data.has(k) ? data.get(k) : null,
    setItem: (k, v) => {
      if (mode === 'quota') { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; }
      if (mode === 'private') { const e = new Error('blocked'); e.name = 'SecurityError'; throw e; }
      data.set(k, String(v));
    },
  };
  const s = build(ls);
  const run = fn => { const warn = console.warn; console.warn = (...a) => log.push(a.join(' ')); try { return fn(); } finally { console.warn = warn; } };
  return {s, data, log, run};
};
{
  const {s, data, run} = store('ok');
  run(() => s.set('opt', {dim: true}));
  assert.deepEqual(s.get('opt', null), {dim: true}, 'a working write did not round-trip');
  assert.equal(data.size, 1, 'a working write should stay in localStorage');
}
{
  const {s, data, log, run} = store('quota');
  assert.doesNotThrow(() => run(() => s.set('opt', {dim: true})), 'a quota failure was thrown into the caller');
  assert.deepEqual(s.get('opt', null), {dim: true}, 'a quota failure dropped the setting');
  assert.equal(data.size, 0, 'a failed write must not look like a stored one');
  assert.equal(log.length, 1, 'a full quota should be reported once, not silently: ' + JSON.stringify(log));
}
{
  const {s, log, run} = store('private');
  assert.doesNotThrow(() => run(() => s.set('pad', {a: 1})), 'private mode was thrown into the caller');
  assert.deepEqual(s.get('pad', null), {a: 1}, 'private mode dropped the setting for the session');
  assert.equal(log.length, 0, 'private mode is the expected case and should stay quiet');
}

// 8 — hiding the tab takes the pause and the audio, and only what the hide took
// comes back: a pause the player already took is left alone.
const vis = lineWith(main, "addEventListener('visibilitychange'", 'js/main.js');
assert(/G\.pausedByHide = G\.state === 'play'/.test(vis), 'the pause the hide takes is not recorded');
assert(/if \(G\.pausedByHide\) pause\(\)/.test(vis), 'the hide does not pause the game');
assert(/G\.audio\.suspend\(true\)/.test(vis), 'hiding the tab does not suspend audio');
assert(/G\.pausedByHide = false/.test(vis), 'the recorded pause is not cleared on show');
assert(/if \(byUs && G\.state === 'pause'\) resume\(\)/.test(vis), 'showing the tab does not resume the pause it took');
assert(/else if \(G\.state !== 'pause'\) G\.audio\.suspend\(false\)/.test(vis), 'showing the tab leaves the audio suspended');
assert.equal((vis.match(/resume\(\)/g) || []).length, 1, 'the show branch must resume exactly once, behind the guard');
assert(/this\.pausedByHide = false/.test(main), 'pausedByHide is not initialised with its siblings');

console.log(JSON.stringify({hurtGate: k, slots: 'world fields', quota: 'memory+warn', private: 'memory', hide: 'pause+audio', show: 'guarded resume'}));
