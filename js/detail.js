// The small things that make a place look lived in: what stands on the roofs, what trims old stone, and what
// lies about on the ground. It draws from its own random numbers, so a world code keeps its streets and buildings.
import * as THREE from 'three';
import { rng, clamp, V3 } from './util.js';
import { STYLE as S } from './materials.js';
import { bx, cy, merge, card, tag, paintGeo } from './models.js';

const own = v => rng((v.seed * 1e6 + v.x * 131 + v.z * 977 + v.y * 7) | 0), TILT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-.42, 0, 0)), TURN = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0));
export const pad = v => v.style === S.GLASS && v.H > 60 && Math.min(v.W, v.D) > 19 && v.seed * 3.3 % 1 > .5; // has a helipad; the roof shader paints it

// ---------- roofs ----------
export function roofs(v, few, L) {
  const { W, H, D } = v, st = v.style; if (v.roofK || st > S.METAL || H < 6 || W < 10 || D < 10) return; const r = own(v), area = W * D, hx = W / 2 - 1.4, hz = D / 2 - 1.4, used = v.deco.map(d => [d[0], d[1], d[2] / 2, d[4] / 2]); for (const k of v.kids) used.push([k.x - v.x, k.z - v.z, k.W / 2 + .8, k.D / 2 + .8]);
  const spot = (w, d) => { if (hx < w / 2 || hz < d / 2) return null; for (let n = 10; n--;) { const x = r.range(-1, 1) * (hx - w / 2), z = r.range(-1, 1) * (hz - d / 2); if (used.every(u => Math.abs(u[0] - x) > u[2] + w / 2 + .7 || Math.abs(u[1] - z) > u[3] + d / 2 + .7)) { used.push([x, z, w / 2, d / 2]); return [x, z]; } } return null; };
  const add = (x, z, w, h, d, s, y = 0, sd = .3, rot) => v.deco.push([x, z, w, h, d, s, y, sd, rot]), old = st === S.BRICK || st === S.STONE && v.seed < .5; let p;
  if (pad(v) && !v.kids.length) used.push([0, 0, 7.5, 7.5]);
  if (H < 75 && Math.max(W, D) > 19 && r() < (L ? L.board : .15)) { // a billboard at the edge, facing the street
    const a = W >= D, s = r() < .5 ? 1 : -1, e = (a ? D : W) / 2 - 1.3, sd = r(); used.push(a ? [0, s * e, 7, .8] : [s * e, 0, .8, 7]); for (const o of [-5, 0, 5]) { add(a ? o : s * e, a ? s * e : o, .35, 3, .35, S.FIN, 0, .2); add(a ? o : s * (e - 1), a ? s * (e - 1) : o, .25, 7, .25, S.FIN, 0, .2); }
    add(a ? 0 : s * e, a ? s * e : 0, a ? 13 : .4, 6, a ? .4 : 13, S.SIGN, 3, sd); add(a ? 0 : s * (e + .5), a ? s * (e + .5) : 0, a ? 13 : .9, .12, a ? .9 : 13, S.FIN, 2.7, .2);
  }
  if (st !== S.METAL && (p = spot(4.4, 5.6))) { add(...p, 4.4, 3.2, 5.6, S.TRIM, 0, old ? .1 : .7); add(...p, 5, .3, 6.2, S.FIN, 3.2, .2); add(p[0] + 2.22, p[1], .12, 2.2, 1.2, S.FIN, 0, .2); add(p[0] + 2.6, p[1], .5, .15, 1.2, S.LIGHT, 2.35, .2); }
  if (old && H < 115 && r() < (L ? L.tank : .5) && (p = spot(5, 5))) { for (const a of [-1.6, 1.6]) for (const b of [-1.6, 1.6]) add(p[0] + a, p[1] + b, .3, 3.6, .3, S.FIN, 0, .2); add(...p, 4.5, .25, 4.5, S.FIN, 3.6, .2); add(...p, 3.9, 4.4, 3.9, S.DECO, 3.85, .8); add(...p, 3.9, 4.4, 3.9, S.DECO, 3.85, .8, TURN); add(...p, 3, .8, 3, S.DECO, 8.25, .8, TURN); } // water tank
  const k = few ? .5 : 1; for (let n = clamp(Math.round(area / 280 * k), 1, 5); n--;) { const m = r.int(2, 4), a = r() < .5; if (!(p = spot(a ? m * 3.1 : 2.4, a ? 2.4 : m * 3.1))) continue; for (let i = 0; i < m; i++) { const o = (i - (m - 1) / 2) * 3.1, x = p[0] + (a ? o : 0), z = p[1] + (a ? 0 : o); add(x, z, 2.4, 1.5, 2.1, S.DECO, .3, .1 + r() * .3); add(x, z, 1.6, .16, 1.6, S.FIN, 1.8, .2); } } // air conditioning
  if (area > 420) for (let n = few ? 1 : r.int(1, 3); n--;) { const L = r.range(7, 15), a = r() < .5; if (!(p = spot(a ? L : 1.2, a ? 1.2 : L))) continue; add(...p, a ? L : 1.1, .9, a ? 1.1 : L, S.DECO, .5, .15); for (const e of [-1, 1]) add(p[0] + (a ? e * L / 2 : 0), p[1] + (a ? 0 : e * L / 2), 1.5, 1.6, 1.5, S.DECO, 0, .25); } // ducts
  if (!old && st !== S.METAL && r() < .5) for (let n = 2; n--;) { const w = r.range(8, 13); if (!(p = spot(w, 7))) continue; for (let i = -1; i < 2; i++) { add(p[0], p[1] + i * 2.4, w, .12, 1.8, S.FIN, .75, .1, TILT); add(p[0], p[1] + i * 2.4, w * .9, .7, .12, S.FIN, 0, .7); } } // solar panels
  for (let n = clamp(Math.round(area / 95 * k), 2, 11); n--;) if (p = spot(.9, .9)) { const h = r.range(.6, 1.7); add(...p, .6, h, .6, S.DECO, 0, r()); add(...p, .95, .14, .95, S.FIN, h, .2); }
  if (!v.kids.length && r() < .55 && (p = spot(1, 1))) { const h = r.range(3, 6.5); add(...p, .12, h, .12, S.FIN, 0, .2); add(...p, 1.9, .08, .08, S.FIN, h * .92, .2); add(...p, 1.3, .08, .08, S.FIN, h * .78, .2); }
}

// ---------- old sandstone ----------
// k: the drawing helpers of the building being dressed
export function sandstone(v, { on, band, cell, len }) {
  const { W, H, D, ny, trim } = v, r = own(v), top = !v.kids.length, ends = [-1, 1]; if (H < 6) return; const T = (b, st, seed, o) => trim.push({ b, st, seed, ...o });
  if (W === 10 && H > 30) { band(.9, 1.8, 1.4, .7, 0, S.SAND, .4); band(2.2, .8, .7, .35, 0, S.SAND, .4); for (const j of [3, 8]) if (j < ny) band(j * 4, .7, .5, .25, j, S.SAND, .4); band(H - 1.2, 1, .9, .45, ny - 1, S.SAND, .4); return; } // columns
  if (v.base) band(.7, 1.4, .8, .35, 0, S.SAND, .4);
  if (W > 20 && H <= 8.1) { band(H - .5, .9, .5, .2, ny - 1, S.SAND, .4); for (let n = Math.round(W / 14); n--;) { const a = r() < .5, s = r.pick(ends), u = r.range(-.45, .45), h = r.range(.8, 2.2); v.deco.push([a ? u * W : s * (W / 2 - 1.7), a ? s * (D / 2 - 1.7) : u * D, r.range(1.4, 3.4), h, r.range(1.4, 2.6), S.SAND, 0, .4]); } return; } // pyramid steps, with loose blocks on the ledges
  band(H - .6, 1.1, .9, .4, ny - 1, S.SAND, .4);
  if (W >= 30 && v.base) { // a temple: pilasters and a tall doorway
    for (let f = 0; f < 4; f++) for (let u = -len(f) / 2 + 2; u < len(f) / 2; u += 8) if (Math.abs(u) > 6 || f !== 3) T(on(f, u, H / 2, 2, H, 1, .4), S.SAND, .4, { tall: true });
    T(on(3, 0, 7, 8, 14, .3, .12), S.FIN, .1, { cell: cell(3, 0, 1) }); for (const s of ends) T(on(3, s * 5, 8, 2.2, 16, 2, .9), S.SAND, .4, { cell: cell(3, s * 5, 1) }); T(on(3, 0, 16.6, 14, 2.2, 2.6, 1.1), S.SAND, .4, { cell: cell(3, 0, 3) }); return;
  }
  if (!v.base) return;
  if (H > 30) { for (const j of [4, 9]) if (j < ny) band(j * 4, .8, .6, .28, j, S.SAND, .4); return; } // obelisks and gate towers
  // houses: a door, small windows, roof beams poking through, a stepped wall round the roof
  const F = r.int(0, 3); T(on(F, 0, 1.35, 1.7, 2.7, .2, .08), S.FIN, .1, { cell: cell(F, 0, 0) }); T(on(F, 0, 2.95, 2.6, .5, .5, .2), S.SAND, .4, { cell: cell(F, 0, 0) }); if (r() < .5) T(on(F, 0, 3.4, 4.5, .12, 2.6, 1.3), S.AWNING, r(), { cell: cell(F, 0, 0) });
  for (let f = 0; f < 4; f++) { for (let j = 0; j < ny; j++) for (let u = -len(f) / 2 + 2.5; u < len(f) / 2; u += 5) if (r() < .45 && (j || f !== F)) T(on(f, u, j * 4 + 2.3, 1, 1.3, .16, .06), S.FIN, .1, { cell: cell(f, u, j) }); if (f & 1) for (let u = -len(f) / 2 + 1.2; u < len(f) / 2; u += 2.2) T(on(f, u, H - 1.9, .34, .34, 1.7, .7), S.DECO, .8, { cell: cell(f, u, ny - 1) }); }
  if (top) { for (const a of ends) for (const b of ends) v.deco.push([a * (W / 2 - .8), b * (D / 2 - .8), 1.6, 1.5, 1.6, S.SAND, 0, .4]); if (r() < .4) for (const a of ends) v.deco.push([a * 2.4, 0, .2, 2.4, .2, S.FIN, 0, .1], [a * 2.4, 3, .2, 2.4, .2, S.FIN, 0, .1]), a > 0 && v.deco.push([0, 1.5, 5.6, .12, 4, S.AWNING, 2.4, r()]); }
}

// ---------- shapes ----------
function clump(r, tint, n, w, h, d, s) { const l = []; for (let i = 0; i < n; i++) { const c = V3(r.range(-1, 1) * w, 4.4 + r() * h, r.range(-1, 1) * d); card(l, c, r.range(.8, 1.25) * s, V3(0, 4.4, 0), r, .07 + .09 * (c.y - 4.4) / h, tint); } const g = merge(l); g.translate(0, -4.1, 0); return g; }
const bush = (r, t) => clump(r, t, 22, .85, 1.1, .85, 1.3), hedge = (r, t) => clump(r, t, 30, 1.5, 1, .45, 1.15);
const tub = (r, t) => merge([tag(bx(2.6, .75, 1.2, 0, .38, 0, 0x77736b)), tag(bx(2.75, .12, 1.35, 0, .75, 0, 0x8d897f)), clump(r, t, 16, 1, .7, .35, 1).translate(0, .55, 0)]);
const stone = (R, n, c, sy = .7) => { const g = new THREE.IcosahedronGeometry(R, n), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .22 * Math.sin(x * 3.1 + y * 5.3) * Math.cos(z * 4.1 + x * 2.2); p.setXYZ(i, x * k, y * k * sy + R * .3, z * k); } g.computeVertexNormals(); return paintGeo(g, c); };
const pit = () => merge([bx(1.9, .06, 1.9, 0, .04, 0, 0x2b2723), ...[-1, 1].flatMap(s => [bx(2.1, .1, .14, 0, .05, s, 0x55524c), bx(.14, .1, 2.1, s, .05, 0, 0x55524c)])]);
const tent = () => { const g = new THREE.CylinderGeometry(3.2, 3.2, 9, 3).rotateX(Math.PI / 2).rotateZ(Math.PI).scale(1.15, .85, 1).translate(0, 1.3, 0); return merge([paintGeo(g, 0x7a7050), bx(.12, 3.4, .12, 0, 1.7, 4.7, 0x2c2a24), bx(.12, 3.4, .12, 0, 1.7, -4.7, 0x2c2a24)]); };
const crates = () => merge([bx(1.7, 1.5, 1.7, 0, .75, 0, 0x5f5638), bx(1.8, .16, 1.8, 0, 1.2, 0, 0x3d3724), bx(1.5, 1.2, 1.5, 1.9, .6, .3, 0x6b6044), bx(1.3, 1.1, 1.3, .3, 2.05, .1, 0x57502f), cy(.5, .5, 1.3, -1.6, .65, .4, 0x3c4630, 10), cy(.5, .5, 1.3, -1.7, .65, -.8, 0x3c4630, 10)]);
const tank = () => merge([cy(1.5, 1.5, 6, 0, 2.3, 0, 0x8b8468, 16, 'x'), cy(1.52, 1.52, .3, 0, 2.3, 1.8, 0x4b4632, 16, 'x'), cy(1.52, 1.52, .3, 0, 2.3, -1.8, 0x4b4632, 16, 'x'), bx(2.4, .9, .4, 0, .45, 2, 0x3a3626), bx(2.4, .9, .4, 0, .45, -2, 0x3a3626)]);
const bags = () => merge(Array.from({ length: 21 }, (_, i) => { const row = i < 9 ? 0 : i < 16 ? 1 : 2, k = i - [0, 9, 16][row], n = [9, 7, 5][row]; return bx(.95, .36, .6, (k - (n - 1) / 2) * 1, .18 + row * .35, (k * 7 + row) % 3 * .06, k & 1 ? 0x8d7d58 : 0x9a8a63); }));
const pod = () => { const g = new THREE.SphereGeometry(1, 12, 9).scale(1, 1.55, 1).translate(0, 1.2, 0), l = [paintGeo(g, 0x2a1826), paintGeo(new THREE.SphereGeometry(.42, 8, 6).translate(0, 2.55, 0), 0x3ff0c0, 1.5)]; for (let i = 0; i < 5; i++) { const a = i * 1.257; l.push(paintGeo(new THREE.ConeGeometry(.24, 2.2, 5).rotateX(1.1).translate(0, .35, 1).rotateY(a), 0x1a1018)); } return merge(l); };
const statue = () => merge([bx(4.4, .5, 4.4, 0, .25, 0, 0x8d877a), bx(3.4, .5, 3.4, 0, .75, 0, 0x99937f), bx(2.2, 2.6, 2.2, 0, 2.3, 0, 0x8a8474), bx(2.7, .35, 2.7, 0, 3.7, 0, 0x99937f), paintGeo(new THREE.CylinderGeometry(.42, .95, 8.5, 4).rotateY(Math.PI / 4).translate(0, 8.1, 0), 0x948d7c), paintGeo(new THREE.ConeGeometry(.6, 1, 4).rotateY(Math.PI / 4).translate(0, 12.8, 0), 0xb58a3a)]);
const arch = () => { const l = []; for (let i = 0; i < 13; i++) { const a = i / 12 * Math.PI, R = 9; l.push(paintGeo(new THREE.CylinderGeometry(.55 + .35 * Math.abs(Math.cos(a)), .7 + .35 * Math.abs(Math.cos(a)), 2.7, 7).rotateZ(a).translate(Math.cos(a) * R, Math.sin(a) * R * 1.15, 0), i & 1 ? 0x241628 : 0x32203a)); if (i > 1 && i < 11) l.push(paintGeo(new THREE.ConeGeometry(.3, 1.8, 5).rotateZ(a - Math.PI / 2).translate(Math.cos(a) * (R + 1.2), Math.sin(a) * (R + 1.2) * 1.15, 0), 0x18d8a8, .5)); } return merge(l); };

// ---------- what lies about ----------
// Decide where things go. free(x, z): open ground. Returns lists by name for place().
export function scatter({ W, kind, bio, props, spots, parks, lawns, RC, real, few, seed, wild, PITCH }) {
  const r = rng(seed ^ 0xdeca1), L = { bush: [], hedge: [], tub: [], pit: [], stone: [], block: [], tent: [], crates: [], tank: [], bags: [], pod: [], arch: [], statue: [] }, k = few ? .5 : 1, far = Math.max, clear = (x, z, m = 0) => [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]].every(([a, b]) => !W.solid(x + a, 2, z + b)), at = (x, z, s = 1, o) => ({ x, z, s, r: r() * 6.283, ...o }), leafy = !bio || bio.tree.includes('broad');
  if (kind === 'city') {
    if (leafy) for (const id of parks) { // hedges round the park with a gap at each corner and side, shrubs along the round path
      const [i, j] = id.split(',').map(Number), x = i * PITCH, z = j * PITCH; L.statue.push({ x, z, r: 0, s: 1 }); for (let a = -26; a <= 26; a += 2.35) { if (Math.abs(a) < 4) continue; for (const s of [-1, 1]) L.hedge.push({ x: x + a, z: z + s * 32, r: 0, s: 1 }, { x: x + s * 32, z: z + a, r: Math.PI / 2, s: 1 }); }
      for (let n = 0; n < 14; n++) { const a = n / 14 * 6.283 + .22, R = 14.5 + (n & 1); if (Math.abs(Math.abs(Math.sin(a)) - Math.abs(Math.cos(a))) > .3) L.bush.push(at(x + Math.cos(a) * R, z + Math.sin(a) * R, r.range(.8, 1.3))); }
      props.tree = props.tree.filter(p => far(Math.abs(p.x - x), Math.abs(p.z - z)) > 40 || (Math.hypot(p.x - x, p.z - z) > 13 && Math.abs(Math.abs(p.x - x) - Math.abs(p.z - z)) > 2.2));
    }
    if (leafy) for (const p of props.tree) if (p.s > 1.7 && r() < .3 * k) { const a = r() * 6.283, x = p.x + Math.cos(a) * 2.6, z = p.z + Math.sin(a) * 2.6; if (clear(x, z) && (!RC || RC.at(x, z) > 5)) L.bush.push(at(x, z, r.range(.7, 1.4))); }
    if (RC && leafy) for (const [x, z, R] of lawns) for (let n = 0; n < 3 * k; n++) { const a = x + r.range(-R, R), b = z + r.range(-R, R); if (clear(a, b) && RC.at(a, b) > 5) L.bush.push(at(a, b, r.range(.7, 1.4))); }
    for (const p of props.tree) if (p.s <= 1.5 && (!RC || RC.at(p.x, p.z) < 3.2)) L.pit.push({ x: p.x, z: p.z, r: 0, s: 1 });
    if (spots.length) for (let n = 0; n < 150 * k; n++) { const [x, z, nx, nz, w] = spots[(r() * spots.length) | 0], a = x + nx * 3.7, b = z + nz * 3.7; if (w < 6 || !clear(a, b) || (RC && RC.at(a, b) < 2) || L.tub.some(p => Math.hypot(p.x - a, p.z - b) < 5)) continue; L.tub.push({ x: a, z: b, r: Math.atan2(nx, nz), s: 1, c: undefined }); }
  } else if (kind === 'desert') {
    const ring = (n, a, b, f) => { for (let i = 0; i < n; i++) { const t = r() * 6.283, d = a + (b - a) * Math.sqrt(r()), x = Math.cos(t) * d, z = Math.sin(t) * d; if (clear(x, z, 1)) f(x, z); } };
    ring(520 * k, 30, 460, (x, z) => { L.stone.push(at(x, z, r.range(.25, .8))); if (r() < .4) for (let i = 0; i < 4; i++) L.stone.push(at(x + r.range(-3, 3), z + r.range(-3, 3), r.range(.15, .4))); }); // stones lie in families
    if (!bio || !/ice/.test(bio.nat)) ring(210 * k, 40, 470, (x, z) => { L.bush.push(at(x, z, r.range(.5, 1.2))); if (r() < .5) L.bush.push(at(x + r.range(-3, 3), z + r.range(-3, 3), r.range(.4, .8))); });
    for (let n = 0; n < 150 * k; n++) { const s = r.pick([-1, 1]), t = r(), [x, z] = t < .5 ? [s * r.range(17, 46), r.range(-60, 190)] : t < .8 ? [-150 + r.range(-80, 80), 170 + r.range(-80, 80)] : [r.range(-330, -80), r.range(-120, 100)]; if (clear(x, z, 1.5)) L.block.push(at(x, z, r.range(.5, 1.35))); } // fallen masonry
    for (let i = 0; i < 9; i++) L.tent.push({ x: 120 + (i % 5) * 13, z: -262 + (i > 4 ? 17 : 0), r: 0, s: 1 }); for (let i = 0; i < 26; i++) { const x = r.range(110, 330), z = r.range(-250, -80); if (clear(x, z, 3)) L.crates.push(at(x, z, r.range(.9, 1.2))); } for (let i = 0; i < 6; i++) L.tank.push({ x: 262 + i * 6, z: -232, r: 0, s: 1 }); for (let i = 0; i < 22; i++) { const x = 112 + i * 10.5; if (i % 6 !== 3 && clear(x, -78, 2)) L.bags.push({ x, z: -78 + (i & 1) * .8, r: 0, s: 1 }); }
    if (!wild) for (const n of ['stone', 'bush', 'block', 'crates']) L[n] = L[n].filter(p => props.car.every(c => Math.hypot(c.x - p.x, c.z - p.z) > 4));
  } else {
    for (let n = 0; n < 46 * k; n++) { const t = r() * 6.283, d = r.range(45, 430), x = Math.cos(t) * d, z = Math.sin(t) * d; for (let i = r.int(3, 8); i--;) { const a = r() * 6.283, q = r.range(0, 7), px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q; if (clear(px, pz, 1)) L.pod.push(at(px, pz, r.range(.6, 1.9))); } }
    for (let n = 0, t = 0; n < 26 * k && t < 400; t++) { const a = r() * 6.283, d = r.range(70, 420), x = Math.cos(a) * d, z = Math.sin(a) * d; if (!clear(x, z, 11)) continue; n++; const y = r() * 3.14, s = r.range(.8, 1.8); for (let i = 0; i < r.int(1, 4); i++) L.arch.push({ x: x + Math.sin(y) * i * 7, z: z + Math.cos(y) * i * 7, r: y, s: s * (1 - i * .13) }); }
  }
  return L;
}
export function place(W, L, { bio, kind, seed }) {
  const r = rng(seed ^ 0x1eaf), leaf = { leaf: true, side: THREE.DoubleSide, metalness: 0 }, dry = kind === 'desert', tint = dry ? (bio && /moss/.test(bio.nat) ? [.8, 1, .6] : [1.7, 1.25, .75]) : (bio && bio.leaf) || [1.05, 1, .9], rock = bio && bio.nat !== 'sand' ? 'rock' : 'sandstone', rc = rock === 'rock' ? 0x8a8078 : 0x9a8468;
  const set = (n, geo, o) => { if (L[n].length) W.propSet('d-' + n, geo(), L[n], { name: n, ...o }); };
  set('bush', () => bush(r, tint), { mat: leaf, far: 130 }); set('hedge', () => hedge(r, tint), { mat: leaf, far: 130 }); set('tub', () => tub(r, tint), { mat: leaf, far: 120, body: { k: 'box', w: 2.6, h: 1, l: 1.2, m: 1.2, buoy: .5 } });
  set('statue', statue, { mat: { surf: 'limestone', scale: .3 }, far: 90, body: { k: 'box', w: 3, h: 12, l: 3, m: 7, heavy: 2 } }); set('pit', pit, { far: 60, shadow: false }); set('stone', () => stone(1.3, 1, rc), { mat: { surf: rock, scale: .22 }, far: 120 }); set('block', () => merge([bx(3.4, 1.8, 2, 0, .7, 0, rc), bx(1.6, 1.3, 1.5, 2.6, .5, .9, rc)]).rotateX(.09), { mat: { surf: 'sandstone', scale: .22 }, far: 150, body: { k: 'box', w: 3.4, h: 1.7, l: 2, m: 5, heavy: 2 } });
  set('tent', tent, { far: 150, body: { k: 'box', w: 6, h: 4, l: 9, m: .6 } }); set('crates', crates, { far: 120, boom: true, body: { k: 'box', w: 3.4, h: 2, l: 2, m: .7 } }); set('tank', tank, { far: 150, boom: true, body: { k: 'box', w: 3, h: 3.6, l: 6, m: 4 } }); set('bags', bags, { far: 110, body: { k: 'box', w: 9, h: 1, l: .7, m: 2 } });
  set('pod', pod, { mat: { glow: true, roughness: .3, metalness: .1 }, far: 160, body: { k: 'box', w: 1.8, h: 2.6, l: 1.8, m: .5 } }); set('arch', arch, { mat: { glow: true, roughness: .35, metalness: .15 }, far: 60 });
}
