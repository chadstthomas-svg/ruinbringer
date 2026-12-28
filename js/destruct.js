// The destructible world. Buildings are grids of cells; intact ones draw as a single box.
// When cells die, supports are re-checked and unsupported parts break away, topple and crush what they hit.
import * as THREE from 'three';
import { clamp, rand, hash3, V3 } from './util.js';
import { Herd, Sight } from './crowd.js';
import { Phys, joltReady } from './physics.js';
import { contacts, collideSections, land, wake } from './collapse.js';
import { blastVehicle, axleFloor, rotateVehicle, lostSupport } from './vehicles.js';
import { fixture, hitFixture, liftCover, dent, stepFixture, updateBases, support, fixtureFloor } from './props.js';
import { Strike } from './strike.js';
import { STYLE, HALF, GN, buildingMaterial, buildingDepth, skinDepth, orgDepth, leafDepth, plainMaterial } from './materials.js';

export const CX = 5, CY = 4, CZ = 5, GRAV = 17;
const HPS = [55, 90, 70, 55, 120, 100, 80, 40, 75, 40, 40, 20, 150, 40, 40, 60, 85, 20, 80], TEX = HALF * 2 / GN;
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _v = V3(), _v2 = V3(), _q = new THREE.Quaternion(), _s = V3(), _e = new THREE.Euler();
const ZERO = new Float32Array(16);

// The load must project inside the convex hull of the supported cell footprints.
// A diagonal cut can leave both X and Z ranges intact while removing a whole corner.
function carriesLoad(mask, nx, cx, cz) {
  const points = [];
  for (let row = 0; row < mask.length; row += nx) {
    let left = 0, right = nx;
    while (left < nx && !mask[row + left]) left++;
    if (left === nx) continue;
    while (!mask[row + right - 1]) right--;
    const z = row / nx;
    points.push([left, z], [right, z], [left, z + 1], [right, z + 1]);
  }
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const center = [cx, cz];
  for (let pass = 0; pass < 2; pass++) {
    const chain = [];
    for (const p of points) {
      while (chain.length > 1 && cross(chain[chain.length - 2], chain[chain.length - 1], p) <= 0) chain.pop();
      chain.push(p);
    }
    for (let i = 1; i < chain.length; i++) if (cross(chain[i - 1], chain[i], center) <= 0) return false;
    points.reverse();
  }
  return true;
}

export class Volume {
  constructor(x, y, z, nx, ny, nz, style, seed, base = false) {
    Object.assign(this, { x, y, z, nx, ny, nz, style, seed, base });
    this.W = nx * CX; this.H = ny * CY; this.D = nz * CZ; this.n = nx * ny * nz;
    this.hp = new Uint8Array(this.n).fill(HPS[style]); this.alive = this.n0 = this.n; this.hurt = false; this.void = null; this.sculpt = false; this.hide = false; this.mark = false;
    this.slots = []; this.in = []; this.boxes = []; this.from = []; /* what each box was made from: 0 a wall, else the piece of trim */ this.pools = null; this.deco = []; this.trim = []; this.core = []; this.kids = []; this.parent = null; this.body = null; this.rel = null;
  }
  idx(i, j, k) { return i + this.nx * (k + this.nz * j); }
  // Shape the building: keep only the cells where fn(i, j, k) is true. The rest were never there, so no torn edges.
  carve(fn) { this.sculpt = true; this.void = new Uint8Array(this.n); for (let j = 0, o = 0; j < this.ny; j++) for (let k = 0; k < this.nz; k++) for (let i = 0; i < this.nx; i++, o++) if (!fn(i, j, k)) { this.void[o] = 1; this.hp[o] = 0; this.alive--; this.hurt = true; } this.n0 = this.alive; return this; }
  local(id, o) { const l = this.nx * this.nz, j = (id / l) | 0, r = id - j * l, k = (r / this.nx) | 0, i = r - k * this.nx; return o.set((i + .5) * CX - this.W / 2, (j + .5) * CY, (k + .5) * CZ - this.D / 2); }
}

const REG = 204, WIDE = REG * 4, CORE = REG * 3; // area sizes: small in the middle where the action is, wide on the outskirts
// One growing batch of boxes for one area: either walls (kind 0, with a depth pre-pass) or small trim (kind 1).
class Pool {
  constructor(W, kind, cx, cz, size = REG) {
    this.W = W; this.half = size * .71; this.kind = kind; this.id = W.pools.length; W.pools.push(this); this.cx = cx; this.cz = cz; this.top = 40; this.cap = 0; this.high = 0; this.free = []; this.lo = this.alo = 1e9; this.hi = this.ahi = -1;
    this.g = W.org ? new THREE.BoxGeometry(1, 1, 1, 6, 4, 6) : new THREE.BoxGeometry(1, 1, 1); this.mesh = new THREE.InstancedMesh(this.g, W.mats[kind > 2 ? 2 : kind ? 1 : 0], 1); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.renderOrder = -1; if (kind > 2) this.mesh.customDepthMaterial = W.skinDepth; else if (W.depthMat) this.mesh.customDepthMaterial = W.depthMat; this.mesh.boundingSphere = this.sph = new THREE.Sphere(); W.group.add(this.mesh); this.pre = null;
    if (!kind) { this.pre = new THREE.InstancedMesh(this.g, W.preMat, 1); this.pre.renderOrder = -2; this.pre.boundingSphere = this.sph; W.group.add(this.pre); } this.grow(256); this.reach(40);
  }
  grow(n) {
    const G = (old, k) => { const x = new Float32Array(n * k); if (old) x.set(old.array); const t = new THREE.InstancedBufferAttribute(x, k); t.setUsage(THREE.DynamicDrawUsage); return t; }; this.cap = n; if (this.aOff) { this.g.dispose(); }
    this.g.setAttribute('aOff', this.aOff = G(this.aOff, 4)); this.g.setAttribute('aVol', this.aVol = G(this.aVol, 4)); this.g.setAttribute('aT', this.aT = G(this.aT, 2)); const m = G(this.mesh.instanceMatrix.array.length > 16 ? this.mesh.instanceMatrix : null, 16); this.mesh.instanceMatrix = m; if (this.pre) this.pre.instanceMatrix = m; this.M = m.array; this.count();
  }
  count() { this.mesh.count = this.high; if (this.pre) this.pre.count = this.high; }
  slot() { if (this.free.length) return this.free.pop(); if (this.high === this.cap) this.grow(this.cap * 2); this.high++; this.count(); return this.high - 1; }
  touch(s) { if (s < this.lo) this.lo = s; if (s > this.hi) this.hi = s; }
  reach(top) { if (top < this.top && this.sph.radius > 0) return; this.top = Math.max(top, this.top); this.sph.center.set(this.cx, this.top / 2, this.cz); this.sph.radius = Math.hypot(this.half + 30, this.top / 2) + 45; }
  flush() {
    const up = (a, lo, hi, n) => { a.addUpdateRange(lo * n, (hi - lo + 1) * n); a.needsUpdate = true; };
    if (this.hi >= 0) { up(this.mesh.instanceMatrix, this.lo, this.hi, 16); this.lo = 1e9; this.hi = -1; }
    if (this.ahi >= 0) { up(this.aOff, this.alo, this.ahi, 4); up(this.aVol, this.alo, this.ahi, 4); up(this.aT, this.alo, this.ahi, 2); this.alo = 1e9; this.ahi = -1; }
  }
}

export class World {
  get high() { return this.pools.reduce((n, p) => n + p.high, 0); }
  pool(v) { if (v.pools) return v.pools; const i = Math.floor(v.x / REG), k = Math.floor(v.z / REG), key = i + ',' + k; let p = this.regions.get(key); if (!p) { const at = (s, kinds) => { const a = Math.floor(v.x / s), b = Math.floor(v.z / s), id = kinds[0] + ':' + s + ':' + a + ',' + b; let q = this.wide.get(id); if (!q) this.wide.set(id, q = kinds.map(t => new Pool(this, t, (a + .5) * s, (b + .5) * s, s))); return q; }, out = Math.max(Math.abs(v.x), Math.abs(v.z)) > CORE, [w, sk] = at(out ? WIDE : REG, [0, 3]), [a, b] = at(REG, [1, 2]); this.regions.set(key, p = [w, a, b, sk]); } for (const q of p) q.reach(v.y + v.H + 12); return v.pools = p; }
  // Skip small detail that would be under a pixel or two at this distance.
  cull(cam, P, renderer, fighters) {
    this.terrain?.focus(P?.pos, cam.position, fighters);
    if (this.sight.look(cam, P)) for (const h of this.herds) h.cull(this.sight); else for (const h of this.herds) if (h.dirty) h.cull(this.sight);
    for (const p of this.pools) { const D = Math.hypot(p.cx - cam.position.x, p.cz - cam.position.z) - p.half; if (p.kind > 2) { p.mesh.visible = p.high > 0; p.mesh.castShadow = D < 275; continue; } if (p.kind) { p.mesh.visible = D < this.fine * (p.kind > 1 ? .5 : 1); p.mesh.castShadow = D < (p.kind > 1 ? 30 : 90); } }
  }
  constructor(scene, q, org = false) {
    this.scene = scene; this.q = q; this.group = new THREE.Group(); scene.add(this.group);
    this.buildings = []; this.far = []; /* the skyline: breakable, but not part of the score */ this.grid = new Map(); this.fc = null; this.gmax = 14; this.bodies = []; this.pendingFalls = []; this.total = 0; this.dead = 0; this.levelled = 0; this.killedNow = 0; this.style = 'city';
    // building boxes, pooled by area so whatever is off screen or too far to see is never drawn
    this.org = org; this.pools = []; this.regions = new Map(); this.wide = new Map(); this.herds = []; this.sight = new Sight(this); this.pk = 1; this.fine = 290; this.mats = [buildingMaterial(org), buildingMaterial(org), buildingMaterial(false, true)]; this.mats[1].depthWrite = this.mats[2].depthWrite = true; this.skinDepth = skinDepth(); this.preMat = buildingDepth(org); this.depthMat = org ? orgDepth(org) : null;
    // ground: R height, G char, B rubble, A grass
    this.gd = new Float32Array(GN * GN * 4); this.gtex = new THREE.DataTexture(this.gd, GN, GN, THREE.RGBAFormat, THREE.FloatType);
    this.gtex.magFilter = this.gtex.minFilter = THREE.LinearFilter; this.gtex.needsUpdate = true; this.gdirty = false;
    this.pd = null; this.coast = false; this.under = null; this.initDebris(); this.props = []; this.propSets = {}; this.targets = []; this.phys = null;
    this.onKill = () => {}; this.onCollapse = () => {}; this.onImpact = () => {}; this.onGroan = () => {}; this.fx = null;
  }

  // ---------- ground ----------
  height(x, z) {
    // Jolt joins the low-index corner to its opposite. Bilinear interpolation
    // rounds this crease away, most visibly at a steep crater rim.
    const u = clamp((x + HALF) / TEX - .5, 0, GN-1), v = clamp((z + HALF) / TEX - .5, 0, GN-1);
    const i = Math.min(u | 0, GN-2), j = Math.min(v | 0, GN-2), a = u-i, b = v-j;
    const d = this.gd, o = (j*GN+i)*4, h = d[o], f = d[o+GN*4+4];
    if (a >= b) return h + a*(d[o+4]-h) + b*(f-d[o+4]);
    return h + b*(d[o+GN*4]-h) + a*(f-d[o+GN*4]);
  }
  sea(x) { return this.coast && x > 434; }
  // How deep is the water here, and which way does it run? Sea and flooded streets alike.
  waterAt(x, z) { if (this.sea(x)) { const w = this.wat; w.d = Math.max(0, -2.6 - this.height(x, z)); w.y = -2.6; w.vx = w.vz = 0; return w; } return this.under ? this.under.flow.at(x, z, this.wat) : null; }
  wat = { d: 0, y: 0, vx: 0, vz: 0 };
  // Once everything is in place, hand the ground, the buildings and the loose things to Jolt.
  startPhysics() {
    if (!joltReady()) return; const F = this.phys = new Phys(this, this.q); this.pd = null; for (const b of this.buildings) for (const v of b.vols) F.wall(v);
    for (const p of this.props) if (p.opt.body) this.body(p, true);
  }
  body(p, asleep) {
    const F = this.phys, b = p.opt.body, s = p.s; if (!F || p.h || F.full(true)) return p.h; _q.setFromEuler(_e.set(p.r[0], p.r[1], p.r[2]));
    const sh = b.k === 'car' ? F.carShape(b.w * s, b.h * s, b.l * s) : b.k === 'tube' ? F.tube(b.r * s, b.h * s, b.ax) : F.carShape(+(b.w * s).toFixed(1), +(b.h * s).toFixed(1), +(b.l * s).toFixed(1));
    p.h = F.add(sh, p.x, p.y + (b.up || 0) * s, p.z, _q, { mesh: p.mesh, i: p.i, sx: s, sy: s, sz: s, half: b.h * s * .5, buoy: b.buoy ?? .5, mass: b.m * s * s * s, heavy: b.heavy || 1, asleep, prop: p, friction: b.fr ?? .7 });
    if (p.anchored) F.pin(p.h);
    return p.h;
  }
  paint(x, z, r, fn, relief = true) {
    const i0 = Math.max(0, Math.floor((x - r + HALF) / TEX)), i1 = Math.min(GN - 1, Math.ceil((x + r + HALF) / TEX)), j0 = Math.max(0, Math.floor((z - r + HALF) / TEX)), j1 = Math.min(GN - 1, Math.ceil((z + r + HALF) / TEX));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = (i + .5) * TEX - HALF - x, dz = (j + .5) * TEX - HALF - z, d = Math.hypot(dx, dz) / r; if (d < 1) fn((j * GN + i) * 4, d, i, j);
    }
    if (relief) this.soil(i0, j0, i1, j1);
    else this.gdirty = true;
  }
  soil(i0, j0, i1, j1) {
    if (i0 > i1 || j0 > j1) return;
    this.gdirty = true;
    this.terrain?.mark(i0,j0,i1,j1);
    this.under?.flow?.invalidate(i0,j0,i1,j1);
    const d = this.pd;
    if (!d) this.pd = [i0, j0, i1, j1];
    else {
      d[0] = Math.min(d[0], i0); d[1] = Math.min(d[1], j0);
      d[2] = Math.max(d[2], i1); d[3] = Math.max(d[3], j1);
    }
  }
  originalGround() {
    if (!this.initialGround) {
      this.initialGround = new Float32Array(GN*GN);
      for (let n = 0; n < this.initialGround.length; n++) this.initialGround[n] = this.gd[n*4];
    }
    return this.initialGround;
  }
  // Dig a bowl. floor: how far down this kind of blow can reach.
  crater(x, z, r, depth, floor = -10.5) {
    const g = this.gd; if (this.sea(x) || !(r > 0 && depth > 0)) return;
    const rim = [], original = this.originalGround();
    let removed = 0, requested = 0, deposit = 0;
    let i0 = GN, j0 = GN, i1 = -1, j1 = -1;
    this.paint(x, z, r * 1.7, (o, d0, i, j) => {
      const before = g[o];
      const d = d0 * 1.7, n = hash3(i, j, 3);
      if (d < 1) {
        const cut = depth * (1 - d*d) * (.75 + n*.5);
        g[o] = Math.min(before, Math.max(before-cut, floor-n*1.5, -59));
        requested += cut;
        removed += before-g[o];
      } else {
        const amount = depth * .22 * (1.7-d) * n;
        rim.push(o,amount);
        deposit += amount;
      }
      if (g[o] < before) {
        i0 = Math.min(i, i0); i1 = Math.max(i, i1); j0 = Math.min(j, j0); j1 = Math.max(j, j1);
      }
      g[o + 1] = Math.min(1, g[o + 1] + (1.7 - d) * .55); g[o + 2] = Math.min(1, g[o + 2] + (d > .6 ? .45 : .15) * n);
    });
    // Only a fraction of removed soil falls back onto the lip. Reaching the
    // floor stops the berm growing. A deposit never cuts down a hillside.
    const share = removed && deposit ? Math.min(1, removed/requested, .25*removed/deposit) : 0;
    for (let k = 0; k < rim.length && share; k += 2) {
      const o = rim[k], initial = original[o/4];
      const limit = Math.min(99, Math.max(0,initial)+9);
      g[o] = Math.max(g[o],Math.min(limit,g[o]+rim[k+1]*share));
      this.gmax = Math.max(this.gmax,g[o]);
    }
    if (i1 >= 0) this.undermine(i0, j0, i1, j1);
    if (this.under && depth > 1.2) this.under.dig(x, z, r, depth);
  }
  scorch(x, z, r, a) { const g = this.gd; this.paint(x, z, r, (o, d) => { g[o + 1] = Math.min(1, g[o + 1] + a * (1 - d)); }, false); }
  rubble(x, z, amt) {
    const i = Math.floor((x + HALF) / TEX + rand(-.8, .8)), j = Math.floor((z + HALF) / TEX + rand(-.8, .8)); if (i < 1 || j < 1 || i >= GN - 1 || j >= GN - 1) return;
    const o = (j * GN + i) * 4, g = this.gd; if (g[o] < 11) g[o] += amt * rand(.5, 1.5); g[o + 2] = Math.min(1, g[o + 2] + .3);
    for (const p of [4, -4, GN * 4, -GN * 4]) { g[o + p + 2] = Math.min(1, g[o + p + 2] + .12); if (g[o + p] < g[o] - 2) g[o + p] += amt * .5; } this.soil(i - 1, j - 1, i + 1, j + 1);
  }

  // ---------- structures ----------
  key(i, k) { return i * 4096 + k; }
  add(vols, opts = {}) {
    const b = { vols, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, y0: vols[0].y, top: 0, total: 0, left: 0, dirty: false, check: 0, target: null, down: false, ...opts };
    vols.forEach((v, i) => {
      v.b = b; if (i > 0 && !v.parent && !v.root) { v.parent = vols[i - 1]; } if (v.parent) v.parent.kids.push(v);
      b.x0 = Math.min(b.x0, v.x - v.W / 2); b.x1 = Math.max(b.x1, v.x + v.W / 2); b.z0 = Math.min(b.z0, v.z - v.D / 2); b.z1 = Math.max(b.z1, v.z + v.D / 2);
      b.top = Math.max(b.top, v.y + v.H); b.total += v.alive;
    });
    for (const v of vols) {
      if (v.parent) v.joint0 = this.joint(v);
      else {
        this.capacity(v);
        // Elevated, separately authored pieces (e.g. roof sails) have no terrain footing.
        if (!b.ghost && (v.y <= 0 || v.base || Math.abs(this.height(v.x, v.z) - v.y) < .5)) v.bed = this.footing(v, true);
      }
    }
    b.left = b.total; b.h0 = b.top; if (opts.ghost) this.far.push(b); else { this.total += b.total; this.buildings.push(b); if (b.target) this.targets.push(b); }
    vols.forEach(v => this.rebuild(v)); this.fit(b); {
      const x0 = Math.min(b.x0, b.q[0]), x1 = Math.max(b.x1, b.q[3]), z0 = Math.min(b.z0, b.q[2]), z1 = Math.max(b.z1, b.q[5]);
      for (let i = Math.floor(x0 / 64); i <= Math.floor(x1 / 64); i++) for (let k = Math.floor(z0 / 64); k <= Math.floor(z1 / 64); k++) { const c = this.key(i, k); (this.grid.get(c) || this.grid.set(c, []).get(c)).push(b); }
    }
    this.under?.flow?.structure(b);
    return b;
  }
  release(v) { for (let i = 0; i < v.slots.length; i++) { const s = v.slots[i], p = v.in[i]; p.M.set(ZERO, s * 16); p.touch(s); p.free.push(s); } v.slots.length = v.boxes.length = v.in.length = v.from.length = 0; }
  box(v, x, y, z, sx, sy, sz, style = v.style, rot = null, seed = v.seed, t0 = 0, t1 = 0) {
    // rails, vents and posts go in a pool of their own, dropped sooner: past a couple of hundred metres they are a pixel wide
    const p = this.pool(v)[this.pk && sx * sy * sz / Math.min(sx, sy, sz) < 2.6 ? 2 : this.pk], s = p.slot(); v.slots.push(s); v.in.push(p); v.from.push(this.fc);
    const m = new Float32Array(16);
    if (rot) { _m.compose(_v.set(x, y, z), rot, _s.set(sx, sy, sz)); m.set(_m.elements); } else { m[0] = sx; m[5] = sy; m[10] = sz; m[12] = x; m[13] = y; m[14] = z; m[15] = 1; }
    v.boxes.push(m); const o = s * 4, a = p.aOff.array, c = p.aVol.array;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = seed + (v.base ? 10 : 0) + (v.mark ? 40 : v.sculpt ? 20 : 0); c[o] = v.W; c[o + 1] = v.H; c[o + 2] = v.D; c[o + 3] = style; p.aT.array[s * 2] = t0; p.aT.array[s * 2 + 1] = t1;
    if (s < p.alo) p.alo = s; if (s > p.ahi) p.ahi = s;
  }
  // A sloped or curved piece: any flat four-sided shape, given as a matrix and how much it narrows to the top.
  skin(v, t) {
    const p = this.pool(v)[3], s = p.slot(), o = s * 4, a = p.aOff.array, c = p.aVol.array, m = t.m; v.slots.push(s); v.in.push(p); v.boxes.push(m); v.from.push(this.fc);
    a[o] = t.u ?? m[12]; a[o + 1] = m[13]; a[o + 2] = t.u ?? m[14]; a[o + 3] = (t.seed ?? v.seed) + (v.base ? 10 : 0); c[o] = v.W; c[o + 1] = v.H; c[o + 2] = v.D; c[o + 3] = t.st; p.aT.array[s * 2] = t.t; p.aT.array[s * 2 + 1] = 0; if (s < p.alo) p.alo = s; if (s > p.ahi) p.ahi = s;
  }
  part(v, t) { if (t.gone) return; this.fc = t; if (t.m) this.skin(v, t); else this.box(v, ...t.b, t.st, t.rot || null, t.seed ?? v.seed); this.fc = null; }
  place(v) {
    if (v.body) { _m2.copy(v.body.matrix).multiply(_m.makeTranslation(v.rel.x, v.rel.y, v.rel.z)); for (let i = 0; i < v.slots.length; i++) { _m.fromArray(v.boxes[i]).premultiply(_m2); v.in[i].M.set(_m.elements, v.slots[i] * 16); v.in[i].touch(v.slots[i]); } }
    else for (let i = 0; i < v.slots.length; i++) { const o = v.slots[i] * 16, M = v.in[i].M; M.set(v.boxes[i], o); M[o + 12] += v.x; M[o + 13] += v.y; M[o + 14] += v.z; v.in[i].touch(v.slots[i]); }
  }
  rebuild(v) {
    this.release(v); const { nx, ny, nz, hp, W, D } = v, core = v.core = [], solid = (...a) => { this.pk = 0; this.fc = 0; if (!v.hide) this.box(v, ...a); this.fc = null; this.pk = 1; core.push(a); };
    if (this.phys && !v.body && v.b && !v.b.ghost) this.phys.wall(v);
    if (v.alive <= 0) return;
    if (!v.hurt) { solid(0, v.H / 2, 0, W, v.H, D); for (const t of v.trim) this.part(v, t); }
    else {
      const full = nx * nz; let run = -1, jag = 0; const cnt = new Uint16Array(ny);
      for (let j = 0, o = 0; j < ny; j++) for (let c = 0; c < full; c++, o++) if (hp[o]) cnt[j]++;
      const flush = j => { if (run >= 0) { solid(0, (run + j) / 2 * CY, 0, W, (j - run) * CY, D); for (const t of v.trim) if (t.tall) { const a = Math.max(t.b[1] - t.b[4] / 2, run * CY), b = Math.min(t.b[1] + t.b[4] / 2, j * CY); if (b - a > 1) this.box(v, t.b[0], (a + b) / 2, t.b[2], t.b[3], b - a, t.b[5], t.st, null, t.seed ?? v.seed); } run = -1; } };
      for (let j = 0; j < ny; j++) {
        if (cnt[j] === full && (!j || cnt[j - 1] === full) && (j === ny - 1 || cnt[j + 1] === full)) { if (run < 0) run = j; continue; } flush(j); if (!cnt[j]) continue;
        for (let k = 0; k < nz; k++) {
          let s = -1; for (let i = 0; i <= nx; i++) {
            const a = i < nx && hp[v.idx(i, j, k)] > 0;
            if (a && s < 0) s = i; if (s >= 0 && (!a || i - s === 9)) {
              // which neighbours are gone: those edges get a ragged lip in the shader
              const gone = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < nx && y < ny && z < nz && !hp[v.idx(x, y, z)] && !(v.void && v.void[v.idx(x, y, z)]); let t0 = (gone(s - 1, j, k) ? 262144 : 0) + (gone(i, j, k) ? 524288 : 0); for (let c = s; c < i; c++) t0 += (gone(c, j + 1, k) ? 1 << c - s : 0) + (gone(c, j - 1, k) ? 512 << c - s : 0);
              solid((s + i) / 2 * CX - W / 2, (j + .5) * CY, (k + .5) * CZ - D / 2, (i - s) * CX, CY, CZ, v.style, null, v.seed, t0, (gone(s, j, k - 1) ? 1 : 0) + (gone(s, j, k + 1) ? 2 : 0) + (gone(i - 1, j, k - 1) ? 4 : 0) + (gone(i - 1, j, k + 1) ? 8 : 0)); if (a) { s = i; continue; }
              // jagged slabs and beams stick out of torn edges
              for (const [e, d] of [[s, -1], [i, 1]]) if (e > 0 && e < nx && jag < 160 && !v.hide && gone(d < 0 ? e - 1 : e, j, k)) { const h = hash3(e * 7 + d, j * 13, k * 5 + nx); if (h < .75) { jag++; _q.setFromEuler(_e.set((h - .4) * 1.1, h * 3, (hash3(e, j, k) - .5) * 1.1)); this.box(v, e * CX - W / 2 + d * .3, j * CY + (h < .4 ? .3 : 2), (k + .5) * CZ - D / 2, h < .3 ? 3.5 : 1.3 + h * 2, h < .4 ? .5 : 1.7, 1.5 + h * 3, v.style === STYLE.ALIEN ? STYLE.ALIEN : STYLE.RAW, _q, h); } }
              s = -1;
            }
          }
        }
      }
      flush(ny); // ledges need their whole floor, balconies and awnings just the wall behind them
      for (const t of v.trim) if (!t.tall && (t.cell !== undefined ? hp[t.cell] : cnt[t.j] === full)) this.part(v, t);
    }
    const tl = (ny - 1) * nx * nz;
    for (const d of v.deco) { if (d.gone) continue; const i = clamp(Math.floor((d[0] + W / 2) / CX), 0, nx - 1), k = clamp(Math.floor((d[1] + D / 2) / CZ), 0, nz - 1); if (hp[tl + k * nx + i]) { this.fc = d; this.box(v, d[0], v.H + d[3] / 2 + (d[6] || 0), d[1], d[2], d[3], d[4], d[5], d[8] || null, d[7] ?? .3); this.fc = null; } }
    // a shape made only of panels is gone once its last panel is
    if (v.hide && !v.boxes.length && v.alive > 0 && v.b && !v.body && v.b.q) { for (let o = 0; o < v.n; o++) if (hp[o]) this.kill(v, o); }
    this.place(v);
  }
  // Which solid cell is at this point? Fills this.hit.
  solid(x, y, z, skip) {
    const l = this.grid.get(this.key(Math.floor(x / 64), Math.floor(z / 64))); if (!l) return false;
    for (const b of l) {
      if (b === skip || b.left <= 0 || x < b.x0 || x >= b.x1 || z < b.z0 || z >= b.z1 || y >= b.top || y < b.y0) continue;
      for (const v of b.vols) {
        if (v.alive <= 0) continue; const i = Math.floor((x - v.x + v.W / 2) / CX), j = Math.floor((y - v.y) / CY), k = Math.floor((z - v.z + v.D / 2) / CZ);
        if (i < 0 || j < 0 || k < 0 || i >= v.nx || j >= v.ny || k >= v.nz) continue;
        const id = i + v.nx * (k + v.nz * j); if (v.hp[id]) { this.hit.v = v; this.hit.id = id; this.hit.b = b; return true; }
      }
    } return false;
  }
  hit = { v: null, id: 0, b: null };
  // March a ray until it meets a cell or the ground. Returns distance (max if nothing); this.rayKind tells which.
  ray(o, d, max, step = 2.5, start = 0) {
    this.rayKind = 0;
    for (let t = start; t < max; t += step) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y > 330 && d.y >= 0) return max;
      if (y < this.gmax && y < this.height(x, z)) { this.rayKind = 2; return t; }
      if (this.solid(x, y, z)) { this.rayKind = 1; return t; }
    } return max;
  }
  kill(v, id, push) {
    v.hp[id] = 0; v.alive--; v.hurt = true; const b = v.b;
    if (!v.body && b) this.under?.flow?.structure(b);
    if (!v.body && b) { if (this.phys) this.phys.crack(v); b.left--; b.dirty = true; if (!b.ghost) { this.dead++; this.killedNow++; } }
    if (this.fx && Math.random() < this.chip) {
      v.local(id, _v); if (v.body) _v.add(v.rel).applyMatrix4(v.body.matrix); else _v.add(_v2.set(v.x, v.y, v.z));
      this.shed(_v, v.style, push);
    }
  }
  chip = .5;
  shed(p, style, push, n = 1) {
    const px = push ? push.x : 0, py = push ? push.y : 0, pz = push ? push.z : 0;
    for (let i = 0; i < n; i++) this.chunk(p.x + rand(-2, 2), p.y + rand(-1.5, 1.5), p.z + rand(-2, 2), px * rand(.3, 1) + rand(-7, 7), py * rand(.3, 1) + rand(-2, 9), pz * rand(.3, 1) + rand(-7, 7), rand(.7, 2.6), style);
    if (style === STYLE.GLASS && Math.random() < .5) this.fx.glass(p, push);
  }
  // Damage every cell inside a sphere. Returns how many were destroyed.
  damage(c, r, dmg, push = null, skip = null, touched = null) {
    let n = 0, hs = 1; this.chip = clamp(14 / (r * r * r / 40 + 1), .06, .8);
    const seen = new Set();
    for (let gi = Math.floor((c.x - r) / 64); gi <= Math.floor((c.x + r) / 64); gi++) for (let gk = Math.floor((c.z - r) / 64); gk <= Math.floor((c.z + r) / 64); gk++) {
      const l = this.grid.get(this.key(gi, gk)); if (!l) continue;
      for (const b of l) {
        const Q = b.q; if (b === skip || seen.has(b) || b.left <= 0 || c.x + r < Q[0] || c.x - r > Q[3] || c.z + r < Q[2] || c.z - r > Q[5] || c.y - r > Q[4] || c.y + r < Q[1]) continue; seen.add(b);
        for (const v of b.vols) {
          if (v.alive <= 0) continue; const q = v.q; if (dmg >= 25 && c.x + r > q[0] && c.x - r < q[3] && c.y + r > q[1] && c.y - r < q[4] && c.z + r > q[2] && c.z - r < q[5]) n += this.strip(v, c, r, push); const lx = c.x - v.x + v.W / 2, ly = c.y - v.y, lz = c.z - v.z + v.D / 2;
          const i0 = Math.max(0, Math.floor((lx - r) / CX)), i1 = Math.min(v.nx - 1, Math.floor((lx + r) / CX)), j0 = Math.max(0, Math.floor((ly - r) / CY)), j1 = Math.min(v.ny - 1, Math.floor((ly + r) / CY)), k0 = Math.max(0, Math.floor((lz - r) / CZ)), k1 = Math.min(v.nz - 1, Math.floor((lz + r) / CZ));
          for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
            const id = i + v.nx * (k + v.nz * j); if (!v.hp[id]) continue;
            const dx = Math.max(0, Math.abs((i + .5) * CX - lx) - 1.5), dy = Math.max(0, Math.abs((j + .5) * CY - ly) - 1.2), dz = Math.max(0, Math.abs((k + .5) * CZ - lz) - 1.5), d = Math.sqrt(dx * dx + dy * dy + dz * dz) / r * (.82 + hash3(i, j, k + v.nx) * .4); if (d > 1) continue;
            const h = v.hp[id] - dmg * (1.15 - d * .8); if (h <= 0) { this.kill(v, id, push); hs = v.style; n++; } else { v.hp[id] = Math.max(1, h); }
          }
        }
      }
    }
    // a breach throws whole wall panels and a rolling cloud, not just crumbs
    if (n > 3 && this.fx && r > 5) { const k = Math.min(1, n / 40), P = push ? _v2.copy(push).multiplyScalar(.5) : _v2.set(0, 0, 0), sl = this.phys && this.phys.awake < this.phys.cap * .8 ? 1 + Math.floor(k * 5) : 0; for (let i = 0; i < sl; i++) { const a = rand(6.283); this.slab(c.x + Math.cos(a) * r * .7, c.y + rand(-.4, .5) * r, c.z + Math.sin(a) * r * .7, P.x + Math.cos(a) * rand(5, 18), P.y + rand(4, 18), P.z + Math.sin(a) * rand(5, 18), hs, rand(1, 1.7)); } this.fx.dust(_v.copy(c), r * rand(.6, .9), 1 + Math.floor(k * 4), 9 + k * 14); }
    // Tear cells in each moving section's local frame. They already earned
    // their destruction credit when they detached from the building.
    if (r > 0 && dmg > 0) for (const o of this.bodies) {
      if (!o.n || o === skip || o.b === skip) continue;
      if (o.pos.distanceToSquared(c) > (o.reach + r + 2) ** 2) continue;
      n += this.tear(o, c, r, dmg, push, touched);
    }
    this.hitProps(c, r * 1.15, push, dmg); return n;
  }

  // ---------- structural checks ----------
  // Mark only foundations within the changed height samples and their interpolation border.
  undermine(i0, j0, i1, j1) {
    const x0 = (i0 - .5) * TEX - HALF, x1 = (i1 + 1.5) * TEX - HALF;
    const z0 = (j0 - .5) * TEX - HALF, z1 = (j1 + 1.5) * TEX - HALF;
    for (let i = Math.floor(x0 / 64); i <= Math.floor(x1 / 64); i++) {
      for (let k = Math.floor(z0 / 64); k <= Math.floor(z1 / 64); k++) {
        const list = this.grid.get(this.key(i, k));
        if (!list) continue;
        for (const b of list) {
          if (b.ghost || !b.left || b.x1 < x0 || b.x0 > x1 || b.z1 < z0 || b.z0 > z1) continue;
          for (const v of b.vols) if (v.bed && v.alive && v.x + v.W / 2 >= x0 && v.x - v.W / 2 <= x1 && v.z + v.D / 2 >= z0 && v.z - v.D / 2 <= z1) {
            v.dug = true;
            b.dirty = true;
          }
        }
      }
    }
  }
  // Preserve the original bearing level on authored slopes and buried footings.
  // A half-metre gap allows for quantization and minor surface irregularities.
  footing(v, initial) {
    const mask = initial ? new Float32Array(v.nx * v.nz) : new Uint8Array(v.bed.length);
    let lost = false;
    for (let k = 0, o = 0; k < v.nz; k++) for (let i = 0; i < v.nx; i++, o++) {
      if (!v.hp[o]) continue;
      const ground = this.height(v.x + (i + .5) * CX - v.W / 2, v.z + (k + .5) * CZ - v.D / 2);
      if (initial) mask[o] = Math.min(v.y, ground);
      else if (ground >= v.bed[o] - .5) mask[o] = 1;
      else lost = true;
    }
    return initial || lost ? mask : null;
  }
  // Count the original occupied cells, including all connected upper stories.
  // The design capacity stays fixed while live load changes after each hit.
  capacity(v) {
    const full = v.nx * v.nz;
    let up = 0;
    for (const kid of v.kids) up += this.capacity(kid);
    v.m0 = new Float32Array(v.ny);
    for (let j = v.ny - 1; j >= 0; j--) {
      let count = full;
      if (v.n0 !== v.n) {
        count = 0;
        for (let o = j * full; o < (j + 1) * full; o++) if (v.hp[o]) count++;
      }
      v.m0[j] = up / Math.max(1, count);
      up += count;
    }
    return v.above = up;
  }
  // Joints can rest on a narrow pier or the rim of an authored opening.
  joint(v) {
    const p = v.parent, top = (p.ny - 1) * p.nx * p.nz;
    let n = 0;
    for (let k = 0, o = top; k < p.nz; k++) for (let i = 0; i < p.nx; i++, o++) {
      if (!p.hp[o]) continue;
      const x = p.x + (i + .5) * CX - p.W / 2, z = p.z + (k + .5) * CZ - p.D / 2;
      if (Math.abs(x - v.x) < v.W / 2 + 1 && Math.abs(z - v.z) < v.D / 2 + 1) n++;
    }
    return n;
  }
  // Carry world-space first moments up the tree. Recount after detachment so
  // unsupported islands and children removed this tick cannot load the parent.
  weigh(v) {
    let mass = v.alive, mx = v.x * mass, mz = v.z * mass;
    if (mass && mass < v.n) {
      const full = v.nx * v.nz;
      for (let o = 0; o < v.n; o++) if (v.hp[o]) {
        mx += (o % v.nx + .5) * CX - v.W / 2;
        mz += (Math.floor((o % full) / v.nx) + .5) * CZ - v.D / 2;
      }
    }
    for (const kid of v.kids) if (kid.alive) {
      mass += kid.mass; mx += kid.mx; mz += kid.mz;
    }
    v.mass = mass; v.mx = mx; v.mz = mz;
  }
  inspect(b) {
    // Deal with disconnected joints before passing any weight down through them.
    for (const v of b.vols) if (v.alive && v.parent && (!v.parent.alive || this.joint(v) < v.joint0 * .34)) {
      this.detach(b, [[v, 0]], rand(-.15, .15), rand(-.15, .15));
    }
    // Children are processed first. A story carries only the load still attached to it.
    for (let index = b.vols.length - 1; index >= 0; index--) {
      const v = b.vols[index];
      if (!v.alive) continue;
      const { nx, ny, nz, hp } = v, full = nx * nz;
      const bearing = v.dug ? this.footing(v, false) : null;
      if (!v.hurt && !bearing) { this.weigh(v); continue; }
      const cnt = new Float32Array(ny), sx = new Float32Array(ny), sz = new Float32Array(ny), ext = [];
      for (let j = 0, o = 0; j < ny; j++) { let a = 99, c = -1, d = 99, e = -1; for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++, o++) if (hp[o]) { cnt[j]++; sx[j] += i + .5; sz[j] += k + .5; if (i < a) a = i; if (i > c) c = i; if (k < d) d = k; if (k > e) e = k; } ext.push([a, c + 1, d, e + 1]); }
      let m = 0, mx = 0, mz = 0;
      for (const kid of v.kids) if (kid.alive) {
        m += kid.mass;
        mx += (kid.mx - kid.mass * (v.x - v.W / 2)) / CX;
        mz += (kid.mz - kid.mass * (v.z - v.D / 2)) / CZ;
      }
      if (bearing) {
        // Unsupported bottom cells still weigh something. Only cells on soil resist tipping.
        let n = 0, ax = 0, az = 0;
        let mass = m, wx = mx, wz = mz;
        for (let j = 0; j < ny; j++) { mass += cnt[j]; wx += sx[j]; wz += sz[j]; }
        for (let o = 0; o < full; o++) if (bearing[o]) {
          const i = o % nx, k = Math.floor(o / nx);
          n++; ax += i + .5; az += k + .5;
        }
        const cx = wx / mass, cz = wz / mass;
        if (!n || n < cnt[0] * .34 || !carriesLoad(bearing, nx, cx, cz)) {
          this.detach(b, [[v, 0]], n ? (cx - ax / n) * 2 / nx : 0, n ? (cz - az / n) * 2 / nz : 0);
          continue;
        }
      }
      let fail = -1, tx = 0, tz = 0;
      for (let j = ny - 1; j >= 0; j--) {
        if (m >= 2) {
          const load = cnt[j] ? m / cnt[j] : 1e9, lim = v.m0[j] * 2.4 + 2.5, cx = mx / m, cz = mz / m, e = ext[j];
          const out = cnt[j] < full && cnt[j] > 0 && (cx < e[0] + .12 * (e[1] - e[0]) || cx > e[1] - .12 * (e[1] - e[0]) || cz < e[2] + .12 * (e[3] - e[2]) || cz > e[3] - .12 * (e[3] - e[2]));
          if (load > lim || out) { fail = j; if (cnt[j]) { tx = cx - sx[j] / cnt[j]; tz = cz - sz[j] / cnt[j]; } else { tx = rand(-.3, .3); tz = rand(-.3, .3); } }
        }
        m += cnt[j]; mx += sx[j]; mz += sz[j];
      }
      if (fail < 0 && !v.parent && ny > 1 && v.alive < v.n0 * .5 && v.alive > 10) { fail = 0; tx = rand(-.12, .12); tz = rand(-.12, .12); }
      if (fail >= 0) { this.detach(b, [[v, fail + 1]], tx / nx * 2, tz / nz * 2); if (v.alive <= 0) continue; }
      // loose pieces with no path to the ground
      const seen = new Uint8Array(v.n), st = []; for (let o = 0; o < full; o++) if (hp[o] && (!bearing || bearing[o])) { seen[o] = 1; st.push(o); }
      const flood = list => { while (st.length) { const o = st.pop(); if (list) list.push(o); const j = (o / full) | 0, r = o - j * full, k = (r / nx) | 0, i = r - k * nx; const t = q => { if (hp[q] && !seen[q]) { seen[q] = 1; st.push(q); } }; if (i) t(o - 1); if (i < nx - 1) t(o + 1); if (k) t(o - nx); if (k < nz - 1) t(o + nx); if (j) t(o - full); if (j < ny - 1) t(o + full); } };
      flood(null);
      for (let o = 0; o < v.n; o++) if (hp[o] && !seen[o]) {
        const l = []; seen[o] = 1; st.push(o); flood(l);
        if (this.bodies.length <= 22) this.detach(b, [[v, 0, l]], 0, 0);
        else {
          // Beyond the detailed section budget, preserve a ballistic landing
          // even if all of the visual debris slots are recycled in flight.
          const p = V3(), feet = [];
          this.chip = .7;
          for (const q of l) {
            v.local(q, _v); p.add(_v);
            // Keep each small island's footprint. For larger islands track
            // the lowest occupied cell to bound work at the section limit.
            if (l.length < 5 || !feet.length) feet.push(_v.clone());
            else if (_v.y < feet[0].y) feet[0].copy(_v);
            this.kill(v, q);
          }
          p.divideScalar(l.length);
          for (const foot of feet) foot.sub(p);
          p.add(_v.set(v.x, v.y, v.z));
          this.pendingFalls.push({ p, feet, count: l.length, vy: 0 });
        }
      }
      for (const kid of v.kids) if (kid.alive && (!v.alive || this.joint(kid) < kid.joint0 * .34)) {
        this.detach(b, [[kid, 0]], 0, 0);
      }
      this.weigh(v);
    }
    const was = b.down; if (!was && b.left < b.total * .3) { b.down = true; if (!b.ghost) { this.levelled++; this.onCollapse(b); } }
    if (b.left <= 0) b.vols.forEach(v => this.release(v));
  }
  // Break cells away from a building as one rigid falling piece.
  detach(b, parts, tx, tz) {
    const vols = []; let n = 0; const com = V3();
    const take = (v, from, list) => {
      const nv = new Volume(v.x, v.y, v.z, v.nx, v.ny, v.nz, v.style, v.seed, v.base); nv.hp.fill(0); nv.alive = 0; nv.hurt = true; nv.deco = v.deco; nv.trim = v.trim; nv.void = v.void; nv.sculpt = v.sculpt; nv.hide = v.hide; nv.mark = v.mark; nv.n0 = v.n0; nv.b = null;
      const mv = o => { if (!v.hp[o]) return; nv.hp[o] = v.hp[o]; v.hp[o] = 0; nv.alive++; v.local(o, _v); com.x += _v.x + v.x; com.y += _v.y + v.y; com.z += _v.z + v.z; };
      if (list) list.forEach(mv); else for (let o = from * v.nx * v.nz; o < v.n; o++) mv(o);
      if (nv.alive) { if (this.phys) this.phys.crack(v); if (nv.alive === nv.n) nv.hurt = false; v.alive -= nv.alive; v.hurt = true; b.left -= nv.alive; if (!b.ghost) { this.dead += nv.alive; this.killedNow += nv.alive; } n += nv.alive; vols.push(nv); this.rebuild(v); }
    };
    const all = (v, f, l) => { take(v, f, l); }; for (const [v, f, l] of parts) { all(v, f, l); if (!l) { const rec = k => { take(k, 0); k.kids.forEach(rec); }; if (v !== parts[0][0]) v.kids.forEach(rec); else if (parts.length === 1) v.kids.forEach(rec); } }
    if (!n) return;
    this.under?.flow?.structure(b);
    com.divideScalar(n);
    let lo = 1e9, hi = -1e9; for (const v of vols) { const f = v.nx * v.nz; for (let o = 0; o < v.n; o++) if (v.hp[o]) { const j = (o / f) | 0; lo = Math.min(lo, v.y + j * CY); break; } hi = Math.max(hi, v.y + v.H); }
    const til = Math.hypot(tx, tz), h = hi - lo, w = Math.max(vols[0].W, vols[0].D);
    const body = { vols, n0: n, n, pos: com.clone(), quat: new THREE.Quaternion(), vel: V3(), w: V3(tz, 0, -tx).normalize().multiplyScalar(til > .02 ? .02 + til * .08 : 0), matrix: new THREE.Matrix4(), age: 0, r: Math.max(h, w) / 2, b, hinge: null };
    if (til > .16 && h > w * 1.1) { const dx = tx / til, dz = tz / til; body.hinge = { p: V3(com.x + dx * w * .4, lo, com.z + dz * w * .4), arm: null, axis: V3(dz, 0, -dx), a: .03, wa: .1 + til * .14, h: Math.max(8, com.y - lo) }; body.hinge.arm = com.clone().sub(body.hinge.p); }
    body.reach = 0;
    for (const v of vols) {
      v.rel = V3(v.x - com.x, v.y - com.y, v.z - com.z); v.body = body;
      body.reach = Math.max(body.reach, Math.hypot(Math.abs(v.rel.x) + v.W / 2,
        Math.max(Math.abs(v.rel.y), Math.abs(v.rel.y + v.H)), Math.abs(v.rel.z) + v.D / 2));
    }
    body.matrix.makeTranslation(com);
    body.previous = body.matrix.clone();
    vols.forEach(v => this.rebuild(v));
    // big pieces groan and sag before they go
    if (n > 45) { body.sag = { t: 0, dur: .55 + Math.min(1.25, n / 700), n, lo, w }; this.onGroan(com, n); }
    this.bodies.push(body);
  }
  // The developer probes also step individual sections out of band.
  stepBody(o, dt) {
    this.advanceBody(o, dt);
    return this.finishBody(o);
  }
  advanceBody(o, dt) {
    o.previous.copy(o.matrix);
    if (!o.n) return;
    if (o.sleep) {
      const s = o.sleep;
      if (s.v.hp[s.id] && s.count === o.n && !o.vel.lengthSq() && !o.w.lengthSq()) return;
      wake(o);
    }
    if (o.n < 5 && o.sag) {
      o.sag = null;
      o.pos.setFromMatrixPosition(o.matrix);
      o.quat.setFromRotationMatrix(o.matrix);
    }
    if (o.n < 5 && o.hinge) {
      o.w.copy(o.hinge.axis).multiplyScalar(o.hinge.wa);
      o.vel.crossVectors(o.w, _v.subVectors(o.pos, o.hinge.p));
      o.hinge = null;
    }
    if (o.sag) {
      const s = o.sag; s.t += dt; const k = s.t / s.dur, e = k * k; if (k < 1) {
        const a = o.hinge ? o.hinge.axis : null, sh = Math.sin(s.t * 47) * .004 * k; _q.identity(); if (a) _q.setFromAxisAngle(a, e * .03 + sh); else _q.setFromAxisAngle(_v.set(1, 0, 0), sh * .6); if (a) _v2.copy(o.hinge.arm).applyQuaternion(_q).add(o.hinge.p); else _v2.copy(o.pos); _v2.y -= e * 1.1; o.matrix.makeRotationFromQuaternion(_q).setPosition(_v2);
        if (this.fx && Math.random() < dt * (10 + 40 * k)) { const x = o.pos.x + rand(-.55, .55) * s.w, z = o.pos.z + rand(-.55, .55) * s.w; this.fx.dust(_v.set(x, s.lo + rand(-2, 6), z), rand(6, 12), 2, 9); if (Math.random() < .5) this.chunk(x, s.lo + rand(0, 8), z, rand(-9, 9), rand(-2, 5), rand(-9, 9), rand(.7, 2.4), o.vols[0].style); }
        return true;
      }
      if (o.hinge) { o.hinge.p.y -= 1.1; o.hinge.a = Math.max(o.hinge.a, .03); } else o.pos.y -= 1.1; o.vel.y -= 3; o.sag = null; this.onCollapse(null, o.pos, s.n);
      if (this.fx) for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; this.fx.dust(_v.set(o.pos.x + Math.cos(a) * s.w * .55, s.lo + 2, o.pos.z + Math.sin(a) * s.w * .55), rand(14, 24), 1, 16); }
    }
    o.age += dt;
    if (o.hinge) {
      const h = o.hinge; h.wa += Math.sin(h.a + .05) * GRAV / h.h * 1.35 * dt; h.a += h.wa * dt; o.quat.setFromAxisAngle(h.axis, h.a); o.pos.copy(h.arm).applyQuaternion(o.quat).add(h.p);
      if (h.a > .72 || o.age > 6) { o.vel.copy(h.axis).multiplyScalar(h.wa).cross(_v.copy(o.pos).sub(h.p)); o.w.copy(h.axis).multiplyScalar(h.wa); o.hinge = null; }
      if (this.fx && Math.random() < .5) this.fx.dust(_v.copy(h.p).add(_v2.set(rand(-9, 9), rand(0, 4), rand(-9, 9))), rand(7, 13), 1, 3);
    } else {
      o.vel.y -= GRAV * dt; o.pos.addScaledVector(o.vel, dt); const a = o.w.length(); if (a > 1e-4) o.quat.premultiply(_q.setFromAxisAngle(_v.copy(o.w).divideScalar(a), a * dt));
    }
    o.matrix.makeRotationFromQuaternion(o.quat).setPosition(o.pos);
  }
  finishBody(o) {
    if (o.sleep && o.n) return true;
    if (!o.n || (!o.sag && !contacts(this, o)) || o.pos.y + o.reach < -70 || o.age > 15) {
      // Expiry only frees the draw slots. Only a real landing can change terrain.
      for (const v of o.vols) this.release(v);
      return false;
    }
    for (const v of o.vols) {
      if (v.redo) { v.redo = false; this.rebuild(v); } else this.place(v);
    }
    return true;
  }
  stepFalls(dt) {
    for (let i = this.pendingFalls.length - 1; i >= 0; i--) {
      const f = this.pendingFalls[i], p = f.p;
      f.vy -= GRAV * dt; p.y += f.vy * dt;
      let depth = -Infinity, wet = false;
      for (const foot of f.feet) {
        const x = p.x + foot.x, z = p.z + foot.z, water = this.waterAt(x, z);
        const flooded = !!water && water.d > .4, y = flooded ? water.y : this.height(x, z);
        const d = y - (p.y + foot.y - CY / 2);
        if (d > depth) { depth = d; wet = flooded; _v.set(x, y, z); }
      }
      if (depth < 0) continue;
      land(this, _v, wet, f.count, -f.vy, null);
      this.pendingFalls.splice(i, 1);
    }
  }

  // ---------- loose chunks ----------
  initDebris() {
    const N = this.dn = this.q.debris; const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position; // ragged lump
    for (let i = 0; i < p.count; i++) { _v.fromBufferAttribute(p, i); const h = .55 + .65 * hash3(Math.round(_v.x * 50), Math.round(_v.y * 50), Math.round(_v.z * 50)); p.setXYZ(i, _v.x * h * 1.1, _v.y * h * .7, _v.z * h); }
    g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3));
    this.dm = new THREE.InstancedMesh(g, plainMaterial({ flatShading: true, roughness: .92, surf: 'rubble', scale: .16 }), N); this.dm.castShadow = this.dm.receiveShadow = true; this.dm.frustumCulled = false; this.dm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.dm.setColorAt(0, new THREE.Color(1, 1, 1)); this.dm.instanceMatrix.array.fill(0); this.dm.count = 0; this.group.add(this.dm);
    this.dp = new Float32Array(N * 3); this.dv = new Float32Array(N * 3); this.dr = new Float32Array(N * 6); this.ds = new Float32Array(N); this.da = new Uint8Array(N); this.di = 0; this.dh = new Array(N).fill(null);
    // broken slabs and beams: only there when Jolt can make them land flat and pile up
    const M = this.sn = this.q.slabs || 100, bg = new THREE.BoxGeometry(1, 1, 1, 2, 1, 2), bp = bg.attributes.position; for (let i = 0; i < bp.count; i++) { const a = bp.getX(i), b = bp.getZ(i), e = Math.max(Math.abs(a), Math.abs(b)) > .4 ? hash3(Math.round(a * 4), 3, Math.round(b * 4)) * .13 : 0; bp.setX(i, a * (1 - e)); bp.setZ(i, b * (1 - e)); } bg.computeVertexNormals(); bg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(bp.count * 3).fill(1), 3));
    this.sm = new THREE.InstancedMesh(bg, plainMaterial({ roughness: .92, surf: 'rubble', scale: .16 }), M); this.sm.castShadow = this.sm.receiveShadow = true; this.sm.frustumCulled = false; this.sm.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.sm.setColorAt(0, new THREE.Color(1, 1, 1)); this.sm.instanceMatrix.array.fill(0); this.sm.count = 0; this.group.add(this.sm); this.sh = new Array(M).fill(null); this.si = 0;
  }
  // A broken floor slab or beam, as a Jolt body.
  slab(x, y, z, vx, vy, vz, style, k = 1) {
    const F = this.phys; if (!F) return; const i = this.si; this.si = (i + 1) % this.sn; if (this.sm.count <= i) this.sm.count = i + 1; const d = [[4, .4, 3], [2.6, .4, 2.6], [.5, .5, 4.6], [3.2, .45, 1.6], [.6, 3.4, .6], [1.8, .5, 3.4]][(Math.random() * 6) | 0].map(v => +(v * k).toFixed(1)), s = F.boxShape(d[0] / 2, d[1] / 2, d[2] / 2), m = d[0] * d[1] * d[2] * 2.2;
    _q.setFromEuler(_e.set(rand(6), rand(6), rand(6))); let h = this.sh[i]; if (h) F.reuse(h, s, x, y, z, _q, m); else h = this.sh[i] = F.add(s, x, y, z, _q, { mesh: this.sm, i, mass: m, buoy: .35, half: .4, shape: s, friction: .85, bounce: .08 });
    h.sx = d[0]; h.sy = d[1]; h.sz = d[2]; h.new = true; F.vel(h, vx, vy, vz, 3); this.tint(this.sm.instanceColor.array, i * 3, style); this.scol = true;
  }
  tint(c, o, style) { const t = rand(.65, 1.1), col = [[.33, .33, .33], [.42, .39, .34], [.36, .2, .14], [.33, .34, .34], [.55, .4, .25], [.1, .08, .13], [.35, .34, .32], [.3, .3, .3], [.4, .4, .4], [.42, .4, .36], [.2, .2, .2], [.4, .2, .15], [.3, .28, .25], [.17, .12, .08]][style] || [.35, .34, .32]; for (let k = 0; k < 3; k++) c[o + k] = col[k] * t; }
  chunk(x, y, z, vx, vy, vz, s, style) {
    const F = this.phys; if (F && s > 1.5 && F.awake < F.cap && Math.random() < .4) return this.slab(x, y, z, vx, vy, vz, style, s > 2.6 ? 1.35 : 1);
    const i = this.di; this.di = (i + 1) % this.dn; if (this.dm.count <= i) this.dm.count = i + 1; const o = i * 3; if (this.dh[i] && this.dh[i].on) F.off(this.dh[i]);
    if (F && s > .95 && F.awake < F.cap) { // big enough to matter: a Jolt body with the shape you see
      const S = Math.round(s * 4) / 4, sh = F.hull('lump', this.dm.geometry, S), m = S * S * S * 4; _q.setFromEuler(_e.set(rand(6), rand(6), rand(6))); let h = this.dh[i]; if (h) F.reuse(h, sh, x, y, z, _q, m); else h = this.dh[i] = F.add(sh, x, y, z, _q, { mesh: this.dm, i, mass: m, buoy: .35, shape: sh, half: S * .5, friction: .85, bounce: .1 });
      h.sx = h.sy = h.sz = S; h.half = S * .5; h.new = true; F.vel(h, vx, vy, vz, 5); this.da[i] = 0; this.ds[i] = 0; this.tint(this.dm.instanceColor.array, o, style); this.dcol = true; return;
    } this.dp[o] = x; this.dp[o + 1] = y; this.dp[o + 2] = z; this.dv[o] = vx; this.dv[o + 1] = vy; this.dv[o + 2] = vz;
    for (let k = 0; k < 3; k++) { this.dr[i * 6 + k] = rand(6); this.dr[i * 6 + 3 + k] = rand(-4, 4); } this.ds[i] = s; this.da[i] = 1; this.tint(this.dm.instanceColor.array, o, style); this.dcol = true;
  }
  stepDebris(dt, edits = this.pd) {
    const { dp, dv, dr, ds, da } = this, M = this.dm.instanceMatrix; let any = false;
    // The physics height field tops out at 99 m. Include any higher authored
    // summit and use the same local triangle as the crater collider below it.
    const ceiling = Math.max(100, this.gmax);
    for (let i = 0; i < this.dm.count; i++) {
      if (!da[i] && edits && ds[i] > 0) {
        const at = i * 3, x = dp[at], z = dp[at + 2];
        const u = (x + HALF) / TEX - .5, v = (z + HALF) / TEX - .5;
        if (u < edits[0]-1 || v < edits[1]-1 || u > edits[2]+1 || v > edits[3]+1) continue;
        if (Math.abs(dp[at+1] - this.height(x,z) - ds[i]*.3) > .02) da[i] = 1;
      }
      if (!da[i]) continue; any = true; const o = i * 3, r = i * 6; dv[o + 1] -= GRAV * 1.3 * dt; dp[o] += dv[o] * dt; dp[o + 1] += dv[o + 1] * dt; dp[o + 2] += dv[o + 2] * dt; for (let k = 0; k < 3; k++) dr[r + k] += dr[r + 3 + k] * dt;
      if (dp[o + 1] < ceiling + ds[i]) {
        const x = dp[o], z = dp[o + 2], h = this.height(x,z) + ds[i]*.3;
        const water = this.under?.flow?.wet && this.waterAt(x,z);
        if (water && dp[o+1] < water.y) {
          const drag = Math.min(1,dt*3);
          dv[o] += (water.vx - dv[o])*drag; dv[o+2] += (water.vz - dv[o+2])*drag;
          dv[o+1] *= 1 - drag;
        }
        if (dp[o+1] < h) {
          dp[o+1] = h;
          const im = -dv[o+1];
          if (im > 24 && ds[i] > 1.8 && this.fx && !water && Math.random() < .2) this.fx.dust(_v.set(x,h,z),5,1,2);
          if (im >= 0) dv[o+1] = im > 5 ? im*.28 : 0;
          dv[o] *= .6; dv[o+2] *= .6;
          for (let k = 3; k < 6; k++) dr[r+k] *= .55;
          if (dv[o+1] === 0 && Math.abs(dv[o])+Math.abs(dv[o+2]) < 1) {
            da[i] = 0;
            dv.fill(0,o,o+3); dr.fill(0,r+3,r+6);
          }
          if (this.sea(x)) { da[i] = 0; ds[i] = 0; }
        }
      }
      _m.compose(_v.set(dp[o], dp[o + 1], dp[o + 2]), _q.setFromEuler(_e.set(dr[r], dr[r + 1], dr[r + 2])), _s.setScalar(ds[i])); M.array.set(_m.elements, i * 16);
    }
    if (any) M.needsUpdate = true; if (this.dcol) { this.dm.instanceColor.needsUpdate = true; this.dcol = false; } if (this.scol) { this.sm.instanceColor.needsUpdate = true; this.scol = false; }
  }

  // ---------- cars, trees, lamps ----------
  propSet(name, geo, list, opt = {}) {
    if (!list.length) return;
    if (opt.mat?.leaf) opt.depth = leafDepth();
    const kind = opt.name || name, dentable = !!opt.boom || kind==='lamp' || kind==='signal';
    // The textured kit keeps its unmodified source geometry between worlds.
    const draw = dentable && opt.mat?.map ? geo.clone() : geo;
    const mesh = new Herd(this,name,draw,plainMaterial({...opt.mat,dentable}),list.length,opt);
    this.herds.push(mesh); this.propSets[name]=mesh;
    if (dentable) mesh.enableDents();
    list.forEach((p,i)=>{
      const y=this.height(p.x,p.z), s=p.s||1;
      _m.compose(_v.set(p.x,y,p.z),_q.setFromEuler(_e.set(0,p.r||0,0)),_s.setScalar(s));
      mesh.setMatrixAt(i,_m);
      if (p.c!==undefined) mesh.setColorAt(i,new THREE.Color(p.c));
      this.props.push({mesh,i,x:p.x,y,z:p.z,s,r:[0,p.r||0,0],st:0,boom:!!opt.boom,
        v:null,name:kind,opt,h:null,c:p.c,anchored:fixture(kind),released:false});
    });
  }
  liftCover(p) { liftCover(this,p); }
  hitProps(c, r, push, dmg) {
    if (!(r > 0)) return;
    if (this.phys && r > 6) this.phys.kick(c, r, clamp(dmg * .35, 6, 34), push, true);
    for (const p of this.props) {
      if (p.st === 2) continue;
      const dx = p.x-c.x, dz = p.z-c.z;
      if (dx*dx+dz*dz > (r+p.mesh.rad*p.s)**2) continue;
      if (p.opt.body?.k==='car') {
        if (!blastVehicle(this,p,c,r,push,dmg)) continue;
        if (!p.struck) {
          p.struck = true;
          this.killedProps = (this.killedProps || 0)+1;
          p.opt.onHit?.(p);
        }
        if (p.boom) dent(this,p,c,dmg*clamp(1-Math.hypot(dx,dz)/r));
      } else hitFixture(this,p,c,r,push,dmg);
    }
  }
  stepProps(dt, edits) {
    if (edits) updateBases(this);
    for (const p of this.props) {
      if (p.sway || p.hot>0 || p.scrape>0) stepFixture(this,p,dt);
      if (edits && p.opt.body?.k!=='car' && p.h?.on!==false) {
        const i=(p.x+HALF)/TEX-.5, j=(p.z+HALF)/TEX-.5;
        if (i>=edits[0]-1 && i<=edits[2]+1 && j>=edits[1]-1 && j<=edits[3]+1) support(this,p);
      }
      // The lightweight solver also handles cars over Jolt's body budget.
      // Wake them from their last displayed pose without granting hit credit.
      if (edits && !p.h && p.st === 0 && p.opt.body?.k === 'car') {
        const i = (p.x+HALF)/TEX-.5, j = (p.z+HALF)/TEX-.5;
        const pad = 1 + (p.opt.body.w+p.opt.body.l)*p.s*.5/TEX;
        if (i < edits[0]-pad || i > edits[2]+pad || j < edits[1]-pad || j > edits[3]+pad) continue;
        const y = p.mesh.instanceMatrix.array[16*p.i+13];
        if (!lostSupport(this,p,p.x,y,p.z)) continue;
        p.y = y; p.t = 0; p.v = [0,0,0,0,0,0]; p.st = 1;
      }
      if (p.st !== 1) continue; p.t += dt; p.v[1] -= GRAV * 1.4 * dt; p.x += p.v[0] * dt; p.y += p.v[1] * dt; p.z += p.v[2] * dt;
      rotateVehicle(p,dt);
      // Props can launch from below the half-metre resting offset.
      const ground = this.height(p.x,p.z);
      const h = p.opt.body?.k === 'car' ? axleFloor(this,p,ground,dt) : fixtureFloor(p,ground);
      if (p.v[1] <= 0 && p.y < h) {
        p.y = h;
        if (p.v[1] < -5) p.v[1] *= -.3; else p.v[1] = 0;
        const friction = p.name==='rock' || p.name==='shard' ? Math.exp(-2.2*dt) : .6;
        for (const k of [0,2,3,4,5]) p.v[k] *= friction;
        if (p.t > .4 && Math.abs(p.v[0]) + Math.abs(p.v[2]) < 1 && p.v[1] === 0) p.st = 0;
      }
      else if (p.y < ground) p.y = ground;
      _m.compose(_v.set(p.x, p.y, p.z), _q.setFromEuler(_e.set(...p.r)), _s.setScalar(p.s)); p.mesh.setMatrixAt(p.i, _m); p.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  update(dt) {
    let n = 0; for (const l of [this.buildings, this.far]) for (const b of l) if (b.dirty) { b.check -= dt; if (b.check <= 0 && n < 5) { n++; b.dirty = false; b.check = .1; for (const v of b.vols) if (v.hurt || v.peeled) { v.peeled = false; this.rebuild(v); } this.inspect(b); } }
    for (const o of this.bodies) this.advanceBody(o, dt);
    collideSections(this);
    for (let i = this.bodies.length - 1; i >= 0; i--) if (!this.finishBody(this.bodies[i])) this.bodies.splice(i, 1);
    this.stepFalls(dt);
    if (this.under) this.under.update(dt);
    const edits = this.pd;
    if (this.phys) this.phys.step(dt);
    else this.pd = null;
    this.stepDebris(dt, edits);
    this.stepProps(dt, edits);
    this.flush();
  }
  flush() {
    for (const p of this.pools) p.flush();
    if (this.gdirty) { this.terrain?.flush(); this.gtex.needsUpdate = true; this.gdirty = false; }
  }
  dispose() { this.pendingFalls.length = 0; if (this.phys) { this.phys.dispose(); this.phys = null; } if (this.under) this.under.dispose(); for (const h of this.herds) h.dispose(); if (this.streets) this.streets.dispose(); this.scene.remove(this.group); this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); if (o.dispose) o.dispose(); }); this.gtex.dispose(); this.plan?.dispose(); }
}
Object.assign(World.prototype, Strike);
