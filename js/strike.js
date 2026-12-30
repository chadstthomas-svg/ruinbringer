// Where beams and bolts land. What you see is what you hit: walls, roofs, tanks, ledges, landmark panels, towers in mid-fall and the far skyline.
import * as THREE from 'three';
import { clamp, rand, V3 } from './util.js';

const _m = new THREE.Matrix4(), _p = V3(), _q = V3(), _o = V3(), _d = V3(), CELL = [5, 4, 5];
let T0 = 0, T1 = 0; // where a ray enters and leaves the last thing it was tested against
// Ray against an upright box given by its corners.
function slab(o, d, x0, y0, z0, x1, y1, z1, from, to) {
  let a, b; T0 = from; T1 = to;
  if (Math.abs(d.x) > 1e-9) { a = (x0 - o.x) / d.x; b = (x1 - o.x) / d.x; if (a > b) { const t = a; a = b; b = t; } if (a > T0) T0 = a; if (b < T1) T1 = b; if (T0 > T1) return false; } else if (o.x < x0 || o.x > x1) return false;
  if (Math.abs(d.y) > 1e-9) { a = (y0 - o.y) / d.y; b = (y1 - o.y) / d.y; if (a > b) { const t = a; a = b; b = t; } if (a > T0) T0 = a; if (b < T1) T1 = b; if (T0 > T1) return false; } else if (o.y < y0 || o.y > y1) return false;
  if (Math.abs(d.z) > 1e-9) { a = (z0 - o.z) / d.z; b = (z1 - o.z) / d.z; if (a > b) { const t = a; a = b; b = t; } if (a > T0) T0 = a; if (b < T1) T1 = b; if (T0 > T1) return false; } else if (o.z < z0 || o.z > z1) return false;
  return true;
}
// Positive taper narrows the roof. Negative taper widens it beyond the base.
function taperAt(v,i) {
  const part=v.in?.[i];
  return part?.kind>2 ? part.aT.array[v.slots[i]*2] : 0;
}
// Clip against a drawn piece in the local frame of the volume.
function piece(o, d, m, taper, from, to) {
  if (!taper && !m[1] && !m[2] && !m[4] && !m[6] && !m[8] && !m[9]) { const x = Math.abs(m[0]) / 2, y = Math.abs(m[5]) / 2, z = Math.abs(m[10]) / 2; return slab(o, d, m[12] - x, m[13] - y, m[14] - z, m[12] + x, m[13] + y, m[14] + z, from, to); }
  // A negative taper flares outward, so the width at the roof can exceed the base.
  const R = (Math.max(1,1-taper)*(Math.abs(m[0]) + Math.abs(m[1]) + Math.abs(m[2])) + Math.abs(m[4]) + Math.abs(m[5]) + Math.abs(m[6]) + Math.abs(m[8]) + Math.abs(m[9]) + Math.abs(m[10])) / 2, cx = o.x - m[12], cy = o.y - m[13], cz = o.z - m[14], along = -(cx * d.x + cy * d.y + cz * d.z); if (along < from - R || along > to + R || cx * cx + cy * cy + cz * cz - along * along > R * R) return false;
  const bx = m[5] * m[10] - m[6] * m[9], by = m[6] * m[8] - m[4] * m[10], bz = m[4] * m[9] - m[5] * m[8], det = m[0] * bx + m[1] * by + m[2] * bz; if (Math.abs(det) < 1e-9) return false;
  T0 = from; T1 = to; let px = 0, vx = 0, py = 0, vy = 0;
  for (let k = 0; k < 3; k++) {
    const x = k === 0 ? bx : k === 1 ? m[9] * m[2] - m[10] * m[1] : m[1] * m[6] - m[2] * m[5], y = k === 0 ? by : k === 1 ? m[10] * m[0] - m[8] * m[2] : m[2] * m[4] - m[0] * m[6], z = k === 0 ? bz : k === 1 ? m[8] * m[1] - m[9] * m[0] : m[0] * m[5] - m[1] * m[4];
    const p = (x * cx + y * cy + z * cz) / det, v = (x * d.x + y * d.y + z * d.z) / det; if (k === 0) { px = p; vx = v; if(taper)continue; } if (k === 1) { py = p; vy = v; }
    if (Math.abs(v) < 1e-9) { if (Math.abs(p) > .5) return false; continue; } let a = (-.5 - p) / v, b = (.5 - p) / v; if (a > b) { const t = a; a = b; b = t; } if (a > T0) T0 = a; if (b < T1) T1 = b; if (T0 > T1) return false;
  }
  // Both sloping faces constrain the interval. A ray outside the
  // gable at box entry can still enter the roof further along the ray.
  if (taper) for (let side=-1;side<=1;side+=2) {
    const distance = .5*(1-taper*(py+.5))-side*px;
    const rate = side*vx+.5*taper*vy;
    if (Math.abs(rate)<1e-9) { if (distance < -1e-7) return false; continue; }
    if (rate>0) T1 = Math.min(T1,distance/rate);
    else T0 = Math.max(T0,distance/rate);
    if (T0>T1+1e-7) return false;
  }
  return true;
}
const len = (m, k) => Math.hypot(m[k], m[k + 1], m[k + 2]);
// Too thin to stop a beam: rails, wires, poles. They burn off as it passes.
const thin = (m,taper) => { const a = len(m, 0)*Math.max(1,1-taper), b = len(m, 4), c = len(m, 8), hi = Math.max(a, b, c), lo = Math.min(a, b, c), mid = a + b + c - hi - lo; return mid < 1.3; };

export const newHit = () => ({ v: null, id: -1, b: null, body: null, piece: null, thin: [] });
// Spliced onto World.prototype by destruct.js (`Object.assign(World.prototype, Strike)`), so
// every method here runs with a World as `this`. Two of what they need are not World's:
// stamp, the ray counter, which trace() creates itself on the first call so World never
// declares it; and wrecks, which is optional, is read behind `if (this.wrecks)`, and is
// injected at runtime by a third file -- wreckage.js sets G.world.wrecks and clears it,
// and army.js keeps its own. The other 13 members are declared by World.
// tests/mixin-contract.mjs holds the list and fails if either side changes without it.
export const Strike = {
  // How far everything drawn of a building reaches.
  fit(b) {
    const Q = b.q = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const v of b.vols) {
      const q = v.q = [v.x - v.W / 2, v.y, v.z - v.D / 2, v.x + v.W / 2, v.y + v.H, v.z + v.D / 2];
      for (let i=0;i<v.boxes.length;i++) {
        const m=v.boxes[i],width=Math.max(1,1-taperAt(v,i));
        const x=(width*Math.abs(m[0])+Math.abs(m[4])+Math.abs(m[8]))/2,
              y=(width*Math.abs(m[1])+Math.abs(m[5])+Math.abs(m[9]))/2,
              z=(width*Math.abs(m[2])+Math.abs(m[6])+Math.abs(m[10]))/2,
              X = v.x + m[12], Y = v.y + m[13], Z = v.z + m[14]; q[0] = Math.min(q[0], X - x); q[1] = Math.min(q[1], Y - y); q[2] = Math.min(q[2], Z - z); q[3] = Math.max(q[3], X + x); q[4] = Math.max(q[4], Y + y); q[5] = Math.max(q[5], Z + z); }
      for (let k = 0; k < 3; k++) { Q[k] = Math.min(Q[k], q[k]); Q[k + 3] = Math.max(Q[k + 3], q[k + 3]); }
    }
  },
  // The first thing a ray meets, exactly. Returns the distance (max if nothing). rayKind: 0 nothing, 1 building, 2 ground, 4 sea, 5 tank wreck. H says what it was.
  trace(o, d, max, start = 0, H = this.hit) {
    this.rayKind = 0; H.wreck = H.v = H.b = H.body = H.piece = null; H.id = -1; if (H.thin) H.thin.length = 0; let best = max;
    // ground, wherever it is high enough to matter
    { let t = start; if (o.y + d.y * t > this.gmax) t = d.y < 0 ? (this.gmax - o.y) / d.y : max; for (let last = t; t < max; last = t, t += t < 450 ? 3 : 8) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y > this.gmax && d.y >= 0) break; const sea = this.sea(x), h = sea ? -2.6 : this.height(x, z); if (y < h) { let a = last, b = t; for (let i = 0; i < 5; i++) { const c = (a + b) / 2, X = o.x + d.x * c; if (o.y + d.y * c < (sea ? -2.6 : this.height(X, o.z + d.z * c))) b = c; else a = c; } best = b; this.rayKind = sea ? 4 : 2; break; } } }
    const test = b => {
      const Q = b.q; if (b.left <= 0 || !Q || !slab(o, d, Q[0], Q[1], Q[2], Q[3], Q[4], Q[5], start, best)) return;
      for (const v of b.vols) { const q = v.q; if (v.alive <= 0 || !slab(o, d, q[0], q[1], q[2], q[3], q[4], q[5], start, best)) continue; if (!v.hide) best = this.cells(v, o, d, start, best, H, b); best = this.pieces(v, _p.set(o.x - v.x, o.y - v.y, o.z - v.z), d, start, best, H, b, null); }
    };
    { // walk the 64 m squares under the ray and stop once nothing nearer is possible
      const n = this.stamp = (this.stamp || 0) + 1, X = o.x + d.x * start, Z = o.z + d.z * start, sx = d.x > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1, ax = Math.abs(d.x) > 1e-6 ? 64 / Math.abs(d.x) : 1e9, az = Math.abs(d.z) > 1e-6 ? 64 / Math.abs(d.z) : 1e9;
      let i = Math.floor(X / 64), k = Math.floor(Z / 64), tx = ax > 1e8 ? 1e9 : start + ((i + (sx > 0 ? 1 : 0)) * 64 - X) / d.x, tz = az > 1e8 ? 1e9 : start + ((k + (sz > 0 ? 1 : 0)) * 64 - Z) / d.z, t = start;
      while (t <= best && t < max) { const l = this.grid.get(this.key(i, k)); if (l) for (const b of l) if (b.seen !== n) { b.seen = n; test(b); } if (tx > 1e8 && tz > 1e8) break; if (tx < tz) { t = tx; tx += ax; i += sx; } else { t = tz; tz += az; k += sz; } }
    }
    for (const B of this.bodies) { // pieces of a tower on the way down
      _q.copy(B.pos).sub(o); const s = _q.dot(d), R = B.reach + 8; if (s < start - R || s > best + R || _q.lengthSq() - s * s > R * R) continue; _m.copy(B.matrix).invert(); _o.copy(o).applyMatrix4(_m); _d.copy(d).transformDirection(_m);
      for (const v of B.vols) if (v.alive > 0) best = this.pieces(v, _p.copy(_o).sub(v.rel), _d, start, best, H, null, B);
    }
    if (H.v) this.rayKind = 1;
    // The hull is cover only while its mesh exists. Use the live pose
    // and matching scale, including the clearance animation.
    if (this.wrecks) for (const f of this.wrecks) {
      _q.subVectors(f.p,o);
      const s = f.scale, along = _q.dot(d);
      if (along < start-6 || along > best+6 || _q.lengthSq()-along*along>36) continue;
      _m.makeRotationFromQuaternion(f.q).transpose();
      _o.subVectors(o,f.p).applyMatrix4(_m); _d.copy(d).transformDirection(_m);
      if (!slab(_o,_d,-2.45*s,.1*s,-3.86*s,2.45*s,1.83*s,3.86*s,start,best) || T0>=best) continue;
      best = T0; H.wreck = f; H.v = H.b = H.body = H.piece = null; H.id = -1;
      this.rayKind = 5;
    }
    // The traversal order within a spatial bucket is arbitrary. Resolve
    // thin trim only after terrain, wrecks and moving sections have clipped it.
    H.limit = best;
    return best;
  },
  // Step from cell to cell through one volume.
  cells(v, o, d, start, best, H, b) {
    const x0 = v.x - v.W / 2, z0 = v.z - v.D / 2; if (!slab(o, d, x0, v.y, z0, x0 + v.W, v.y + v.H, z0 + v.D, start, best)) return best;
    let t = T0; const e = T1, N = [v.nx, v.ny, v.nz], p = [o.x - x0, o.y - v.y, o.z - z0], D = [d.x, d.y, d.z], c = [0, 0, 0], st = [0, 0, 0], nx = [1e9, 1e9, 1e9], dt = [1e9, 1e9, 1e9];
    for (let k = 0; k < 3; k++) { c[k] = clamp(Math.floor((p[k] + D[k] * (t + 1e-4)) / CELL[k]), 0, N[k] - 1); st[k] = D[k] > 0 ? 1 : -1; if (Math.abs(D[k]) > 1e-9) { dt[k] = CELL[k] / Math.abs(D[k]); nx[k] = ((c[k] + (D[k] > 0 ? 1 : 0)) * CELL[k] - p[k]) / D[k]; } }
    while (t <= e) {
      const id = c[0] + v.nx * (c[2] + v.nz * c[1]); if (v.hp[id]) { H.v = v; H.id = id; H.b = b; H.body = H.piece = null; return t; }
      const k = nx[0] < nx[1] ? nx[0] < nx[2] ? 0 : 2 : nx[1] < nx[2] ? 1 : 2; t = nx[k]; nx[k] += dt[k]; c[k] += st[k]; if (c[k] < 0 || c[k] >= N[k]) return best;
    } return best;
  },
  pieces(v, o, d, start, best, H, b, body) {
    const B = v.boxes, F = v.from; for (let i = 0; i < B.length; i++) {
      if (F[i] === 0 && !body) continue; const m = B[i], taper = taperAt(v,i); if (!piece(o, d, m, taper, start, best)) continue;
      if (thin(m,taper)) { if (F[i] && H.thin) H.thin.push(v,F[i],T0); continue; }
      best = T0; H.v = v; H.id = -1; H.b = b; H.body = body; H.piece = F[i] || null;
    }
    H.limit = best;
    return best;
  },
  // Which living cell of a volume is closest to a point in the world?
  closest(v, p) { let best = -1, D = 1e9; const X = p.x - v.x + v.W / 2, Y = p.y - v.y, Z = p.z - v.z + v.D / 2; for (let j = 0, o = 0; j < v.ny; j++) { const dy = (j + .5) * 4 - Y; if (dy * dy > D) { o += v.nx * v.nz; continue; } for (let k = 0; k < v.nz; k++) for (let i = 0; i < v.nx; i++, o++) { if (!v.hp[o]) continue; const e = ((i + .5) * 5 - X) ** 2 + dy * dy + ((k + .5) * 5 - Z) ** 2; if (e < D) { D = e; best = o; } } } return best; },
  // Knock one drawn piece off. A panel that is all there is to see of a cell takes the cell with it.
  peel(v, t, c, push) {
    if (t.gone || t.tall) return 0; t.gone = true; v.peeled = true; const b = v.b; if (b) b.dirty = true; else v.redo = true;
    if (this.fx) { const st = t.st ?? t[5], n = Math.random() < this.chip * 1.5 ? 2 : 1; for (let i = 0; i < n; i++) this.chunk(c.x + rand(-2, 2), c.y + rand(-1, 2), c.z + rand(-2, 2), (push ? push.x * .4 : 0) + rand(-9, 9), (push ? push.y * .4 : 0) + rand(0, 12), (push ? push.z * .4 : 0) + rand(-9, 9), rand(.7, 2.2), st > 2.5 && st < 40 ? v.style : st); }
    if (v.hide && t.cell !== undefined && v.hp[t.cell] && b) { this.kill(v, t.cell, push); return 1; } return 0;
  },
  // Everything small enough within r of a point comes loose.
  strip(v, c, r, push) {
    let n = 0; const B = v.boxes, F = v.from, x = c.x - v.x, y = c.y - v.y, z = c.z - v.z; for (let i = 0; i < B.length; i++) { const t = F[i]; if (!t || t.gone || t.tall) continue; const m = B[i], a = x - m[12], e = y - m[13], g = z - m[14], q = Math.abs(m[0]) + Math.abs(m[5]) + Math.abs(m[10]); if (a * a + e * e + g * g > (r + Math.min(2.5, q * .15)) ** 2 || Math.max(len(m, 0), len(m, 4), len(m, 8)) > 13) continue; n += this.peel(v, t, _p.set(m[12] + v.x, m[13] + v.y, m[14] + v.z), push); } return n;
  },
  // Burn away part of something that is already falling.
  tear(B, c, r, dmg, push, touched = null) {
    let n = 0;
    _m.copy(B.matrix).invert(); _o.copy(c).applyMatrix4(_m);
    for (const v of B.vols) {
      if (v.alive <= 0) continue;
      const x = _o.x - v.rel.x + v.W / 2, y = _o.y - v.rel.y, z = _o.z - v.rel.z + v.D / 2;
      // Share the visited cells across the direct hit and its blast or wave.
      // Wider radii may still reach fresh cells in the same section.
      let seen = touched?.get(v);
      for (let j = Math.max(0, Math.floor((y - r) / 4)); j <= Math.min(v.ny - 1, Math.floor((y + r) / 4)); j++)
        for (let k = Math.max(0, Math.floor((z - r) / 5)); k <= Math.min(v.nz - 1, Math.floor((z + r) / 5)); k++)
          for (let i = Math.max(0, Math.floor((x - r) / 5)); i <= Math.min(v.nx - 1, Math.floor((x + r) / 5)); i++) {
            const id = v.idx(i, j, k);
            if (!v.hp[id] || seen?.has(id) || Math.hypot((i + .5) * 5 - x, (j + .5) * 4 - y, (k + .5) * 5 - z) > r + 1.5) continue;
            if (touched) {
              if (!seen) touched.set(v, seen = new Set());
              seen.add(id);
            }
            const h = v.hp[id] - dmg;
            if (h > 0) { v.hp[id] = Math.max(1, h); continue; }
            this.kill(v, id, push); B.n--; v.redo = true; n++;
          }
    }
    if (n && push && !B.hinge && !B.sag) B.vel.addScaledVector(push, Math.min(.3, n / Math.max(B.n, 8)));
    return n;
  },
  // A blow landing exactly where a trace ended, whatever is there.
  strike(H, c, r, dmg, push, touched = null) {
    let n = 0;
    for (let i=0; i<H.thin.length; i+=3) {
      if (H.thin[i+2]<=H.limit) this.peel(H.thin[i],H.thin[i+1],c,push);
    }
    this.chip = .5; if (H.body) return this.tear(H.body, c, r, dmg, push, touched);
    if (H.v && H.id < 0) { const id = H.v.alive > 0 ? this.closest(H.v, c) : -1; if (H.piece) n += this.peel(H.v, H.piece, c, push); if (id >= 0 && H.v.hp[id]) { const h = H.v.hp[id] - dmg; if (h <= 0) { this.kill(H.v, id, push); n++; } else H.v.hp[id] = Math.max(1, h); } }
    return n + this.damage(c, r, dmg, push, null, touched);
  },
};
