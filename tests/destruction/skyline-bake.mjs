// The skyline bake: the cheap form skyline() uses must be the same function as the four-corner,
// every-ring scan it replaced, and the bake must actually be cheaper for it.
// node skyline-bake.mjs <checkout> [--record]
//
// Backlog item 30 said js/crowd.js re-bakes the skyline whenever the camera moves and that
// skyline() refills the whole 512x46 array every time. The first half of that item was already
// settled -- the 2.2 / .99985 thresholds are correct and raising them is a correctness
// regression, recorded at crowd.js:133-147. This gate covers the second half, which is about
// how much each bake costs rather than how often one happens.
//
// The bake now does three things it did not do before, and this file pins all three:
//   1. two atan2 per volume instead of four -- a box the camera is not inside is bounded by
//      exactly two of its four corners, and which two depends only on which side of the box the
//      camera is on;
//   2. the titan cut is gated on the cheap bound (W+D)/2 before the exact hypot(W,D)/2, which is
//      safe because (W+D)/2 >= hypot(W,D)/2 for every W, D the game can build;
//   3. the carry pass walks only the rings a volume actually landed in, and the rings above the
//      highest of them are filled with one copyWithin each.
// Each is exact rather than approximate, so the gate can demand bit-identical output rather than
// a tolerance. It re-derives the old algorithm here, verbatim, and compares the two against the
// same worlds and camera paths -- so it is the change under test that is measured, not a
// paraphrase of it.
//
// The cost half is deliberately a comparison inside one process rather than a wall-clock budget:
// this machine and the build agents share a CPU, and a fixed millisecond ceiling fails under
// load while passing alone (see tests/README.md on transform-stall.mjs). The gate instead
// requires the new bake to be faster than the old one on the same data in the same run, which is
// the property that actually matters and is stable.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as T from 'three';

const root = process.argv[2];
if (!root) throw Error('Pass a trusted game directory');
const record = process.argv.includes('--record');
const three = import.meta.resolve('three');
registerHooks({resolve(s,c,n){const url=s==='three'?three:null;return url?{url,shortCircuit:true}:n(s,c);}});
globalThis.location = {search:''};

const crowdSrc = readFileSync(resolve(root, 'js/crowd.js'), 'utf8');
const {Sight} = await import(pathToFileURL(resolve(root, 'js/crowd.js')).href);
const rows = [], check = (name, pass, metrics={}) => rows.push({name, pass: !!pass, ...metrics});

// ---------------------------------------------------------------------------
// The shipped bake, transcribed verbatim from js/crowd.js as it stood before this change. It is
// the reference the live implementation is measured against. Keeping it here rather than
// importing an old file means the gate runs on any checkout with no history available.
const BINS = 512, TAU = Math.PI * 2, RING = 28, RINGS = 46;
function shippedSkyline(P) {
  const s = this.sky.fill(-1e9), {x: cx, y: cy, z: cz} = this, px = P ? P.pos.x - cx : 0, pz = P ? P.pos.z - cz : 0, pl = Math.hypot(px, pz) || 1, cut = P ? 46 * P.sc : 0;
  for (const b of this.W.buildings) { if (b.down) continue; for (const v of b.vols) {
    if (v.hurt || v.sculpt || v.hide || v.body || !v.base || v.H < 8) continue; const x0 = v.x - v.W / 2 - cx, x1 = v.x + v.W / 2 - cx, z0 = v.z - v.D / 2 - cz, z1 = v.z + v.D / 2 - cz; if (x0 < 6 && x1 > -6 && z0 < 6 && z1 > -6) continue;
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, far = Math.hypot(Math.max(-x0, x1), Math.max(-z0, z1)), ring = Math.ceil(far / RING); if (ring >= RINGS) continue;
    if (P) { const t = Math.max(0, Math.min(1, (mx * px + mz * pz) / (pl * pl))), e = Math.hypot(mx - px * t, mz - pz * t); if (e < cut + Math.hypot(v.W, v.D) / 2) continue; }
    const top = v.y + v.H - 1 - cy, nx = Math.max(0, x0, -x1), nz = Math.max(0, z0, -z1), e = top / (top > 0 ? far : Math.max(1, Math.hypot(nx, nz))), mid = Math.atan2(mx, mz); let lo = 0, hi = 0; for (let c = 0; c < 4; c++) { let a = Math.atan2(c & 1 ? x1 : x0, c & 2 ? z1 : z0) - mid; a -= Math.round(a / TAU) * TAU; if (a < lo) lo = a; if (a > hi) hi = a; }
    const i0 = Math.ceil((mid + lo) / TAU * BINS), i1 = Math.floor((mid + hi) / TAU * BINS) - 1, o = ring * BINS; for (let i = i0; i <= i1; i++) { const k = o + (i & BINS - 1); if (e > s[k]) s[k] = e; }
  } }
  for (let r = 1; r < RINGS; r++) for (let i = 0, o = r * BINS; i < BINS; i++, o++) if (s[o - BINS] > s[o]) s[o] = s[o - BINS];
}

// ---------------------------------------------------------------------------
// Deterministic worlds in exactly the shape skyline() reads. No browser, no game boot, no
// capture file: the gate has to run on a fresh checkout.
const rng = seed => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
function makeWorld(seed, n, o={}) {
  const r = rng(seed), buildings = [], spread = o.spread ?? 900;
  for (let i = 0; i < n; i++) {
    const nbv = 1 + Math.floor(r() * (o.volsPerBuilding ?? 3)), vols = [];
    for (let k = 0; k < nbv; k++) {
      const nx = 1 + Math.floor(r() * 13), ny = 2 + Math.floor(r() * 40), nz = 1 + Math.floor(r() * 13);
      vols.push({
        x: (r() * 2 - 1) * spread, y: o.yVar ? r() * o.yVar : 0, z: (r() * 2 - 1) * spread,
        W: nx * 5, H: ny * 4, D: nz * 5,
        base: r() > (o.noBaseRate ?? 0.1), hurt: r() < (o.hurtRate ?? 0.05),
        sculpt: r() < (o.sculptRate ?? 0.05), hide: r() < (o.hideRate ?? 0.05), body: r() < (o.bodyRate ?? 0.02),
      });
    }
    buildings.push({down: o.downRate ? r() < o.downRate : false, vols});
  }
  return {buildings, org: !!o.org, dead: 0};
}
const makePath = (seed, n, o={}) => { const r = rng(seed), p = [];
  for (let i = 0; i < n; i++) p.push({
    px: (r() * 2 - 1) * (o.spread ?? 500), py: 20 + r() * 120, pz: (r() * 2 - 1) * (o.spread ?? 500),
    qx: 0, qy: Math.sin((r() * 2 - 1) * Math.PI / 2), qz: 0, qw: Math.cos((r() * 2 - 1) * Math.PI / 2),
    fov: 50 + r() * 30, asp: 1.3 + r() * 1.0, dead: 0,
    plx: (r() * 2 - 1) * 400, ply: 0, plz: (r() * 2 - 1) * 400, sc: 0.7 + r() * 0.9,
  }); return p; };
const cam = f => { const c = new T.PerspectiveCamera(f.fov, f.asp, 1, 6000);
  c.position.set(f.px, f.py, f.pz); c.quaternion.set(f.qx, f.qy, f.qz, f.qw);
  c.updateMatrixWorld(true); c.updateProjectionMatrix(); return c; };
const P = f => ({pos: {x: f.plx, y: f.ply, z: f.plz}, sc: f.sc});

// ---------------------------------------------------------------------------
// 1 — the live bake produces the same 23552 floats as the four-corner every-ring bake, on
// worlds that exercise every branch: volumes in range and out of it, every flag that skips one,
// the near-camera box, buildings that are down, worlds with no volumes at all (hi < 0), and
// org worlds where the skyline never runs.
const scenes = [
  ['dense city 900b', 900, {spread: 700}],
  ['sparse 60b wide', 60, {spread: 2500}],
  ['tiny 3b', 3, {spread: 200}],
  ['empty 0b', 0, {}],
  ['all down 200b', 200, {downRate: 1}],
  ['cluster at the camera 300b', 300, {spread: 8}],
  ['giant buildings 250b', 250, {spread: 1200, yVar: 60, volsPerBuilding: 4}],
  ['half of everything skipped 600b', 600, {hurtRate: 0.5, sculptRate: 0.4, hideRate: 0.4, bodyRate: 0.3, noBaseRate: 0.4}],
  ['tall skyline 500b', 500, {spread: 600, yVar: 200}],
  ['org world 400b', 400, {org: true}],
  ['near/far mix 700b', 700, {spread: 1800, yVar: 80, downRate: 0.25}],
];
let totalBakes = 0, totalFloats = 0, diffFloats = 0, trigDiffs = 0;
const mismatched = [];
let seed = 4242;
for (const [label, n, o] of scenes) {
  const W = makeWorld(seed++, n, o), path = makePath(seed++, 180, {spread: 400});
  const live = new Sight(W), ref = new Sight(W);
  ref.skyline = shippedSkyline;
  let bakes = 0, bad = 0, tr = 0;
  for (const f of path) {
    const c1 = cam(f), c2 = cam(f), p = P(f);
    const d1 = live.look(c1, p), d2 = ref.look(c2, p);
    if (d1 !== d2) tr++;
    if (!d1 || !d2) continue;
    bakes++; totalFloats += live.sky.length;
    for (let j = 0; j < live.sky.length; j++) if (live.sky[j] !== ref.sky[j]) bad++;
  }
  totalBakes += bakes; diffFloats += bad; trigDiffs += tr;
  if (bad || tr) mismatched.push({label, bakes, diffFloats: bad, triggerDiffs: tr});
}
check('the cheap bake is bit-identical to the four-corner bake on every scene', diffFloats === 0 && trigDiffs === 0 && totalBakes > 1000,
  {scenes: scenes.length, bakes: totalBakes, floatsCompared: totalFloats, diffFloats, trigDiffs, mismatched});

// 2 — the same has to hold for hides(), which is the only thing that reads the array. A change
// that shifted a value would show up here even if the comparison above were somehow blind to it.
{
  const r = rng(20261230), probe = Array.from({length: 200}, () => [(r() * 2 - 1) * 700, r() * 160, (r() * 2 - 1) * 700, 1 + r() * 4]);
  let n = 0, diff = 0, hidden = 0;
  let s2 = 991;
  for (let k = 0; k < 6; k++) {
    const W = makeWorld(s2++, 400 + k * 130, {spread: 300 + k * 250, yVar: k * 30}), path = makePath(s2++, 140, {spread: 400});
    const live = new Sight(W), ref = new Sight(W);
    ref.skyline = shippedSkyline;
    for (const f of path) {
      const c1 = cam(f), c2 = cam(f), p = P(f);
      if (!live.look(c1, p) || !ref.look(c2, p)) continue;
      for (const q of probe) { n++; const a = live.hides(q[0], q[1], q[2], q[3]), b = ref.hides(q[0], q[1], q[2], q[3]); if (a) hidden++; if (a !== b) diff++; }
    }
  }
  check('hides() answers are unchanged on the new skyline', diff === 0 && n > 50000 && hidden > 100, {comparisons: n, divergences: diff, hiddenSamples: hidden});
}

// 3 — (W+D)/2 >= hypot(W,D)/2 for every W and D the game can build (nx,nz >= 1 cells of 5 m),
// which is what makes the cheap titan-cut gate safe rather than merely usually right.
{
  let violations = 0, worst = 1e9, pairs = 0;
  for (let nx = 1; nx <= 300; nx++) for (let nz = 1; nz <= 300; nz++) {
    const W = nx * 5, D = nz * 5, a = (W + D) / 2, b = Math.hypot(W, D) / 2; pairs++;
    if (a < b) violations++; else if (a / b < worst) worst = a / b;
  }
  check('(W+D)/2 never undercuts hypot(W,D)/2 on any buildable volume', violations === 0, {pairs, violations, worstMarginRatio: +worst.toFixed(6)});
}

// 4 — the two-corner selection itself, against the four-corner scan, on boxes sitting exactly on
// the boundaries where the branch is chosen. The camera is at the origin in these.
{
  const boxCorners = (x0, x1, z0, z1, out) => {
    if (x0 <= 0 && x1 >= 0) { if (z0 > 0) { out[0] = x0; out[1] = z0; out[2] = x1; out[3] = z0; } else { out[0] = x1; out[1] = z1; out[2] = x0; out[3] = z1; } }
    else if (z0 <= 0 && z1 >= 0) { if (x0 > 0) { out[0] = x0; out[1] = z1; out[2] = x0; out[3] = z0; } else { out[0] = x1; out[1] = z0; out[2] = x1; out[3] = z1; } }
    else if (x0 > 0) { if (z0 > 0) { out[0] = x0; out[1] = z1; out[2] = x1; out[3] = z0; } else { out[0] = x1; out[1] = z1; out[2] = x0; out[3] = z0; } }
    else if (z0 > 0) { out[0] = x0; out[1] = z0; out[2] = x1; out[3] = z1; } else { out[0] = x1; out[1] = z0; out[2] = x0; out[3] = z1; }
    return out;
  };
  const scan4 = (x0, x1, z0, z1) => { const mid = Math.atan2((x0 + x1) / 2, (z0 + z1) / 2); let lo = 0, hi = 0;
    for (let c = 0; c < 4; c++) { let a = Math.atan2(c & 1 ? x1 : x0, c & 2 ? z1 : z0) - mid; a -= Math.round(a / TAU) * TAU; if (a < lo) lo = a; if (a > hi) hi = a; } return [lo, hi]; };
  const two = (x0, x1, z0, z1) => { const o = boxCorners(x0, x1, z0, z1, new Float64Array(4)), mid = Math.atan2((x0 + x1) / 2, (z0 + z1) / 2);
    let a = Math.atan2(o[0], o[1]) - mid; a -= Math.round(a / TAU) * TAU;
    let b = Math.atan2(o[2], o[3]) - mid; b -= Math.round(b / TAU) * TAU;
    return a < b ? [a, b] : [b, a]; };
  const V = [-1000, -100, -10, -6, -5.9, -1, -0.5, 0, 0.5, 1, 5.9, 6, 10, 100, 1000];
  let cases = 0, bad = 0, used = 0;
  const cmp = (x0, x1, z0, z1) => {
    if (x1 < x0 || z1 < z0) return false;
    if (x0 < 6 && x1 > -6 && z0 < 6 && z1 > -6) return false;   // skyline() drops these before the corner scan
    cases++; used++;
    const a = scan4(x0, x1, z0, z1), b = two(x0, x1, z0, z1);
    if (a[0] !== b[0] || a[1] !== b[1]) bad++;
    return true;
  };
  // Every combination of exact boundary values, including boxes straddling the 6 m near-camera
  // threshold and the 0/0 side-of-the-camera boundaries where the branch is chosen.
  for (const x0 of V) for (const x1 of V) for (const z0 of V) for (const z1 of V) cmp(x0, x1, z0, z1);
  // Plus a large randomised sweep, so the claim does not rest on hand-picked boundaries alone.
  const r = rng(20261230);
  for (let i = 0; i < 200000; i++) {
    const cx = (r() * 2 - 1) * 2000, cz = (r() * 2 - 1) * 2000;
    const w = r() * r() * 400, d = r() * r() * 400;
    cmp(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2);
  }
  check('two bounding corners reproduce the four-corner lo/hi exactly', bad === 0 && used > 100000, {boxes: used, mismatches: bad});
}

// 5 — the source itself still carries the shape this gate proved. Without this, a revert of
// js/crowd.js would leave checks 1-4 passing, because they compare the live code against a
// transcription and a transcription can agree with anything. These are the three changes.
{
  check('skyline() no longer scans four corners', !/for \(let c = 0; c < 4; c\+\+\)/.test(crowdSrc), {fourCornerScanStillPresent: /for \(let c = 0; c < 4; c\+\+\)/.test(crowdSrc)});
  check('skyline() bounds a box with two corners', crowdSrc.includes('C[0] = X0; C[1] = Z0'), {twoCornerSelectionPresent: crowdSrc.includes('C[0] = X0; C[1] = Z0')});
  check('the carry pass is limited to the rings that were written', /copyWithin\(r \* BINS, hb, hb \+ BINS\)/.test(crowdSrc), {rangeLimitedCarryPresent: /copyWithin\(r \* BINS, hb, hb \+ BINS\)/.test(crowdSrc)});
  check('the titan cut is gated on the cheap bound first', /cut \+ \(v\.W \+ v\.D\) \/ 2 && e < cut \+ Math\.hypot\(v\.W, v\.D\) \/ 2/.test(crowdSrc), {cheapGatePresent: /cut \+ \(v\.W \+ v\.D\) \/ 2 && e < cut \+ Math\.hypot\(v\.W, v\.D\) \/ 2/.test(crowdSrc)});
  // The thresholds item 30 was originally about must be untouched: they are correct as they
  // stand and raising them is a correctness regression (crowd.js:133-147).
  check('the look() thresholds are unchanged', crowdSrc.includes('> 2.2 || Math.abs(this.q.dot(cam.quaternion)) < .99985'), {thresholdsIntact: crowdSrc.includes('> 2.2 || Math.abs(this.q.dot(cam.quaternion)) < .99985')});
}

// 6 — the point of the change: the bake is cheaper. Both implementations are timed in this one
// process, on the same worlds, interleaved, so machine load cancels out instead of failing the
// gate. Requires the new bake to be at least 5% faster on the median of each sample set.
{
  const med = a => { const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1]; };
  const time = (useShipped, W, path, reps) => { const out = [];
    for (let r = 0; r < reps; r++) { const s = new Sight(W); if (useShipped) s.skyline = shippedSkyline;
      for (const f of path) { const c = cam(f), p = P(f); if (s.look(c, p)) { const t0 = performance.now(); s.skyline(p); out.push(performance.now() - t0); } } }
    return out; };
  const set = [['dense 900b', makeWorld(31337, 900, {spread: 700}), makePath(31338, 120, {spread: 400})],
               ['small 111b', makeWorld(31339, 111, {spread: 500}), makePath(31340, 120, {spread: 400})]];
  const REPS = 12;
  for (const [label, W, path] of set) {
    for (let i = 0; i < 3; i++) { time(true, W, path, 1); time(false, W, path, 1); }   // warm the JIT
    const oldMs = [], newMs = [];
    for (let i = 0; i < REPS; i++) { oldMs.push(...time(true, W, path, 1)); newMs.push(...time(false, W, path, 1)); }
    const a = med(oldMs), b = med(newMs), pct = ((b - a) / a) * 100;
    check('the bake is faster than the four-corner bake — ' + label, pct <= -5 && oldMs.length > 200,
      {samples: oldMs.length, shippedMedianMs: +a.toFixed(5), currentMedianMs: +b.toFixed(5), deltaPct: +pct.toFixed(2)});
  }
}

const passed = rows.filter(r => r.pass).length;
console.log(JSON.stringify({passed, total: rows.length, rows}, null, 1));
if (!record) assert.equal(passed, rows.length);
