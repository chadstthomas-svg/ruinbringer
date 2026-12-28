// Generated places: a new seed gives a new city, desert or hive every time.
import * as THREE from 'three';
import { rng, clamp, lerp, noise3, V3 } from './util.js';
import { STYLE as S, HALF, GN, PITCH, groundMaterial, waterMaterial, mountainMaterial } from './materials.js';
import { merge, CARS, carBody, busGeo, truckGeo, treeGeo, lampGeo, signalGeo, hydrantGeo, coverGeo, holeGeo, benchGeo, shardGeo, rockGeo } from './models.js';
import { BIOMES } from './worlds.js';
import { World, Volume, CX, CY, CZ } from './destruct.js';
import { KIT } from './real.js';
import { LOOK, paintCity, hue } from './cities.js';
import { SITES, raise, pitched } from './landmarks.js';
import { roofs, sandstone, scatter, place } from './detail.js';

const vol = (x, z, w, d, h, st, r, y = 0) => new Volume(x, y, z, Math.max(1, Math.round(w / CX)), Math.max(1, Math.round(h / CY)), Math.max(1, Math.round(d / CZ)), st, clamp(r(), .01, .99), y === 0);
function roofKit(v, r) { // plant rooms, ducts, tanks, masts
  const n = r.int(1, 4); for (let i = 0; i < n; i++) v.deco.push([r.range(-.3, .3) * v.W, r.range(-.3, .3) * v.D, r.range(2.5, 6), r.range(1.6, 3.6), r.range(2.5, 6), S.DECO, 0, r()]);
  if (r() < .3 && v.H > 40) { const x = r.range(-.2, .2) * v.W, z = r.range(-.2, .2) * v.D, h = r.range(12, 30); v.deco.push([x, z, .9, h, .9, S.DECO, 0, .7], [x, z, 2.2, .5, 2.2, S.DECO, h * .6, .7]); }
}
// ---------- facades: ledges, piers, fins, balconies, awnings, fire escapes ----------
const _e = new THREE.Euler(), FACE = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function dress(v, r, g = {}) {
  const { W, H, D, nx, ny, nz, trim } = v, L = g.look, st = v.style, kt = v.seed * 7.7 % 1, stone = st === S.BRICK ? .12 : v.seed; if ((st > S.METAL && st !== S.SAND) || H < 6) return;
  // a box on a face: u along it, y up, w wide, h high, d deep, out from the wall
  const on = (f, u, y, w, h, d, out) => FACE[f][0] ? [FACE[f][0] * (W / 2 + out), y, u, d, h, w] : [u, y, FACE[f][1] * (D / 2 + out), w, h, d], len = f => FACE[f][0] ? D : W;
  const cell = (f, u, j) => { const i = clamp(Math.floor((u + len(f) / 2) / 5), 0, (FACE[f][0] ? nz : nx) - 1); j = clamp(j, 0, ny - 1); return FACE[f][0] ? v.idx(FACE[f][0] > 0 ? nx - 1 : 0, j, i) : v.idx(i, j, FACE[f][1] > 0 ? nz - 1 : 0); };
  const band = (y, h, d, out, j, s, sd) => { for (let f = 0; f < 4; f++) trim.push({ b: on(f, 0, y, len(f) + (FACE[f][0] ? 0 : (out + d / 2) * 2), h, d, out), st: s, seed: sd, j }); };
  if (st === S.SAND) return sandstone(v, { on, band, cell, len });
  const top = !v.kids.length, cap = st === S.GLASS || st === S.METAL ? S.FIN : S.TRIM; if (!v.roofK) band(H + .45, 1.3, .4, -.2, ny - 1, cap, stone); // parapet
  if (st === S.METAL) return;
  if (st === S.GLASS) {
    if (v.seed * 13.3 % 1 < .55) for (let f = 0; f < 4; f++) for (let u = -len(f) / 2; u <= len(f) / 2 + .1; u += 5) trim.push({ b: on(f, u, H / 2, .22, H, .5, .2), st: S.FIN, seed: v.seed, tall: true });
    if (v.seed * 5.9 % 1 < .5) for (let j = 6 + r.int(0, 4); j < ny - 2; j += r.int(6, 11)) band(j * 4 + .1, 1.1, .5, .2, j, S.FIN, v.seed);
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) trim.push({ b: [a * W / 2, H / 2, b * D / 2, .7, H, .7], st: S.FIN, seed: v.seed, tall: true });
    if (v.base) { const f = r.int(0, 3); trim.push({ b: on(f, 0, 4.3, 9, .35, 4, 2), st: S.FIN, seed: .9, cell: cell(f, 0, 1) }, { b: on(f, -3.8, 2.1, .3, 4.2, .3, 3.6), st: S.FIN, seed: .9, cell: cell(f, 0, 0) }, { b: on(f, 3.8, 2.1, .3, 4.2, .3, 3.6), st: S.FIN, seed: .9, cell: cell(f, 0, 0) }); }
    return;
  }
  band(H - .3, .55, 1.0, .5, ny - 1, S.TRIM, stone); band(H - .85, .5, .6, .3, ny - 1, S.TRIM, stone); if (v.base && ny > 2) band(4.15, .45, .5, .2, 1, S.TRIM, stone); if (ny > 6) band((ny - 2) * 4, .3, .4, .15, ny - 2, S.TRIM, stone);
  if (v.base) for (let f = 0; f < 4; f++) trim.push({ b: on(f, 0, .5, len(f) + .5, 1, .3, .1), st: S.TRIM, seed: stone, j: 0 });
  if ((L ? v.seed * 3.7 % 1 < L.pier : kt > .5) && ny < 26) for (let f = 0; f < 4; f++) for (let u = -len(f) / 2; u <= len(f) / 2 + .1; u += st === S.STONE ? 5 : 10) trim.push({ b: on(f, clamp(u, -len(f) / 2 + .4, len(f) / 2 - .4), H / 2, .8, H, .35, .12), st: S.TRIM, seed: stone, tall: true });
  if (L && st === S.STONE && H < 60) for (const j of L.rows) if (j < ny - (v.roofK ? 0 : 1)) for (let f = 0; f < 4; f++) trim.push({ b: on(f, 0, j * 4 + .05, len(f) + (FACE[f][0] ? 0 : 1.8), .24, 1, .4), st: S.TRIM, seed: stone, j }, { b: on(f, 0, j * 4 + .65, len(f) + (FACE[f][0] ? 0 : 1.8), 1, .1, .86), st: S.RAIL, seed: .3, j });
  if (!v.base) return; const home = r(), rail = L ? S.RAIL : S.FIN;
  if (L && L.sign && H > 7 && H < 90 && r() < L.sign * .85) for (let n = r.int(1, 3); n--;) { const f = r.int(0, 3), u = r.pick([-1, 1]) * (len(f) / 2 - r.range(.6, 3)), h = Math.min(H - 5, r.range(5, 15)), y = 4 + h / 2 + r() * Math.max(0, Math.min(8, H - h - 5)); trim.push({ b: on(f, u, y, .4, h, 1.9, 1.15), st: S.HUE, seed: hue('k' + r.int(0, 5)), cell: cell(f, u, Math.floor(y / 4)) }); }
  if (ny >= 4 && ny <= 24 && home < (L ? L.balc : g.old > .5 ? .3 : .22)) for (const f of [r.int(0, 1) * 2, 1 + r.int(0, 1) * 2]) { const m = Math.floor(len(f) / 10); for (let j = 1; j < Math.min(ny - 1, 16); j++) for (let k = 0; k < m; k++) { const u = -len(f) / 2 + 5 + k * 10, c = cell(f, u, j), y = j * 4; trim.push({ b: on(f, u, y + .1, 3.8, .22, 1.5, .75), st: S.TRIM, seed: stone, cell: c }, { b: on(f, u, y + .7, 3.8, 1, .07, 1.46), st: rail, seed: .3, cell: c }); } }
  else if (st === S.BRICK && ny >= 3 && ny <= 12 && (L ? r() < L.escape : home < .75)) { // iron fire escape
    const f = r.int(0, 3), u = r.range(-.25, .25) * len(f); for (let j = 1; j < ny; j++) { const c = cell(f, u, j), y = j * 4; trim.push({ b: on(f, u, y, 4.6, .1, 1.3, .65), st: S.FIN, seed: .2, cell: c }, { b: on(f, u, y + 1, 4.6, .06, .06, 1.28), st: S.FIN, seed: .2, cell: c }, { b: on(f, u, y + .5, 4.6, .05, .05, 1.28), st: S.FIN, seed: .2, cell: c }); if (j > 1) { const q = new THREE.Quaternion().setFromEuler(FACE[f][0] ? _e.set(j & 1 ? .82 : -.82, 0, 0) : _e.set(0, 0, j & 1 ? -.82 : .82)); trim.push({ b: on(f, u, y - 2, .5, 5.2, .1, .8), st: S.FIN, seed: .2, cell: c, rot: q }); } }
  }
  if (H < 90) for (let f = 0; f < 4; f++) if (r() < (L ? L.awn : .62)) { const sd = r(), sg = FACE[f][0] || -FACE[f][1], q = new THREE.Quaternion().setFromEuler(FACE[f][0] ? _e.set(0, 0, -sg * .42) : _e.set(-sg * .42, 0, 0)); for (let u = -len(f) / 2 + 2.5; u < len(f) / 2; u += 5) if (r() < .72) trim.push({ b: on(f, u, 3.35, 4.3, .1, 1.7, .78), st: S.AWNING, seed: sd, cell: cell(f, u, 0), rot: q }); }
  if (H < 60) for (let n = Math.round(r.int(2, 9) * (L ? L.ac : 1)); n > 0; n--) { const f = r.int(0, 3), u = (r.int(0, Math.max(0, len(f) / 2.5 - 1)) + .5) * 2.5 - len(f) / 2, j = r.int(1, ny - 1); trim.push({ b: on(f, u, j * 4 + .7, .95, .6, .55, .28), st: S.FIN, seed: .8, cell: cell(f, u, j) }); }
}
function tower(r, x, z, w, d, h, st) {
  const v = [vol(x, z, w, d, h, st, r)], a = v[0];
  if (h > 70 && r() < .6) { // setbacks
    const f = r.range(.45, .7); v[0] = vol(x, z, w, d, h * f, st, r); let w2 = v[0].W - 10, d2 = v[0].D - 10, y = v[0].H;
    if (w2 >= 10 && d2 >= 10) { const m = vol(x, z, w2, d2, h * (1 - f) * r.range(.6, 1), st, r, y); m.seed = v[0].seed; v.push(m); y += m.H; if (w2 >= 20 && d2 >= 20 && r() < .6) { const t = vol(x, z, w2 - 10, d2 - 10, r.range(12, 36), st, r, y); t.seed = m.seed; v.push(t); } }
  }
  roofKit(v[v.length - 1], r); return v;
}

// real: what gather() found for this world: { land, city, kit }, each of them possibly null.
export function buildWorld(scene, sc, seed, q, renderer, real = {}) {
  const g0 = sc.gen || {}, bio = BIOMES[sc.biome] || null, r = rng(seed), W = new World(scene, q, sc.kind === 'alien' ? true : g0.mesa ? 'rock' : false), kind = sc.kind, gk = kind === 'desert' && bio && sc.biome !== 'dunes' ? 3 : { city: 0, desert: 1, alien: 2 }[kind], coast = !!sc.coast; const add0 = W.add.bind(W); let tops = null, g1 = g0, LK = null; W.add = (v, o = {}) => { v.forEach((a, i) => { if (i) a.parent = v[i - 1]; }); if (!o.ghost) v.forEach((a, i) => { a.kids = v[i + 1] ? [v[i + 1]] : []; if (!a.sculpt) { dress(a, r, g1); roofs(a, q.phys < 200, LK); if (a.roofK) pitched(a, a.roofK, LK, r); } a.kids = []; if (tops) a.trim = a.trim.filter(t => { if (!t.b) return true; const i = Math.floor((a.x + t.b[0] * 1.02 + HALF) / 5), k = Math.floor((a.z + t.b[2] * 1.02 + HALF) / 5); return i < 0 || k < 0 || i > 255 || k > 255 || (Math.abs(t.b[0]) < a.W / 2 && Math.abs(t.b[2]) < a.D / 2) || tops[k * 256 + i] < a.y + t.b[1]; }); }); v.forEach(a => { a.parent = null; }); return add0(v, o); }; W.kind = kind; W.coast = coast; if (sc.stage) W.fine = 1800;
  const gd = W.gd, T = HALF * 2 / GN, L = real.land, rl = rng(seed ^ 0x51ab7), la = rl() * 6.283, lc = Math.cos(la), ls = Math.sin(la); let parks = new Set();
  // real terrain, turned to a random side: metres on the ground per 30 m of the survey, then height 0..1
  const relief = (x, z, m) => L.at(L.n / 2 + (x * lc - z * ls) / m, L.n / 2 + (x * ls + z * lc) / m);
  // base terrain
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
    const x = (i + .5) * T - HALF, z = (j + .5) * T - HALF, o = (j * GN + i) * 4, R = Math.hypot(x, z); let h = 0;
    if (kind === 'desert') { const k = clamp((R - 345) / 190); h = k * k * ((L ? relief(x, z, 13) * 66 : noise3(x * .011, 2, z * .008) * 52) + noise3(x * .03, 7, z * .03) * 5) + noise3(x * .02, 1, z * .02) * .8; }
    if (kind === 'alien') { const k = clamp((R - 360) / 140); h = k * k * (L ? relief(x, z, 13) * 46 : noise3(x * .012, 2, z * .012) * 34) + noise3(x * .03, 1, z * .03) * 1.5 - .5; }
    if (coast && x > 436) h = -14; gd[o] = h;
  }
  const props = { car: [], bus: [], truck: [], tree: [], lamp: [], signal: [], hydrant: [], manhole: [], hole: [], bench: [], rock: [], shard: [] };
  const target = (v, name) => { const b = W.add(v, { target: name }); return b; };
  const reactor = (x, z) => { const a = vol(x, z, 40, 40, 12, S.METAL, r), c = vol(x, z, 25, 25, 44, S.REACTOR, r, 12), t = vol(x, z, 15, 15, 12, S.REACTOR, r, 56); roofKit(a, r); return target([a, c, t], 'reactor'); };

  const spots = [], lawns = []; // where street furniture may stand: kerb points facing the pavement, and open grass
  const RC = kind === 'city' && !coast ? real.city : null, wildAt = (x, z) => bio && bio.wild ? noise3(x * .019 + 7, 3, z * .019) < bio.wild : false, wilds = () => { if (bio && bio.wild) for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const x = (i + .5) * T - HALF, z = (j + .5) * T - HALF; if (wildAt(x + noise3(x * .1, 9, z * .1) * 22, z)) gd[(j * GN + i) * 4 + 3] = 1; } };
  if (RC) { LK = LOOK[RC.key] || null; g1 = { ...g0, look: LK }; } paintCity(LK);
  const PAINT = [0xd4d5d6, 0xc8c9ca, 0x101113, 0x17181a, 0x6d7277, 0x8f9498, 0x7a0f0c, 0x12305a, 0x1d3b33, 0x2b2f33, 0xa8abad, 0x54382a, 0xc9b98f], KINDS = Object.entries(CARS).flatMap(([k, c]) => Array(Math.round(c.n * 50)).fill(k));
  const skyline = () => { if (LK) return farCity(); for (let n = 0; n < 420; n++) { const a = r() * 6.283, d = r.range(700, 1900), x = Math.round(Math.cos(a) * d / PITCH) * PITCH + r.range(-16, 16), z = Math.round(Math.sin(a) * d / PITCH) * PITCH + r.range(-16, 16); if (Math.max(Math.abs(x), Math.abs(z)) < HALF + 34 || (coast && x > 380)) continue; const h = r.range(14, 60) + (r() < .15 ? r.range(20, 110) : 0); W.add([vol(x, z, r.int(5, 8) * 5, r.int(5, 8) * 5, h * (RC ? 1.1 - RC.old * .7 : Math.min(1.2, sc.tall || 1)), st2(r, h), r)], { ghost: true }); } };
  if (RC) realCity();
  if (kind === 'city' && !RC) {
    const tset = new Set(); if (sc.targets) while (tset.size < sc.targets) { const i = r.int(-4, coast ? 3 : 4), k = r.int(-4, 4); if (Math.abs(i) + Math.abs(k) > 2) tset.add(i + ',' + k); }
    wilds();
    const old = g0.old ?? .3, parkP = g0.park || .075, marks = []; for (let n = 0; n < (g0.land ?? 1); n++) marks.push(r.int(-3, coast ? 2 : 3) + ',' + r.int(-3, 3)); const trees = (x, z, n, R = 31) => { for (let k = 0; k < n * ((bio && bio.trees) || 1); k++) props.tree.push({ x: x + r.range(-R, R), z: z + r.range(-R, R), r: r() * 6, s: r.range(1.3, 2.5) }); };
    const landmark = (x, z) => { const t = r(); if (t < .34) { const h = r.range(100, 150), a = vol(x, z, 20, 20, h, S.STONE, r), b = vol(x, z, 40, 40, 12, S.GLASS, r, a.H), c = vol(x, z, 25, 25, 8, S.GLASS, r, a.H + b.H), d = vol(x, z, 5, 5, 48, S.METAL, r, a.H + b.H + c.H); W.add([a, b, c, d]); trees(x, z, 8, 34); }
      else if (t < .67) { const v = []; let y = 0; const sd = r(); for (let w = 65; w >= 15; w -= 10) { const a = vol(x, z, w, w, r.range(14, 34), S.STONE, r, y); a.seed = sd; v.push(a); y += a.H; } W.add(v); }
      else { for (const s of [-1, 1]) { W.add([vol(x, z + s * 27.5, 65, 15, 24, S.GLASS, r)]); W.add([vol(x + s * 27.5, z, 15, 40, 24, S.GLASS, r)]); } W.paint(x, z, 34, (o, d, a, b) => { const px = (a + .5) * T - HALF - x, pz = (b + .5) * T - HALF - z; if (Math.max(Math.abs(px), Math.abs(pz)) < 20) gd[o + 3] = 1; }); } };
    const N = 6, cxr = r.range(-1.5, 1.5), czr = r.range(0, 2);
    for (let i = -N; i <= N; i++) for (let k = -N; k <= N; k++) {
      const x = i * PITCH, z = k * PITCH; if (coast && x > 400 || (sc.stage && Math.abs(i) < 4 && k > -5)) continue; const R = Math.hypot(i - cxr, k - czr), core = clamp(1 - R / 6.4);
      if (tset.has(i + ',' + k)) { reactor(x, z); for (const [a, b] of [[-26, -26], [26, 26]]) W.add([vol(x + a, z + b, 15, 15, r.range(8, 16), S.METAL, r)]); continue; }
      if (marks.includes(i + ',' + k) && !(i === 0 && k === -2)) { landmark(x, z); continue; }
      if (r() < parkP && core < .85) { W.paint(x, z, 60, (o, d, a, b) => { const px = (a + .5) * T - HALF - x, pz = (b + .5) * T - HALF - z; if (Math.max(Math.abs(px), Math.abs(pz)) < 35) gd[o + 3] = 1; }); parks.add(i + ',' + k); lawns.push([x, z, 30]); trees(x, z, 16); for (let n = 0; n < 6; n++) props.bench.push({ x: x + r.range(-28, 28), z: z + r.range(-28, 28), r: r() * 6, s: 1.1 }); continue; }
      if (bio && bio.trees > 1) trees(x, z, 2.2, 36); if (g0.dens < 1 && r() > g0.dens) { trees(x, z, 5); continue; }
      if (r() < old * .6) { // old quarter: a ring of houses round a yard
        const h = r.range(14, 30) * (.7 + core * .8), sb = r.pick([S.BRICK, S.BRICK, S.STONE]); for (const s of [-1, 1]) { for (const q of [-1, 1]) W.add([vol(x + q * 17.5, z + s * 22.5, 30, 20, h * r.range(.8, 1.25), r() < .7 ? sb : S.BRICK, r)]); W.add([vol(x + s * 25, z, 15, 20, h * r.range(.7, 1.1), sb, r)]); } if (r() < .6) props.tree.push({ x, z, r: r() * 6, s: 2 }); continue; }
      const type = r(), H = () => { const b = 16 + core ** 1.7 * 205 * r.range(.4, 1.2) + r.range(0, 24); return Math.min(b * (sc.tall || 1), 225); };
      const st = h => r() < old * .5 ? r.pick([S.BRICK, S.STONE]) : h > 75 ? (r() < .62 ? S.GLASS : S.STONE) : h > 32 ? r.pick([S.GLASS, S.STONE, S.STONE, S.BRICK]) : r.pick([S.BRICK, S.BRICK, S.STONE]);
      if (g0.ind ? r() < g0.ind : sc.industrial && i >= 2 && r() < .6) { for (const [a, b] of [[-17, 0], [18, 0]]) { const v = vol(x + a, z + b, 30, 65, r.range(12, 24), S.METAL, r); roofKit(v, r); W.add([v]); } continue; }
      if (type < .2 && core > .25) { const h = H() * 1.1, p = vol(x, z, 65, 65, 16, r() < .5 ? S.STONE : S.GLASS, r), t = tower(r, x, z, 40, 40, h, st(h)); t[0].base = false; t.forEach(v => { v.y += p.H; }); W.add([p, ...t]); }
      else if (type < .5) { const ax = r() < .5; for (const s of [-1, 1]) { const h = H(); W.add(tower(r, x + (ax ? s * 17.5 : 0), z + (ax ? 0 : s * 17.5), ax ? 30 : 50 + r.int(0, 2) * 5, ax ? 50 + r.int(0, 2) * 5 : 30, h, st(h))); } }
      else for (const a of [-1, 1]) for (const b of [-1, 1]) { if (r() < .06) continue; const h = H() * r.range(.6, 1.05); W.add(tower(r, x + a * 17.5, z + b * 17.5, 30, 30, h, st(h))); }
    }
    const inW = x => coast && x > 425;
    const kinds = KINDS; for (let n = 0; n < 330; n++) { const l = r.int(-6, 5) * PITCH + PITCH / 2, a = r.range(-600, 600), s = r() < .5 ? 1 : -1, lane = r.pick([1.8, 5.2]) * s, ns = r() < .5, x = ns ? l + lane : a, z = ns ? a : l + lane; if (inW(x)) continue; const c = { x, z, r: ns ? (s > 0 ? Math.PI : 0) : (s > 0 ? Math.PI / 2 : -Math.PI / 2), c: r.pick(PAINT) }; const t = r(); if (t < .05) { c.c = r.pick([0xb02318, 0xe7e2d2, 0x1f5a8a]); props.bus.push(c); } else if (t < .11) { c.c = r.pick([0xc9c9c4, 0x8c1a12, 0x1d4a7a, 0xd9a521]); props.truck.push(c); } else { c.t = r.pick(kinds); if (c.t === 'sedan' && r() < .22) c.c = 0xe0a010; props.car.push(c); } }
    for (let n = 0; n < 150; n++) { const l = r.int(-6, 5) * PITCH + PITCH / 2, a = r.int(-60, 60) * 9.5, off = Math.abs(((a + 48) % 96 + 96) % 96 - 48), s = r() < .5 ? 1 : -1, ns = r() < .5, x = ns ? l + s * 8.6 : a, z = ns ? a : l + s * 8.6; if (off > 32 || inW(x)) continue; props.car.push({ x, z, r: ns ? (s > 0 ? Math.PI : 0) : (s > 0 ? Math.PI / 2 : -Math.PI / 2), c: r.pick([0xd4d5d6, 0x101113, 0x6d7277, 0x7a0f0c, 0x12305a, 0x8f9498]), t: r.pick(kinds) }); } // parked at the kerb
    for (let i = -6; i < 6; i++) for (let k = -6; k < 6; k++) { const x = i * PITCH + 48, z = k * PITCH + 48; if (inW(x + 14)) continue; props.signal.push({ x: x + 11.6, z: z + 11.6, r: Math.PI }, { x: x - 11.6, z: z - 11.6, r: 0 }); if (r() < .8) props.hydrant.push({ x: x + 13, z: z - 17, r: 0 }); for (const [a, b] of [[4.6, 30], [4.6, 66], [30, 4.6], [66, 4.6]]) { const m = { x: x + a, z: z + b, r: r() * 6 }; if (inW(m.x)) continue; props.manhole.push(m); props.hole.push({ ...m }); } }
    for (let i = -6; i < 6; i++) for (let k = -13; k <= 13; k++) { const l = i * PITCH + PITCH / 2, a = k * 48 + 24 - (k & 1 ? 8 : 0); if (Math.abs(((a + 48) % 96 + 96) % 96 - 48) > 34 || Math.abs(a) > 610) continue; if (!inW(l + 11)) { props.lamp.push({ x: l + 11.2, z: a, r: Math.PI }); if (!wildAt(l, a) && r() < .3) props.bench.push({ x: l - 13.4, z: a - 6, r: Math.PI / 2, s: 1.1 }); if (r() < .6) props.tree.push({ x: l - 12.3, z: a + 5, r: r() * 6, s: r.range(.9, 1.5) }); } if (!inW(a)) props.lamp.push({ x: a, z: l + 11.2, r: Math.PI / 2 }); }
    for (let i = -6; i < 6; i++) for (let a = -606; a <= 606; a += 12) { if (Math.abs(((a + 48) % 96 + 96) % 96 - 48) > 30) continue; const l = i * PITCH + 48; for (const s of [-1, 1]) { if (!inW(l + s * 15)) spots.push([l + s * 10, a, s, 0, 10]); if (!inW(a)) spots.push([a, l + s * 10, 0, s, 10]); } }
    skyline(); // beyond the battlefield
  }
  if (kind === 'desert') {
    const pyramid = (x, z, n, step) => { const v = []; let y = 0; for (let w = n; w > 0; w -= step) { const a = vol(x, z, w * 5, w * 5, 8, S.SAND, r, y); a.seed = .4; v.push(a); y += a.H; } W.add(v); };
    pyramid(-150, 170, 24, 2); pyramid(120, 250, 18, 2); pyramid(250, 90, 14, 2); pyramid(-300, -170, 16, 2);
    for (const s of [-1, 1]) for (let k = 0; k < 9; k++) { const c = vol(s * 30, -40 + k * 24, 10, 10, 44, S.SAND, r); c.deco.push([0, 0, 14, 3, 14, S.SAND, 0, .3]); W.add([c]); }
    for (const [x, z] of [[-60, -80], [60, -80], [-60, 200], [60, 200]]) W.add([vol(x, z, 15, 15, 56, S.SAND, r), vol(x, z, 5, 5, 16, S.SAND, r, 56)]);
    W.add([vol(0, 300, 100, 45, 36, S.SAND, r), vol(0, 300, 60, 30, 20, S.SAND, r, 36), vol(0, 300, 30, 20, 12, S.SAND, r, 56)]);
    for (let n = 0; n < 70; n++) { const x = r.range(-330, -80), z = r.range(-120, 100); W.add([vol(Math.round(x / 26) * 26, Math.round(z / 26) * 26, r.int(2, 4) * 5, r.int(2, 4) * 5, r.int(2, 5) * 4, S.SAND, r)]); }
    for (let n = 0, t = 0; n < (g0.mesa || 0) && t < 400; t++) { // spires of living rock
      const a = r() * 6.283, d = r.range(150, 480), x = Math.cos(a) * d, z = Math.sin(a) * d; if ((Math.abs(x) < 90 && z > -90 && z < 340) || Math.hypot(x, z + 170) < 80 || W.buildings.some(b => x > b.x0 - 30 && x < b.x1 + 30 && z > b.z0 - 30 && z < b.z1 + 30)) continue; n++; const v = []; let w = r.int(5, 9) * 5, y = 0, h = r.range(30, 60); const sd = r(); while (w >= 10 && v.length < 4) { const q = vol(x + (y ? r.range(-2, 2) : 0), z + (y ? r.range(-2, 2) : 0), w, w * r.range(.8, 1.2), h, S.ROCK, r, y); q.seed = sd; v.push(q); y += q.H; h *= r.range(.5, .85); w -= r.int(1, 2) * 5; } W.add(v); }
    // army base
    for (let i = 0; i < 4; i++) { const v = vol(150 + i * 46, -200, 35, 60, 20, S.METAL, r); roofKit(v, r); W.add([v]); }
    for (let i = 0; i < 6; i++) W.add([vol(130 + i * 34, -110, 15, 15, 28 + (i % 3) * 8, S.METAL, r)]);
    const ct = vol(320, -160, 15, 15, 48, S.STONE, r), cb = vol(320, -160, 25, 25, 8, S.GLASS, r, 48); roofKit(cb, r); W.add([ct, cb]);
    for (const [x, z] of [[240, -290], [-230, -250], [340, 10]]) reactor(x, z);
    for (let n = 0; n < 150; n++) { const a = r() * 6.28, d = r.range(60, 600); props.rock.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: r() * 6, s: r.range(.6, 3.6) }); }
    for (let n = 0; n < 26; n++) props.car.push({ x: 140 + (n % 13) * 7, z: -150 + (n > 12 ? 9 : 0), r: 0, c: 0x6b6044, t: n % 3 ? 'pickup' : 'suv' });
    if (bio) for (let n = 0; n < 130 * (bio.trees || (bio.wild ? 1 : .4)); n++) { const a = r() * 6.28, d = r.range(70, 590), x = Math.cos(a) * d, z = Math.sin(a) * d; if (!W.solid(x, 2, z)) props.tree.push({ x, z, r: r() * 6, s: r.range(1.4, 3.2) }); }
  }
  if (kind === 'alien') {
    let made = 0; const used = []; const free = (x, z, d) => used.every(u => Math.hypot(u[0] - x, u[1] - z) > d + u[2]) && Math.hypot(x, z + 200) > 60;
    for (let i = 0; i < (sc.targets || 5); i++) { const a = i / (sc.targets || 5) * 6.283 + .5, d = 260, x = Math.cos(a) * d, z = Math.sin(a) * d * .9 + 20; used.push([x, z, 34]); const v = [vol(x, z, 50, 50, 16, S.ALIEN, r), vol(x, z, 30, 30, 32, S.REACTOR, r, 16), vol(x, z, 20, 20, 24, S.ALIEN, r, 48), vol(x, z, 10, 10, 20, S.REACTOR, r, 72)]; target(v, 'hive core'); }
    for (let t = 0; t < 900 && made < 120; t++) { const x = r.range(-420, 420), z = r.range(-420, 420), big = r() < .3, w = (big ? r.int(5, 8) : r.int(2, 4)) * 5; if (!free(x, z, w * .8)) continue; used.push([x, z, w * .8]); made++; const v = []; let y = 0, ww = w, h = big ? r.range(50, 160) : r.range(24, 80); while (ww >= 5 && h > 8) { const a = vol(x + r.range(-1.5, 1.5) * (y ? 1 : 0), z + r.range(-1.5, 1.5) * (y ? 1 : 0), ww, ww, Math.max(8, h * .42), S.ALIEN, r, y); a.seed = v[0] ? v[0].seed : a.seed; v.push(a); y += a.H; h *= .62; ww -= 5; } W.add(v); }
    for (let n = 0; n < 260; n++) { const a = r() * 6.28, d = r.range(50, 610); props.shard.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: r() * 6, s: r.range(.5, 2.4) }); }
  }
  const extra = scatter({ W, kind, bio, props, spots, parks: sc.stage ? new Set() : parks, lawns, RC, few: q.phys < 200, seed, wild: g0.mesa, PITCH }); if (sc.stage) extra.tub = [];
  if (sc.stage) for (const k in props) props[k] = props[k].filter(p => sc.stage.every(z => Math.abs(p.z - z) > 17) || Math.abs(p.x) > 290); // room for the giant letters
  const kit = kind === 'city' ? real.kit : null; if (kit) furnish();
  const glow = { mat: { glow: true } };
  const car = { glow: true, car: true };
  if (kind !== 'alien') for (const k of Object.keys(CARS)) { const l = props.car.filter(c => c.t === k); if (l.length) W.propSet('car-' + k, CARS[k].geo(), l, { name: 'car', boom: true, mat: car, body: carBody(k) }); }
  if (props.tree.length) { const kinds = LK && LK.tree && (!bio || bio.nat === 'grass') ? LK.tree : bio ? bio.tree : ['broad'], n = kinds.length; kinds.forEach((k, i) => W.propSet('tree' + i, treeGeo(r, k, (bio && bio.leaf) || undefined), props.tree.filter((_, j) => j % n === i), { name: 'tree', mat: { leaf: true, side: THREE.DoubleSide, metalness: 0 }, body: { k: 'box', w: 1.1, h: 5, l: 1.1, m: .35, buoy: 1.3 } })); }
  if (kind === 'city') {
    W.propSet('bus', busGeo(), props.bus, { boom: true, mat: car, body: { k: 'car', w: 2.7, h: 3.1, l: 11.4, m: 9, buoy: 1.15 } }); W.propSet('truck', truckGeo(), props.truck, { boom: true, mat: car, body: { k: 'car', w: 2.5, h: 3.5, l: 8.8, m: 7, buoy: 1.15 } });
    W.propSet('lamp', lampGeo(), props.lamp, { ...glow, shadow: false, body: { k: 'box', w: .3, h: 8, l: .3, m: .3 } }); W.propSet('signal', signalGeo(), props.signal, { ...glow, body: { k: 'box', w: .3, h: 6, l: .3, m: .4 } }); if (!kit) { W.propSet('hydrant', hydrantGeo(), props.hydrant, { ...glow, body: { k: 'box', w: .5, h: 1.2, l: .5, m: .2 } }); W.propSet('bench', benchGeo(), props.bench, { body: { k: 'box', w: 1.8, h: .9, l: .5, m: .1, buoy: 1.4 } }); }
    W.propSet('hole', holeGeo(), props.hole, { shadow: false, mat: { bare: true } }); W.propSet('manhole', coverGeo(), props.manhole, { shadow: false, mat: { surf: 'rust', scale: .5, roughness: .6, metalness: .5, bare: true }, body: { k: 'tube', r: .76, h: .16, m: .12, buoy: .1 } });
  }
  if (kind === 'desert') W.propSet('rock', rockGeo(gk === 3 ? 0x8a8078 : 0x9a8468), props.rock, { mat: { surf: gk === 3 ? 'rock' : 'sandstone', scale: .22 }, body: { k: 'box', w: 2.2, h: 1.6, l: 2.2, m: 6, heavy: 2 } });
  if (kind === 'alien') W.propSet('shard', shardGeo(0x14806f, .3), props.shard, { body: { k: 'box', w: 1.6, h: 4, l: 1.6, m: 2 }, mat: { glow: true, roughness: .16, metalness: .1, surf: 'chitin', scale: .12 } });

  place(W, extra, { bio, kind, seed });

  // ground: a fine grid for craters plus a wide apron to the horizon
  const gm = groundMaterial(W.gtex, gk, RC ? (W.plan = RC.tex()) : null), TN = 5, tw = HALF * 2 / TN, seg = Math.round(q.ground / TN); for (let i = 0; i < TN; i++) for (let k = 0; k < TN; k++) { const x = (i + .5) * tw - HALF, z = (k + .5) * tw - HALF, g = new THREE.PlaneGeometry(tw, tw, seg, seg).rotateX(-Math.PI / 2).translate(x, 0, z), m = new THREE.Mesh(g, gm); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, -10, z), tw * .71 + 60); m.receiveShadow = true; W.group.add(m); }
  const F = 4200, ap = (x0, z0, x1, z1, y) => { const a = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 8, 8).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2); a.deleteAttribute('uv'); return a; }, H = HALF, E = coast ? 436 : F, yy = -.25;
  const rim = [ap(-F, -F, -H, F, yy), ap(-H, -F, E, -H, yy), ap(-H, H, E, F, yy)]; if (!coast) rim.push(ap(H, -H, F, H, yy));
  const ring = new THREE.Mesh(merge(rim), gm); ring.frustumCulled = false; W.group.add(ring);
  const mh = kind === 'alien' ? 420 : bio ? bio.mount * (g0.peaks || 1) : kind === 'desert' ? 260 : 0;
  if (mh) { // a ring of ridges between the edge of the map and the sky
    const NA = L ? 340 : 260, NR = L ? 40 : 22, near = kind === 'city' ? 1750 : 1000, P = [], X = [], ox = r() * 50; for (let j = 0; j <= NR; j++) for (let i = 0; i < NA; i++) { const a = i / NA * 6.28319, R = lerp(near, 4300, (j / NR) ** 1.25), x = Math.cos(a) * R, z = Math.sin(a) * R, n = (f, k) => 1 - Math.abs(noise3(x * f + ox, k, z * f) * 2 - 1), t = clamp(L ? (R - near) / 900 : j / 5), h = (L ? relief(x, z, 24) ** 1.25 * (.82 + .3 * n(.0031, 5) ** 2 + .07 * n(.009, 9)) + n(.0013, 1) ** 2 * .22 * clamp((R - 2400) / 1500) : n(.0011, 1) ** 2 * .62 + n(.0027, 5) ** 2 * .27 + n(.008, 9) * .11) * mh * 1.5 * t * t * (3 - 2 * t) * (coast ? clamp((300 - x) / 900) : 1); P.push(x, h - 4, z); if (j < NR) { const b = (i + 1) % NA, o = j * NA; X.push(o + i, o + b, o + i + NA, o + b, o + b + NA, o + i + NA); } }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); mg.setIndex(X); mg.computeVertexNormals(); if (mg.attributes.normal.getY(NA * 3) < 0) { const N = mg.attributes.normal; for (let i = 0; i < N.array.length; i++) N.array[i] *= -1; } const mm = mountainMaterial(); mm.side = THREE.DoubleSide; const me = new THREE.Mesh(mg, mm); me.frustumCulled = false; W.group.add(me);
  }
  if (coast) { const w = new THREE.Mesh(new THREE.PlaneGeometry(F, F * 2, 1, 1).rotateX(-Math.PI / 2).translate(436 + F / 2 - 6, -2.6, 0), waterMaterial()); W.group.add(w); }
  W.spawn = sc.spawnAt ? V3(sc.spawnAt[0], 0, sc.spawnAt[1]) : RC ? V3(RC.start[0][0], 0, RC.start[0][1]) : kind === 'city' ? V3(48, 0, -240) : kind === 'desert' ? V3(0, 0, -170) : V3(0, 0, -200);
  W.rivalSpawn = RC ? V3(RC.start[1][0], 0, RC.start[1][1]) : kind === 'city' ? V3(48, 0, 144) : V3(0, 0, 130);
  W.dead = 0; W.killedNow = 0; for (let o = 0; o < W.gd.length; o += 4) if (W.gd[o] > W.gmax - 2) W.gmax = W.gd[o] + 2; W.flush(); return W;

  // ---------- a real city: its street plan, its buildings, everything else placed along its streets ----------
  function realCity() {
    const M = RC, K = LK, c = rng(seed ^ 0x3c6ef), way = []; W.lanes = []; wilds(); const plots = sites(M, rng(seed ^ 0x51a7)), inPlot = (x, z, e = 0) => plots.some(p => Math.abs(x - p.x) < p.w / 2 + e && Math.abs(z - p.z) < p.d / 2 + e);
    if (plots.length) { const walk = M.walk; M.walk = (step, f, off) => walk(step, (x, z, ...a) => { if (!inPlot(x, z, 3)) f(x, z, ...a); }, off); } M.walk(10, (x, z, dx, dz, s, run, jn) => { if (Math.max(Math.abs(x), Math.abs(z)) < 600) { way.push([x, z]); if (jn > 0) W.lanes.push([x, z]); } });
    // two open places on the streets to start from, then clear whatever still stands too close
    const gap = (x, z) => { let m = 99; for (const b of [...M.boxes, ...plots.map(p => ({ x: p.x, z: p.z, w: p.w / 5, d: p.d / 5 }))]) m = Math.min(m, Math.hypot(Math.max(Math.abs(x - b.x) - b.w * 2.5, 0), Math.max(Math.abs(z - b.z) - b.d * 2.5, 0))); return m; }, open = (tx, tz) => { let best = [tx, tz], v = -1e9; for (const p of way) { const d = Math.hypot(p[0] - tx, p[1] - tz); if (d > 190) continue; const k = Math.min(gap(p[0], p[1]), 26) - d * .07; if (k > v) { v = k; best = p; } } return best; };
    M.start = [open(0, -230), open(0, 150)]; let boxes = M.boxes.filter(b => plots.every(p => Math.abs(b.x - p.x) >= p.w / 2 + b.w * 2.5 || Math.abs(b.z - p.z) >= p.d / 2 + b.d * 2.5) && M.start.every(([x, z]) => Math.hypot(Math.max(Math.abs(x - b.x) - b.w * 2.5, 0), Math.max(Math.abs(z - b.z) - b.d * 2.5, 0)) > 13));
    const core = []; if (sc.targets) for (const need of [190, 120, 60]) for (const b of [...boxes].sort((a, b) => Math.min(b.w, b.d) - Math.min(a.w, a.d) || b.w * b.d - a.w * a.d)) if (core.length < sc.targets && Math.min(b.w, b.d) > 4 && !core.includes(b) && Math.hypot(b.x, b.z) < 470 && [...core, { x: M.start[0][0], z: M.start[0][1] }].every(o => Math.hypot(o.x - b.x, o.z - b.z) > need)) core.push(b);
    if (K) boxes = fabric(M, K, boxes, core, plots, c);
    // survey heights, stretched where the skyline is low, within what the engine can carry
    const sum = boxes.reduce((n, b) => n + b.w * b.d * b.h, 0), lift = clamp(270000 / sum, .85, 1.6), high = b => K ? b.H || 11 : Math.max(2, Math.round(b.h * lift)); tops = new Float32Array(65536); for (const b of boxes) for (let k = 0; k < b.d; k++) tops.fill(high(b) * 4, (b.k + k) * 256 + b.i, (b.k + k) * 256 + b.i + b.w);
    const kin = (m, t) => t < m[0] ? S.BRICK : t < m[0] + m[1] ? S.STONE : S.GLASS, low = () => { const t = c(); return t < M.mix[0] ? S.BRICK : t < M.mix[0] + M.mix[1] ? S.STONE : S.GLASS; };
    for (const b of boxes) {
      const w = b.w * 5, d = b.d * 5, h = high(b) * 4; if (core.includes(b)) { const cw = Math.min(25, w - 5), cd = Math.min(25, d - 5), a = vol(b.x, b.z, w, d, 12, S.METAL, c), e = vol(b.x, b.z, cw, cd, 44, S.REACTOR, c, 12), t = vol(b.x, b.z, 15, 15, 12, S.REACTOR, c, 56); roofKit(a, c); target([a, e, t], 'reactor'); continue; }
      const st = K ? kin(h >= 48 ? K.tall : K.mix, c()) : h > 75 ? (c() < .62 ? S.GLASS : S.STONE) : c() < M.old || h < 26 ? low() : c.pick([S.GLASS, S.STONE, S.STONE, S.BRICK]); if (b.w > 3 && b.d > 3 && h > 70) { W.add(tower(c, b.x, b.z, w, d, h, st)); continue; } const v = vol(b.x, b.z, w, d, h, st, c); if (K && st !== S.GLASS && h < 45) { const t = c(), [m, g, p] = K.roof, s = Math.min(w, d); if (t < m && s > 9 && h > 11) v.roofK = 'mansard'; else if (t >= m && t < m + g && s < 27) v.roofK = 'gable'; else if (t >= m + g && t < m + g + p && s < 36) v.roofK = 'hip'; } if (b.w * b.d > 11 && h > 10 && !v.roofK && (!K || h > 40)) roofKit(v, c); W.add([v]);
    }
    tops = null; W.marks = []; for (const p of plots) for (const b of raise(p.name, { x: p.x + p.ox, z: p.z + p.oz }, (vols, n) => add0(vols, { mark: n }), (vols, n) => W.add(vols, { mark: n }))) if (b.mark) W.marks.push({ name: b.mark, x: p.x + p.ox, z: p.z + p.oz, h: b.top, b, w: p.w, d: p.d });
    // greenery: lawns on the ground grid, trees on the lawns and along the streets
    const G = M.green, cells = []; for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const x = (i + .5) * T - HALF, z = (j + .5) * T - HALF; if (G[Math.floor((j + .5) * .8) * 256 + Math.floor((i + .5) * .8)] || (M.at(x, z) > 7.5 && noise3(x * .021, 31, z * .021) > .5)) gd[(j * GN + i) * 4 + 3] = 1; } for (let o = 0; o < 65536; o++) if (G[o]) cells.push(o); const free = (x, z, e) => M.at(x, z) > e && !W.solid(x, 2, z) && !inPlot(x, z, 2);
    const many = Math.min(900, cells.length * .2) * Math.min(1.5, (bio && bio.trees) || 1) * ((K && K.trees) || 1); for (let n = 0; n < many; n++) { const o = cells[(c() * cells.length) | 0], x = (o % 256 + c()) * 5 - HALF, z = (((o / 256) | 0) + c()) * 5 - HALF; if (free(x, z, 3)) props.tree.push({ x, z, r: c() * 6, s: c.range(1.3, 2.5) }); }
    for (let n = 0; n < cells.length; n += 260) { const o = cells[Math.min(cells.length - 1, n + ((c() * 200) | 0))], x = (o % 256 + .5) * 5 - HALF, z = (((o / 256) | 0) + .5) * 5 - HALF; if (free(x, z, 6)) lawns.push([x, z, 14]); }
    // yards behind the pavements: trees where it is green, parked cars and clutter where it is paved
    for (let n = 0, t = 0; n < 620 && t < 9000; t++) { const x = c.range(-600, 600), z = c.range(-600, 600); if (M.at(x, z) < 8 || W.solid(x, 2, z) || inPlot(x, z, 12)) continue; if (noise3(x * .021, 31, z * .021) > .5) { props.tree.push({ x, z, r: c() * 6, s: c.range(1, 2.1) }); n++; } else if (t % 5 === 0 && M.at(x, z) > 11 && [-9, 9].every(o => M.at(x + o, z) > 7 && M.at(x, z + o) > 7 && !W.solid(x + o, 2, z) && !W.solid(x, 2, z + o))) { const ax = c() < .5; for (let k = -3; k < 4; k++) if (c() < .7) props.car.push({ x: x + (ax ? k * 2.7 : 0), z: z + (ax ? 0 : k * 2.7), r: (ax ? 0 : Math.PI / 2) + (c() < .5 ? Math.PI : 0), c: c.pick(PAINT), t: c.pick(KINDS) }); n += 4; } else if (t % 5 === 1) { lawns.push([x, z, 5]); n++; } }
    // traffic: lanes by the width of the street, on the side this city drives on
    const cars = new Map(), spare = (x, z, R) => { const a = Math.round(x / 10), b = Math.round(z / 10); for (let i = -1; i < 2; i++) for (let k = -1; k < 2; k++) for (const p of cars.get((a + i) * 1000 + b + k) || []) if (Math.hypot(p[0] - x, p[1] - z) < R) return false; const o = a * 1000 + b; (cars.get(o) || cars.set(o, []).get(o)).push([x, z]); return true; }, hand = M.left ? -1 : 1, all = M.streets.reduce((n, s) => n + s.L, 0), rate = clamp(430 / (all / 9), .05, .4);
    M.walk(9, (x, z, dx, dz, s, run, jn) => {
      if (jn < 5 || Math.max(Math.abs(x), Math.abs(z)) > 618) return; for (const g of [-1, 1]) { // g: with or against the way the street was drawn
        const hx = dx * g, hz = dz * g, rx = -hz * hand, rz = hx * hand, side = o => [x + rx * o, z + rz * o], face = Math.atan2(hx, hz); if (c() < rate * .55) { const lane = s.w > 7.4 ? c.pick([1.8, 5.2]) : Math.min(2.2, s.w * .42), [a, b] = side(lane), t = c(), big = s.w > 6.5; if (spare(a, b, big && t < .11 ? 11 : 6.5)) { const o = { x: a, z: b, r: face, c: c.pick(PAINT) }; if (big && t < .05) { o.c = c.pick(K ? K.bus : [0xb02318, 0xe7e2d2, 0x1f5a8a]); props.bus.push(o); } else if (big && t < .11) { o.c = c.pick([0xc9c9c4, 0x8c1a12, 0x1d4a7a, 0xd9a521]); props.truck.push(o); } else { o.t = c.pick(KINDS); if (K ? c() < K.taxi[1] * .8 : o.t === 'sedan' && c() < .22) { o.c = K ? K.taxi[0] : 0xe0a010; if (K) o.t = 'sedan'; } props.car.push(o); } } }
        if (s.w > 5.4 && c() < rate * .5) { const [a, b] = side(s.w - 1.25); if (spare(a, b, 6)) props.car.push({ x: a, z: b, r: face, c: c.pick(PAINT), t: c.pick(KINDS) }); }
      }
    });
    M.walk(40, (x, z, dx, dz, s, run, jn) => { if (jn < 4) return; const g = (run / 40 | 0) & 1 ? 1 : -1, nx = -dz * g, nz = dx * g; { const o = s.w + 1.2, a = x + nx * o, b = z + nz * o; if (free(a, b, .8)) props.lamp.push({ x: a, z: b, r: Math.atan2(nz, -nx) }); } { const o = s.w + 2.3, a = x - nx * o, b = z - nz * o; if (c() < .6 && free(a, b, 1.6)) props.tree.push({ x: a, z: b, r: c() * 6, s: c.range(.9, 1.5) }); } });
    M.walk(58, (x, z, dx, dz, s) => { const o = Math.min(4.6, s.w * .5), m = { x: x - dz * o, z: z + dx * o, r: c() * 6 }; props.manhole.push(m); props.hole.push({ ...m }); }, 24);
    for (const s of M.streets) for (const k of [0, 1]) { if (s.e[k] < 0 || s.w < 6 || props.signal.length > 200) continue; const run = s.e[k] + 1.6; if (run > s.L / 2) continue; const P = k ? [...s.p].reverse() : s.p; let q = 1, l = 0, d = 0; while (q < P.length) { d = Math.hypot(P[q][0] - P[q - 1][0], P[q][1] - P[q - 1][1]); if (l + d >= run || q === P.length - 1) break; l += d; q++; } const tx = (P[q - 1][0] - P[q][0]) / (d || 1), tz = (P[q - 1][1] - P[q][1]) / (d || 1), h = run - l, o = s.w + 1.5, a = P[q - 1][0] - tx * h + tz * o, b = P[q - 1][1] - tz * h - tx * o; if (free(a, b, .7)) props.signal.push({ x: a, z: b, r: Math.atan2(-tx, -tz) }); }
    M.walk(12, (x, z, dx, dz, s, run, jn) => { if (jn < 6 || Math.max(Math.abs(x), Math.abs(z)) > 610) return; for (const g of [-1, 1]) { const nx = -dz * g, nz = dx * g; if (M.at(x + nx * (s.w + 3), z + nz * (s.w + 3)) > 2) spots.push([x + nx * s.w, z + nz * s.w, nx, nz, s.w]); if (c() < .035 && (!K || K.hydrant)) { const o = s.w + 1.1, a = x + nx * o, b = z + nz * o; if (free(a, b, .7)) props.hydrant.push({ x: a, z: b, r: 0 }); } } });
    skyline();
  }

  // Ground for the landmarks: near where they should stand, on as little road as possible. Streets end at its edge.
  function sites(M, r) {
    const P = [], put = SITES[M.key] || []; let side = r() < .5 ? 1 : -1; const kept = [[0, -230], [0, 150]];
    for (const [name, w, d, at, ox = 0, oz = 0] of put) {
      const [tx, tz, R] = at === 1 ? [0, -40, 70] : at === 2 ? [40, -430, 130] : [(side = -side) * 260, -40, 190]; let best = null, v = 1e9;
      for (let x = tx - R; x <= tx + R; x += 15) for (let z = tz - R; z <= tz + R; z += 15) {
        if (Math.max(Math.abs(x) + w / 2, Math.abs(z) + d / 2) > 596 || P.some(p => Math.abs(p.x - x) < (p.w + w) / 2 + 12 && Math.abs(p.z - z) < (p.d + d) / 2 + 12) || kept.some(([a, b]) => Math.hypot(Math.max(Math.abs(a - x) - w / 2, 0), Math.max(Math.abs(b - z) - d / 2, 0)) < 42)) continue;
        let road = 0; for (let a = -w / 2; a <= w / 2; a += 6) for (let b = -d / 2; b <= d / 2; b += 6) if (M.at(x + a, z + b) < 0) road++; const s = road * 36 / (w * d) * 260 + Math.hypot(x - tx, z - tz) * .5; if (s < v) { v = s; best = { x, z }; }
      } if (best) P.push({ name, w, d, ox, oz, ...best });
    }
    const N = Math.round(Math.sqrt(M.F.length / 4)), t = HALF * 2 / N; for (const p of P) { const e = 9; for (let k = Math.max(0, Math.floor((p.z - p.d / 2 - e + HALF) / t)); k <= Math.min(N - 1, (p.z + p.d / 2 + e + HALF) / t); k++) for (let i = Math.max(0, Math.floor((p.x - p.w / 2 - e + HALF) / t)); i <= Math.min(N - 1, (p.x + p.w / 2 + e + HALF) / t); i++) { const x = (i + .5) * t - HALF, z = (k + .5) * t - HALF, o = (k * N + i) * 4, q = Math.min(p.w / 2 + 6 - Math.abs(x - p.x), p.d / 2 + 6 - Math.abs(z - p.z)); if (q > M.F[o]) M.F[o] = q; } }
    return P;
  }
  // The houses between: heights this city is built to, long blocks cut into separate fronts, gaps along the streets closed.
  function fabric(M, K, boxes, core, plots, c) {
    const N = 256, busy = new Uint8Array(N * N), out = []; const mark = (i, k, w, d) => { for (let b = k; b < k + d; b++) busy.fill(1, b * N + i, b * N + i + w); }, C = i => i * 5 - HALF;
    for (const b of boxes) { mark(b.i, b.k, b.w, b.d); if (core.includes(b)) { out.push(b); continue; } b.H = Math.max(2, Math.round(K.h(b.h, c()))); const cut = K.narrow ? 4 : 6; if (b.H < 13 && Math.max(b.w, b.d) > cut * 1.6) { const long = b.w >= b.d, L = long ? b.w : b.d, n = Math.round(L / cut); let a = 0; for (let q = 0; q < n; q++) { const e = q === n - 1 ? L : Math.round((q + 1) * L / n), w = long ? e - a : b.w, d = long ? b.d : e - a, i = long ? b.i + a : b.i, k = long ? b.k : b.k + a; a = e; out.push({ i, k, w, d, h: b.h, H: Math.max(2, Math.min(12, Math.round(K.h(b.h, c())))), x: C(i + w / 2), z: C(k + d / 2) }); } } else out.push(b); }
    for (const p of plots) { const i = clamp(Math.floor((p.x - p.w / 2 - 6 + HALF) / 5), 0, N - 1), k = clamp(Math.floor((p.z - p.d / 2 - 6 + HALF) / 5), 0, N - 1); mark(i, k, Math.min(N - i, Math.ceil(p.w / 5) + 3), Math.min(N - k, Math.ceil(p.d / 5) + 3)); } for (const [x, z] of M.start) mark(Math.floor((x - 24 + HALF) / 5), Math.floor((z - 24 + HALF) / 5), 10, 10);
    const [fill, base] = K.fill, ok = (i, k, w, d) => { if (i < 5 || k < 5 || i + w > N - 5 || k + d > N - 5) return false; for (let b = k; b < k + d; b++) for (let a = i; a < i + w; a++) if (busy[b * N + a] || M.green[b * N + a] || M.at(C(a + .5), C(b + .5)) < 5) return false; return true; };
    let most = q.phys < 200 ? 260 : 620; for (let k = 5; k < N - 6 && most > 0; k++) for (let i = 5; i < N - 6 && most > 0; i++) { if (busy[k * N + i]) continue; const e = M.at(C(i + .5), C(k + .5)); if (e < 5 || e > 13 || !ok(i, k, 2, 2)) continue; if (c() > fill) { mark(i, k, 2, 2); continue; } let w = 2, d = 2; const mw = c.int(3, K.narrow ? 4 : 6), md = c.int(3, 5); while (w < mw && ok(i, k, w + 1, d)) w++; while (d < md && ok(i, k, w, d + 1)) d++; if (w * d < 6) { mark(i, k, 1, 1); continue; } mark(i, k, w, d); const H = Math.max(2, base + (c() < .3 ? 1 : 0) - (c() < .25 ? 1 : 0)); out.push({ i, k, w, d, h: base, H, x: C(i + w / 2), z: C(k + d / 2) }); most--; }
    for (const b of out) for (const p of plots) { const lim = { eiffel: 7, arc: 7, notre: 6, bigben: 8, eye: 7, stpaul: 7, pagoda: 4, gate: 4, reichstag: 5, rosada: 4, cityhall: 9, indep: 4, lahall: 9, capitol: 7, bellas: 5, angel: 6, copan: 7, masp: 5, opera: 4, flinders: 5, rogers: 6, sagrada: 7, peters: 5 }[p.name]; if (lim && b.H > lim && Math.abs(b.x - p.x) < p.w / 2 + b.w * 2.5 + 46 && Math.abs(b.z - p.z) < p.d / 2 + b.d * 2.5 + 46) b.H = lim - (b.i + b.k) % 2; }
    const vol3 = () => out.reduce((n, b) => n + b.w * b.d * (b.H || 11), 0), T = 262000; for (let n = 0; n < 8 && vol3() > T; n++) for (const b of out) if (b.H > 9) b.H = Math.max(9, Math.round(b.H * .88)); return out;
  }
  function farCity() { // the rest of the city, out to the horizon
    const [lo, hi, p, top] = LK.sky, slope = LK.roof[0] + LK.roof[1] + LK.roof[2] > .45; for (let n = 0; n < 460; n++) { const a = r() * 6.283, d = r.range(690, 1900), x = Math.round(Math.cos(a) * d / 62) * 62 + r.range(-8, 8), z = Math.round(Math.sin(a) * d / 62) * 62 + r.range(-8, 8); if (Math.max(Math.abs(x), Math.abs(z)) < HALF + 34) continue; const big = r() < p, h = big ? r.range(top * .45, top) : r.range(lo, hi), m = big ? LK.tall : LK.mix, t = r(), v = vol(x, z, r.int(big ? 5 : 7, big ? 8 : 11) * 5, r.int(5, 8) * 5, h, t < m[0] ? S.BRICK : t < m[0] + m[1] ? S.STONE : S.GLASS, r); if (slope && !big && d < 1300) { v.sculpt = false; pitched(v, 'hip', { ...LK, maxPitch: 8 }, r); } W.add([v], { ghost: true }); }
  }

  // ---------- street furniture: what stands where, a different selection in every quarter ----------
  function furnish() {
    const c = rng(seed ^ 0x77e1d), list = {}, taken = new Map(), all = Object.keys(KIT).filter(k => KIT[k].w && KIT[k].at !== undefined), pave = {}; const key = (x, z) => Math.floor(x / 5) * 1000 + Math.floor(z / 5);
    const room = (x, z, R) => { const a = Math.floor(x / 5), b = Math.floor(z / 5), n = Math.ceil((R + 3) / 5); for (let i = -n; i <= n; i++) for (let k = -n; k <= n; k++) for (const p of taken.get((a + i) * 1000 + b + k) || []) if (Math.hypot(p[0] - x, p[1] - z) < R + p[2]) return false; return true; }, mark = (x, z, R) => { const k = key(x, z); (taken.get(k) || taken.set(k, []).get(k)).push([x, z, R]); };
    for (const [k, R] of [['car', 2.2], ['bus', 5], ['truck', 4], ['lamp', .4], ['signal', .4], ['tree', .6], ['hydrant', .5]]) for (const p of props[k]) mark(p.x, p.z, R); for (const p of extra.tub) mark(p.x, p.z, 1.3);
    const put = (k, x, z, r, s = 1) => { const d = kit.size[k], R = Math.max(d[0], d[2]) * .42; if (!room(x, z, R) || W.solid(x, 1.5, z)) return false; mark(x, z, R); (list[k] || (list[k] = [])).push({ x, z, r, s }); return true; };
    const face = (k, nx, nz) => Math.atan2(-nx, -nz) + (KIT[k].turn || 0) + (KIT[k].lie ? Math.PI / 2 : 0);
    for (const p of props.bench) put(c() < .5 ? 'bench_3a256fd5' : 'bench_9ad720ea', p.x, p.z, p.r); for (const p of props.hydrant) (list.fire_hydrant_e4f1c395 || (list.fire_hydrant_e4f1c395 = [])).push({ x: p.x, z: p.z, r: c() * 6 });
    // road works take one lane, with barriers at the ends
    const works = q.phys < 200 ? 10 : 22; for (let n = 0, t = 0; n < works && t < 400 && spots.length; t++) { const [x, z, nx, nz, w] = spots[(c() * spots.length) | 0]; if (w < 6.5 || Math.hypot(x, z) > 480) continue; const tx = nz, tz = -nx, len = c.int(3, 6), big = c() < .5, cone = c() < .6 ? 'traffic_cone_61a7ee4d' : 'traffic_cone_486f76bf', wall = c() < .5 ? 'jersey_barrier_7c820e71' : 'jersey_barrier_250e8eea', at = (a, o) => [x + tx * a - nx * o, z + tz * a - nz * o], y = Math.atan2(-nx, -nz); let got = 0; for (let i = -len; i <= len; i++) if (put(big && i & 1 ? wall : cone, ...at(i * 2, 3.3), y)) got++; if (got < 4) continue; for (const e of [-1, 1]) put('traffic_barricade_0fe3cc82', ...at(e * (len * 2 + 1.6), 1.8), y + Math.PI / 2); n++; }
    const share = Math.min(1, (q.phys < 200 ? 600 : 1150) / Math.max(1, spots.length * .8)); for (const [x, z, nx, nz, w] of spots) {
      if (c() > share) continue; const a = Math.floor((x + 612) / 204) + ',' + Math.floor((z + 612) / 204); if (!pave[a]) { const l = []; for (let n = 0; n < 9; n++) { const k = c.pick(all); if (!l.includes(k)) l.push(k); } if (LK) for (const k in LK.more) if (KIT[k].w && !l.includes(k) && c() < .7) l.push(k); pave[a] = l; }
      const L = pave[a], wt = k => KIT[k].w * ((LK && LK.more[k]) || 1), sum = L.reduce((n, k) => n + wt(k), 0); let t = c() * sum, k = L[0]; for (const q of L) { t -= wt(q); if (t <= 0) { k = q; break; } } const K = KIT[k]; if (K.at < 0 && w < 7) continue; const j = c.range(-3, 3), px = x + nx * K.at + nz * j, pz = z + nz * K.at - nx * j; if (RC && K.at > 0 && RC.at(px, pz) < K.at * .6) continue; const y = face(k, nx, nz) + (K.lie && c() < .5 ? Math.PI : 0);
      if (put(k, px, pz, y) && /bicycle|scooter|barrel|cabinet|trash|newspaper/.test(k) && c() < .5) for (let n = 1; n < 3; n++) { const o = n * (K.lie ? 2.3 : 1.15); if (c() < .7) put(k, px + nz * o, pz - nx * o, y + c.range(-.12, .12)); }
    }
    const P = all.concat('picnic_table_56cd826c').filter(k => KIT[k].park), ps = P.reduce((n, k) => n + KIT[k].park, 0); for (const [x, z, R] of lawns) for (let n = R < 8 ? 5 : 0; n < 7; n++) { let t = c() * ps, k = P[0]; for (const q of P) { t -= KIT[q].park; if (t <= 0) { k = q; break; } } const a = x + c.range(-R, R), b = z + c.range(-R, R); if (!RC || RC.at(a, b) > 3) put(k, a, b, c() * 6.283); }
    const mat = { map: kit.map, vertexColors: false, roughness: .62, metalness: .12 }; let n = 0; for (const [k, l] of Object.entries(list)) { const K = KIT[k], d = kit.size[k]; n += l.length; W.propSet('kit-' + k, kit.geo[k], l, { name: k.startsWith('fire') ? 'hydrant' : k.startsWith('bench') ? 'bench' : 'kit', mat, far: 90, shadow: !!K.big, boom: !!K.boom, body: { k: 'box', w: d[0], h: d[1], l: d[2], m: K.m, buoy: K.wood ? 1.4 : .5 } }); } W.kitCount = n;
  }
}
const st2 = (r, h) => h > 60 ? r.pick([S.GLASS, S.STONE]) : r.pick([S.STONE, S.BRICK, S.GLASS]);
