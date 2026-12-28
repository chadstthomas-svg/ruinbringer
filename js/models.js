// Shapes for everything that stands in the streets: vehicles, trees, street furniture, rocks and crystals.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, clamp, noise3, V3 } from './util.js';

export function paintGeo(g, color, glow = 0) {
  g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3), l = new Float32Array(n).fill(glow);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('aGlow', new THREE.BufferAttribute(l, 1)); return g;
}
export const bx = (w, h, d, x, y, z, c, gl) => paintGeo(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, gl);
export const cy = (r1, r2, h, x, y, z, c, seg = 8, rot, gl) => { const g = new THREE.CylinderGeometry(r1, r2, h, seg); if (rot === 'x') g.rotateX(Math.PI / 2); if (rot === 'z') g.rotateZ(Math.PI / 2); return paintGeo(g.translate(x, y, z), c, gl); };
export const merge = l => mergeGeometries(l);

// ---------- vehicles ----------
// The glow value doubles as a material tag on vehicles: 0 paint, -1 glass, -2 rubber and plastic, -3 bare metal, above 0 a lamp.
const GLASS = -1, RUB = -2, CHR = -3;
function slab(pts, w, bev, c, tag = 0, seg = 1) { // side outline (z, y) pushed out to a width, with rounded edges
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))), g = new THREE.ExtrudeGeometry(s, bev ? { depth: w - bev * 2, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelOffset: -bev, bevelSegments: seg, curveSegments: 4 } : { depth: w, bevelEnabled: false });
  return paintGeo(g.translate(0, 0, -w / 2 + bev).rotateY(-Math.PI / 2), c, tag);
}
const wheel = (x, z, r, w) => { const s = Math.sign(x), o = [cy(r, r, w, x, r, z, 0x0b0b0c, 18, 'z', RUB), cy(r * .68, r * .68, .02, x + s * (w / 2 + .005), r, z, 0x9a9da1, 14, 'z', CHR), cy(r * .54, r * .54, .02, x + s * (w / 2 + .012), r, z, 0x101113, 12, 'z', RUB), cy(r * .16, r * .16, .03, x + s * (w / 2 + .02), r, z, 0xb4b7ba, 8, 'z', CHR)]; for (let i = 0; i < 5; i++) o.push(paintGeo(new THREE.BoxGeometry(.025, r * .5, r * .15).translate(0, r * .32, 0).rotateX(i * 1.2566).translate(x + s * (w / 2 + .018), r, z), 0xa6a9ad, CHR)); return o; };
// p: L half length, W width, r wheel radius, ax axle positions, hood/deck/belt heights, cab outline, extras
function vehicle(p) {
  const arch = (z, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * i / n; return [z + Math.cos(a) * (p.r + .09), p.r + Math.sin(a) * (p.r + .08)]; }), { L, W, r, sill = .24, belt } = p, l = [];
  l.push(slab([[-L + .08, sill], ...arch(p.ax[1]).reverse(), ...arch(p.ax[0]).reverse(), [L - .06, sill], [L, sill + .3], ...p.top, [-L, belt - .3]], W, .09, 0xffffff, 0, 2)); // shell
  l.push(bx(W * .8, .2, L * 1.9, 0, sill + .06, 0, 0x070707, RUB)); // underside
  const [a, b, c, d] = p.cab, gy = p.gy || belt - .03, H = b[1]; // windscreen foot, windscreen top, rear top, rear foot
  l.push(slab([[a[0], gy], b, c, [d[0], gy]], W * .86, .06, 0x0a0d10, GLASS)); l.push(slab([[b[0] + .06, H - .03], [b[0] - .06, H + .05], [c[0] + .1, H + .055], [c[0] - .05, c[1] - .03]], W * .84, .03, 0xffffff));
  const post = (z0, z1, w) => { for (const s of [-1, 1]) l.push(paintGeo(new THREE.ExtrudeGeometry(new THREE.Shape([[z0 - w, gy], [z0 + w, gy], [z1 + w * .8, H], [z1 - w * .8, H]].map(q => new THREE.Vector2(...q))), { depth: .05, bevelEnabled: false }).translate(0, 0, -.025).rotateY(-Math.PI / 2).translate(s * W * .432, 0, 0), 0xffffff, 0)); };
  post(a[0] - .05, b[0] - .03, .05); for (const z of p.posts) post(z, z, .05); post(d[0] + .1, c[0] + .06, p.rearPost || .09);
  for (const s of [-1, 1]) { for (const z of p.doors) l.push(bx(.012, belt - sill - .16, .02, s * W * .5, (belt + sill) / 2 + .03, z, 0x050505, RUB)); for (const z of p.handles) l.push(bx(.035, .035, .16, s * W * .503, belt - .13, z, 0xb0b3b6, CHR)); l.push(bx(.2, .13, .1, s * (W * .5 + .08), belt + .1, a[0] - .28, 0xffffff), bx(.015, .05, L * 1.1, s * W * .5, belt - .01, (a[0] + d[0]) / 2, 0x0c0c0c, RUB)); }
  const fy = p.nose, ry = p.tail; for (const s of [-1, 1]) { l.push(bx(p.lamp[0], p.lamp[1], .07, s * (W * .5 - p.lamp[0] / 2 - .1), fy, L - .035, 0xfff1d6, 1.5), bx(p.lamp[0] + .06, p.lamp[1] + .06, .05, s * (W * .5 - p.lamp[0] / 2 - .1), fy, L - .045, 0x14171a, GLASS), bx(p.rl[0], p.rl[1], .06, s * (W * .5 - p.rl[0] / 2 - .08), ry, -L + .03, 0xff1206, 1.1), bx(.16, .07, .05, s * (W * .5 - .2), sill + .16, L - .02, 0xd8d2c4, CHR)); }
  l.push(bx(W * .5, p.grille || .16, .06, 0, fy - .04, L - .03, 0x08090a, RUB), bx(W * .5, .025, .08, 0, fy - .04, L - .02, 0xb8bbbe, CHR), bx(W * .86, .14, .09, 0, sill + .1, L - .05, 0x0d0d0e, RUB), bx(W * .86, .14, .09, 0, sill + .1, -L + .05, 0x0d0d0e, RUB), bx(.46, .11, .03, 0, sill + .16, L, 0xe2e2dc, CHR), bx(.46, .11, .03, 0, ry - .16, -L - .005, 0xe2e2dc, CHR), cy(.035, .035, .14, W * .28, sill, -L, 0x9a9da0, 6, 'x', CHR));
  for (const z of p.ax) for (const s of [-1, 1]) l.push(...wheel(s * (W * .5 - .12), z, r, p.tw || .24)); if (p.more) l.push(...p.more);
  const g = merge(l), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), up = Math.max(0, y - belt), e = Math.abs(z) / L, k = (1 - up * (p.lean ?? .2)) * (1 - .11 * Math.max(0, e - .55) ** 2 * 4.9); P.setX(i, x * k); if (e > .8 && y < H) P.setZ(i, z - Math.sign(z) * .16 * (Math.abs(x) / (W / 2)) ** 3); } return toCreasedNormals(g, .62).scale(1.15, 1.15, 1.15);
}
const LOW = { r: .34, belt: .95, nose: .68, tail: .8, lamp: [.38, .13], rl: [.42, .12] };
export const CARS = {
  sedan: { w: 1.85, l: 4.7, h: 1.45, m: 1.5, n: .34, geo: () => vehicle({ ...LOW, L: 2.32, W: 1.84, ax: [1.42, -1.4], top: [[2.2, .8], [1.1, .95], [-1.55, .99], [-2.22, .93]], cab: [[1.12], [.3, 1.44], [-.78, 1.45], [-1.62]], posts: [-.22], doors: [.86, -.2, -1.12], handles: [.02, -.92] }) },
  hatch: { w: 1.75, l: 4, h: 1.5, m: 1.2, n: .2, geo: () => vehicle({ ...LOW, L: 1.98, W: 1.74, ax: [1.26, -1.24], nose: .7, tail: .9, rl: [.22, .3], top: [[1.88, .82], [1.12, .98], [-1.7, 1.02], [-1.94, .95]], cab: [[1.18], [.38, 1.5], [-1.2, 1.5], [-1.8]], posts: [-.2], doors: [.9, -.16, -1.0], handles: [.04, -.84] }) },
  suv: { w: 1.95, l: 4.7, h: 1.8, m: 2.1, n: .22, geo: () => vehicle({ L: 2.32, W: 1.94, r: .4, sill: .36, belt: 1.13, nose: .88, tail: 1.08, lamp: [.36, .15], rl: [.2, .36], grille: .26, lean: .14, ax: [1.44, -1.4], top: [[2.24, 1.0], [1.3, 1.13], [-2.1, 1.17], [-2.28, 1.1]], cab: [[1.34], [.66, 1.76], [-1.7, 1.76], [-2.14]], posts: [-.1, -1.12], doors: [.98, -.06, -1.06], handles: [.14, -.86], more: [-1, 1].map(s => bx(.04, .05, 2.2, s * .72, 1.86, -.5, 0x8c8f92, CHR)) }) },
  pickup: { w: 1.98, l: 5.4, h: 1.8, m: 2.2, n: .09, geo: () => vehicle({ L: 2.68, W: 1.96, r: .42, sill: .4, belt: 1.12, nose: .9, tail: .92, lamp: [.32, .18], rl: [.16, .34], grille: .3, lean: .16, ax: [1.72, -1.6], top: [[2.6, 1.02], [1.5, 1.14], [-.5, 1.16], [-2.62, 1.14]], cab: [[1.52], [.86, 1.76], [-.3, 1.76], [-.56]], posts: [.2], doors: [1.16, .16], handles: [.34], more: [bx(1.62, .04, 1.96, 0, 1.17, -1.6, 0x0b0b0c, RUB), ...[-1, 1].map(s => bx(.12, .09, 2.06, s * .88, 1.19, -1.6, 0xffffff))] }) },
  van: { w: 2.05, l: 5.2, h: 2.2, m: 2.4, n: .09, geo: () => vehicle({ L: 2.58, W: 2.02, r: .36, sill: .34, belt: 1.18, nose: .86, tail: 1.05, lamp: [.3, .2], rl: [.13, .42], grille: .2, lean: .06, ax: [1.7, -1.6], top: [[2.52, .98], [2.0, 1.16], [-2.5, 1.2]], cab: [[2.02], [1.4, 2.12], [.72, 2.14], [.5]], posts: [], rearPost: .06, doors: [1.36, .34, -.9], handles: [.5], more: [slab([[.62, 1.12], [.62, 2.17], [-2.42, 2.17], [-2.56, 1.12]], 1.94, .08, 0xffffff, 0, 2)] }) },
  sport: { w: 1.95, l: 4.4, h: 1.2, m: 1.4, n: .06, geo: () => vehicle({ L: 2.2, W: 1.94, r: .35, sill: .18, belt: .84, nose: .58, tail: .74, lamp: [.44, .09], rl: [.6, .07], grille: .12, lean: .34, ax: [1.36, -1.3], tw: .3, top: [[2.08, .66], [1.0, .84], [-1.5, .92], [-2.12, .88]], cab: [[1.06], [.12, 1.19], [-.6, 1.19], [-1.7]], posts: [], rearPost: .14, doors: [.78, -.5], handles: [-.36], more: [bx(1.6, .04, .3, 0, 1.02, -2.02, 0x101010, RUB), bx(.05, .14, .1, -.6, .94, -2.0, 0x101010, RUB), bx(.05, .14, .1, .6, .94, -2.0, 0x101010, RUB)] }) },
};
export const carBody = k => { const c = CARS[k]; return { k: 'car', w: c.w * 1.12, h: c.h * 1.05, l: c.l * 1.12, m: c.m, buoy: 1.35 }; };
export function busGeo() {
  const l = [slab([[-5.7, .4], [-4.1, .4], [-4.1, .9], [-3, .9], [-3, .4], [3.1, .4], [3.1, .9], [4.2, .9], [4.2, .4], [5.7, .4], [5.78, 1.4], [5.6, 3.12], [-5.7, 3.12]], 2.55, .1, 0xffffff, 0, 2), bx(2.58, .95, 9.9, 0, 2.2, -.25, 0x0a0e11, GLASS), bx(2.3, 1.35, .1, 0, 2.1, 5.72, 0x0a0e11, GLASS), bx(1.7, .28, .12, 0, 2.94, 5.68, 0xffb040, 1.6), bx(2.1, .3, 3, 0, 3.24, -2.4, 0xd8d8d8), bx(1.9, .22, 1.8, 0, 3.2, 2, 0xd8d8d8), bx(2.3, .2, .1, 0, .55, 5.76, 0x0d0d0e, RUB)];
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) l.push(bx(.03, .98, .09, s * 1.3, 2.2, -4.7 + i * 1.32, 0xffffff)); for (const s of [-1, 1]) l.push(bx(.4, .2, .08, s * .95, .9, 5.74, 0xfff1d6, 1.5), bx(.18, .5, .06, s * 1.1, 1.3, -5.74, 0xff1206, 1.1), bx(.1, .4, .2, s * 1.42, 2.5, 5.6, 0x0d0d0e, RUB), ...wheel(s * 1.12, 3.65, .5, .3), ...wheel(s * 1.12, -3.55, .5, .34)); return merge(l);
}
export function truckGeo() { // box lorry
  const l = [slab([[2.1, .55], [4.4, .55], [4.46, 1.4], [4.3, 1.7], [4.0, 2.75], [2.1, 2.8]], 2.3, .1, 0xffffff, 0, 2), slab([[3.0, 1.72], [4.36, 1.72], [4.08, 2.6], [3.0, 2.6]], 2.34, .05, 0x0a0d10, GLASS), bx(2.5, 2.6, 6.2, 0, 2.35, -1.1, 0xe4e2da, 0), bx(2.54, .08, 6.24, 0, 1.08, -1.1, 0x8a8d90, CHR), bx(2.54, .08, 6.24, 0, 3.64, -1.1, 0x8a8d90, CHR), bx(.9, .3, 8.2, 0, .8, -.1, 0x0d0d0e, RUB), bx(2.2, .3, .12, 0, .6, 4.44, 0x0d0d0e, RUB), bx(1.3, .4, .06, 0, 1.15, 4.45, 0x0a0a0b, RUB)];
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) l.push(bx(.03, 2.5, .05, s * 1.26, 2.35, -4 + i * .72, 0xc9c7c0)); for (const s of [-1, 1]) l.push(bx(.34, .2, .08, s * .85, .95, 4.44, 0xfff1d6, 1.5), bx(.3, .14, .06, s * .9, .9, -4.22, 0xff1206, 1.1), bx(.08, .5, .2, s * 1.36, 2.2, 4.0, 0x0d0d0e, RUB), ...wheel(s * 1.02, 3.3, .5, .3), ...wheel(s * 1.0, -2.4, .5, .42), ...wheel(s * 1.0, -3.5, .5, .42)); return merge(l);
}

// ---------- trees ----------
const up = V3(0, 1, 0), q = new THREE.Quaternion(); export const tag = (g, uv) => { const n = g.attributes.position.count, a = new Float32Array(n * 2).fill(-1); if (uv) a.set(uv); g.setAttribute('aCard', new THREE.BufferAttribute(a, 2)); return g; };
const limb = (a, b, r0, r1, c) => { const d = b.clone().sub(a), L = d.length(); return tag(paintGeo(new THREE.CylinderGeometry(r1, r0, L, 5).translate(0, L / 2, 0).applyQuaternion(q.setFromUnitVectors(up, d.normalize())).translate(a.x, a.y, a.z), c)); };
export function card(l, c, s, t, r, e, tint, rot) { // one card of leaves at c, lit as if it were part of a rounded clump around t
  const g = new THREE.PlaneGeometry(s, s), uv = Float32Array.from(g.toNonIndexed().attributes.uv.array); if (rot) { g.rotateX(rot[0]); g.rotateY(rot[1]); } else { g.rotateZ(r() * 6.3); g.rotateX(r.range(-1.3, 1.3)); g.rotateY(r() * 6.3); } g.translate(c.x, c.y, c.z);
  const h = paintGeo(g, new THREE.Color().setRGB(e * tint[0] * r.range(.93, 1.12), e * tint[1], e * tint[2])), p = h.attributes.position, n = h.attributes.normal; for (let j = 0; j < p.count; j++) { const v = V3((p.getX(j) - t.x) + p.getX(j) * .5, (p.getY(j) - t.y) + (p.getY(j) - 4) * .5 + .3, (p.getZ(j) - t.z) + p.getZ(j) * .5).normalize(); n.setXYZ(j, v.x, v.y, v.z); } l.push(tag(h, uv));
}
export function treeGeo(r, kind = 'broad', tint = [1.05, 1, .9]) {
  const l = [], bark = kind === 'dead' ? 0x1d1815 : 0x4a3a2b;
  if (kind === 'pine') {
    l.push(limb(V3(0, 0, 0), V3(0, 8.6, 0), .3, .04, 0x3a2c22)); for (let i = 0; i < 96; i++) { const k = (i + .5) / 96, y = 1.5 + k * 7, R = (1 - k) ** .8 * 2.5 + .12, a = i * 2.4, d = R * r.range(.45, .95); card(l, V3(Math.cos(a) * d, y - d * .22, Math.sin(a) * d), .8 + (1 - k) * 1.5, V3(0, y - .5, 0), r, .05 + .05 * d / 2.5 + .03 * k, [.62, .92, .8], [-.95 + r.range(-.25, .25), Math.PI / 2 - a]); } return merge(l);
  }
  if (kind === 'palm') {
    let a = V3(0, 0, 0); for (let i = 1; i < 7; i++) { const b = V3(Math.sin(i * .28) * .9, i * 1.25, 0); l.push(limb(a, b, .26 - i * .018, .24 - i * .018, 0x6b5640)); a = b; }
    for (let i = 0; i < 13; i++) { const t = i * 2.4, lift = i < 5 ? .9 : .25, C = Math.cos(t), S = Math.sin(t); let p0 = a.clone(); for (let k = 1; k < 6; k++) { const d = k * .62, y = a.y + lift * d - .16 * d * d, p1 = V3(a.x + C * d * .95, y, a.z + S * d * .95), w = .62 * (1 - (k / 6) ** 2) + .08; for (const s of [-1, 1]) { const g = new THREE.BufferGeometry(), o = V3(-S * s * w, -.28 * w, C * s * w), f = [p0, p1, p1.clone().add(o), p0, p1.clone().add(o), p0.clone().add(o)].flatMap(v => [v.x, v.y, v.z]); g.setAttribute('position', new THREE.Float32BufferAttribute(f, 3)); g.computeVertexNormals(); const N = g.attributes.normal; for (let j = 0; j < 6; j++) N.setXYZ(j, C * .3, .9, S * .3); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2)); const e = r.range(.8, 1.15); l.push(tag(paintGeo(g, new THREE.Color().setRGB(.10 * e, .17 * e, .045 * e)))); } p0 = p1; } } return merge(l);
  }
  l.push(tag(cy(.17, .34, 3.2, 0, 1.6, 0, bark, 8))); const tips = [];
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + r.range(-.3, .3), d = V3(Math.cos(a) * r.range(.45, .9), 1, Math.sin(a) * r.range(.45, .9)).normalize(), L = r.range(2, 3.1), o = V3(0, 2.7, 0), e = o.clone().addScaledVector(d, L); l.push(limb(o, e, .13, .05, bark)); tips.push(e); if (kind === 'dead') for (let k = 0; k < 4; k++) { const s = o.clone().lerp(e, r.range(.45, 1)), f = V3(d.x + r.range(-.8, .8), r.range(.2, 1), d.z + r.range(-.8, .8)).normalize(), m = s.clone().addScaledVector(f, r.range(.7, 1.5)); l.push(limb(s, m, .05, .015, bark)); } }
  if (kind === 'dead') return merge(l);
  tips.push(V3(0, 5.9, 0), V3(.3, 4.6, -.2)); const blobs = tips.map(t => [t, r.range(1.15, 1.75)]);
  for (let i = 0; i < 88; i++) { const [t, R] = blobs[i % blobs.length], d = V3(r.range(-1, 1), r.range(-.75, 1), r.range(-1, 1)).normalize(), k = R * r.range(.35, 1), c = V3(t.x * 1.15 + d.x * k, t.y + d.y * k * .8, t.z * 1.15 + d.z * k), e = (.07 + .09 * clamp((d.y + 1) / 2) + .05 * clamp((c.y - 3.4) / 3)) * (.55 + .45 * k / R) + r.range(-.015, .015); card(l, c, r.range(1.5, 2.5), t, r, e, tint); }
  return merge(l);
}

// ---------- street furniture ----------
export const lampGeo = () => merge([cy(.09, .14, 8, 0, 4, 0, 0x2a2d30, 6), cy(.2, .26, .5, 0, .25, 0, 0x2a2d30, 8), bx(2.4, .1, .14, 1.1, 8, 0, 0x2a2d30), bx(.9, .1, .34, 2.1, 7.92, 0, 0xffd9a0, 5)]);
export const signalGeo = () => { const l = [cy(.11, .15, 6.2, 0, 3.1, 0, 0x23262a, 8), cy(.06, .08, 5.6, 2.7, 6.0, 0, 0x23262a, 6, 'z')]; for (const [x, y] of [[4.9, 5.5], [2.6, 5.5], [.32, 3.2]]) { l.push(bx(.42, 1.25, .34, x, y, 0, 0x0e0f10), bx(.62, 1.45, .04, x, y, -.18, 0x0e0f10)); [[.38, 0xff2010, 2.2], [0, 0x2c2206, 0], [-.38, 0x062410, 0]].forEach(([d, c, g]) => l.push(cy(.14, .14, .06, x, y + d, .19, c, 10, 'x', g))); } return merge(l); };
export const hydrantGeo = () => merge([cy(.2, .24, .8, 0, .4, 0, 0xb01c12, 10), cy(.05, .23, .22, 0, .9, 0, 0xb01c12, 10), cy(.28, .28, .08, 0, .06, 0, 0x8a150d, 10), cy(.11, .11, .62, 0, .56, 0, 0xc9c4b4, 8, 'z')]).scale(1.35, 1.35, 1.35);
export const coverGeo = () => { const l = [cy(.72, .72, .12, 0, .06, 0, 0x35322f, 20), cy(.86, .9, .05, 0, .02, 0, 0x6b6862, 20)]; for (let i = -2; i < 3; i++) l.push(bx(1.1 - Math.abs(i) * .2, .03, .09, 0, .13, i * .22, 0x4a4642)); return merge(l); };
export const holeGeo = () => paintGeo(new THREE.CircleGeometry(.78, 18).rotateX(-Math.PI / 2).translate(0, .05, 0), 0x020202);
export const benchGeo = () => merge([...[0, .16, .32].map(z => bx(1.8, .05, .13, 0, .48, z, 0x6b4a2c)), ...[.72, .9].map(y => bx(1.8, .13, .05, 0, y, .44, 0x6b4a2c)), ...[-.75, .75].flatMap(x => [bx(.06, .48, .4, x, .24, .16, 0x1c1e20), bx(.06, .6, .06, x, .75, .47, 0x1c1e20)])]);
export function shardGeo(c, gl) { const l = []; const r = rng(5); for (let i = 0; i < 5; i++) { const h = r.range(3, 9), g = new THREE.ConeGeometry(h * .16, h, 5).translate(0, h / 2, 0); g.rotateX(r.range(-.5, .5)); g.rotateZ(r.range(-.5, .5)); l.push(paintGeo(g.translate(r.range(-1, 1), -.3, r.range(-1, 1)), c, gl)); } return merge(l); }
export function rockGeo(c = 0x9a8468) { const g = new THREE.IcosahedronGeometry(1.6, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), h = .55 + .7 * noise3(X * 1.3 + 4, Y * 1.3, Z * 1.3) + .22 * noise3(X * 3.1, Y * 4.6 + 7, Z * 3.1) + .07 * noise3(X * 9, Y * 12, Z * 9 + 3); p.setXYZ(i, X * h, Y * h * .7, Z * h); } g.computeVertexNormals(); return paintGeo(g, c); }
