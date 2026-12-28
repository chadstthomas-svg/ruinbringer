// Everything under the streets: water, gas and steam mains, sewers and tunnels. Dig deep enough and they show,
// break and leak. Leaks feed a shallow-water simulation that floods the streets and carries Jolt bodies along.
import * as THREE from 'three';
import { U, clamp, rand, V3 } from './util.js';
import { HALF, GN, PITCH, plainMaterial, floodMaterial } from './materials.js';
import { PipeJets } from './pipejets.js';
import { paintGeo, bx, merge } from './models.js';

const T = HALF * 2 / GN, SL = 8, NS = HALF * 2 / SL, _a = V3(), _b = V3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), Y = V3(0, 1, 0), _s = V3(1, 1, 1);
// Bound the simulation independently of camera and preset. Dry vents never evict
// hydraulic outlets, whose highest previous budget was 14 continuous jet forces.
const SOURCE_LIMIT = 14; // per group (flowing or dry)

// ---------- flood water ----------
// Water depth on the ground grid. Flow runs between neighbouring cells, driven by the height of the surface.
export class Flow {
  constructor(W) {
    this.W = W; const n = GN * GN; this.d = new Float32Array(n); this.qx = new Float32Array(n); this.qz = new Float32Array(n); this.k = new Float32Array(n).fill(1); this.wall = new Uint8Array(n); this.a = null; this.wet = false; this.acc = 0; this.tick = 0;
    this.px = new Float32Array(n * 4); this.tex = new THREE.DataTexture(this.px, GN, GN, THREE.RGBAFormat, THREE.FloatType); this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.needsUpdate = true; U.tW.value = this.tex; this.vol = 0;
  }
  cell(x, z) { const i = Math.floor((x + HALF) / T), j = Math.floor((z + HALF) / T); return i < 2 || j < 2 || i > GN - 3 || j > GN - 3 ? -1 : j * GN + i; }
  add(x, z, m3) { const o = this.cell(x, z); if (o < 0 || this.W.sea(x)) return; const h = m3 / (T * T); this.d[o] += h * .4; for (const q of [1, -1, GN, -GN]) this.d[o + q] += h * .15; const i = o % GN, j = (o / GN) | 0; this.grow(i - 2, j - 2, i + 2, j + 2); this.wet = true; }
  grow(i0, j0, i1, j1) {
    const a = this.a, c = v => clamp(v, 2, GN - 3), n = a ? [Math.min(a[0], c(i0)), Math.min(a[1], c(j0)), Math.max(a[2], c(i1)), Math.max(a[3], c(j1))] : [c(i0), c(j0), c(i1), c(j1)]; if (a && n.every((v, i) => v === a[i])) return;
    for (let j = n[1]; j <= n[3]; j++) for (let i = n[0]; i <= n[2]; i++) if (!a || i < a[0] || i > a[2] || j < a[1] || j > a[3]) this.check(i, j); this.a = n;
  }
  check(i, j) { const x = (i + .5) * T - HALF, z = (j + .5) * T - HALF, o = j * GN + i; this.wall[o] = this.W.solid(x, Math.max(1.5, this.W.gd[o * 4] + 1), z) ? 1 : 0; }
  at(x, z, out) {
    if (!this.wet) return null; const o = this.cell(x, z); if (o < 0) return null; const d = this.d[o]; if (d < .02) return null; out.d = d; out.y = this.W.gd[o * 4] + d; const k = 1 / (2 * T * Math.max(d, .15)); out.vx = clamp((this.qx[o - 1] + this.qx[o]) * k, -13, 13); out.vz = clamp((this.qz[o - GN] + this.qz[o]) * k, -13, 13); return out;
  }
  update(dt) {
    if (!this.wet) return; this.acc += dt; if (this.acc < 1 / 32) return; const h = Math.min(this.acc, .05); this.acc = 0; this.tick++; const [i0, j0, i1, j1] = this.a, { d, qx, qz, k, wall, px } = this, g = this.W.gd, G = 15;
    for (let j = j0 + (this.tick % 24); j <= j1; j += 24) for (let i = i0; i <= i1; i++) if (wall[j * GN + i]) this.check(i, j); // fallen buildings let water through
    const face = (q, o, p) => { if (wall[o] || wall[p]) { q[o] = 0; return; } const dh = g[o * 4] + d[o] - g[p * 4] - d[p], up = q[o] !== 0 ? (q[o] > 0 ? d[o] : d[p]) : dh > 0 ? d[o] : d[p], w = Math.max(up, dh > 0 ? d[o] : d[p]); if (w < .006) { q[o] = 0; return; } q[o] = (q[o] + h * G * w * dh) / (1 + h * .05 / (w * w + .02)); const m = w * T * 14; if (q[o] > m) q[o] = m; else if (q[o] < -m) q[o] = -m; };
    for (let j = j0 - 1; j <= j1; j++) for (let i = i0 - 1, o = j * GN + i; i <= i1; i++, o++) { if (d[o] > 0 || d[o + 1] > 0) face(qx, o, o + 1); else qx[o] = 0; if (d[o] > 0 || d[o + GN] > 0) face(qz, o, o + GN); else qz[o] = 0; }
    const A = T * T; for (let j = j0; j <= j1; j++) for (let i = i0, o = j * GN + i; i <= i1; i++, o++) { const out = Math.max(0, qx[o]) - Math.min(0, qx[o - 1]) + Math.max(0, qz[o]) - Math.min(0, qz[o - GN]); k[o] = out > 0 ? Math.min(1, d[o] * A / (out * h)) : 1; }
    let ei = 0, vol = 0, X0 = 1e9, X1 = -1, Z0 = 1e9, Z1 = -1; for (let j = j0 - 1; j <= j1; j++) for (let i = i0 - 1, o = j * GN + i; i <= i1; i++, o++) { qx[o] *= qx[o] > 0 ? k[o] : k[o + 1]; qz[o] *= qz[o] > 0 ? k[o] : k[o + GN]; }
    const dr = h * .0022; for (let j = j0; j <= j1; j++) for (let i = i0, o = j * GN + i; i <= i1; i++, o++) {
      let v = d[o] + (qx[o - 1] - qx[o] + qz[o - GN] - qz[o]) * h / A; if (g[o * 4] > -.6) v -= dr; if (v < .003) v = 0; if (this.W.coast && i > 268) v = 0; d[o] = v; const p = o * 4;
      if (v > 0) { vol += v; if (i < X0) X0 = i; if (i > X1) X1 = i; if (j < Z0) Z0 = j; if (j > Z1) Z1 = j; const w = 1 / (2 * T * Math.max(v, .1)); px[p] = v; px[p + 1] = clamp((qx[o - 1] + qx[o]) * w, -14, 14); px[p + 2] = clamp((qz[o - GN] + qz[o]) * w, -14, 14); px[p + 3] = 1; } else { px[p] = 0; px[p + 1] = px[p + 2] = 0; px[p + 3] = Math.max(0, px[p + 3] - h * .02); }
    }
    this.vol = vol * A; if (X1 >= 0) this.grow(X0 - 2, Z0 - 2, X1 + 2, Z1 + 2); this.box = X1 >= 0 ? [X0, Z0, X1, Z1] : null; if (this.tick % 2 === 0) this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); U.tW.value = U.tDry; }
}

// ---------- what runs where ----------
// r radius, y depth of the middle, off distance from the road's centre line, at which lines it runs
const NETS = {
  city: [
    { k: 'water', r: .95, y: -4.3, off: 4.6, col: 0x40606e, surf: 'paint', rate: 190 }, { k: 'gas', r: .45, y: -2.9, off: -5, col: 0xd6a51c, surf: 'paint' }, { k: 'steam', r: .42, y: -2.5, off: 7.8, col: 0x9a5a34, surf: 'rust', bank: 3 },
    { k: 'sewer', r: 1.9, y: -8.6, off: 0, col: 0x77726a, surf: 'concrete', mid: true, rate: 60 }, { k: 'tunnel', r: 4.6, y: -18.5, off: 0, col: 0x6d6a66, surf: 'concrete', few: 2 },
  ],
  desert: [{ k: 'water', r: 1.5, y: -5, off: 0, col: 0xb08a5a, surf: 'sandstone', step: 2, rate: 190 }, { k: 'gas', r: .7, y: -2.8, off: 14, col: 0x2a2724, surf: 'rust', step: 2 }, { k: 'tunnel', r: 4.2, y: -15, off: 0, col: 0xa8865c, surf: 'sandstone', few: 3 }],
  alien: [{ k: 'water', r: 1.5, y: -4.4, off: 0, col: 0x1c6a58, surf: 'chitin', glow: .5, rate: 190 }, { k: 'gas', r: .7, y: -3, off: 9, col: 0x5a2a78, surf: 'chitin', glow: .5 }, { k: 'tunnel', r: 3.8, y: -14, off: 0, col: 0x24182c, surf: 'chitin', mid: true }],
};
const tube = (r, len, c, glow, rings = true) => { const l = [paintGeo(new THREE.CylinderGeometry(r, r, len, 18, 1, true).rotateX(Math.PI / 2), c, glow), paintGeo(new THREE.CylinderGeometry(r * .88, r * .88, len, 18, 1, true).rotateX(Math.PI / 2), 0x14110f, 0)]; for (const e of [-1, 1]) { const g = new THREE.RingGeometry(r * .88, r, 18); if (e < 0) g.rotateY(Math.PI); l.push(paintGeo(g.translate(0, 0, e * len / 2), c, 0)); if (rings) l.push(paintGeo(new THREE.CylinderGeometry(r * 1.16, r * 1.16, .3, 18, 1, true).rotateX(Math.PI / 2).translate(0, 0, e * (len / 2 - .3)), c, 0)); } return l; };
function pipeGeo(t, len) {
  const gl = t.glow || 0; if (t.bank) return merge([-1, 0, 1].flatMap(i => tube(t.r, len, [0x9a5a34, 0x24272a, 0x7a3a22][i + 1], 0).map(g => g.translate(i * t.r * 2.3, 0, 0))));
  if (t.k !== 'tunnel') return merge(tube(t.r, len, t.col, gl)); const l = tube(t.r, len, t.col, gl, false); for (let i = 0; i < 2; i++) l.push(paintGeo(new THREE.CylinderGeometry(t.r * 1.05, t.r * 1.05, .7, 18, 1, true).rotateX(Math.PI / 2).translate(0, 0, (i - .5) * len / 2), t.col, 0));
  if (t.col === 0x6d6a66) l.push(bx(t.r * 1.5, .3, len, 0, -t.r * .72, 0, 0x3a3734), bx(.16, .22, len, -.75, -t.r * .72 + .26, 0, 0x8a7a6c), bx(.16, .22, len, .75, -t.r * .72 + .26, 0, 0x8a7a6c), bx(.5, .12, 1.8, 0, t.r * .82, 0, 0xffe2b0, 5)); return merge(l);
}

export class Under {
  constructor(W, sc, r, q) {
    this.W = W; this.flow = new Flow(W); this.group = new THREE.Group(); W.group.add(this.group); this.leaks = []; this.fuse = []; this.stats = { breaks: 0 }; this.boom = null; this.fluid = sc.fluid || (W.kind === 'alien' ? 'ichor' : 'water'); this.queue = []; this.max = q.phys > 200 ? 14 : 9;
    this.emitters = [];
    this.jets = new PipeJets(this.group, this.max);
    this.nets = NETS[W.kind].map((t, network) => {
      const lines = []; for (let i = -7; i <= 6; i++) { const road = i * PITCH + PITCH / 2, l = (t.mid ? i * PITCH : road) + t.off; if (Math.abs(l) < 620 && !(t.step && (i & 1))) lines.push(l); } const pick = a => t.few ? [...a].sort(() => r() - .5).slice(0, t.few) : a;
      const n = { ...t, network, lines: [new Map(), new Map()], ax: [pick(lines), pick(lines)], st: null, vis: new Map(), free: [], n: 0, piece: 0 }; n.st = n.ax.map(a => new Uint8Array(a.length * NS));
      const mat = () => plainMaterial({ glow: true, surf: t.surf, scale: .3, roughness: .7, metalness: t.surf === 'paint' || t.surf === 'rust' ? .35 : 0, side: THREE.DoubleSide }), mk = (g, c) => { const m = new THREE.InstancedMesh(g, mat(), c); m.instanceMatrix.array.fill(0); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.group.add(m); return m; };
      n.cap = 260; n.mesh = mk(pipeGeo(t, SL), n.cap); n.pn = t.k === 'tunnel' ? 0 : 22; if (n.pn) { n.pl = t.bank ? 4.5 : Math.min(5.5, 3 + t.r); n.pm = mk(merge(tube(t.r, n.pl, t.bank ? 0x7a3a22 : t.col, t.glow || 0)), n.pn); n.ph = new Array(n.pn).fill(null); } n.mesh.visible = false; if (n.pm) n.pm.visible = false; return n;
    });
    const P = 128, g = new THREE.PlaneGeometry(P * T, P * T, P, P).rotateX(-Math.PI / 2).translate(P * T / 2, 0, P * T / 2); this.span = P; this.water = new THREE.Mesh(g, floodMaterial(W.gtex, this.fluid)); this.water.frustumCulled = false; this.water.receiveShadow = true; this.water.visible = false; this.water.renderOrder = 2; this.group.add(this.water);
    this.covers = W.props.filter(p => p.name === 'manhole'); for (const p of W.props) if (p.name === 'hydrant') p.opt.onHit = q => this.hydrant(q);
  }
  // Called after any crater is dug: show what is now in the open, break what was hit.
  dig(x, z, r, depth) { this.queue.push([x, z, r, depth, this.calm]); }
  open(x, z, r, depth, calm) {
    this.noFuse = calm; const W = this.W; for (const n of this.nets) {
      if (n.y + n.r < -depth * 1.6 - 3 && W.height(x, z) > n.y + n.r + 1) continue;
      for (let ax = 0; ax < 2; ax++) n.ax[ax].forEach((l, li) => {
        const c = ax ? z : x, u = ax ? x : z; if (Math.abs(c - l) > r * 1.5 + n.r) return; const s0 = Math.max(0, Math.floor((u - r * 1.5 + HALF) / SL)), s1 = Math.min(NS - 1, Math.floor((u + r * 1.5 + HALF) / SL)); let first = -1, last = -1;
        for (let s = s0; s <= s1; s++) {
          const id = li * NS + s; if (n.st[ax][id]) continue; const v = (s + .5) * SL - HALF, X = ax ? v : l, Z = ax ? l : v; if (W.sea(X)) continue; const h = W.height(X, Z), d = Math.hypot(X - x, Z - z); if (h > n.y + n.r + .4) continue;
          if (d < r * .95 && (h < n.y - n.r * .1 || d < r * .45)) { n.st[ax][id] = 1; this.hide(n, ax, id); if (first < 0) first = s; last = s; this.stats.breaks++; this.shatter(n, ax, X, Z, x, z); } else this.show(n, ax, id, X, Z);
        }
        if (first >= 0) this.rupture(n, ax, l, first, last, li);
      });
    }
  }
  show(n, ax, id, X, Z) { const k = ax * 1e6 + id; if (n.vis.has(k)) return; const i = n.free.length ? n.free.pop() : n.n < n.cap ? n.n++ : -1; if (i < 0) return; n.vis.set(k, i); n.mesh.setMatrixAt(i, _m.compose(_a.set(X, n.y, Z), _q.setFromAxisAngle(Y, ax ? Math.PI / 2 : 0), _s.set(1, 1, 1))); n.mesh.instanceMatrix.needsUpdate = true; n.mesh.visible = true; }
  hide(n, ax, id) { const k = ax * 1e6 + id, i = n.vis.get(k); if (i === undefined) return; n.vis.delete(k); n.free.push(i); n.mesh.instanceMatrix.array.fill(0, i * 16, i * 16 + 16); n.mesh.instanceMatrix.needsUpdate = true; }
  // The hit length of pipe flies out as Jolt pieces.
  shatter(n, ax, X, Z, x, z) {
    const W = this.W, F = W.phys, dx = X - x, dz = Z - z, d = Math.hypot(dx, dz) + 1; if (n.k === 'tunnel') { for (let i = 0; i < 4; i++) W.chunk(X + rand(-3, 3), n.y + rand(0, 4), Z + rand(-3, 3), rand(-9, 9), rand(14, 30), rand(-9, 9), rand(1.6, 3), 1); return; }
    if (!F) { for (let i = 0; i < 2; i++) W.chunk(X, n.y + 1, Z, rand(-8, 8), rand(14, 28), rand(-8, 8), rand(.8, 1.4), 7); return; }
    if (F.awake > F.cap * 1.2) return; const i = n.piece; n.piece = (i + 1) % n.pn; _q.setFromAxisAngle(Y, (ax ? Math.PI / 2 : 0) + rand(-.2, .2)); let h = n.ph[i]; const y = Math.max(n.y, W.height(X, Z)) + n.r + .6; n.pm.visible = true;
    const sh = F.tube(+n.r.toFixed(2), +n.pl.toFixed(1), 1); if (h) F.reuse(h, sh, X, y, Z, _q, 1); else h = n.ph[i] = F.add(sh, X, y, Z, _q, { mesh: n.pm, i, mass: 2 + n.r * 4, half: n.r, buoy: .8, shape: sh, friction: .6 }); h.new = true; F.vel(h, dx / d * 10 + rand(-5, 5), rand(13, 27), dz / d * 10 + rand(-5, 5), 3);
  }
  rupture(n, ax, l, first, last, li = n.ax[ax].indexOf(l)) {
    const center = (first + .5)*SL - HALF;
    if (n.k === 'tunnel') {
      this.W.fx?.smoke(_a.set(ax ? center : l, n.y + 4, ax ? l : center), 14, 4, .2, 6);
      return;
    }
    // Ignition travels along the gas main on its own fuse timer.
    if (n.k === 'gas') {
      for (const [s, dir] of [[first, 1], [last + 1, -1]]) {
        const v = s*SL - HALF;
        if (Math.abs(v) > 630) continue;
        const x = ax ? v : l, z = ax ? l : v;
        const near = this.leaks.find(q => q.k === 'gas' && !q.up && Math.hypot(q.x-x,q.z-z) < 13);
        const pose = { x, z, dx: ax ? dir : 0, dz: ax ? 0 : dir };
        if (near) { Object.assign(near, pose); near.t = Math.min(near.t, 3); continue; }
        this.leak({ ...pose, k: n.k, y: n.y, rate: 0, life: 26, r: n.r });
        if (!this.noFuse && this.fuse.length < 12) this.fuse.push({ n, ax, l, s: s-dir*2, dir: -dir, t: rand(.18,.4), left: 7 });
      }
      return;
    }

    // An intact run is fed from its end of the map. Damage only grows, so
    // only the two outer boundaries can still be connected to a supply.
    // Everything between separated cuts is isolated and loses pressure.
    const lines = n.lines[ax], old = lines.get(li);
    const line = old || { lo: first, hi: last+1 };
    line.lo = Math.min(line.lo,first);
    line.hi = Math.max(line.hi,last+1);
    lines.set(li,line);
    const fresh = [];
    for (const dir of [1,-1]) {
      const s = dir > 0 ? line.lo : line.hi, v = s*SL - HALF;
      const x = ax ? v : l, z = ax ? l : v, neighbor = dir > 0 ? s-1 : s;
      const i = this.leaks.findIndex(q => q.line === line && q.dir === dir);
      // No pipe behind this mouth at a map edge or beyond a coastline.
      if (neighbor < 0 || neighbor >= NS || this.W.sea(x - (ax ? dir*SL/2 : 0))) {
        if (i >= 0) this.leaks.splice(i,1);
        continue;
      }
      this.show(n, ax, li*NS+neighbor, x-(ax ? dir*SL/2 : 0), z-(ax ? 0 : dir*SL/2));
      // Keep the pressure clock, pulse phase and particle timing of a moving
      // boundary. Expired and evicted lines cannot be recharged by digging.
      if (old && i < 0) continue;
      const outlet = old ? this.leaks[i] : {
        line, dir, k: n.k, y: n.y, r: n.r, share: .5, rate: (n.rate || 0)*.5,
        life: n.k === 'water' ? 55 : 30, dx: ax ? dir : 0, dz: ax ? 0 : dir
      };
      outlet.key = [n.network, ax, li, s, dir].join('/');
      outlet.x = x; outlet.z = z;
      let span = 0;
      for (let a = dir > 0 ? s : s-1; a >= 0 && a < NS && n.st[ax][li*NS+a]; a += dir) span++;
      outlet.span = span*SL;
      if (!old) fresh.push(outlet);
    }
    if (fresh.length) {
      this.addSources(fresh);
      if (n.k === 'water') this.blowCovers(ax ? center : l, ax ? l : center, 78, 3);
    }
  }
  leak(o) { this.addSources([o]); }
  addSources(batch) {
    // Reserve a pair together. When the limit is reached, retire the oldest
    // line as a unit, even if the newcomer is a single hydrant or manhole.
    const wet = !!batch[0].rate;
    let count = 0;
    for (const q of this.leaks) if (!!q.rate === wet) count++;
    while (count + batch.length > SOURCE_LIMIT) {
      let oldest;
      for (const q of this.leaks) if (!!q.rate === wet && (!oldest || q.t > oldest.t)) oldest = q;
      for (let i = this.leaks.length-1; i >= 0; i--) {
        const q = this.leaks[i];
        if (q === oldest || (oldest.line && q.line === oldest.line)) { this.leaks.splice(i,1); count--; }
      }
    }
    for (const o of batch) { o.t = 0; o.f = 0; o.push = 0; this.leaks.push(o); }
  }
  // Reconsider nearby sprays each frame. The choice affects visuals only.
  selectEmitters(dt) {
    const list = this.emitters, c = this.cam;
    list.length = 0;
    for (const l of this.leaks) {
      l.show = false;
      l.distance = c ? Math.hypot(l.x - c.x, l.z - c.z) : 0;
      if (!this.W.fx || l.distance > 520 || l.t + dt > l.life) continue;
      l.priority = l.distance * (l.rate ? 1 : 2.2) + l.t * 6;
      list.push(l);
    }
    if (list.length > this.max) {
      list.sort((a, b) => a.priority - b.priority);
      list.length = this.max;
    }
    for (const l of list) l.show = true;
  }
  // Pressure blows manhole covers off and the street starts to flood.
  blowCovers(x, z, r, max, kind = 'geyser') {
    const l = this.covers.filter(p => !p.blown && Math.hypot(p.x - x, p.z - z) < r && Math.hypot(p.x - x, p.z - z) > 4).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, max);
    l.forEach((p, i) => { p.blown = true; this.queue.push({ at: .15 + i * .3, p, kind, x: p.x, z: p.z }); });
  }
  popCover(p, kind) {
    const W = this.W, y = W.height(p.x, p.z), x = p.x, z = p.z, F = W.phys; if (F) { const h = p.h || W.body(p, false); if (h && h.on) F.vel(h, rand(-5, 5), rand(24, 38), rand(-5, 5), 7); }
    if (y < -1.5) return; W.fx && W.fx.dust(_a.set(x, y + 1, z), 6, 2, 8); if (kind === 'geyser') this.leak({ k: 'geyser', x, y, z, dx: 0, dz: 0, rate: 75, life: 30, r: .8 }); else if (kind === 'fire') this.leak({ k: 'gas', x, y: y - 1, z, dx: 0, dz: 0, rate: 0, life: 7, r: .8, up: 1 }); else this.leak({ k: 'steam', x, y, z, dx: 0, dz: 0, rate: 0, life: 14, r: .8, up: 1 });
  }
  hydrant(p) { if (p.blown) return; p.blown = true; this.leak({ k: 'hydrant', x: p.x, y: this.W.height(p.x, p.z), z: p.z, dx: 0, dz: 0, rate: 22, life: 45, r: .3 }); }
  update(dt) {
    const W = this.W, fx = W.fx; for (let n = this.queue.length, i = 0; i < n; i++) { const q = this.queue.shift(); if (Array.isArray(q)) this.open(...q); else if ((q.at -= dt) <= 0) this.popCover(q.p, q.kind); else this.queue.push(q); }
    // burning gas runs along the main, blowing the street open as it goes
    for (let i = this.fuse.length - 1; i >= 0; i--) {
      const f = this.fuse[i]; if ((f.t -= dt) > 0) continue; const v = (f.s + .5) * SL - HALF, x = f.ax ? v : f.l, z = f.ax ? f.l : v, id = f.n.ax[f.ax].indexOf(f.l) * NS + f.s; if (f.left <= 0 || f.s < 0 || f.s >= NS || f.n.st[f.ax][id] || W.sea(x) || Math.random() < .08) { this.fuse.splice(i, 1); continue; }
      f.n.st[f.ax][id] = 1; this.hide(f.n, f.ax, id); this.calm = true; W.crater(x, z, 9.5, 5.2); this.calm = false; this.boom && this.boom(_a.set(x, W.height(x, z) + 2.5, z).clone(), rand(12, 17)); this.shatter(f.n, f.ax, x, z, x + rand(-2, 2), z + rand(-2, 2)); for (let j = 0; j < 4; j++) W.slab && W.slab(x + rand(-5, 5), 1.5, z + rand(-5, 5), rand(-11, 11), rand(18, 36), rand(-11, 11), 6, 1.2); if (Math.random() < .5) this.blowCovers(x, z, 34, 1, 'fire');
      f.s += f.dir * 2; f.left--; f.t = rand(.16, .3);
    }
    let loud = 0; const c = this.cam, wc = this.spray || [.6, .66, .7];
    this.selectEmitters(dt);
    for (let i = this.leaks.length - 1; i >= 0; i--) {
      const l = this.leaks[i]; l.t += dt; const p = clamp((l.life - l.t) / 6) * Math.min(1, l.t * 3 + .3), g = W.height(l.x, l.z), y = Math.max(l.y, g + .2); if (l.t > l.life) { this.leaks.splice(i, 1); continue; }
      if (l.line) {
        if (l.rate) {
          // Volume is independent of visibility, frame quality and particle count.
          this.flow.add(l.x + l.dx*3, l.z + l.dz*3, l.rate*p*dt);
          loud = Math.max(loud, p*clamp(1 - l.distance/420));
        }
        if (l.k === 'water' && W.phys && (l.push -= dt) < 0 && p > 0) {
          l.push = Math.max(0,l.push+.12);
          const f = p*l.share;
          W.phys.kick(_a.set(l.x+l.dx*2, y+.6, l.z+l.dz*2), 3.3, 5*f, _b.set(l.dx*26*f,6*f,l.dz*26*f));
        }
        l.pressure = p;
        if (!l.show) l.f = 0;
        continue;
      }
      if (l.rate) { this.flow.add(l.x + l.dx * 3, l.z + l.dz * 3, l.rate * p * dt); loud = Math.max(loud, p * clamp(1 - l.distance / 420)); }
      l.push -= dt; const up = l.k === 'geyser' ? 30 : l.k === 'hydrant' ? 17 : 0; if (l.push < 0 && W.phys && (up || l.k === 'water')) { l.push = .12; W.phys.kick(_a.set(l.x + l.dx * 4, y + 1, l.z + l.dz * 4), up ? 3.4 : 6, up * .5 || 5, up ? null : _b.set(l.dx * 26, 6, l.dz * 26)); }
      // Discard hidden spray time. Returning to a leak must not replay old particles.
      if (!l.show) { l.f = 0; continue; }
      l.f += Math.min(dt, .05) * p;
      const lava = this.fluid === 'lava', gl = this.fluid === 'ichor';
      if (l.rate) { // jets: white streaks and spray, or glowing droplets
        const step = l.k === 'water' ? .035 : .045; while (l.f > step) {
          l.f -= step; const s = l.k === 'hydrant' ? .5 : 1, vx = up ? rand(-3.5, 3.5) * s : l.dx * rand(9, 19) + rand(-2, 2), vy = up ? up * rand(.8, 1.1) : rand(5, 13), vz = up ? rand(-3.5, 3.5) * s : l.dz * rand(9, 19) + rand(-2, 2);
          if (lava) fx.add(l.x, y, l.z, rand(1, 2) * s, vx * .7, vy * .7, vz * .7, .6, 1.5, .1, -22, .2, .1, .05, .95, 1); else if (gl) fx.add(l.x, y, l.z, rand(.5, .9) * s, vx, vy, vz, 0, 1.4, .1, -20, .1, 1.3, .8, .8, 2);
          else { fx.add(l.x + rand(-.6, .6) * s, y, l.z + rand(-.6, .6) * s, rand(1.1, 2.2) * s, vx, vy, vz, 2.4 * s, rand(1, 1.7), .35, -17, wc[0], wc[1], wc[2], .5, 0); if (Math.random() < .5) fx.add(l.x, y, l.z, .3, vx * 1.15, vy * 1.15, vz * 1.15, 0, 1.2, .1, -20, wc[0] * .8, wc[1] * .85, wc[2] * .9, .6, 2); }
        }
      } else if (l.k === 'gas') { while (l.f > .05) { l.f -= .05; fx.add(l.x + rand(-1, 1), y, l.z + rand(-1, 1), rand(1.6, 3.2), l.dx * 6 + rand(-2, 2), l.up ? rand(20, 34) : rand(12, 24), l.dz * 6 + rand(-2, 2), 3.4, rand(.7, 1.3), .5, 6, .1, .09, .08, .85, 1); } if (Math.random() < dt * 2) fx.heat(_a.set(l.x, y, l.z), 5, 1, 1); if (Math.random() < dt * 3) fx.smoke(_a.set(l.x, y + 9, l.z), 6, 1, .06, 4); }
      else { while (l.f > .07) { l.f -= .07; fx.add(l.x + rand(-.5, .5), y, l.z + rand(-.5, .5), rand(1, 2), l.dx * 5 + rand(-1.5, 1.5), rand(9, 19), l.dz * 5 + rand(-1.5, 1.5), 4.5, rand(1.2, 2.2), .9, 3, .75, .75, .76, .34, 0); } if (W.kind === 'city' && Math.random() < dt * 1.6) { fx.sparks(_a.set(l.x, y, l.z), 7, 20, [.6, .8, 1], .4); fx.flash(_a, 0x88bbff, 500, .12); } }
    }
    // cold water on hot rock
    if (fx && this.flow.wet && this.fluid !== 'lava' && Math.random() < dt * 14) { const b = this.flow.box; if (b) { const x = (rand(b[0], b[2] + 1)) * T - HALF, z = (rand(b[1], b[3] + 1)) * T - HALF, o = this.flow.cell(x, z); if (o >= 0 && this.flow.d[o] > .05 && W.gd[o * 4] < U.uDeep.value) fx.smoke(_a.set(x, W.gd[o * 4] + this.flow.d[o], z), 16, 5, .8, 14); } }
    this.loud = loud; this.flow.update(dt); const b = this.flow.box; this.water.visible = !!b;
    // Read the same pool for both ends, after all sources and transport.
    this.jets.begin();
    for (const l of this.emitters) if (l.line && l.pressure > 0) {
      this.jets.emit(W, l, l.pressure, dt, wc, this.fluid);
    }
    this.jets.finish();
    if (b) { const M = this.span, fit = (a0, a1, v) => a1 - a0 < M ? Math.floor((a0 + a1 - M) / 2) : clamp(Math.floor((v + HALF) / T - M / 2), a0, a1 - M), i = fit(b[0], b[2], c ? c.x : 0), j = fit(b[1], b[3], c ? c.z : 0); this.water.position.set((i + .5) * T - HALF, 0, (j + .5) * T - HALF); }
    if (this.fluid === 'lava' && this.flow.wet && Math.random() < dt * 8) { const p = W.props[(Math.random() * W.props.length) | 0]; if (p && p.boom && !p.burnt) { const w = this.flow.at(p.x, p.z, W.wat); if (w && w.d > .1) W.hitProps(_a.set(p.x, w.y, p.z), 3, null, 60); } }
  }
  dispose() { this.flow.dispose(); }
}
