// The titans. Each body is sculpted from overlapping muscle shapes, blended into one skin,
// then rigged to a skeleton that is animated in code (walk, fly, aim, charge, strike).
import * as THREE from 'three';
import { SURF_GLSL } from './surfaces.js';
import { U, GLSL, clamp, damp, lerp, noise3, hash3, rng, V3 } from './util.js';

const TAIL = ['t0', 't1', 't2', 't3', 't4', 't5', 't6'];
const PAR = { hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', jaw: 'head', t0: 'hips' };
for (const s of 'LR') Object.assign(PAR, { ['arm' + s]: 'chest', ['fore' + s]: 'arm' + s, ['hand' + s]: 'fore' + s, ['leg' + s]: 'hips', ['shin' + s]: 'leg' + s, ['foot' + s]: 'shin' + s });
for (let i = 1; i < 7; i++) PAR['t' + i] = 't' + (i - 1);
export const BONES = Object.keys(PAR);

export const PLANS = {
  titan: {
    name: 'Gorrath', role: 'Reptile titan', blurb: 'Seventy metres of armoured muscle. Slow on its feet, unstoppable in a straight line. Fires from the jaws.', col: 0x35b8ff, rage: 0xff5a1c, h: 70, rad: 11, k: .8, fly: false, speed: 27, run: 50, hp: 1300, melee: 1.35, emit: ['head', 0, -1.2, 11], stride: .62, knee: .85,
    j: { hips: [0, 29, 0], spine: [0, 36, 1], chest: [0, 45, 3], neck: [0, 54, 6], head: [0, 61, 10], jaw: [0, 60, 12], armL: [9, 49, 5], foreL: [12.5, 42, 8], handL: [13, 36, 13.5], legL: [6.5, 28, 0], shinL: [9, 16, 3.5], footL: [9, 4.5, -1], t0: [0, 26, -6], t1: [0, 21, -15], t2: [0, 15.5, -25], t3: [0, 10.5, -35], t4: [0, 7, -45], t5: [0, 4.5, -55], t6: [0, 3.5, -64] },
    p: [['hips', 0, 28.5, -1, 0, 34, 0, 10.2, 9.8], ['spine', 0, 34, 1.5, 0, 42, 3, 10, 10.2], ['chest', 0, 43, 3, 0, 50, 3.5, 10.6, 8.6], ['chest', 3.6, 47, 9, 5, 45.5, 8, 4.2, 3.6, 1], ['chest', 5, 51.5, 1, 8.5, 50, 4, 4.4, 4.6, 1], ['neck', 0, 51, 3, 0, 57, 6, 7.4, 5.6], ['head', 0, 57, 6, 0, 61.2, 9, 5.6, 4.8],
      ['armL', 9.2, 49, 5, 12.4, 42.5, 8, 4.1, 3], ['foreL', 12.4, 42.5, 8, 13, 36.6, 13, 3.1, 2], ['handL', 13, 36.3, 13.4, 13, 34.8, 15.4, 2.3, 1.7], ['handL', 12, 34.6, 15.6, 11.4, 32.8, 17, 1, .6], ['handL', 13.2, 34.4, 16, 13.2, 32.4, 17.6, 1, .6], ['handL', 14.4, 34.8, 15.4, 15.2, 33, 16.6, 1, .6],
      ['legL', 6.6, 29, -.5, 8.8, 18, 4, 8.4, 5.2], ['shinL', 9, 17, 3.6, 9, 6, -1, 4.9, 3.4], ['shinL', 9, 14, .5, 9, 9, -1.8, 3.4, 2.6], ['footL', 9, 4, -1.6, 9, 2.8, 5.5, 3.6, 2.7], ['footL', 6.8, 2.2, 5.5, 5.6, 1.6, 9.6, 1.9, 1.2], ['footL', 9, 2.2, 6, 9, 1.6, 10.6, 1.9, 1.2], ['footL', 11.2, 2.2, 5.5, 12.4, 1.6, 9.6, 1.9, 1.2],
      ['t0', 0, 27, -6, 0, 21, -15, 9, 7.4], ['t1', 0, 21, -15, 0, 15.5, -25, 7.4, 6], ['t2', 0, 15.5, -25, 0, 10.5, -35, 6, 4.7], ['t3', 0, 10.5, -35, 0, 7, -45, 4.7, 3.5], ['t4', 0, 7, -45, 0, 4.5, -55, 3.5, 2.4], ['t5', 0, 4.5, -55, 0, 3.5, -64, 2.4, 1.5], ['t6', 0, 3.5, -64, 0, 3, -73, 1.5, .5]],
    hd: [['head', 0, 60.6, 7, 0, 62.4, 12, 4.7, 4.2], ['head', 0, 62, 13, 0, 61, 20, 3.3, 2.3], ['head', 1.4, 61, 13, 1, 60.4, 20, 2.3, 1.7, 1], ['head', 2.6, 64.6, 9, 2.1, 63.5, 15.5, 1.4, .8, 1], ['head', 3.4, 61, 8.5, 3, 60.6, 13, 2.1, 1.3, 1], ['head', .9, 62.7, 20.3, .9, 62.4, 21, .8, .6, 1]],
    jw: [['jaw', 0, 57.6, 9.5, 0, 57, 14, 2.7, 2], ['jaw', 1.5, 57.3, 11, .9, 56.9, 18.6, 1.6, 1.1, 1], ['jaw', 0, 56.8, 17, 0, 56.8, 18.6, 1.4, 1.1]],
    skin(x, y, z, n) { const b = clamp((z - 5 - (y < 36 ? (36 - y) * .12 : 0)) * .16 + .1) * clamp(1 - Math.abs(x) * .1) * (y > 24 && y < 60 ? 1 : 0) * clamp(n.z + .25), t = noise3(x * .23, y * .23, z * .23); return [lerp(.065, .2, b) * (.65 + .7 * t), lerp(.072, .175, b) * (.65 + .7 * t), lerp(.068, .125, b) * (.65 + .7 * t)]; },
    bump: .34, amp: .55,
    extra(add) {
      const S = [['neck', 57.5, .8, 3.6], ['neck', 55, -2.6, 5.4], ['chest', 51.8, -5.2, 8], ['chest', 47.5, -7.8, 11], ['spine', 43, -8.4, 13.2], ['spine', 38.5, -9.2, 13.8], ['hips', 34, -10.4, 12.6], ['hips', 30.5, -12.4, 11], ['t0', 28.4, -16, 9.2], ['t1', 25, -21, 7.6], ['t1', 21.5, -26, 6.6], ['t2', 17.4, -31.5, 5.6], ['t2', 14.4, -37, 4.8], ['t3', 11.4, -43, 4], ['t4', 8.6, -49, 3.2], ['t5', 6.4, -56, 2.5], ['t5', 5, -62, 1.9]];
      S.forEach(([b, y, z, h], i) => { const up = z < -14 ? 1 : .55, d = [0, up, -.8]; for (let q = 0; q < 3; q++) add.blade(b, [0, y - .8, z + 1 - q * h * .16], [d[0] + (q - 1) * .16, d[1] + (q - 1) * .25, d[2]], h * [1.25, .95, .7][q], h * .36, .2, 0x15171a, 1); if (h > 4) for (const s of [-1, 1]) add.blade(b, [s * h * .3, y - 1.4, z + 1.4], [s * .42, up, -.8], h * .72, h * .25, .3, 0x15171a, .85); });
      for (const s of [-1, 1]) {
        add.eye('head', [s * 2.75, 63.1, 14.6], .6); add.blade('head', [s * 2.7, 65, 9.5], [s * .3, .5, -1], 4.6, 1.2, .8, 0x2a2620, 0); add.blade('head', [s * 3.9, 62.6, 8], [s * .7, .15, -1], 3.4, 1, .8, 0x2a2620, 0);
        for (let i = 0; i < 8; i++) { const t = i / 7; add.tooth('head', [s * lerp(2.9, .8, t ** 2), 59.2, lerp(13, 21.4, t)], [0, -1, .1], i % 3 === 1 ? 1.9 : 1.2); if (i < 7) add.tooth('jaw', [s * lerp(2.3, .7, t ** 2), 57.9, lerp(12.6, 19.2, t)], [0, 1, .1], i % 3 === 0 ? 1.6 : 1); }
        for (const [x, z] of [[5.5, 10.4], [9, 11.4], [12.5, 10.4]]) add.tooth(s > 0 ? 'footL' : 'footR', [s * x, 1.4, z], [0, -.25, 1], 3.2, .9); for (const [x, y, z] of [[11.3, 32.6, 17.2], [13.2, 32.2, 17.9], [15.3, 32.8, 16.8]]) add.tooth(s > 0 ? 'handL' : 'handR', [s * x, y, z], [0, -.7, .7], 2.6, .55);
      }
    },
  },
  astral: {
    name: 'Vael', role: 'Astral warrior', blurb: 'A stone giant with a star for a heart. Flies fast, hits hard and throws the longest beam of the three.', col: 0xffc234, rage: 0xff3d6e, h: 64, rad: 8.5, k: .55, fly: true, speed: 34, run: 72, air: 78, hp: 1000, melee: 1.1, emit: ['hands', 0, 0, 0], stride: .72, knee: 1.1,
    j: { hips: [0, 33, 0], spine: [0, 38, 0], chest: [0, 46, 0], neck: [0, 54.5, 0], head: [0, 58.5, .5], jaw: [0, 57.5, 2], armL: [9.8, 51.5, 0], foreL: [13.6, 41.5, 0], handL: [15.6, 32.5, 1.6], legL: [4.6, 32, 0], shinL: [5.9, 18, .8], footL: [6.1, 4, -1], t0: [0, 33, -3], t1: [0, 32, -4], t2: [0, 31, -5], t3: [0, 30, -5], t4: [0, 29, -5], t5: [0, 28, -5], t6: [0, 27, -5] },
    p: [['hips', -2.4, 33, 0, 2.4, 33, 0, 5.4, 5.4], ['spine', 0, 36, 0, 0, 41, 0, 5.6, 5.8], ['spine', 1.7, 37, 4, 1.8, 41, 4.4, 1.7, 1.8, 1], ['chest', 2.8, 44.5, 0, 4.2, 49.5, -.2, 5.6, 5.8, 1], ['chest', 2.6, 49, 4.2, 5, 49.8, 3.4, 3, 2.8, 1], ['chest', 0, 52.8, -1, 6, 53, -1, 3, 2.9, 1], ['chest', 5.6, 46, -2.6, 4, 39, -1.6, 3.4, 2.2, 1], ['neck', 0, 53, 0, 0, 57, .4, 3, 2.8],
      ['armL', 10.2, 52, 0, 10.6, 51, 0, 4.3, 4], ['armL', 10.8, 50, 0, 13.4, 42.4, 0, 3.2, 2.5], ['armL', 11.8, 47.5, 1.3, 12.6, 44.6, 1.2, 2.2, 1.9], ['foreL', 13.6, 41.5, 0, 14.6, 38, .6, 3, 3.1], ['foreL', 14.6, 38, .6, 15.5, 34, 1.4, 2.9, 1.75], ['handL', 15.6, 31.9, 1.6, 15.7, 30.2, 2.5, 2.7, 2.5], ['handL', 14.1, 31.6, 3.4, 14.6, 30, 4, 1.1, 1],
      ['legL', 4.6, 31, 0, 5.8, 19, 1, 5.1, 3.2], ['legL', 5.6, 28, 1.8, 5.8, 22, 2.2, 3.4, 2.6], ['shinL', 5.9, 17.6, .9, 6.1, 5.6, -.8, 3.2, 1.9], ['shinL', 6, 14.6, -1.2, 6.1, 10, -1.6, 2.6, 1.7], ['footL', 6.1, 2.6, -2, 6.6, 1.9, 5.6, 2.7, 2.1]],
    hd: [['head', 0, 61, -.2, 0, 60, .9, 3.6, 3.3], ['head', 0, 58, 1.6, 0, 57, 2.4, 2.3, 1.7], ['head', 1.1, 61.4, 3.1, 2, 61.6, 2.7, .75, .7, 1], ['head', 0, 60.2, 3.6, 0, 59.2, 4.3, .6, .75]], jw: null,
    skin(x, y, z) { const t = noise3(x * .3, y * .3, z * .3), k = .75 + .5 * t; return [.17 * k, .145 * k, .13 * k]; }, bump: .42, amp: .3, crack: 2.2, skinTex: 'hide', skinScale: .085,
    extra(add) {
      const r = rng(8);
      for (let i = 0; i < 26; i++) { const a = r.range(-1.5, 1.5), b = r.range(-.25, 1.25), d = [Math.sin(a) * Math.cos(b), .55 + Math.sin(b) * .8, -Math.cos(a) * Math.cos(b) * .9 + .25]; const l = Math.hypot(...d); add.blade('head', [d[0] / l * 2.7, 61.2 + d[1] / l * 2.4, d[2] / l * 2.7], d, r.range(5.5, 12), 1.6, .7, 0x4a2c08, 1.95); }
      for (const s of [-1, 1]) { add.eye('head', [s * 1.45, 60.55, 3.85], .5); const a = s > 0 ? 'armL' : 'armR', f = s > 0 ? 'foreL' : 'foreR', h = s > 0 ? 'shinL' : 'shinR'; for (let i = 0; i < 4; i++) add.blade(a, [s * (10 + i * .8), 54.6 - i * 1.7, -1 + i * .3], [s * .75, .75, -.35], 5.2 - i * .8, 2.6, .4, 0x2d2723, .15); for (let i = 0; i < 4; i++) add.blade(f, [s * (15.3 + i * .3), 41 - i * 1.8, -1], [s * .8, .55, -.6], 4 - i * .4, 1.7, .4, 0x2d2723, .2); for (let i = 0; i < 3; i++) add.blade(h, [s * 6, 17 - i * 2.6, 3], [0, .8, .55], 3.6, 2, .4, 0x2d2723, .15); }
      add.eye('chest', [0, 47.6, 5.9], 1.5);
    },
  },
  harbinger: {
    name: 'Ixion', role: 'Alien harbinger', blurb: 'Bio-metal war form from outside the system. Hovers, drifts through fire and cuts skylines in half from the chest.', col: 0xc04dff, rage: 0x2dffb0, h: 74, rad: 9, k: .5, fly: true, hover: 10, speed: 40, run: 66, air: 66, hp: 1100, melee: 1.2, emit: ['chest', 0, 1.6, 8], stride: .5, knee: .8,
    j: { hips: [0, 36, 0], spine: [0, 41, 0], chest: [0, 49, 1], neck: [0, 58, 1.5], head: [0, 64, 3], jaw: [0, 62.4, 5], armL: [7.6, 55, 0], foreL: [12.4, 43.5, -2], handL: [14, 31, 4], legL: [3.6, 35, 0], shinL: [5, 21, 4], footL: [4.6, 6, -3], t0: [0, 35, -4], t1: [0, 31, -11], t2: [0, 26, -18], t3: [0, 21, -25], t4: [0, 17, -32], t5: [0, 14, -39], t6: [0, 12, -46] },
    p: [['hips', -1.8, 36, 0, 1.8, 36, 0, 3.8, 3.8], ['spine', 0, 38, 0, 0, 44, .5, 2.9, 3.6], ['chest', 0, 47, .8, 0, 54, 1, 5, 5.4], ['chest', 2.4, 52, 3.4, 5, 55, 1.6, 2.8, 2.7, 1], ['chest', 2, 46, 2, 3.4, 50, 3.4, 2, 2.2, 1], ['neck', 0, 55, .6, 0, 63, 2.4, 2.6, 1.8],
      ['armL', 7.6, 55.4, 0, 8.4, 54, 0, 3.3, 2.7], ['armL', 8.4, 53.6, 0, 12.2, 44.4, -2, 2, 1.35], ['foreL', 12.4, 43.6, -2, 13.9, 32, 3.6, 2.1, 1.1], ['handL', 14, 31, 4, 14.1, 29, 5.2, 1.4, 1.1], ['handL', 13.2, 28.6, 5.6, 12.6, 24, 8, .7, .35], ['handL', 14.2, 28.3, 5.8, 14.3, 23.4, 8.4, .7, .35], ['handL', 15.1, 28.6, 5.4, 16, 24, 7.6, .7, .35],
      ['legL', 3.7, 34.5, 0, 5, 22, 3.6, 3.9, 2.1], ['shinL', 5, 20.6, 3.8, 4.6, 7, -2.8, 2.2, 1.2], ['footL', 4.6, 5.6, -3, 4.6, 2, 2.6, 1.3, 1.1], ['footL', 4.3, 1.8, 2.6, 3.4, 1.1, 7.5, .9, .45], ['footL', 4.9, 1.8, 2.6, 5.9, 1.1, 7.5, .9, .45],
      ['t0', 0, 35.5, -3, 0, 31, -11, 2.8, 2.1], ['t1', 0, 31, -11, 0, 26, -18, 2.1, 1.7], ['t2', 0, 26, -18, 0, 21, -25, 1.7, 1.4], ['t3', 0, 21, -25, 0, 17, -32, 1.4, 1.1], ['t4', 0, 17, -32, 0, 14, -39, 1.1, .9], ['t5', 0, 14, -39, 0, 12, -46, .9, .7], ['t6', 0, 12, -46, 0, 11, -52, .7, .3]],
    hd: [['head', 0, 65, 3.2, 0, 71, -9.5, 3.2, 1.2], ['head', 0, 64.4, 5, 0, 60.6, 6.8, 2.3, .95], ['head', 1.6, 66.4, 4, 2.6, 71, -5.5, 1.1, .5, 1], ['head', 1.5, 63.6, 5.6, 1, 61, 6.8, 1, .5, 1]], jw: null,
    skin(x, y, z) { const t = noise3(x * .35, y * .16, z * .35), k = .6 + .8 * t; return [.075 * k, .06 * k, .10 * k]; }, bump: .22, amp: .28, skinTex: 'chitin', skinScale: .07, skinN: .8, metal: .75, rough: .27, crack: .55,
    extra(add) {
      for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) add.eye('head', [s * (1.25 + i * .32), 65.1 + i * .95, 5.75 - i * .85], .46 - i * .06); const a = s > 0 ? 'armL' : 'armR', f = s > 0 ? 'foreL' : 'foreR'; add.blade(a, [s * 7.6, 57, -1], [s * .75, .95, -.6], 15, 2.6, .28, 0x120d1a, .7); add.blade(a, [s * 8.4, 56, -1.6], [s * 1, .45, -.7], 11, 2.1, .28, 0x120d1a, .7); add.blade(f, [s * 12.8, 42.5, -3], [s * .25, .7, -1], 9, 1.6, .28, 0x120d1a, .8); add.blade('chest', [s * 2.4, 54, -3], [s * .5, .7, -1], 13, 2, .3, 0x120d1a, .8); add.blade('chest', [s * 3, 49, -3], [s * .7, .1, -1], 11, 1.8, .3, 0x120d1a, .8); }
      add.eye('chest', [0, 50.6, 6.1], 2.1); add.blade('t6', [0, 11, -51], [0, -.2, -1], 9, 2.4, .3, 0x120d1a, 1); for (let i = 0; i < 6; i++) add.blade(TAIL[i], [0, 36.6 - i * 4.6, -7 - i * 7], [0, 1, -.6], 4.2 - i * .4, 1, .4, 0x120d1a, .7);
    },
  },
};
for (const p of Object.values(PLANS)) { for (const k of Object.keys(p.j)) if (k.endsWith('L')) p.j[k.slice(0, -1) + 'R'] = [-p.j[k][0], p.j[k][1], p.j[k][2]]; }
const mirror = list => { const o = []; for (const q of list) { const a = q.slice(0, 9); o.push(a); if (a[0].endsWith('L') || q[9]) o.push([a[0].endsWith('L') ? a[0].slice(0, -1) + 'R' : a[0], -a[1], a[2], a[3], -a[4], a[5], a[6], a[7], a[8]]); } return o; };
const capsule = (q, x, y, z) => { const bx = q[4] - q[1], by = q[5] - q[2], bz = q[6] - q[3], px = x - q[1], py = y - q[2], pz = z - q[3], t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz + 1e-9)); return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - lerp(q[7], q[8], t); };

// Blend the shapes into a field, then pull a smooth surface out of it (surface nets).
function sculpt(prims, k, h, all, plan) {
  const cut = k * .75; prims = prims.map(q => { const o = q.slice(); o[7] = Math.max(q[7] * .6, q[7] - cut); o[8] = Math.max(q[8] * .6, q[8] - cut); return o; });
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const q of prims) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], q[1 + a] - q[7], q[4 + a] - q[8]); hi[a] = Math.max(hi[a], q[1 + a] + q[7], q[4 + a] + q[8]); }
  lo = lo.map(v => v - 3); hi = hi.map(v => v + 3); const n = hi.map((v, a) => Math.ceil((v - lo[a]) / h) + 1), [X, Y, Z] = n, F = new Float32Array(X * Y * Z), pad = k * 6;
  for (const q of prims) { const a = [0, 1, 2].map(i => Math.max(0, Math.floor((Math.min(q[1 + i], q[4 + i]) - Math.max(q[7], q[8]) - pad - lo[i]) / h))), b = [0, 1, 2].map(i => Math.min(n[i] - 1, Math.ceil((Math.max(q[1 + i], q[4 + i]) + Math.max(q[7], q[8]) + pad - lo[i]) / h))); for (let z = a[2]; z <= b[2]; z++) for (let y = a[1]; y <= b[1]; y++) for (let x = a[0]; x <= b[0]; x++) F[x + X * (y + Y * z)] += Math.exp(-Math.max(-12 * k, capsule(q, lo[0] + x * h, lo[1] + y * h, lo[2] + z * h)) / k); }
  for (let i = 0; i < F.length; i++) F[i] = F[i] > 1e-6 ? -k * Math.log(F[i]) : k * 14;
  const id = new Int32Array(F.length).fill(-1), P = [], I = [], S = [1, X, X * Y], C = []; for (let c = 0; c < 8; c++) C.push((c & 1) + X * ((c >> 1 & 1) + Y * (c >> 2 & 1)));
  for (let z = 0; z < Z - 1; z++) for (let y = 0; y < Y - 1; y++) for (let x = 0; x < X - 1; x++) {
    const o = x + X * (y + Y * z); let m = 0; for (let c = 0; c < 8; c++) if (F[o + C[c]] < 0) m |= 1 << c; if (m === 0 || m === 255) continue; let sx = 0, sy = 0, sz = 0, e = 0;
    for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) { if (c >> a & 1) continue; const d = c | 1 << a; if ((m >> c & 1) === (m >> d & 1)) continue; const v = F[o + C[c]], w = F[o + C[d]], t = v / (v - w); sx += (c & 1) + (a === 0 ? t : 0); sy += (c >> 1 & 1) + (a === 1 ? t : 0); sz += (c >> 2 & 1) + (a === 2 ? t : 0); e++; }
    id[o] = P.length / 3; P.push(lo[0] + (x + sx / e) * h, lo[1] + (y + sy / e) * h, lo[2] + (z + sz / e) * h);
  }
  for (let z = 1; z < Z - 1; z++) for (let y = 1; y < Y - 1; y++) for (let x = 1; x < X - 1; x++) { const o = x + X * (y + Y * z), s = F[o] < 0; for (let a = 0; a < 3; a++) { if ((F[o + S[a]] < 0) === s) continue; const u = S[(a + 1) % 3], v = S[(a + 2) % 3], q = [id[o], id[o - u], id[o - u - v], id[o - v]]; if (s) I.push(q[0], q[1], q[2], q[0], q[2], q[3]); else I.push(q[0], q[2], q[1], q[0], q[3], q[2]); } }
  const g = new THREE.BufferGeometry(), N = P.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const p = g.attributes.position, nr = g.attributes.normal; for (let i = 0; i < N; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 - Math.abs(noise3(x * .55 + 9, y * .4, z * .55) * 2 - 1), d = (f * .6 + noise3(x * 1.5, y * 1.5, z * 1.5) * .4 - .5) * plan.amp * (h < .5 ? .45 : 1); p.setXYZ(i, x + nr.getX(i) * d, y + nr.getY(i) * d, z + nr.getZ(i) * d); } g.computeVertexNormals();
  const col = new Float32Array(N * 3), gl = new Float32Array(N), si = new Uint16Array(N * 4), sw = new Float32Array(N * 4), nn = V3(), acc = new Float32Array(BONES.length);
  for (let i = 0; i < N; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); nn.fromBufferAttribute(nr, i); col.set(plan.skin(x, y, z, nn), i * 3); acc.fill(0); for (const q of all) { const d = capsule(q, x, y, z); if (d < 9) acc[q.b] += Math.exp(-Math.max(d, -2) * .85); } let t = 0; for (let c = 0; c < 4; c++) { let b = 0; for (let j = 1; j < acc.length; j++) if (acc[j] > acc[b]) b = j; si[i * 4 + c] = b; sw[i * 4 + c] = acc[b]; t += acc[b]; acc[b] = -1; } for (let c = 0; c < 4; c++) sw[i * 4 + c] = t > 0 ? Math.max(0, sw[i * 4 + c]) / t : c === 0 ? 1 : 0; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aGlow', new THREE.BufferAttribute(gl, 1)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g.toNonIndexed ? g : g;
}

// ---------- transformations ----------
// Each titan grows through three further forms as its power rises. sc: size, mul: damage, skin: hide tint,
// ck: glowing cracks, add: horns, spines, wings and crowns that sprout from the body.
export const FORMS = {
  titan: [
    { name: 'Gorrath', sc: 1, mul: 1, col: 0x35b8ff, skin: [1, 1, 1], ck: 0 },
    { name: 'Gorrath, Ignited', sc: 1.14, mul: 1.35, hp: 1.25, col: 0x52e0ff, skin: [.8, .85, .95], ck: .5, add(a) { for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) a.blade(s > 0 ? 'armL' : 'armR', [s * (8.4 + i * 1.1), 52.6 - i * 1.6, 4 - i * 1.6], [s * .8, .8, -.45], 7.5 - i, 2, .5, 0x15171a, 1); a.blade('head', [s * 3.2, 65, 8.4], [s * .55, .8, -.9], 8, 1.4, .8, 0x2a2620, .35); a.blade(s > 0 ? 'foreL' : 'foreR', [s * 13, 41, 6.4], [s * .5, .5, -1], 6, 1.5, .5, 0x15171a, .9); } } },
    { name: 'Gorrath, Cataclysm', sc: 1.3, mul: 1.8, hp: 1.55, col: 0xff7d1e, skin: [.55, .46, .42], ck: 1.6, add(a) { for (let i = 0; i < 6; i++) for (const s of [-1, 1]) a.blade(i < 2 ? 'chest' : i < 4 ? 'spine' : 'hips', [s * 4.4, 53 - i * 4.4, -5.4 - i * 1.3], [s * .75, .75, -.7], 12.5 - i * 1.1, 3.1, .22, 0x120c0a, 1.1); for (const s of [-1, 1]) { a.blade('head', [s * 2.3, 66, 7], [s * .3, 1, -.6], 10, 1.5, .8, 0x1c1512, .6); a.blade(s > 0 ? 'legL' : 'legR', [s * 13, 26, 1], [s * .9, .5, -.3], 7, 2, .5, 0x120c0a, 1); } for (let i = 0; i < 5; i++) for (const s of [-1, 1]) a.blade('t' + (i + 1), [s * 3.6 * (1 - i * .13), 21 - i * 3.8, -21 - i * 9.6], [s * .9, .7, -.5], 6.5 - i * .7, 1.7, .3, 0x120c0a, 1); a.eye('chest', [0, 47.5, 12.4], 1.5); } },
    { name: 'Gorrath, Worldender', sc: 1.52, mul: 2.4, hp: 2, col: 0xff2742, skin: [.30, .24, .27], ck: 2.8, add(a) { for (let i = 0; i < 9; i++) { const k = i / 8; a.blade(i < 3 ? 'chest' : i < 6 ? 'spine' : 'hips', [0, 55 - k * 24, -5 - k * 8], [0, .9 - k * .35, -.9], 24 - Math.abs(i - 3) * 2, 5.2, .13, 0x0c0809, 1.25); } for (let i = 0; i < 7; i++) { const t = (i - 3) * .42; a.blade('head', [Math.sin(t) * 3.4, 66 + Math.cos(t) * .6, 6.4], [Math.sin(t) * 1.1, 1.1, -.55], 11 + (i % 2) * 4, 1.25, .8, 0x140e10, .9); } for (const s of [-1, 1]) for (let i = 0; i < 4; i++) a.blade('chest', [s * 7, 52 - i * 2.4, -4], [s * (1 - i * .05), .75 - i * .3, -.8], 22 - i * 3, 3.4, .16, 0x0c0809, 1.2); } },
  ],
  astral: [
    { name: 'Vael', sc: 1, mul: 1, col: 0xffc234, skin: [1, 1, 1], ck: 0 },
    { name: 'Vael, Kindled', sc: 1.1, mul: 1.35, hp: 1.25, col: 0xffe066, skin: [1.15, 1.08, .95], ck: .8, add(a) { for (let i = 0; i < 22; i++) { const t = i * 2.4, k = i / 22, d = [Math.cos(t) * (1 - k * .6), 1.1 + k, Math.sin(t) * (1 - k * .6) - .25]; a.blade('head', [Math.cos(t) * 2.2, 62, Math.sin(t) * 2.2 - .4], d, 9 + k * 9, 1.7, .7, 0x5a3a08, 2); } } },
    { name: 'Vael, Starborn', sc: 1.24, mul: 1.8, hp: 1.55, col: 0x5cc4ff, skin: [.8, .92, 1.15], ck: 1.7, add(a) { for (let i = 0; i < 14; i++) a.blade(i < 7 ? 'head' : 'neck', [((i % 7) - 3) * .8, 61 - (i / 7 | 0) * 4, -2.6], [((i % 7) - 3) * .14, -.55, -1], 24 - Math.abs((i % 7) - 3) * 2, 1.9, .6, 0x0c2a4a, 1.7); for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) a.blade(s > 0 ? 'armL' : 'armR', [s * (10.4 + i), 54 - i * 1.5, -.6], [s * .9, 1, -.2], 9 - i * 1.4, 2.4, .3, 0x202a36, 1.2); a.blade(s > 0 ? 'foreL' : 'foreR', [s * 15.4, 40, -.8], [s * .6, .7, -1], 9, 1.8, .3, 0x202a36, 1.3); } } },
    { name: 'Vael, Supernova', sc: 1.4, mul: 2.4, hp: 2, col: 0xf0e8ff, skin: [1.5, 1.45, 1.6], ck: 3, add(a) { for (let i = 0; i < 26; i++) { const t = i / 26 * 6.283; a.blade('chest', [Math.cos(t) * 13, 52 + Math.sin(t) * 13, -7], [Math.cos(t), Math.sin(t), -.1], i % 2 ? 11 : 6, 1.3, .35, 0x3a3450, 1.9); } for (const s of [-1, 1]) for (let i = 0; i < 6; i++) a.blade('chest', [s * 3.4, 52 - i * 1.3, -5], [s * 1, .95 - i * .32, -.45], 34 - i * 3.4, 2.7, .16, 0x3a3450, 1.6); } },
  ],
  harbinger: [
    { name: 'Ixion', sc: 1, mul: 1, col: 0xc04dff, skin: [1, 1, 1], ck: 0 },
    { name: 'Ixion, Unbound', sc: 1.12, mul: 1.35, hp: 1.25, col: 0xf04dff, skin: [1.1, .85, 1.1], ck: .7, add(a) { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { a.blade('chest', [s * 2.6, 55 - i * 2.4, -2.6], [s * .8, .8 - i * .34, -.8], 19 - i * 2, 2, .25, 0x120d1a, 1.1); a.blade(s > 0 ? 'shinL' : 'shinR', [s * 5, 21 - i * 3, 2], [s * .3, .8, -.7], 5, 1.2, .3, 0x120d1a, .8); } } },
    { name: 'Ixion, Eclipse', sc: 1.28, mul: 1.8, hp: 1.55, col: 0x38ffb4, skin: [.7, 1.1, 1], ck: 1.4, add(a) { for (let i = 0; i < 9; i++) { const t = (i - 4) * .36; a.blade('head', [Math.sin(t) * 2.6, 67 + Math.cos(t) * 1.6, -2], [Math.sin(t), Math.cos(t), -.45], 13 - Math.abs(i - 4), 1.2, .4, 0x0d1a18, 1.3); } for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) a.blade(s > 0 ? 'armL' : 'armR', [s * (8 + i * .8), 56 - i * 2.2, -1], [s * 1, .7 - i * .22, -.35], 17 - i * 2, 2, .22, 0x0d1a18, 1.1); a.blade(s > 0 ? 'handL' : 'handR', [s * 14.2, 29, 6], [s * .1, -1, .6], 15, 1.3, .4, 0x0d1a18, 1.6); } } },
    { name: 'Ixion, Singularity', sc: 1.46, mul: 2.4, hp: 2, col: 0xa98bff, skin: [.22, .18, .34], ck: 3, add(a) { for (let i = 0; i < 36; i++) { const t = i / 36 * 6.283, R = 19; a.blade('chest', [Math.cos(t) * R, 56 + Math.sin(t) * R, -9], [-Math.sin(t) * .9 + Math.cos(t) * .5, Math.cos(t) * .9 + Math.sin(t) * .5, 0], i % 3 ? 5 : 12, 1.1, .4, 0x0c0814, 2); } for (const s of [-1, 1]) for (let i = 0; i < 6; i++) a.blade('spine', [s * 2, 46 - i * 1.6, -2.4], [s * 1, .7 - i * .42, -.8], 36 - i * 4, 2.4, .16, 0x0c0814, 1.4); a.eye('chest', [0, 51.5, 7.4], 2.1); } },
  ],
};

// The tools that attach a rigid part to one bone. parts collects geometry; root keeps where each part grows from.
function kit(parts, sd = 1) {
  const q = new THREE.Quaternion(), up = V3(0, 1, 0);
  const rigid = (g, bone, c, gl, root = [0, 0, 0]) => { const n = g.attributes.position.count, C = new THREE.Color(c), col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), G = new Float32Array(n), R = new Float32Array(n * 3); const b = BONES.indexOf(bone); for (let i = 0; i < n; i++) { col.set([C.r, C.g, C.b], i * 3); R.set(root, i * 3); si[i * 4] = b; sw[i * 4] = 1; G[i] = typeof gl === 'function' ? gl(i, g) : gl; } g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aGlow', new THREE.BufferAttribute(G, 1)); g.setAttribute('aRoot', new THREE.BufferAttribute(R, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); if (!g.index) g.setIndex([...Array(n).keys()]); parts.push(g); };
  return {
    blade(b, p, d, h, w, flat, c, glow) { const g = new THREE.ConeGeometry(w, h, 6, 6), a = g.attributes.position, s = ++sd; const y0 = -h / 2; const hh = []; for (let i = 0; i < a.count; i++) { const t = (a.getY(i) - y0) / h; hh.push(t); const j = 1 + (hash3(Math.round(t * 6), Math.round(Math.atan2(a.getZ(i), a.getX(i)) * 3), s) - .5) * .5 * (1 - t); a.setXYZ(i, a.getX(i) * flat * j, a.getY(i) + h / 2 - h * .06, a.getZ(i) * j * (1 + .4 * Math.sin(t * 9))); } g.computeVertexNormals(); const D = V3(...d).normalize(); q.setFromUnitVectors(up, D); g.applyQuaternion(q); g.translate(...p); rigid(g, b, c, i => glow * (.12 + .88 * hh[i]), p); },
    tooth(b, p, d, h, w = h * .3) { const g = new THREE.ConeGeometry(w, h, 7, 2).translate(0, h * .4, 0); q.setFromUnitVectors(up, V3(...d).normalize()); g.applyQuaternion(q); g.translate(...p); rigid(g, b, 0xb8ab8c, -1, p); },
    eye(b, p, r) { rigid(new THREE.SphereGeometry(r, 14, 10).translate(...p), b, 0xffffff, 5, p); },
  };
}
function join(parts, A) {
  let nv = 0, ni = 0; for (const g of parts) { nv += g.attributes.position.count; ni += g.index.count; } const out = new THREE.BufferGeometry(), I = new Uint32Array(ni); let vo = 0, io = 0;
  for (const [k, s] of Object.entries(A)) out.setAttribute(k, new THREE.BufferAttribute(k === 'skinIndex' ? new Uint16Array(nv * s) : new Float32Array(nv * s), s));
  for (const g of parts) { for (const [k, s] of Object.entries(A)) out.attributes[k].array.set(g.attributes[k].array, vo * s); for (let i = 0; i < g.index.count; i++) I[io++] = g.index.array[i] + vo; vo += g.attributes.position.count; g.dispose(); } out.setIndex(new THREE.BufferAttribute(I, 1)); return out;
}
const ATTR = { position: 3, normal: 3, color: 3, aGlow: 1, skinIndex: 4, skinWeight: 4 };
const cache = {}, extraCache = {};
function growth(key, form) { const k = key + form; if (extraCache[k]) return extraCache[k]; const parts = []; FORMS[key][form].add(kit(parts, form * 50)); return extraCache[k] = join(parts, { ...ATTR, aRoot: 3 }); }
function geometry(key) {
  if (cache[key]) return cache[key]; const plan = PLANS[key], tag = l => mirror(l).map(q => { q.b = BONES.indexOf(q[0]); return q; });
  const body = tag(plan.p), hd = tag(plan.hd), jw = plan.jw ? tag(plan.jw) : null, parts = [sculpt(body, plan.k, .62, body, plan), sculpt(hd, .4, .3, hd, plan)]; if (jw) parts.push(sculpt(jw, .4, .3, jw, plan));
  plan.extra(kit(parts)); return cache[key] = join(parts, ATTR);
}

export class Body {
  constructor(key, tint) {
    const plan = this.plan = PLANS[key]; this.u = { uCol: { value: new THREE.Color(tint ?? plan.col) }, uChg: { value: 0 }, uAura: { value: 0 }, uHit: { value: 0 }, uCrack: { value: plan.crack || 0 }, uSkin: { value: new THREE.Color(1, 1, 1) }, uGrow: { value: 0 } }; this.key = key; this.form = 0; this.extras = [];
    const skinMat = this.skinMat = grow => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: plan.rough || .72, metalness: plan.metal || 0 }), uGrow = { value: 0 }; m.userData.grow = uGrow;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.u, { uGrow }, { uTime: U.uTime, tNoise: U.tNoise, uWet: U.uWet, tC: U.tC, tD: U.tD, uAV: U.uAV }); const SK = 'S_' + (plan.skinTex || 'scales').toUpperCase(), ss = (plan.skinScale || .06).toFixed(4);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow;varying float vG;varying vec3 vR,vRN;' + (grow ? 'attribute vec3 aRoot;uniform float uGrow;' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=aGlow;vR=position;vRN=normal;' + (grow ? 'transformed=mix(aRoot,position,uGrow);' : ''));
      const rep = { common: `#include <common>\nvarying float vG;varying vec3 vR,vRN;uniform vec3 uCol,uSkin;uniform float uChg,uAura,uHit,uCrack,uWet;${GLSL.common}${SURF_GLSL}
          // Skin read from three sides; the slope comes back as a direction in the body's own space.
          Surf skin(float s,out vec3 dn){vec3 w=abs(normalize(vRN));w=pow(w,vec3(5.));w/=w.x+w.y+w.z;Surf a=surfAt(${SK},vR.zy*s),b=surfAt(${SK},vR.xz*s),c=surfAt(${SK},vR.xy*s);dn=vec3(0.,a.n.y,a.n.x)*w.x+vec3(b.n.x,0.,b.n.y)*w.y+vec3(c.n.x,c.n.y,0.)*w.z;return Surf(a.c*w.x+b.c*w.y+c.c*w.z,a.r*w.x+b.r*w.y+c.r*w.z,vec2(0.),a.ao*w.x+b.ao*w.y+c.ao*w.z);}
          vec3 bend(vec3 N,vec3 P,vec3 d){vec3 e=dFdx(vR),f=dFdy(vR),x=dFdx(P),y=dFdy(P);float E=dot(e,e),F=dot(e,f),G=dot(f,f),p=dot(d,e),q=dot(d,f),D=E*G-F*F;if(D<1e-16)return N;return normalize(N+((p*G-q*F)*x+(q*E-p*F)*y)/D*sqrt(E/max(dot(x,x),1e-12)));}
          vec4 tri(float s){vec3 w=abs(normalize(vRN));w=pow(w,vec3(4.));w/=w.x+w.y+w.z;return texture2D(tNoise,vR.zy*s)*w.x+texture2D(tNoise,vR.xz*s)*w.y+texture2D(tNoise,vR.xy*s)*w.z;}`,
        color_fragment: `#include <color_fragment>
          vec3 E_=vec3(0.);float R_=roughness,M_=metalness,B_=0.;vec3 D_=vec3(0.);float px=length(fwidth(vR)),near=smoothstep(.35,.03,px);
          if(vG>=0.&&vG<2.){vec4 a=tri(.082),b=tri(.23),c=tri(.017);float sc=smoothstep(0.,.45,a.b),sf=smoothstep(0.,.5,b.b);
            Surf K=skin(${ss},D_);vec3 kt=tone(K,${SK})*uSkin;D_*=${(plan.skinN || 1).toFixed(2)};diffuseColor.rgb*=mix(vec3(1.),kt,${(plan.skinC || .9).toFixed(2)})*mix(1.,K.ao,.6)*(.55+.85*c.r)*(.85+.3*b.r);R_=clamp(mix(R_,K.r,.6)-uWet*.28,.12,1.);
            float wave=.55+.45*sin(uTime*5.-vR.y*.16+vR.z*.13);E_+=uCol*vG*vG*(.10+.06*wave+uChg*(2.6+2.4*wave)+uAura*1.8);
            float ck=smoothstep(.085,.0,c.b*.6+a.b*.25);E_+=uCol*ck*uCrack*(1.1+uChg*4.*wave+uAura*4.);}
          else if(vG<0.){R_=.3;M_=0.;diffuseColor.rgb*=.5+.6*texture2D(tNoise,vR.xy*.2).r;}
          else{E_=mix(uCol,vec3(1.),.25)*(4.+uChg*8.+uAura*5.);}`,
        roughnessmap_fragment: 'float roughnessFactor=R_;', metalnessmap_fragment: 'float metalnessFactor=M_;',
        normal_fragment_maps: `{vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);vec3 g=sign(dt)*(dFdx(B_)*r1+dFdy(B_)*r2);normal=normalize(abs(dt)*normal-g);normal=bend(normal,-vViewPosition,D_);}`,
        emissivemap_fragment: 'float rim=pow(1.-clamp(dot(normalize(vNormal),normalize(vViewPosition)),0.,1.),2.6);totalEmissiveRadiance+=E_+uCol*rim*(uChg*.5+uAura*2.2)+vec3(1.,.25,.12)*uHit*(.35+rim*2.);' };
      for (const [k, v] of Object.entries(rep)) sh.fragmentShader = sh.fragmentShader.replace(`#include <${k}>`, v);
    }; m.customProgramCacheKey = () => 'body' + key + grow; return m; }, m = skinMat(false);
    this.b = {}; const list = BONES.map(n => { const o = new THREE.Bone(); o.name = n; this.b[n] = o; return o; });
    for (const n of BONES) { const p = plan.j[n], q = PAR[n] ? plan.j[PAR[n]] : [0, 0, 0]; this.b[n].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); this.b[n].rotation.order = 'YXZ'; if (PAR[n]) this.b[PAR[n]].add(this.b[n]); }
    this.group = new THREE.Group(); this.mesh = new THREE.SkinnedMesh(geometry(key), m); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.add(this.b.hips); this.group.add(this.mesh); this.group.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(list));
    // a skin of flame that streams up off the body: power made visible
    const au = this.au = { uP: { value: 0 }, uCol: this.u.uCol, uTime: U.uTime, tNoise: U.tNoise }; const am = new THREE.ShaderMaterial({ uniforms: au, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
      vertexShader: `#include <common>\n#include <skinning_pars_vertex>\nuniform float uP,uTime;uniform sampler2D tNoise;varying vec3 vN,vV;varying float vY,vF;void main(){vec3 objectNormal=normal;#include <skinbase_vertex>
#include <skinnormal_vertex>
vec3 transformed=position;float n=texture2D(tNoise,vec2(position.x*.035+position.z*.03,position.y*.018-uTime*.55)).r,m=texture2D(tNoise,vec2(position.x*.09-position.z*.07,position.y*.04-uTime*.95)).g;vF=n*.6+m*.4;
#include <skinning_vertex>
vec3 N=normalize(objectNormal);float k=uP*(1.1+4.6*vF*vF);transformed+=N*k+vec3(0.,uP*smoothstep(.45,.8,vF)*(7.+max(N.y,0.)*12.),0.);vec4 w=modelMatrix*vec4(transformed,1.);vN=normalize(mat3(modelMatrix)*N);vV=normalize(cameraPosition-w.xyz);vY=transformed.y;gl_Position=projectionMatrix*viewMatrix*w;}`.replace(/#include/g, '\n#include'),
      fragmentShader: 'uniform vec3 uCol;uniform float uP;varying vec3 vN,vV;varying float vY,vF;void main(){float f=abs(dot(normalize(vN),normalize(vV)));float a=smoothstep(0.,.55,f)*(1.-smoothstep(.55,1.,f)*.6)*smoothstep(.25,.7,vF);a*=min(uP,1.1)*.42*smoothstep(-6.,14.,vY);gl_FragColor=vec4((uCol*1.25+vec3(.5)*smoothstep(.66,.9,vF))*a,1.);}' });
    this.aura = new THREE.SkinnedMesh(this.mesh.geometry, am); this.aura.frustumCulled = false; this.aura.visible = false; this.aura.renderOrder = 4; this.mesh.add(this.aura); this.aura.bind(this.mesh.skeleton, this.mesh.bindMatrix);
    this.t = {}; this.c = {}; for (const n of BONES) { this.t[n] = [0, 0, 0]; this.c[n] = [0, 0, 0]; } this.hipY = plan.j.hips[1]; this.foot0 = plan.j.footL[1] - plan.k * .75; this.lift = 0; this.lean = V3(); this.leanT = V3(); this.phase = 0;
  }
  // Sprout the parts for every form up to this one; they grow out over the next moments.
  setForm(n) { for (let i = this.form + 1; i <= n; i++) { const F = FORMS[this.key][i]; if (!F.add) continue; const e = new THREE.SkinnedMesh(growth(this.key, i), this.skinMat(true)); e.castShadow = true; e.frustumCulled = false; this.mesh.add(e); e.bind(this.mesh.skeleton, this.mesh.bindMatrix); this.extras.push(e); } this.form = n; }
  glowUp(dt, power) { const F = FORMS[this.key][this.form], u = this.u, k = 1 - Math.exp(-2.4 * dt); for (const e of this.extras) { const g = e.material.userData.grow; g.value = Math.min(1, g.value + dt * .75); } u.uCrack.value = lerp(u.uCrack.value, (this.plan.crack || 0) + F.ck * .55, k); const s = u.uSkin.value; s.r = lerp(s.r, F.skin[0], k); s.g = lerp(s.g, F.skin[1], k); s.b = lerp(s.b, F.skin[2], k); this.au.uP.value = damp(this.au.uP.value, power, 5, dt); this.aura.visible = this.au.uP.value > .03; }
  // s: what the fighter is doing. Sets target joint angles; the joints ease towards them.
  animate(dt, s) {
    const T = this.t, p = this.plan, S = Math.sin, C = Math.cos, tm = s.time, titan = !p.fly; for (const n of BONES) T[n].fill(0);
    const m = s.move, ph = this.phase, air = s.air, arms = (fn) => { fn('L', 1); fn('R', -1); };
    if (!air) {
      const A = p.stride * (.6 + .4 * s.run) * m; for (const [d, o] of [['L', 0], ['R', Math.PI]]) { const th = -A * S(ph + o) - .05 * m, sh = p.knee * m * Math.max(0, C(ph + o)) + .04; T['leg' + d][0] = th; T['shin' + d][0] = sh; T['foot' + d][0] = -(th + sh) * .75; }
      T.hips[1] = S(ph) * .08 * m; T.hips[2] = C(ph) * .035 * m; T.spine[1] = -S(ph) * .09 * m; T.spine[0] = .10 * m * (.5 + s.run); T.chest[2] = -C(ph) * .03 * m;
      arms((d, k) => { T['arm' + d][0] = (k > 0 ? 1 : -1) * S(ph) * (titan ? .22 : .5) * m + S(tm * 1.1 + k) * .03; T['arm' + d][2] = k * (titan ? .05 : .1 + s.run * .1); T['fore' + d][0] = titan ? -.12 : -.25 - .8 * s.run * m; });
    } else {
      const f = clamp(s.fwd); T.legL[0] = .12 + f * .25 + S(tm * 1.3) * .05; T.legR[0] = -.12 + f * .4 + S(tm * 1.3 + 1.5) * .05; T.shinL[0] = .3 + f * .25; T.shinR[0] = .75 - f * .2; T.footL[0] = T.footR[0] = .5; arms((d, k) => { T['arm' + d][0] = f * .75 + S(tm * 1.2 + k) * .05; T['arm' + d][2] = k * (.32 + S(tm * 1.4) * .04); T['fore' + d][0] = -.35; }); if (titan) { T.legL[0] = -.5; T.legR[0] = -.2; T.shinL[0] = T.shinR[0] = .7; arms((d, k) => { T['arm' + d][2] = k * .6; }); }
      T.neck[0] = -f * .3; T.head[0] = -f * .35;
    }
    T.chest[0] += S(tm * 1.5) * .022; T.neck[0] += S(tm * 1.5 + .6) * .02; const tw = titan ? 1 : 1.4; for (let i = 0; i < 7; i++) { T['t' + i][1] = S(tm * 1.25 - i * .55 + ph * .5) * (.055 + .05 * m) * tw - s.turn * .1; T['t' + i][0] = S(tm * .8 - i * .4) * .02 + (titan ? 0 : S(tm * 1.1 - i * .7) * .09); }
    const y = clamp(s.aimYaw, -1.1, 1.1), a = clamp(s.aimPitch, -1, 1.1); T.chest[1] += y * .3; T.neck[1] += y * .3; T.head[1] += y * .35; T.spine[0] -= a * .12; T.neck[0] -= a * .32; T.head[0] -= a * .45;
    const c = s.charge, hands = p.emit[0] === 'hands';
    if (s.charging) { if (titan) { T.spine[0] -= .16 * c + .05; T.neck[0] -= .3 * c; T.head[0] += .15; T.jaw[0] = .12 + .2 * c; arms((d, k) => { T['arm' + d][2] = k * (.25 + .25 * c); T['arm' + d][0] = .35; }); } else if (hands) { T.chest[1] = y * .5 - .75; T.spine[1] = -.25; T.neck[1] = y * .4 + .5; T.head[1] = .45; T.armR[0] = .55; T.armR[2] = -.1; T.foreR[0] = -1.15; T.armL[0] = -.15; T.armL[2] = -.75; T.foreL[0] = -1.3; T.foreL[1] = -.5; if (!air) { T.legL[0] = -.45; T.legR[0] = .4; T.shinL[0] = .6; T.shinR[0] = .4; T.footL[0] = -.15; T.footR[0] = -.7; } } else { T.spine[0] -= .25; T.chest[0] -= .2; arms((d, k) => { T['arm' + d][2] = k * (.7 + .5 * c); T['arm' + d][0] = .5; T['fore' + d][0] = -.9; }); } }
    if (s.firing) { if (titan) { T.spine[0] += .22; T.neck[0] += .22; T.head[0] -= .1; T.jaw[0] = .62; arms((d, k) => { T['arm' + d][2] = k * .55; T['arm' + d][0] = .5; }); } else if (hands) { arms((d, k) => { T['arm' + d][0] = -1.5 - a * .7; T['arm' + d][2] = -k * .32; T['arm' + d][1] = y * .5; T['fore' + d][0] = -.05; }); T.spine[0] += .08; if (!air) { T.legL[0] = -.5; T.shinL[0] = .55; T.legR[0] = .45; T.shinR[0] = .1; T.footR[0] = -.5; } } else { T.chest[0] -= .15; arms((d, k) => { T['arm' + d][2] = k * 1.35; T['arm' + d][0] = .3; T['fore' + d][0] = -.3; }); } }
    if (s.power) { T.spine[0] = -.1; T.chest[0] = -.14; T.neck[0] = -.22; T.head[0] = -.3; T.jaw[0] = .5; arms((d, k) => { T['arm' + d][0] = -.25; T['arm' + d][2] = k * .62; T['fore' + d][0] = titan ? -.4 : -1.5; }); if (!air) { T.legL[2] = .16; T.legR[2] = -.16; } }
    if (s.bomb) { T.spine[0] = -.1; T.neck[0] = -.3; T.head[0] = -.35; arms((d, k) => { T['arm' + d][0] = titan ? -2.2 : -2.85; T['arm' + d][2] = k * .18; T['fore' + d][0] = titan ? -.4 : -.15; }); }
    if (s.melee > 0) { const q = 1 - s.melee, w = q < .35 ? q / .35 : 1 - (q - .35) / .65 * 2.2, k = s.side, d = k > 0 ? 'L' : 'R'; T['arm' + d][0] = -1.5; T['arm' + d][2] = k * (.2 + 1.1 * Math.max(w, -.5)); T['fore' + d][0] = -.3; T.chest[1] = k * w * .75; T.spine[1] = k * w * .4; T.spine[0] += .22; T.jaw[0] = .4; for (let i = 0; i < 7; i++) T['t' + i][1] = -k * w * .24; }
    if (s.stomp > 0) { const q = 1 - s.stomp; if (q < .45) { T.legR[0] = -1.15; T.shinR[0] = 1.1; T.footR[0] = .1; T.spine[0] = -.2; arms((d, k) => { T['arm' + d][2] = k * .8; T['arm' + d][0] = -.6; }); } else { T.spine[0] = .35; T.legL[0] = -.4; T.shinL[0] = .7; T.legR[0] = -.4; T.shinR[0] = .7; arms((d, k) => { T['arm' + d][2] = k * .5; T['arm' + d][0] = .4; }); } T.jaw[0] = .5; }
    if (s.stag > 0) { T.spine[0] -= .4 * s.stag; T.neck[0] -= .3 * s.stag; T.chest[1] += .3 * s.stag; arms((d, k) => { T['arm' + d][2] = k * .8 * s.stag; }); }
    if (s.roar > 0) { T.neck[0] = -.4; T.head[0] = -.4; T.jaw[0] = .75; T.chest[0] = -.2; arms((d, k) => { T['arm' + d][2] = k * .5; T['arm' + d][0] = .3; }); }
    if (s.dead) { T.spine[0] = .5; T.neck[0] = .5; T.head[0] = .4; T.legL[0] = T.legR[0] = -.9; T.shinL[0] = T.shinR[0] = 1.7; arms((d, k) => { T['arm' + d][0] = .1; }); }
    const sp = s.melee > 0 || s.stomp > 0 || s.firing ? 15 : 8.5; for (const n of BONES) { const o = this.c[n], t = T[n]; for (let i = 0; i < 3; i++) o[i] = damp(o[i], t[i], sp, dt); this.b[n].rotation.set(o[0], o[1], o[2]); }
    this.b.hips.position.y = this.hipY + (air ? S(tm * 1.6) * .8 : 0);
    // Keep the lowest foot planted on the ground whatever the pose.
    this.mesh.updateMatrixWorld(true); const gy = this.group.matrixWorld.elements[13], sc = this.group.scale.y; let lf = 1e9; for (const f of ['footL', 'footR']) lf = Math.min(lf, (this.b[f].matrixWorld.elements[13] - gy) / sc); this.lift = damp(this.lift, air ? 0 : this.lift + (this.foot0 - lf) , 30, dt); this.lift = clamp(this.lift, -26, 8); this.mesh.position.y = this.lift; this.mesh.updateMatrixWorld(true);
  }
  point(name, x, y, z, out) { return out.set(x, y, z).applyMatrix4(this.b[name].matrixWorld); }
  dispose() { this.aura.material.dispose(); this.extras.forEach(e => e.material.dispose()); this.mesh.material.dispose(); this.mesh.skeleton.dispose(); }
}
