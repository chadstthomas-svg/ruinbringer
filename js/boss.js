import {machineGeometry} from './machine-detail.js';
// Chapter bosses: a warship, a walking fortress and a flying one. Each carries weapons that can be shot off;
// every one lost thins its armour. A boss stands in for a rival titan, so beams, blasts and fists all reach it.
import * as THREE from 'three';
import { clamp, damp, lerp, rand, rng, wrapAngle, V3 } from './util.js';
import { plainMaterial } from './materials.js';
import { bx, cy, merge, paintGeo } from './models.js';
import { dropOrb } from './rays.js';
import { newHit } from './strike.js';

const _a = V3(), _b = V3(), _c = V3(), _d = V3(), _l = V3(), _w = V3(), ORANGE = new THREE.Color(1, .5, .14), RED = new THREE.Color(1, .16, .1), HIT = newHit(), BLUE = new THREE.Color(.35, .8, 1);
const G1 = 0x8b97a1, G2 = 0x6a757e, G3 = 0x464e56, G4 = 0x1c2024, RUST = 0x6b4632, WARN = 0xc98a1c, WIN = 0xffd9a0, LAMP = 0xff3a1c;

// ---------- shapes ----------
// A hull through a row of cross-sections: [z, half width at the top, half width at the bottom, top, bottom]
function loft(S, c) {
  const p = [], q = (a, b, d, e) => p.push(...a, ...b, ...d, ...a, ...d, ...e), R = s => [[s[1], s[3], s[0]], [s[2], s[4], s[0]], [-s[2], s[4], s[0]], [-s[1], s[3], s[0]]];
  for (let i = 0; i < S.length - 1; i++) { const a = R(S[i]), b = R(S[i + 1]); for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; q(a[k], a[n], b[n], b[k]); } } { const a = R(S[0]), b = R(S[S.length - 1]); q(a[3], a[2], a[1], a[0]); q(b[0], b[1], b[2], b[3]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); return paintGeo(g, c);
}
const tilt = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
// Pipes, hatches, boxes and vents strewn over a flat top
function clutter(l, r, n, x, y, z, w, d, k = 1) { for (let i = 0; i < n; i++) { const s = k * r.range(.6, 2.2), h = k * r.range(.4, 2.4), a = x + r.range(-w, w), b = z + r.range(-d, d), t = r(); if (t < .6) l.push(bx(s * 1.5, h, s * r.range(.8, 2.4), a, y + h / 2, b, r.pick([G1, G2, G3]))); else if (t < .8) l.push(cy(s * .5, s * .6, h * 1.4, a, y + h * .7, b, G3, 10)); else l.push(cy(.3 * k, .3 * k, s * 5, a, y + .4 * k, b, RUST, 6, r() < .5 ? 'x' : 'z')); } }
const rail = (l, x0, z0, x1, z1, y) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 7), a = Math.atan2(x1 - x0, z1 - z0); for (let i = 0; i <= n; i++) l.push(bx(.22, 2.2, .22, lerp(x0, x1, i / n), y + 1.1, lerp(z0, z1, i / n), G2)); for (const h of [1.1, 2.2]) l.push(tilt(bx(.14, .14, L, 0, 0, 0, G2), (x0 + x1) / 2, y + h, (z0 + z1) / 2, 0, a)); };
const barrel = (r, L, y = 0, x = 0) => [cy(r * .8, r, L, x, y, L / 2, G3, 14, 'x'), cy(r * 1.35, r * 1.35, L * .3, x, y, L * .15, G2, 14, 'x'), cy(r * 1.15, r * 1.15, L * .07, x, y, L * .97, G4, 14, 'x')];
const GEO = {
  // ---- warship: 230 m, bow towards +z
  ship() {
    const l = [], r = rng(91), H = [[-115, 12, 9, 13, -10], [-100, 15.5, 12, 13, -10], [-30, 17, 14, 13, -11], [40, 16.5, 13, 13.5, -11], [80, 11, 7, 15.5, -10], [104, 4.5, 2, 18, -8], [116, .6, .3, 19.5, -3]]; l.push(loft(H, G1), loft(H.map(s => [s[0], s[2] * 1.02 + .35 + (s[1] - s[2]) * .32, s[2] * 1.03, -2, s[4] - .1]), 0x5a1f18)); l.push(loft(H.map(s => [s[0], s[1] + .25, s[1] + .1, s[3] + .05, s[3] - 1.4]), G3));
    for (const s of [-1, 1]) { rail(l, s * 15, -112, s * 16.6, -30, 13); rail(l, s * 16.6, -30, s * 16.1, 40, 13.2); rail(l, s * 16.1, 40, s * 10.6, 80, 14.4); rail(l, s * 10.6, 80, s * 1, 113, 17); for (let i = 0; i < 26; i++) l.push(cy(.42, .42, .3, s * 16.9, 4 + (i % 2) * 4, -74 + i * 4.4, 0x0c0e10, 8, 'z')); l.push(bx(1, 5, 3, s * 5.6, 10, 100, G4)); }
    l.push(bx(25, 8, 74, 0, 17, -14, G1), bx(20, 7, 50, 0, 24.5, -8, G1), bx(17, 7, 22, 0, 31.5, 8, G1), bx(20, 1, 25, 0, 35.4, 8, G2), bx(13, 6, 15, 0, 38.8, 7, G1), bx(22, 3.4, 9, 0, 43, 9, G1), bx(22.4, 1.5, 9.4, 0, 43.3, 9, WIN, 1.6), bx(23, .7, 10, 0, 45, 9, G3)); // bridge
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) for (let k = 0; k < 11 - i * 3; k++) l.push(bx(.3, 1, 1.4, s * [12.6, 10.1, 8.6][i], [18, 26, 33][i], -44 + i * 14 + k * 5.6, WIN, r() < .55 ? 1.6 : 0));
    for (const z of [-12, -30]) { l.push(tilt(cy(4.4, 5.6, 19, 0, 0, 0, G1, 18), 0, 35, z, -.12), tilt(cy(4.7, 4.5, 3, 0, 0, 0, G4, 18), 0, 44.6, z - 1.2, -.12), tilt(cy(4.9, 4.9, 1, 0, 0, 0, LAMP, 18), 0, 40, z - .6, -.12)); }
    for (const [z, h] of [[2, 26], [-40, 22]]) { l.push(cy(.7, 1.3, h, 0, 33 + h / 2, z, G2, 8)); for (let i = 1; i < 4; i++) l.push(bx(11 - i * 2, .4, .4, 0, 33 + h * (.4 + i * .17), z, G2)); l.push(bx(1, 1, 1, 0, 34 + h, z, LAMP, 8)); }
    for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) l.push(paintGeo(new THREE.CapsuleGeometry(1.4, 6, 4, 10).rotateX(Math.PI / 2).translate(s * 13.8, 22.6, -38 + i * 11), 0xb9552a), bx(3.4, .4, .4, s * 13, 24.4, -38 + i * 11, G2)); for (const z of [22, -52]) l.push(cy(2.4, 3, 3, s * 10.6, z > 0 ? 22 : 15, z, G2, 12), ...[-.6, .6].map(o => tilt(cy(.22, .3, 7, 0, 0, 0, G4, 8), s * 10.6 + o, z > 0 ? 26 : 19, z + s, .6, s * 1.2))); }
    clutter(l, r, 46, 0, 13, 58, 9, 16, .8); clutter(l, r, 40, 0, 13, -92, 11, 14, .8); clutter(l, r, 26, 0, 21, -34, 9, 14); clutter(l, r, 16, 0, 28, -18, 7, 12); l.push(cy(7.5, 7.5, 5, 0, 15, 34, G2, 24), cy(7.5, 7.5, 3, 0, 15, 60, G2, 24), cy(7.5, 7.5, 9.5, 0, 17.5, -57, G2, 24), cy(7.5, 7.5, 3, 0, 14, -82, G2, 24)); return merge(l);
  },
  radar: () => merge([bx(15, 4.6, .7, 0, 0, 0, G2), bx(13.6, 3.6, .3, 0, 0, .5, G4), bx(.8, 3, .8, 0, -3, 0, G3)]),
  turret: () => merge([loft([[-7.6, 5.4, 6.4, 5, 0], [2, 6, 7, 5.6, 0], [7.4, 4, 6, 3, 0]], G2), bx(9, .7, 7, 0, 5.7, -2, G1), bx(1.6, 1.4, 2.4, 3.6, 6.4, -3, G3), bx(1.6, 1.4, 2.4, -3.6, 6.4, -3, G3), bx(12.6, 1.3, 1.6, 0, 4.4, -7.4, G3)]),
  guns: () => merge([-3.4, 0, 3.4].flatMap(x => barrel(.95, 21, 0, x))),
  cells: () => { const l = [bx(13, 6, 13, 0, 3, 0, G2), bx(14, 1, 14, 0, .6, 0, G3)]; for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) l.push(bx(2.5, .5, 2.5, -4.6 + i * 3.1, 6.2, -4.6 + k * 3.1, G4), bx(.7, .2, .7, -4.6 + i * 3.1, 6.55, -4.6 + k * 3.1, LAMP, 3)); return merge(l); },
  // ---- walker: the body sits at the origin, front towards +z
  body() {
    const l = [], r = rng(17); l.push(loft([[-30, 11, 9, 7, -7], [-24, 17, 14, 12, -11], [8, 19, 15, 13, -12], [22, 14, 11, 9, -10], [31, 7, 6, 3, -7]], G2), loft([[-22, 15, 17, 15, 11], [6, 16, 18, 16, 12], [16, 11, 13, 12, 9]], G1)); for (const s of [-1, 1]) { l.push(tilt(loft([[-19, 3, 3.5, 8, -5], [15, 3, 4, 9, -6]], G1), s * 17, 0, 0)); l.push(tilt(bx(1.2, 10, 30, 0, 0, 0, G1), s * 20.6, 2, -2, 0, 0, s * .16)); for (let i = 0; i < 5; i++) l.push(tilt(bx(1.5, 1.6, 3.6, 0, 0, 0, i % 2 ? WARN : G4), s * 21.4, -2.6, -14 + i * 6, 0, 0, s * .16)); for (const z of [-19, 17]) l.push(cy(7, 7, 9, s * 17, -3, z, G3, 20, 'z'), cy(4.4, 4.4, 10.6, s * 17.6, -3, z, G4, 16, 'z'), cy(1.8, 1.8, 11.8, s * 17.9, -3, z, WARN, 12, 'z')); }
    l.push(bx(20, 5, 20, 0, 17, -9, G2), bx(12, 6, 11, 0, 21, -11, G1), bx(12.3, 1.2, 11.3, 0, 22, -11, WIN, 1.5)); for (const s of [-1, 1]) l.push(cy(2.2, 2.6, 15, s * 6, 22, -22, G3, 14), cy(2.4, 2.3, 1.4, s * 6, 30, -22, G4, 14), cy(.25, .4, 16, s * 7, 30, -5, G3, 6), bx(.9, .9, .9, s * 7, 38, -5, LAMP, 8)); clutter(l, r, 40, 0, 16, 0, 13, 15, .9); clutter(l, r, 12, 0, 19.4, -8, 8, 8, .7);
    for (let i = 0; i < 7; i++) l.push(bx(19 - i, .9, 1.4, 0, -12.4, -20 + i * 6, G3)); return merge(l);
  },
  head: () => merge([loft([[-6, 6, 6, 5, -5], [5, 7, 6, 5.4, -4.6], [15, 4, 4.4, 2.6, -3.6]], G1), bx(13.4, 1.6, 9, 0, 5.6, 0, G2), cy(3, 3.6, 3, 0, -.4, 15, G4, 20, 'x'), cy(2.1, 2.1, 3.5, 0, -.4, 15, LAMP, 20, 'x', 6), ...[-1, 1].flatMap(s => [bx(1.4, 5, 10, s * 7.2, -1, 4, G2), bx(.6, .8, 4, s * 7.3, 2.6, 6, WIN, 3), cy(.2, .3, 8, s * 5, 9, -3, G3, 6)])]),
  thigh: () => merge([loft([[0, 5.2, 5.2, 5.2, -5.2], [30, 4.2, 4.2, 4.4, -4.4], [42, 5, 5, 4.6, -4.6]], G2), bx(7, 2, 26, 0, 5.6, 17, G1), cy(1.1, 1.1, 32, 4.7, -3, 19, 0x9aa4ac, 10, 'x'), cy(1.1, 1.1, 32, -4.7, -3, 19, 0x9aa4ac, 10, 'x'), cy(5.4, 5.4, 12.5, 0, 0, 42, G3, 18, 'z'), cy(2, 2, 13.4, 0, 0, 42, WARN, 12, 'z')]),
  shin: () => merge([loft([[0, 4.6, 4.6, 4.8, -4.8], [14, 5.4, 5.4, 6, -5], [46, 3, 3, 3, -3]], G1), bx(5, 1.6, 22, 0, 6, 18, G2), cy(.9, .9, 34, 0, -5.4, 22, 0x9aa4ac, 10, 'x')]),
  foot: () => { const l = [cy(4.4, 7, 5, 0, 4.4, 0, G2, 16), cy(9, 10.5, 2.6, 0, 1.3, 0, G3, 8)]; for (let i = 0; i < 4; i++) l.push(tilt(bx(4.4, 2.4, 9, 0, 1.4, 10, G2), 0, 0, 0, 0, i * Math.PI / 2 + .785), tilt(bx(3.2, 1.6, 3, 0, 1, 15.4, G4), 0, 0, 0, 0, i * Math.PI / 2 + .785)); return merge(l); },
  cannon: () => merge([bx(9, 9, 14, 0, 0, -2, G1), bx(9.6, 2, 10, 0, 5, -2, G2), cy(3.4, 3.4, 12, 0, 0, -2, G3, 16, 'z'), ...barrel(1.9, 32, 0), bx(3, 3, 6, 0, -5, 4, G3), bx(9.2, 1, 1, 0, -3, -9, LAMP, 2)]),
  pod: () => { const l = [bx(13, 9, 16, 0, 0, 0, G1), bx(13.6, 1.4, 16.6, 0, 4.4, 0, G2), bx(13.6, 1.4, 16.6, 0, -4.4, 0, G2)]; for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) l.push(cy(1.2, 1.2, 1, -4.5 + i * 3, 1.8 - k * 3.6, 8, G4, 12, 'x'), cy(.8, .2, 1.4, -4.5 + i * 3, 1.8 - k * 3.6, 8, 0xb03020, 12, 'x')); return merge(l); },
  core: () => { const l = [cy(6.6, 6.6, 5, 0, 0, 0, G3, 24, 'x'), cy(5, 5, 6, 0, 0, 0, 0xff7a20, 24, 'x', 3.4), bx(14.5, 14.5, 2.4, 0, 0, 1.4, G2)]; for (let i = 0; i < 6; i++) l.push(tilt(bx(.8, 11, 6.6, 0, 0, 0, G4), 0, 0, 0, 0, 0, i * Math.PI / 6)); return merge(l); },
  // ---- flying fortress: 150 m across
  deck() {
    const l = [], r = rng(63); l.push(loft([[-72, 13, 8, 9, -6], [-56, 21, 14, 11, -11], [30, 23, 16, 12, -13], [58, 14, 9, 9, -9], [78, 4, 3, 4, -4]], G2), loft([[-52, 16, 19, 16, 10], [22, 17, 21, 17, 11], [40, 10, 14, 13, 9]], G1)); l.push(bx(26, 7, 40, 0, 20, -20, G1), bx(18, 7, 22, 0, 27, -22, G2), bx(12, 6, 12, 0, 33.4, -20, G1), bx(12.4, 1.6, 12.4, 0, 34.4, -20, WIN, 1.8), bx(26.3, 1, 38, 0, 21, -20, WIN, .9));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { l.push(tilt(loft([[0, 7, 5, 4, -4], [40, 5, 4, 3, -3]], G1), sx * 18, 1, sz * 34, 0, sx * Math.PI / 2 - sx * sz * .12), tilt(cy(1, 1, 44, 0, 0, 0, RUST, 8, 'x'), sx * 38, 5, sz * 34, 0, sx * Math.PI / 2 - sx * sz * .12)); }
    for (const s of [-1, 1]) { for (let i = 0; i < 9; i++) l.push(bx(1, 1.3, 3, s * 21.6, 5, -46 + i * 9, WIN, i % 3 ? 1.6 : 0)); l.push(bx(1.2, 5, 60, s * 23, 0, -12, G1)); for (let i = 0; i < 4; i++) l.push(cy(1.6, 2.2, 3, s * 13, 18.4, 8 - i * 14, G3, 12), tilt(cy(.3, .4, 8, 0, 4, 0, G4, 8), s * 13, 18.6, 8 - i * 14, .7, s * 1.3)); l.push(tilt(bx(1.4, 16, 14, 0, 0, 0, G1), s * 10, 16, -66, 0, 0, -s * .3), bx(1, 1, 1, s * 12.6, 24.6, -68, LAMP, 8)); }
    clutter(l, r, 34, 0, 17, 14, 13, 12); clutter(l, r, 22, 0, 23.5, -34, 10, 5, .8); clutter(l, r, 26, 0, 10, -60, 14, 8); for (let i = 0; i < 12; i++) l.push(bx(26 - Math.abs(i - 6), 1, 1.6, 0, -12.6 + Math.abs(i - 6) * .3, -44 + i * 8, G3)); l.push(cy(9, 7, 7, 0, -14, -4, G3, 28), cy(6, 5, 8.4, 0, -14.6, -4, G4, 28), cy(4.2, 4.2, 8.8, 0, -14.8, -4, 0xff5a20, 24, null, 4)); for (let i = 0; i < 8; i++) { const a = i * .785; l.push(tilt(bx(1.4, 9, 3, 0, 0, 0, G2), Math.cos(a) * 8.6, -17, -4 + Math.sin(a) * 8.6, 0, -a)); } return merge(l);
  },
  engine: () => { const l = [], T = new THREE.TorusGeometry(15, 2.8, 12, 36).rotateX(Math.PI / 2); l.push(paintGeo(T, G1), paintGeo(new THREE.CylinderGeometry(15.6, 14, 9, 36, 1, true), G2), paintGeo(new THREE.CylinderGeometry(13.6, 12.4, 9.2, 36, 1, true).scale(-1, 1, 1), G4), cy(4, 5.4, 10, 0, 0, 0, G2, 20), cy(3.2, 2, 4, 0, -6.4, 0, 0x7ad0ff, 20, null, 5)); for (let i = 0; i < 4; i++) l.push(tilt(bx(28, 1.4, 2, 0, 0, 0, G3), 0, -3.6, 0, 0, i * .785)); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; l.push(bx(1, 1, 1, Math.cos(a) * 17.6, 0, Math.sin(a) * 17.6, i % 3 ? WARN : LAMP, i % 3 ? 0 : 6)); } return merge(l); },
  fan: () => { const l = []; for (let i = 0; i < 9; i++) l.push(tilt(bx(12, .3, 2.6, 7, 0, 0, G4), 0, 1.4, 0, .3, i / 9 * 6.283)); return merge(l); },
};
const cache = {}, geo = k => cache[k] || (cache[k] = machineGeometry(k, GEO[k]));

// ---------- shared behaviour ----------
export class Boss {
  constructor(G, name, o) {
    Object.assign(this, { G, title: name, ai: true, machine: true, key: 'machine', plan: { name, role: '', rad: 5, h: o.h, melee: 1 }, sc: 1, form: 0, fling: null, morph: null, beam: null, dead: false, charge: 0, bomb: 0, deep: 0, rageT: 0, energy: 100, stag: 0, hitT: 0, t: 0, dt: 0, yaw: 0, phase: 1, pow: o.pow || 1, parts: [], boxes: [], what: 'weapons' });
    this.pos = V3(); this.vel = V3(); this.own = V3(); this.dir = V3(0, 0, 1); this.col = ORANGE.clone(); this.maxHp = this.hp = o.hp; this.root = new THREE.Group(); this.grp = new THREE.Group(); this.root.add(this.grp); this.mat = plainMaterial({ glow: true, surf: 'panel', scale: .11, roughness: .55, metalness: .35, side: THREE.DoubleSide }); this.last = V3(); this.hot = new THREE.Color(); G.scene.add(this.root); this.bm = G.fx.beam(RED); this.orb = G.fx.orb(RED);
  }
  mesh(k, x = 0, y = 0, z = 0, to = this.grp) { const m = new THREE.Mesh(geo(k), this.mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; to.add(m); return m; }
  // A weapon that can be destroyed. at: its middle in the boss's own space, r: its reach.
  part(label, obj, at, r, hp, x = {}) { const p = { label, obj, at: V3(...at), r, hp, max: hp, alive: true, cd: rand(1.5, 4), ...x }; this.parts.push(p); return p; }
  get left() { let n = 0; for (const p of this.parts) if (p.alive) n++; return n; }
  get armour() { return 1 - .6 * this.left / this.parts.length; }
  local(p, o) { const x = p.x - this.pos.x, z = p.z - this.pos.z, c = Math.cos(this.yaw), s = Math.sin(this.yaw); return o.set(x * c - z * s, p.y - this.pos.y - this.lift, x * s + z * c); }
  world(p, o) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), x = p.x, z = p.z; return o.set(this.pos.x + x * c + z * s, this.pos.y + this.lift + p.y, this.pos.z - x * s + z * c); }
  lift = 0;
  center(o) { return this.world(_l.set(...this.mid), o); }
  mid = [0, 0, 0];
  emit(o) { return this.center(o); }
  mul() { return this.pow; }
  dist() { return this.pos.distanceTo(this.G.camera.position); }
  sync() {} launch() {} transform() {} gain() {}
  // How far a point is from the hull, offset by plan.rad because callers take that off again.
  near(p) { const q = this.local(p, _l); this.last.copy(p); let d = 1e9; for (const [x, y, z, a, b, c] of this.boxes) d = Math.min(d, Math.hypot(Math.max(0, Math.abs(q.x - x) - a), Math.max(0, Math.abs(q.y - y) - b), Math.max(0, Math.abs(q.z - z) - c))); for (const s of this.parts) if (s.alive) d = Math.min(d, q.distanceTo(s.at) - s.r); if (this.legs) for (const g of this.legs) d = Math.min(d, seg(p, g.H, g.K) - 5, seg(p, g.K, g.F) - 4.5); return Math.max(0, d) + this.plan.rad; }
  // Points a player can lock on to: every live weapon, then the hull.
  marks() { const l = this.parts.filter(p => p.alive).map(p => this.world(p.at, V3())); l.push(this.center(V3())); return l; }
  hurt(d) {
    const G = this.G; if (this.dead || G.over || !(d > 0)) return; const q = this.local(this.last, _l).clone(); let best = null, bd = 16; for (const p of this.parts) if (p.alive) { const e = q.distanceTo(p.at) - p.r; if (e < bd) { bd = e; best = p; } }
    this.hitT = Math.min(1, this.hitT + d / 80); if (best) { best.hp -= d; best.hit = 1; } this.lose(d * this.armour); if (best && best.hp <= 0 && !this.dead) this.snap(best);
  }
  lose(d) {
    const G = this.G, P = G.player; d = Math.min(d, this.hp); this.hp -= d; if (P && !P.dead) { P.gain(d * .55); if (P.rageT <= 0) P.rage = Math.min(100, P.rage + d * .012); } if (this.hp <= .5) { this.hp = 0; this.dead = true; this.dt = 0; this.bm.grp.visible = this.orb.visible = false; this.fire = null; G.onDown(this); return; }
    const k = this.hp / this.maxHp, ph = k < .34 ? 3 : k < .67 ? 2 : 1; if (ph > this.phase) { this.phase = ph; G.audio.play('alarm', .5); this.burst(5); G.shake(1); }
  }
  // A weapon goes up
  snap(p) {
    const G = this.G; p.alive = false; if (p.obj) p.obj.visible = false; this.world(p.at, _w); G.fx.boom(_w, 16); G.fx.fire(_w, 16, 10, 30); G.fx.shock(_w, 130, 1.6, .7); G.fx.flash(_w, 0xffa050, 5000, .6); G.audio.boom(1.2); G.shake(1.5); for (let i = 0; i < 12; i++) G.world.chunk(_w.x, _w.y, _w.z, rand(-40, 40), rand(10, 46), rand(-40, 40), rand(1.4, 3.6), 7); const n = this.left; G.toast(n ? `${p.label} destroyed` : 'Armour gone', n ? `${n} left. Its armour is weaker` : 'Hit it with everything'); this.onSnap && this.onSnap(p); this.lose(this.maxHp * .06);
  }
  burst(n) { for (let i = 0; i < n; i++) { const b = this.boxes[(Math.random() * this.boxes.length) | 0]; this.world(_l.set(b[0] + rand(-b[3], b[3]), b[1] + rand(-b[4], b[4]), b[2] + rand(-b[5], b[5])), _w); this.G.fx.boom(_w, rand(6, 13)); } }
  // Where to aim a slow projectile so it arrives with the player
  lead(from, speed, spread, o) { const P = this.G.player; P.center(o); const T = o.distanceTo(from) / speed; o.addScaledVector(P.vel, T * .55); o.x += rand(-spread, spread); o.z += rand(-spread, spread); o.y -= rand(0, P.plan.h * .3); return T; }
  shell(from, spread, fd = 30) { const G = this.G, v = 215, g = 46, T = this.lead(from, v, spread, _b); _b.sub(from).multiplyScalar(1 / Math.max(T, .1)); _b.y += .5 * g * T; G.shots.push({ kind: 'bolt', army: 1, p: from.clone(), v: _b.clone(), r: 13, dmg: 95, fd, fm: .3, grav: g, t: 0, life: 7, own: this, col: ORANGE }); G.fx.fire(from, 6, 3, 14); G.fx.flash(from, 0xffa040, 2200, .16); G.fx.smoke(from, 5, 1, .3); }
  rocket(from, up, fd = 15) { const G = this.G; _b.set(rand(-.5, .5), up, rand(-.5, .5)).normalize(); G.shots.push({ kind: 'missile', army: 1, p: from.clone(), v: _b.clone().multiplyScalar(80), r: 8, dmg: 60, fd, t: 0, life: 6.5, own: this, home: G.player }); G.fx.smoke(from, 5, 2, .4); G.audio.whoosh(.4); }
  // One moment of a continuous beam from o along d. Hurts the player it crosses and burns whatever it ends on.
  lance(dt, o, d, r, hurt, max = 700) {
    const G = this.G, W = G.world, P = G.player; let len = W.trace(o, d, max, 0, HIT); let kind = len < max ? W.rayKind : 0; let hit = false; if (!P.dead) for (let s = 0; s < len; s += 5) { _c.copy(o).addScaledVector(d, s); if (P.near(_c) < P.plan.rad * .9 + r) { len = s; kind = 3; hit = true; break; } } _c.copy(o).addScaledVector(d, len);
    if (hit) P.hurt(hurt * dt, d); if ((this.bt = (this.bt || 0) - dt) <= 0) { this.bt = .07; if (kind || hit) { _a.copy(d).multiplyScalar(30); if (kind === 1 && !hit) W.strike(HIT, _c, r * 2.6, 150 * this.pow, _a); else W.damage(_c, r * 2.6, 150 * this.pow, _a); G.fx.flash(_b.copy(_c).addScaledVector(d, -r * 2), RED, 1800, .16); if (kind === 2) W.crater(_c.x, _c.z, r * 1.7, .8); G.fx.heat(_c, r * 2.4, 1, 1); G.fx.fire(_c, r * 1.7, 2, 20); G.fx.spray(_c, d, 7, 75); } G.shake(.35 * clamp(1.2 - _c.distanceTo(G.camera.position) / 400), true); }
    G.fx.glow(_c, r * 5, RED, .05); G.fx.glow(o, r * 4, RED, .05); this.bm.set(o, d, len, r, 1, hit ? 3 : kind, 0);
  }
  windup(o, k, r) { this.orb.visible = true; this.orb.position.copy(o); this.orb.scale.setScalar(Math.max(.2, r * k) * rand(.93, 1.07)); this.G.fx.glow(o, r * 3 * k, RED, .05); }
  // Beams and fists shove titans about. A machine this heavy keeps the speed it had.
  update(dt, play) { this.vel.copy(this.own); this.act(dt, play); this.own.copy(this.vel); }
  act(dt, play) {
    const G = this.G, P = G.player; this.t += dt; this.hitT = Math.max(0, this.hitT - dt * 4); this.mat.emissive.setRGB(.5, .2, .08).multiplyScalar(this.hitT * .5); if (this.dead) { this.dt += dt; this.die(dt); this.pose(dt); return; }
    const on = play && !P.dead && !G.over; this.rate = [0, 1, 1.25, 1.6][this.phase]; for (const p of this.parts) p.cd -= dt * this.rate; if (play) this.move(dt, on ? P : null); if (on) this.fight(dt, P); else { this.bm.grp.visible = this.orb.visible = false; } this.pose(dt);
    if (play) { const k = this.hp / this.maxHp; if (k < .6 && Math.random() < dt * (1.2 - k) * 5) { this.world(_l.set(...this.mid), _w); _w.x += rand(-14, 14); _w.z += rand(-14, 14); G.fx.smoke(_w, 11, 1, .06, 6); } for (const p of this.parts) if (!p.alive && Math.random() < dt * 5) { this.world(p.at, _w); Math.random() < .4 ? G.fx.fire(_w, 6, 1, 8) : G.fx.smoke(_w, 7, 1, .07); } }
  }
  // Keep the player from walking through the hull
  push(P) { const q = this.local(P.pos, _l), m = P.plan.rad; for (const [x, y, z, a, b, c] of this.boxes) { const dx = q.x - x, dz = q.z - z; if (Math.abs(dx) < a + m && Math.abs(dz) < c + m && q.y < y + b - 6 && q.y + P.plan.h > y - b) { const ox = a + m - Math.abs(dx), oz = c + m - Math.abs(dz); if (ox < oz) q.x += Math.sign(dx || 1) * ox; else q.z += Math.sign(dz || 1) * oz; const oy = P.pos.y; this.world(q, P.pos); P.pos.y = oy; } } }
  dispose() { this.G.scene.remove(this.root); this.mat.dispose(); this.bm.kill(); dropOrb(this.orb); }
}
const _s = V3(), seg = (p, a, b) => { _s.copy(b).sub(a); const t = clamp(((p.x - a.x) * _s.x + (p.y - a.y) * _s.y + (p.z - a.z) * _s.z) / (_s.lengthSq() || 1)); return Math.hypot(p.x - a.x - _s.x * t, p.y - a.y - _s.y * t, p.z - a.z - _s.z * t); };

// ---------- Iron Tide ----------
class Warship extends Boss {
  constructor(G, o) {
    super(G, 'Iron Tide', { h: 46, ...o }); this.what = 'guns'; this.mid = [0, 20, 0]; this.mesh('ship'); this.radar = this.mesh('radar', 0, 62, 2); const h = o.hp * .11; this.boxes = [[0, 3, -20, 17, 11, 96], [0, 5, 92, 7, 12, 22], [0, 27, -8, 12, 16, 34]];
    for (const [n, y, z, r] of [['Forward gun', 16.5, 60, 0], ['Main gun', 17.5, 34, 0], ['Aft gun', 22.2, -57, 1], ['Stern gun', 15.5, -82, 1]]) { const g = new THREE.Group(); g.position.set(0, y, z); this.grp.add(g); this.mesh('turret', 0, 0, 0, g); const b = this.mesh('guns', 0, 2.8, 6, g); g.rotation.y = r * Math.PI; this.part(n, g, [0, y + 3, z], 9, h, { guns: b, y, z, a: r * Math.PI, home: r * Math.PI, n: 0 }); }
    for (const s of [1, -1]) { const m = this.mesh('cells', 0, s > 0 ? 28 : 21, s > 0 ? -21 : -43); this.part(s > 0 ? 'Missile battery' : 'Rear battery', m, [0, s > 0 ? 31 : 24, s > 0 ? -21 : -43], 8, h * .8, { cells: true, n: 0 }); }
  }
  spawn() { this.pos.set(516, -2.6, -60); this.yaw = 0; this.z0 = -60; this.pose(0); }
  move(dt, P) { // patrol up and down the shore, keeping level with the player
    const want = P ? clamp(P.pos.z + Math.sin(this.t * .11) * 130, -380, 380) : this.pos.z; this.vel.z = damp(this.vel.z, clamp((want - this.pos.z) * .2, -17, 17), .5, dt); this.pos.z += this.vel.z * dt; this.pos.x = 516 + Math.sin(this.t * .07) * 10; this.yaw = Math.sin(this.t * .07 + 1) * .05; const G = this.G; if (Math.random() < dt * Math.abs(this.vel.z)) for (const s of [-1, 1]) { this.world(_l.set(s * 17, 0, Math.sign(this.vel.z) * rand(60, 112)), _w); G.fx.add(_w.x, -1, _w.z, 5, s * 6, 5, -this.vel.z * .2, 4, 1.4, .5, -8, .7, .78, .82, .4, 0); }
  }
  fight(dt, P) {
    const G = this.G; for (const p of this.parts) { if (!p.alive) continue; if (p.cells) { if (p.cd <= 0) { p.cd = .22; this.world(p.at, _w); _w.y += 6; this.rocket(_w, 2.2, 13); if (++p.n >= 5) { p.n = 0; p.cd = rand(7, 10); } } continue; }
      this.local(P.pos, _l); const a = Math.atan2(_l.x, _l.z - p.z), e = wrapAngle(a - p.home), can = Math.abs(e) < 2.35, D = Math.hypot(_l.x, _l.z - p.z); p.a += clamp(wrapAngle((can ? a : p.home) - p.a), -.55 * dt, .55 * dt); p.obj.rotation.y = p.a; p.guns.rotation.x = damp(p.guns.rotation.x, -clamp(D / 1700, .02, .4), 2, dt); p.guns.position.z = damp(p.guns.position.z, 6, 3, dt);
      if (p.cd <= 0 && can && Math.abs(wrapAngle(a - p.a)) < .08) { const c = Math.cos(p.a), s = Math.sin(p.a), x = (p.n - 1) * 3.4; this.world(_l.set(x * c + s * 28, p.y + 5, p.z - x * s + c * 28), _w); this.shell(_w.clone(), 16, 26); p.guns.position.z = 2; G.audio.boom(.7); G.audio.gun(_w); if (++p.n > 2) { p.n = 0; p.cd = rand(5.5, 8); } else p.cd = .28; } }
  }
  pose(dt) { const b = this.dead ? 0 : 1; this.lift = b * Math.sin(this.t * .7) * .7 - (this.sink || 0); this.grp.position.set(this.pos.x, this.pos.y + this.lift, this.pos.z); this.grp.rotation.set((this.pit || 0) + b * Math.sin(this.t * .53) * .008, this.yaw, (this.roll || 0) + b * Math.sin(this.t * .61) * .018, 'YXZ'); this.radar.rotation.y += dt * 1.6; }
  die(dt) { const k = clamp(this.dt / 9); this.roll = k * k * .7; this.pit = -k * k * .32; this.sink = k * k * 46; if (this.dt < 7 && (this.bt = (this.bt || 0) - dt) <= 0) { this.bt = rand(.12, .4); this.burst(1); this.G.audio.boom(.8); } if (!this.big && this.dt > 1.6) { this.big = true; this.center(_w); this.G.blast(_w.clone(), 62, 160, this, { col: 0xffa050 }); } }
}

// ---------- Bulwark ----------
class Walker extends Boss {
  constructor(G, o) {
    super(G, 'Bulwark', { h: 84, ...o }); this.mid = [0, 2, 0]; this.H = 64; this.mesh('body'); this.head = this.mesh('head', 0, -3, 34); const h = o.hp * .12; this.boxes = [[0, 1, -2, 19, 14, 28], [0, -3, 38, 7, 6, 11], [0, 19, -10, 10, 7, 10]];
    for (const s of [-1, 1]) { const c = this.mesh('cannon', s * 27, 9, 6); this.part(s < 0 ? 'Right cannon' : 'Left cannon', c, [s * 27, 9, 10], 9, h, { gun: true, s }); const p = this.mesh('pod', s * 11, 25, 4); p.rotation.x = -.5; this.part(s < 0 ? 'Right missile pod' : 'Left missile pod', p, [s * 11, 25, 4], 8, h * .8, { pod: true, s, n: 0 }); } this.part('Reactor', this.mesh('core', 0, 2, -31), [0, 2, -31], 8, h * 1.5, { core: true });
    this.legs = [[1, 1], [-1, -1], [-1, 1], [1, -1]].map(([x, z], i) => ({ x, z, pair: i >> 1, H: V3(), K: V3(), F: V3(), from: V3(), to: V3(), t: 1, th: this.mesh('thigh', 0, 0, 0, this.root), sh: this.mesh('shin', 0, 0, 0, this.root), ft: this.mesh('foot', 0, 0, 0, this.root) })); this.next = 3; this.mode = null; this.bob = 0; this.aimP = V3();
  }
  spawn(p) { this.pos.copy(p); this.pos.y = this.G.world.height(p.x, p.z); this.yaw = Math.PI; this.G.world.damage(_a.set(p.x, 60, p.z), 46, 9999); for (const g of this.legs) { this.home(g, g.F); g.from.copy(g.F); g.to.copy(g.F); this.G.world.damage(_a.copy(g.F).setY(20), 20, 9999); } this.lift = this.H; this.pose(0); }
  home(g, o, k = 0) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), x = g.x * 37, z = g.z * 37 - 2; o.set(this.pos.x + x * c + z * s + this.vel.x * k, 0, this.pos.z - x * s + z * c + this.vel.z * k); o.y = this.G.world.height(o.x, o.z); return o; }
  move(dt, P) {
    const G = this.G, W = G.world, busy = this.fire || this.mode === 'slam'; let vx = 0, vz = 0; if (P) { const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, D = Math.hypot(dx, dz) || 1, a = D > 190 ? 1 : D < 105 ? -.7 : 0, s = Math.sin(this.t * .23) > 0 ? .55 : -.55, sp = busy ? 3 : 15 + this.phase * 2.5; vx = (dx / D * a - dz / D * s) * sp; vz = (dz / D * a + dx / D * s) * sp; this.yaw += clamp(wrapAngle(Math.atan2(dx, dz) - this.yaw), -.42 * dt, .42 * dt); }
    this.vel.x = damp(this.vel.x, vx, 1.2, dt); this.vel.z = damp(this.vel.z, vz, 1.2, dt); this.pos.x = clamp(this.pos.x + this.vel.x * dt, -540, 540); this.pos.z = clamp(this.pos.z + this.vel.z * dt, -540, 540); this.pos.y = damp(this.pos.y, W.height(this.pos.x, this.pos.z), 2, dt);
    // diagonal pairs of legs take turns
    const moving = this.legs.some(g => g.t < 1); if (!moving) for (const pr of [this.pair ^ 1, this.pair || 0]) { const L = this.legs.filter(g => g.pair === pr); if (L.some(g => this.home(g, _a).distanceTo(g.F) > 12)) { for (const g of L) { g.from.copy(g.F); this.home(g, g.to, .5); g.t = 0; } this.pair = pr; break; } }
    for (const g of this.legs) if (g.t < 1) { g.t = Math.min(1, g.t + dt / .75); const e = g.t * g.t * (3 - 2 * g.t); g.F.lerpVectors(g.from, g.to, e); g.F.y += Math.sin(g.t * Math.PI) * 17; if (g.t >= 1) this.step(g); }
    if ((this.ct = (this.ct || 0) - dt) <= 0 && this.vel.lengthSq() > 9) { this.ct = .18; this.center(_a); W.damage(_a, 27, 95, _b.copy(this.vel)); for (const g of this.legs) if (g.t < 1) W.damage(_a.copy(g.F).setY(g.F.y + 12), 11, 170, _b); }
  }
  step(g) { const G = this.G, W = G.world, n = clamp(1.1 - g.F.distanceTo(G.camera.position) / 420); W.damage(_a.copy(g.F).setY(g.F.y + 6), 14, 260); W.crater(g.F.x, g.F.z, 10, 1.1); G.audio.thud(1.2, n); G.shake(.55 * n); for (let i = 0; i < 5; i++) G.fx.dust(_a.set(g.F.x + rand(-8, 8), g.F.y + 1, g.F.z + rand(-8, 8)), 9, 1, 12, .45); W.hitProps(g.F, 15, null, 60); if (G.player.near(_a.copy(g.F).setY(g.F.y + 14)) < G.player.plan.rad + 9) G.player.hurt(22, _b.copy(G.player.pos).sub(g.F).setY(0).normalize().clone(), true); }
  fight(dt, P) {
    const G = this.G, D = Math.hypot(P.pos.x - this.pos.x, P.pos.z - this.pos.z); this.next -= dt * this.rate; this.local(P.center(_a), _l); const ha = clamp(Math.atan2(_l.x, _l.z), -1.1, 1.1); if (!this.fire) this.head.rotation.y = damp(this.head.rotation.y, ha, 3, dt);
    for (const p of this.parts) { if (!p.alive || p.core) continue; const o = p.obj; if (p.gun) { this.local(P.pos, _l); o.rotation.y = damp(o.rotation.y, clamp(Math.atan2(_l.x - o.position.x, _l.z), -.9, .9), 2, dt); o.position.z = damp(o.position.z, 6, 3, dt); if (p.cd <= 0 && Math.abs(Math.atan2(_l.x, _l.z)) < 1) { p.cd = rand(3.4, 5); this.world(_l.set(o.position.x + Math.sin(o.rotation.y) * 34, 10, 6 + Math.cos(o.rotation.y) * 34), _w); this.shell(_w.clone(), 12, 34); o.position.z = 0; G.audio.boom(.9); G.shake(.4); } } else if (p.cd <= 0) { p.cd = .2; this.world(p.at, _w); _w.y += 7; this.rocket(_w, 1.6, 12); if (++p.n >= 6) { p.n = 0; p.cd = rand(8, 11); } } }
    // too close: rear up and slam. Otherwise: charge the eye and sweep the street
    if (this.mode === 'slam') { this.mt += dt; this.bob = this.mt < 1 ? this.mt * 15 : 15 - (this.mt - 1) * 130; if (Math.random() < dt * 20) { const a = rand(6.28); G.fx.sparks(_a.set(this.pos.x + Math.cos(a) * 50, this.pos.y + 2, this.pos.z + Math.sin(a) * 50), 2, 26); } if (this.bob < -10) { this.mode = null; this.next = rand(2, 3); _a.copy(this.pos).setY(this.pos.y + 8); G.wave(_a, 16, 98, 85 * this.pow, this, .5); G.fx.ring(_a, 20, 60, 130, 18); G.fx.shock(_a, 420, 3, 1); G.world.crater(this.pos.x, this.pos.z, 26, 4); G.audio.boom(1.6); G.shake(2.4); } return; } this.bob = damp(this.bob, 0, 5, dt);
    if (this.fire) { const f = this.fire; f.t += dt; this.eye(_w); const o = _w.clone(); if (f.t < 1.35) { this.windup(o, f.t / 1.35, 6); if (Math.random() < .5) G.fx.glow(this.aimP, 9, RED, .06); G.audio.hold('chargeB', true, f.t / 1.35); this.sight(P, dt, 0); } else { this.orb.visible = false; G.audio.hold('chargeB', false, 0); if (!f.on) { f.on = true; G.audio.beam(1); G.shake(.8); } G.audio.hold('beamB', true, .8); this.sight(P, dt, 26 + this.phase * 5); _d.copy(this.aimP).sub(o).normalize(); this.lance(dt, o, _d, 4.4, 95 * this.pow); if (f.t > 1.35 + 2.4 + this.phase * .3) { this.fire = null; this.bm.grp.visible = false; G.audio.hold('beamB', false, 0); this.next = rand(3.6, 5.4); } } return; }
    if (this.next <= 0) { if (D < 92) { this.mode = 'slam'; this.mt = 0; G.audio.play('alarm', .4, 1.4); } else if (D < 420 && Math.abs(ha) < 1.05) { const s = Math.random() < .5 ? 1 : -1; this.fire = { t: 0 }; this.aimP.copy(P.pos); this.aimP.x += rand(50, 75) * s; this.aimP.z += rand(30, 50) * -s; this.aimP.y = G.world.height(this.aimP.x, this.aimP.z) + 14; } else this.next = .5; }
  }
  eye(o) { const a = this.head.rotation.y; return this.world(_l.set(Math.sin(a) * 18, -3.4, 34 + Math.cos(a) * 18), o); }
  // The aim point walks towards the player at a fixed pace, so running across it works.
  sight(P, dt, v) { _a.copy(P.pos).setY(P.pos.y + P.plan.h * .4).sub(this.aimP); const l = _a.length(); if (l > .1) this.aimP.addScaledVector(_a, Math.min(1, v * dt / l)); this.local(this.aimP, _l); this.head.rotation.y = damp(this.head.rotation.y, clamp(Math.atan2(_l.x, _l.z), -1.25, 1.25), 8, dt); }
  onSnap(p) { if (p.core) { this.next = 4; if (this.fire) { this.fire = null; this.bm.grp.visible = this.orb.visible = false; this.G.audio.hold('beamB', false, 0); this.G.audio.hold('chargeB', false, 0); } } }
  pose(dt) {
    const sway = Math.sin(this.t * 1.1) * .8, fall = this.fall || 0; this.lift = this.H + sway + (this.bob || 0) - fall; this.grp.position.set(this.pos.x, this.pos.y + this.lift, this.pos.z); this.grp.rotation.set((this.pit || 0) + this.vel.length() * .0015, this.yaw, (this.roll || 0) + Math.sin(this.t * .8) * .012, 'YXZ');
    for (const g of this.legs) { this.world(_l.set(g.x * 17, -3, g.z > 0 ? 17 : -19), g.H); _a.copy(g.F); _a.y += 6; _b.copy(_a).sub(g.H); let d = _b.length(); const A = 42, B = 46; d = clamp(d, 12, A + B - .5); _b.normalize(); const c = (A * A + d * d - B * B) / (2 * A * d), h = A * Math.sqrt(Math.max(0, 1 - c * c)); _c.set(g.F.x - this.pos.x, 34, g.F.z - this.pos.z).normalize(); _c.addScaledVector(_b, -_c.dot(_b)).normalize(); g.K.copy(g.H).addScaledVector(_b, A * c).addScaledVector(_c, h); g.th.position.copy(g.H); g.th.lookAt(g.K); g.sh.position.copy(g.K); g.sh.lookAt(_a.x, _a.y, _a.z); g.ft.position.copy(g.F); g.ft.rotation.y = this.yaw; }
  }
  die(dt) { const G = this.G, k = clamp(this.dt / 2.1); this.fall = k * k * k * (this.H - 13); this.roll = k * k * .22; this.pit = k * k * .12; if ((this.bt = (this.bt || 0) - dt) <= 0 && this.dt < 6) { this.bt = rand(.12, .4); this.burst(1); G.audio.boom(.7); } if (k >= 1 && !this.big) { this.big = true; this.center(_w); G.world.damage(_w, 44, 500); G.blast(_w.clone(), 70, 200, this, { col: 0xff9040 }); G.audio.collapse(1); } }
  push(P) { const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1, m = 24 + P.plan.rad; if (d < m && P.pos.y < this.pos.y + this.lift + 16 && !this.dead) { P.pos.x += dx / d * (m - d); P.pos.z += dz / d * (m - d); } }
}

// ---------- Stormcrown ----------
class Fortress extends Boss {
  constructor(G, o) {
    super(G, 'Stormcrown', { h: 40, ...o }); this.what = 'engines and batteries'; this.mid = [0, 4, -6]; this.mesh('deck'); const h = o.hp * .12; this.boxes = [[0, 1, -8, 21, 12, 62], [0, 3, 62, 8, 6, 16], [0, 24, -20, 11, 13, 18]]; this.fans = [];
    for (const [n, x, z] of [['Front left engine', 1, 1], ['Front right engine', -1, 1], ['Rear left engine', 1, -1], ['Rear right engine', -1, -1]]) { const g = new THREE.Group(); g.position.set(x * 66, 1, z * 38); this.grp.add(g); this.mesh('engine', 0, 0, 0, g); this.fans.push(this.mesh('fan', 0, 0, 0, g)); this.part(n, g, [x * 66, 1, z * 38], 15, h, { engine: true, x, z }); }
    for (const s of [1, -1]) { const m = this.mesh('pod', s * 25, 6, 18); this.part(s > 0 ? 'Left battery' : 'Right battery', m, [s * 25, 6, 18], 8, h * .7, { pod: true, n: 0 }); } this.alt = 118; this.next = 4; this.tl = V3(); this.tr = V3(); this.run = null; this.bombs = 2;
  }
  get up() { let n = 0; for (const p of this.parts) if (p.engine && p.alive) n++; return n; }
  spawn(p) { this.pos.set(p.x, this.G.world.height(p.x, p.z) + this.alt, p.z + 60); this.yaw = Math.PI; this.pose(0); }
  move(dt, P) { // circle, then cross right over the player with the lance burning
    const G = this.G, W = G.world; let tx = this.pos.x, tz = this.pos.z, sp = 26 + this.phase * 5; if (P) { if (this.fire) { tx = P.pos.x; tz = P.pos.z; sp = 17 + this.phase * 4; } else { this.a = (this.a ?? Math.atan2(this.pos.z - P.pos.z, this.pos.x - P.pos.x)) + dt * .17; tx = P.pos.x + Math.cos(this.a) * 165; tz = P.pos.z + Math.sin(this.a) * 165; } }
    const dx = tx - this.pos.x, dz = tz - this.pos.z, D = Math.hypot(dx, dz) || 1, v = Math.min(sp, D * .5); this.vel.x = damp(this.vel.x, dx / D * v, .9, dt); this.vel.z = damp(this.vel.z, dz / D * v, .9, dt); const want = W.height(clamp(this.pos.x, -600, 600), clamp(this.pos.z, -600, 600)) + 66 + this.up * 13; this.alt = want; this.vel.y = damp(this.vel.y, clamp((want - this.pos.y) * .5, -16, 10), 1.5, dt); this.pos.addScaledVector(this.vel, dt); this.pos.x = clamp(this.pos.x, -640, 640); this.pos.z = clamp(this.pos.z, -640, 640);
    if (P) this.yaw += clamp(wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw), -.3 * dt, .3 * dt); if ((this.ct = (this.ct || 0) - dt) <= 0) { this.ct = .2; for (const z of [-46, 0, 46]) { this.world(_l.set(0, 0, z), _w); W.damage(_w, 25, 120, _b.copy(this.vel)); } for (const p of this.parts) if (p.engine && p.alive) { this.world(p.at, _w); W.damage(_w, 17, 120, _b); } }
    G.audio.hold('chop', true, clamp(1.4 - this.dist() / 420, .15, 1));
  }
  fight(dt, P) {
    const G = this.G, D = Math.hypot(P.pos.x - this.pos.x, P.pos.z - this.pos.z); this.next -= dt * this.rate; for (const p of this.parts) if (p.alive && p.pod && p.cd <= 0) { p.cd = .24; this.world(p.at, _w); this.rocket(_w, .5, 13); if (++p.n >= 5) { p.n = 0; p.cd = rand(6, 9); } }
    if (this.fire) { const f = this.fire; f.t += dt; this.world(_l.set(0, -20, -4), _w); const o = _w.clone(); _d.set(0, -1, 0); if (f.t < 1.9) { this.windup(o, f.t / 1.9, 9); G.audio.hold('chargeB', true, f.t / 1.9); const y = G.world.height(o.x, o.z) + 2; if (Math.random() < dt * 14) { G.fx.ring(_a.set(o.x, y, o.z), 14, 10, -10, 4); G.fx.heat(_a, 14, .5, .4); } } else { this.orb.visible = false; if (!f.on) { f.on = true; G.audio.beam(1); G.shake(1); G.audio.hold('chargeB', false, 0); } G.audio.hold('beamB', true, 1); this.lance(dt, o, _d, 7.5, 120 * this.pow, 260); if (f.t > 1.9 + 4 + this.phase * .5) { this.fire = null; this.bm.grp.visible = false; G.audio.hold('beamB', false, 0); this.next = rand(6, 9); } } return; }
    if ((this.bombs -= dt * this.rate) <= 0) { if (D < 230) { this.bombs = .3; this.nb = (this.nb || 0) + 1; this.world(_l.set(rand(-9, 9), -14, rand(-40, 30)), _w); this.shell(_w.clone(), 24, 24); G.audio.gun(_w); if (this.nb >= 5) { this.nb = 0; this.bombs = rand(4.5, 7); } } else this.bombs = 1; }
    if (this.next <= 0) { if (D < 230) { this.fire = { t: 0 }; G.audio.play('alarm', .4, .8); } else this.next = 1; if (this.phase > 1 && G.army.meshes.heli && G.army.count('heli') < 5) for (let i = 0; i < 2; i++) G.army.spawn('heli'); }
  }
  pose(dt) {
    let rx = 0, rz = 0; for (const p of this.parts) if (p.engine && !p.alive) { rx += p.z * .05; rz -= p.x * .055; } this.rx = damp(this.rx || 0, rx + (this.pit || 0), 1, dt || 1); this.rz = damp(this.rz || 0, rz + (this.roll || 0), 1, dt || 1); this.lift = this.dead ? 0 : Math.sin(this.t * .6) * 2; this.grp.position.set(this.pos.x, this.pos.y + this.lift, this.pos.z); this.grp.rotation.set(this.rx + Math.sin(this.t * .4) * .015, this.yaw, this.rz + Math.sin(this.t * .5) * .02, 'YXZ'); for (const f of this.fans) f.rotation.y += dt * (this.dead ? 5 : 26);
    if (!this.dead && dt) for (const p of this.parts) if (p.engine && p.alive) { this.world(p.at, _w); _w.y -= 9; this.G.fx.glow(_w, 9, BLUE, .05); }
  }
  die(dt) { // it drops out of the sky and takes the street with it
    const G = this.G, W = G.world, g = W.height(clamp(this.pos.x, -630, 630), clamp(this.pos.z, -630, 630)) + 11; if (!this.big) { this.vel.y -= 15 * dt; this.vel.x *= .995; this.vel.z *= .995; this.pos.addScaledVector(this.vel, dt); this.pit = Math.min(.42, this.dt * .16); this.roll = Math.min(.3, this.dt * .1); this.yaw += dt * .25; for (const z of [-40, 10, 50]) { this.world(_l.set(0, 0, z), _w); if (this.pos.y < g + 90) W.damage(_w, 27, 400, this.vel); } if (this.pos.y <= g) { this.pos.y = g; this.big = true; this.vel.set(0, 0, 0); this.pit = .1; _w.copy(this.pos); W.crater(_w.x, _w.z, 46, 9); G.blast(_w.clone(), 88, 260, this, { col: 0xff9040 }); G.audio.collapse(1); G.shake(3); } }
    if ((this.bt = (this.bt || 0) - dt) <= 0 && this.dt < 9) { this.bt = rand(.1, .35); this.burst(1); G.audio.boom(.7); }
  }
  dispose() { this.G.audio.hold('chop', false, 0); super.dispose(); }
}
const KIND = { warship: [Warship, 5600], walker: [Walker, 10500], fortress: [Fortress, 12000] };
// k: how tough and how hard it hits, by difficulty
export function makeBoss(G, id, k) { const [C, hp] = KIND[id], b = new C(G, { hp: hp * k.hp, pow: k.pow }); b.spawn(G.world.rivalSpawn); return b; }
