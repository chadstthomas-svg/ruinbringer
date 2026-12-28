// Generated places: a new seed gives a new city, desert or hive every time.
import * as THREE from 'three';
import { rng, clamp, lerp, noise3, V3 } from './util.js';
import { STYLE as S, HALF, GN, PITCH, groundMaterial, waterMaterial, mountainMaterial } from './materials.js';
import { merge, CARS, carBody, busGeo, truckGeo, treeGeo, lampGeo, signalGeo, hydrantGeo, coverGeo, holeGeo, benchGeo, shardGeo, rockGeo } from './models.js';
import { BIOMES } from './worlds.js';
import { World, Volume, CX, CY, CZ } from './destruct.js';

const vol = (x, z, w, d, h, st, r, y = 0) => new Volume(x, y, z, Math.max(1, Math.round(w / CX)), Math.max(1, Math.round(h / CY)), Math.max(1, Math.round(d / CZ)), st, clamp(r(), .01, .99), y === 0);
function roofKit(v, r) { // plant rooms, ducts, tanks, masts
  const n = r.int(1, 4); for (let i = 0; i < n; i++) v.deco.push([r.range(-.3, .3) * v.W, r.range(-.3, .3) * v.D, r.range(2.5, 6), r.range(1.6, 3.6), r.range(2.5, 6), S.DECO, 0, r()]);
  if (r() < .3 && v.H > 40) { const x = r.range(-.2, .2) * v.W, z = r.range(-.2, .2) * v.D, h = r.range(12, 30); v.deco.push([x, z, .9, h, .9, S.DECO, 0, .7], [x, z, 2.2, .5, 2.2, S.DECO, h * .6, .7]); }
}
// ---------- facades: ledges, piers, fins, balconies, awnings, fire escapes ----------
const _e = new THREE.Euler(), FACE = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function dress(v, r, g = {}) {
  const { W, H, D, nx, ny, nz, trim } = v, st = v.style, kt = v.seed * 7.7 % 1, stone = st === S.BRICK ? .12 : v.seed; if (st > S.METAL || H < 6) return;
  // a box on a face: u along it, y up, w wide, h high, d deep, out from the wall
  const on = (f, u, y, w, h, d, out) => FACE[f][0] ? [FACE[f][0] * (W / 2 + out), y, u, d, h, w] : [u, y, FACE[f][1] * (D / 2 + out), w, h, d], len = f => FACE[f][0] ? D : W;
  const cell = (f, u, j) => { const i = clamp(Math.floor((u + len(f) / 2) / 5), 0, (FACE[f][0] ? nz : nx) - 1); j = clamp(j, 0, ny - 1); return FACE[f][0] ? v.idx(FACE[f][0] > 0 ? nx - 1 : 0, j, i) : v.idx(i, j, FACE[f][1] > 0 ? nz - 1 : 0); };
  const band = (y, h, d, out, j, s, sd) => { for (let f = 0; f < 4; f++) trim.push({ b: on(f, 0, y, len(f) + (FACE[f][0] ? 0 : (out + d / 2) * 2), h, d, out), st: s, seed: sd, j }); };
  const top = !v.kids.length, cap = st === S.GLASS || st === S.METAL ? S.FIN : S.TRIM; band(H + .45, 1.3, .4, -.2, ny - 1, cap, stone); // parapet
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
  if (kt > .5 && ny < 26) for (let f = 0; f < 4; f++) for (let u = -len(f) / 2; u <= len(f) / 2 + .1; u += st === S.STONE ? 5 : 10) trim.push({ b: on(f, clamp(u, -len(f) / 2 + .4, len(f) / 2 - .4), H / 2, .8, H, .35, .12), st: S.TRIM, seed: stone, tall: true });
  if (!v.base) return; const home = r();
  if (ny >= 4 && ny <= 24 && home < (g.old > .5 ? .3 : .22)) for (const f of [r.int(0, 1) * 2, 1 + r.int(0, 1) * 2]) { const m = Math.floor(len(f) / 10); for (let j = 1; j < Math.min(ny - 1, 16); j++) for (let k = 0; k < m; k++) { const u = -len(f) / 2 + 5 + k * 10, c = cell(f, u, j), y = j * 4; trim.push({ b: on(f, u, y + .1, 3.8, .22, 1.5, .75), st: S.TRIM, seed: stone, cell: c }, { b: on(f, u, y + .7, 3.8, 1, .07, 1.46), st: S.FIN, seed: .3, cell: c }); } }
  else if (st === S.BRICK && ny >= 3 && ny <= 12 && home < .75) { // iron fire escape
    const f = r.int(0, 3), u = r.range(-.25, .25) * len(f); for (let j = 1; j < ny; j++) { const c = cell(f, u, j), y = j * 4; trim.push({ b: on(f, u, y, 4.6, .1, 1.3, .65), st: S.FIN, seed: .2, cell: c }, { b: on(f, u, y + 1, 4.6, .06, .06, 1.28), st: S.FIN, seed: .2, cell: c }, { b: on(f, u, y + .5, 4.6, .05, .05, 1.28), st: S.FIN, seed: .2, cell: c }); if (j > 1) { const q = new THREE.Quaternion().setFromEuler(FACE[f][0] ? _e.set(j & 1 ? .82 : -.82, 0, 0) : _e.set(0, 0, j & 1 ? -.82 : .82)); trim.push({ b: on(f, u, y - 2, .5, 5.2, .1, .8), st: S.FIN, seed: .2, cell: c, rot: q }); } }
  }
  if (H < 90) for (let f = 0; f < 4; f++) if (r() < .62) { const sd = r(), sg = FACE[f][0] || -FACE[f][1], q = new THREE.Quaternion().setFromEuler(FACE[f][0] ? _e.set(0, 0, -sg * .42) : _e.set(-sg * .42, 0, 0)); for (let u = -len(f) / 2 + 2.5; u < len(f) / 2; u += 5) if (r() < .72) trim.push({ b: on(f, u, 3.35, 4.3, .1, 1.7, .78), st: S.AWNING, seed: sd, cell: cell(f, u, 0), rot: q }); }
  if (H < 60) for (let n = r.int(2, 9); n > 0; n--) { const f = r.int(0, 3), u = (r.int(0, Math.max(0, len(f) / 2.5 - 1)) + .5) * 2.5 - len(f) / 2, j = r.int(1, ny - 1); trim.push({ b: on(f, u, j * 4 + .7, .95, .6, .55, .28), st: S.FIN, seed: .8, cell: cell(f, u, j) }); }
}
function tower(r, x, z, w, d, h, st) {
  const v = [vol(x, z, w, d, h, st, r)], a = v[0];
  if (h > 70 && r() < .6) { // setbacks
    const f = r.range(.45, .7); v[0] = vol(x, z, w, d, h * f, st, r); let w2 = v[0].W - 10, d2 = v[0].D - 10, y = v[0].H;
    if (w2 >= 10 && d2 >= 10) { const m = vol(x, z, w2, d2, h * (1 - f) * r.range(.6, 1), st, r, y); m.seed = v[0].seed; v.push(m); y += m.H; if (w2 >= 20 && d2 >= 20 && r() < .6) { const t = vol(x, z, w2 - 10, d2 - 10, r.range(12, 36), st, r, y); t.seed = m.seed; v.push(t); } }
  }
  roofKit(v[v.length - 1], r); return v;
}

export function buildWorld(scene, sc, seed, q, renderer) {
  const g0 = sc.gen || {}, bio = BIOMES[sc.biome] || null, r = rng(seed), W = new World(scene, q, sc.kind === 'alien' ? true : g0.mesa ? 'rock' : false), kind = sc.kind, gk = kind === 'desert' && bio && sc.biome !== 'dunes' ? 3 : { city: 0, desert: 1, alien: 2 }[kind], coast = !!sc.coast; const add0 = W.add.bind(W); W.add = (v, o = {}) => { v.forEach((a, i) => { if (i) a.parent = v[i - 1]; }); if (!o.ghost) v.forEach((a, i) => { a.kids = v[i + 1] ? [v[i + 1]] : []; dress(a, r, g0); a.kids = []; }); v.forEach(a => { a.parent = null; }); return add0(v, o); }; W.kind = kind; W.coast = coast;
  const gd = W.gd, T = HALF * 2 / GN; let parks = new Set();
  // base terrain
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
    const x = (i + .5) * T - HALF, z = (j + .5) * T - HALF, o = (j * GN + i) * 4, R = Math.hypot(x, z); let h = 0;
    if (kind === 'desert') { const k = clamp((R - 345) / 190); h = k * k * (noise3(x * .011, 2, z * .008) * 52 + noise3(x * .03, 7, z * .03) * 5) + noise3(x * .02, 1, z * .02) * .8; }
    if (kind === 'alien') { const k = clamp((R - 360) / 140); h = k * k * (noise3(x * .012, 2, z * .012) * 34) + noise3(x * .03, 1, z * .03) * 1.5 - .5; }
    if (coast && x > 436) h = -14; gd[o] = h;
  }
  const props = { car: [], bus: [], truck: [], tree: [], lamp: [], signal: [], hydrant: [], manhole: [], hole: [], bench: [], rock: [], shard: [] };
  const target = (v, name) => { const b = W.add(v, { target: name }); return b; };
  const reactor = (x, z) => { const a = vol(x, z, 40, 40, 12, S.METAL, r), c = vol(x, z, 25, 25, 44, S.REACTOR, r, 12), t = vol(x, z, 15, 15, 12, S.REACTOR, r, 56); roofKit(a, r); return target([a, c, t], 'reactor'); };

  if (kind === 'city') {
    const tset = new Set(); if (sc.targets) while (tset.size < sc.targets) { const i = r.int(-4, coast ? 3 : 4), k = r.int(-4, 4); if (Math.abs(i) + Math.abs(k) > 2) tset.add(i + ',' + k); }
    const wildAt = (x, z) => bio && bio.wild ? noise3(x * .019 + 7, 3, z * .019) < bio.wild : false; if (bio && bio.wild) for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const x = (i + .5) * T - HALF, z = (j + .5) * T - HALF; if (wildAt(x + noise3(x * .1, 9, z * .1) * 22, z)) gd[(j * GN + i) * 4 + 3] = 1; }
    const old = g0.old ?? .3, parkP = g0.park || .075, marks = []; for (let n = 0; n < (g0.land ?? 1); n++) marks.push(r.int(-3, coast ? 2 : 3) + ',' + r.int(-3, 3)); const trees = (x, z, n, R = 31) => { for (let k = 0; k < n * ((bio && bio.trees) || 1); k++) props.tree.push({ x: x + r.range(-R, R), z: z + r.range(-R, R), r: r() * 6, s: r.range(1.3, 2.5) }); };
    const landmark = (x, z) => { const t = r(); if (t < .34) { const h = r.range(100, 150), a = vol(x, z, 20, 20, h, S.STONE, r), b = vol(x, z, 40, 40, 12, S.GLASS, r, a.H), c = vol(x, z, 25, 25, 8, S.GLASS, r, a.H + b.H), d = vol(x, z, 5, 5, 48, S.METAL, r, a.H + b.H + c.H); W.add([a, b, c, d]); trees(x, z, 8, 34); }
      else if (t < .67) { const v = []; let y = 0; const sd = r(); for (let w = 65; w >= 15; w -= 10) { const a = vol(x, z, w, w, r.range(14, 34), S.STONE, r, y); a.seed = sd; v.push(a); y += a.H; } W.add(v); }
      else { for (const s of [-1, 1]) { W.add([vol(x, z + s * 27.5, 65, 15, 24, S.GLASS, r)]); W.add([vol(x + s * 27.5, z, 15, 40, 24, S.GLASS, r)]); } W.paint(x, z, 34, (o, d, a, b) => { const px = (a + .5) * T - HALF - x, pz = (b + .5) * T - HALF - z; if (Math.max(Math.abs(px), Math.abs(pz)) < 20) gd[o + 3] = 1; }); } };
    const N = 6, cxr = r.range(-1.5, 1.5), czr = r.range(0, 2);
    for (let i = -N; i <= N; i++) for (let k = -N; k <= N; k++) {
      const x = i * PITCH, z = k * PITCH; if (coast && x > 400) continue; const R = Math.hypot(i - cxr, k - czr), core = clamp(1 - R / 6.4);
      if (tset.has(i + ',' + k)) { reactor(x, z); for (const [a, b] of [[-26, -26], [26, 26]]) W.add([vol(x + a, z + b, 15, 15, r.range(8, 16), S.METAL, r)]); continue; }
      if (marks.includes(i + ',' + k) && !(i === 0 && k === -2)) { landmark(x, z); continue; }
      if (r() < parkP && core < .85) { W.paint(x, z, 60, (o, d, a, b) => { const px = (a + .5) * T - HALF - x, pz = (b + .5) * T - HALF - z; if (Math.max(Math.abs(px), Math.abs(pz)) < 35) gd[o + 3] = 1; }); parks.add(i + ',' + k); trees(x, z, 16); for (let n = 0; n < 6; n++) props.bench.push({ x: x + r.range(-28, 28), z: z + r.range(-28, 28), r: r() * 6, s: 1.1 }); continue; }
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
    const kinds = Object.entries(CARS).flatMap(([k, c]) => Array(Math.round(c.n * 50)).fill(k)); for (let n = 0; n < 330; n++) { const l = r.int(-6, 5) * PITCH + PITCH / 2, a = r.range(-600, 600), s = r() < .5 ? 1 : -1, lane = r.pick([1.8, 5.2]) * s, ns = r() < .5, x = ns ? l + lane : a, z = ns ? a : l + lane; if (inW(x)) continue; const c = { x, z, r: ns ? (s > 0 ? Math.PI : 0) : (s > 0 ? Math.PI / 2 : -Math.PI / 2), c: r.pick([0xd4d5d6, 0xc8c9ca, 0x101113, 0x17181a, 0x6d7277, 0x8f9498, 0x7a0f0c, 0x12305a, 0x1d3b33, 0x2b2f33, 0xa8abad, 0x54382a, 0xc9b98f]) }; const t = r(); if (t < .05) { c.c = r.pick([0xb02318, 0xe7e2d2, 0x1f5a8a]); props.bus.push(c); } else if (t < .11) { c.c = r.pick([0xc9c9c4, 0x8c1a12, 0x1d4a7a, 0xd9a521]); props.truck.push(c); } else { c.t = r.pick(kinds); if (c.t === 'sedan' && r() < .22) c.c = 0xe0a010; props.car.push(c); } }
    for (let n = 0; n < 150; n++) { const l = r.int(-6, 5) * PITCH + PITCH / 2, a = r.int(-60, 60) * 9.5, off = Math.abs(((a + 48) % 96 + 96) % 96 - 48), s = r() < .5 ? 1 : -1, ns = r() < .5, x = ns ? l + s * 8.6 : a, z = ns ? a : l + s * 8.6; if (off > 32 || inW(x)) continue; props.car.push({ x, z, r: ns ? (s > 0 ? Math.PI : 0) : (s > 0 ? Math.PI / 2 : -Math.PI / 2), c: r.pick([0xd4d5d6, 0x101113, 0x6d7277, 0x7a0f0c, 0x12305a, 0x8f9498]), t: r.pick(kinds) }); } // parked at the kerb
    for (let i = -6; i < 6; i++) for (let k = -6; k < 6; k++) { const x = i * PITCH + 48, z = k * PITCH + 48; if (inW(x + 14)) continue; props.signal.push({ x: x + 11.6, z: z + 11.6, r: Math.PI }, { x: x - 11.6, z: z - 11.6, r: 0 }); if (r() < .8) props.hydrant.push({ x: x + 13, z: z - 17, r: 0 }); for (const [a, b] of [[4.6, 30], [4.6, 66], [30, 4.6], [66, 4.6]]) { const m = { x: x + a, z: z + b, r: r() * 6 }; if (inW(m.x)) continue; props.manhole.push(m); props.hole.push({ ...m }); } }
    for (let i = -6; i < 6; i++) for (let k = -13; k <= 13; k++) { const l = i * PITCH + PITCH / 2, a = k * 48 + 24 - (k & 1 ? 8 : 0); if (Math.abs(((a + 48) % 96 + 96) % 96 - 48) > 34 || Math.abs(a) > 610) continue; if (!inW(l + 11)) { props.lamp.push({ x: l + 11.2, z: a, r: Math.PI }); if (!wildAt(l, a) && r() < .3) props.bench.push({ x: l - 13.4, z: a - 6, r: Math.PI / 2, s: 1.1 }); if (r() < .6) props.tree.push({ x: l - 12.3, z: a + 5, r: r() * 6, s: r.range(.9, 1.5) }); } if (!inW(a)) props.lamp.push({ x: a, z: l + 11.2, r: Math.PI / 2 }); }
    // skyline beyond the battlefield
    for (let n = 0; n < 420; n++) { const a = r() * 6.283, d = r.range(700, 1900), x = Math.round(Math.cos(a) * d / PITCH) * PITCH + r.range(-16, 16), z = Math.round(Math.sin(a) * d / PITCH) * PITCH + r.range(-16, 16); if (Math.max(Math.abs(x), Math.abs(z)) < HALF + 34 || (coast && x > 380)) continue; const h = r.range(14, 60) + (r() < .15 ? r.range(20, 110) : 0); W.add([vol(x, z, r.int(5, 8) * 5, r.int(5, 8) * 5, h * Math.min(1.2, sc.tall || 1), st2(r, h), r)], { ghost: true }); }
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
  const glow = { mat: { glow: true } };
  const car = { glow: true, car: true };
  if (kind !== 'alien') for (const k of Object.keys(CARS)) { const l = props.car.filter(c => c.t === k); if (l.length) W.propSet('car-' + k, CARS[k].geo(), l, { name: 'car', boom: true, mat: car, body: carBody(k) }); }
  if (props.tree.length) { const kinds = bio ? bio.tree : ['broad'], n = kinds.length; kinds.forEach((k, i) => W.propSet('tree' + i, treeGeo(r, k, (bio && bio.leaf) || undefined), props.tree.filter((_, j) => j % n === i), { name: 'tree', mat: { leaf: true, side: THREE.DoubleSide, metalness: 0 }, body: { k: 'box', w: 1.1, h: 5, l: 1.1, m: .35, buoy: 1.3 } })); }
  if (kind === 'city') {
    W.propSet('bus', busGeo(), props.bus, { boom: true, mat: car, body: { k: 'car', w: 2.7, h: 3.1, l: 11.4, m: 9, buoy: 1.15 } }); W.propSet('truck', truckGeo(), props.truck, { boom: true, mat: car, body: { k: 'car', w: 2.5, h: 3.5, l: 8.8, m: 7, buoy: 1.15 } });
    W.propSet('lamp', lampGeo(), props.lamp, { ...glow, shadow: false, body: { k: 'box', w: .3, h: 8, l: .3, m: .3 } }); W.propSet('signal', signalGeo(), props.signal, { ...glow, body: { k: 'box', w: .3, h: 6, l: .3, m: .4 } }); W.propSet('hydrant', hydrantGeo(), props.hydrant, { ...glow, body: { k: 'box', w: .5, h: 1.2, l: .5, m: .2 } }); W.propSet('bench', benchGeo(), props.bench, { body: { k: 'box', w: 1.8, h: .9, l: .5, m: .1, buoy: 1.4 } });
    W.propSet('hole', holeGeo(), props.hole, { shadow: false, mat: { bare: true } }); W.propSet('manhole', coverGeo(), props.manhole, { shadow: false, mat: { surf: 'rust', scale: .5, roughness: .6, metalness: .5, bare: true }, body: { k: 'tube', r: .76, h: .16, m: .12, buoy: .1 } });
  }
  if (kind === 'desert') W.propSet('rock', rockGeo(gk === 3 ? 0x8a8078 : 0x9a8468), props.rock, { mat: { surf: gk === 3 ? 'rock' : 'sandstone', scale: .22 }, body: { k: 'box', w: 2.2, h: 1.6, l: 2.2, m: 6, heavy: 2 } });
  if (kind === 'alien') W.propSet('shard', shardGeo(0x14806f, .3), props.shard, { body: { k: 'box', w: 1.6, h: 4, l: 1.6, m: 2 }, mat: { glow: true, roughness: .16, metalness: .1, surf: 'chitin', scale: .12 } });

  // ground: a fine grid for craters plus a wide apron to the horizon
  const gm = groundMaterial(W.gtex, gk), TN = 5, tw = HALF * 2 / TN, seg = Math.round(q.ground / TN); for (let i = 0; i < TN; i++) for (let k = 0; k < TN; k++) { const x = (i + .5) * tw - HALF, z = (k + .5) * tw - HALF, g = new THREE.PlaneGeometry(tw, tw, seg, seg).rotateX(-Math.PI / 2).translate(x, 0, z), m = new THREE.Mesh(g, gm); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, -10, z), tw * .71 + 60); m.receiveShadow = true; W.group.add(m); }
  const F = 4200, ap = (x0, z0, x1, z1, y) => { const a = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 8, 8).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2); a.deleteAttribute('uv'); return a; }, H = HALF, E = coast ? 436 : F, yy = -.25;
  const rim = [ap(-F, -F, -H, F, yy), ap(-H, -F, E, -H, yy), ap(-H, H, E, F, yy)]; if (!coast) rim.push(ap(H, -H, F, H, yy));
  const ring = new THREE.Mesh(merge(rim), gm); ring.frustumCulled = false; W.group.add(ring);
  const mh = kind === 'alien' ? 420 : bio ? bio.mount * (g0.peaks || 1) : kind === 'desert' ? 260 : 0;
  if (mh) { // a ring of ridges between the edge of the map and the sky
    const NA = 260, NR = 22, P = [], X = [], ox = r() * 50; for (let j = 0; j <= NR; j++) for (let i = 0; i < NA; i++) { const a = i / NA * 6.28319, R = lerp(kind === 'city' ? 1750 : 1000, 4300, (j / NR) ** 1.25), x = Math.cos(a) * R, z = Math.sin(a) * R, n = (f, k) => 1 - Math.abs(noise3(x * f + ox, k, z * f) * 2 - 1), t = clamp(j / 5), h = (n(.0011, 1) ** 2 * .62 + n(.0027, 5) ** 2 * .27 + n(.008, 9) * .11) * mh * 1.5 * t * t * (3 - 2 * t) * (coast ? clamp((300 - x) / 900) : 1); P.push(x, h - 4, z); if (j < NR) { const b = (i + 1) % NA, o = j * NA; X.push(o + i, o + b, o + i + NA, o + b, o + b + NA, o + i + NA); } }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); mg.setIndex(X); mg.computeVertexNormals(); if (mg.attributes.normal.getY(NA * 3) < 0) { const N = mg.attributes.normal; for (let i = 0; i < N.array.length; i++) N.array[i] *= -1; } const mm = mountainMaterial(); mm.side = THREE.DoubleSide; const me = new THREE.Mesh(mg, mm); me.frustumCulled = false; W.group.add(me);
  }
  if (coast) { const w = new THREE.Mesh(new THREE.PlaneGeometry(F, F * 2, 1, 1).rotateX(-Math.PI / 2).translate(436 + F / 2 - 6, -2.6, 0), waterMaterial()); W.group.add(w); }
  W.spawn = kind === 'city' ? V3(48, 0, -240) : kind === 'desert' ? V3(0, 0, -170) : V3(0, 0, -200);
  W.rivalSpawn = kind === 'city' ? V3(48, 0, 144) : V3(0, 0, 130);
  W.dead = 0; W.killedNow = 0; W.flush(); return W;
}
const st2 = (r, h) => h > 60 ? r.pick([S.GLASS, S.STONE]) : r.pick([S.STONE, S.BRICK, S.GLASS]);
