// The flood grid shares the terrain's 4 m cells. qx[o] and qz[o] store signed
// volume per second on a single shared face, positive towards +x and +z.
import * as THREE from 'three';
import { U, clamp } from './util.js';
import { GN, HALF } from './materials.js';

const T = HALF * 2 / GN, AREA = T * T, MIN = 2, MAX = GN - 3;
const DIRS = [1,-1,GN,-GN];
const inside = (i,j) => i >= MIN && j >= MIN && i <= MAX && j <= MAX;
const pos = i => (i + .5) * T - HALF;
const index = x => Math.floor((x + HALF) / T);

export class Flow {
  constructor(W) {
    this.W = W;
    const n = GN * GN;
    this.d = new Float64Array(n);
    this.qx = new Float32Array(n);
    this.qz = new Float32Array(n);
    this.k = new Float32Array(n);
    this.bed = new Float32Array(n);
    this.wall = new Uint8Array(n);
    this.edges = new Uint8Array(n); // bits 1 and 2 are the east and south faces
    this.a = this.box = this.dirty = null;
    this.wet = false;
    this.acc = this.tick = this.vol = 0;
    // Cubic metres. Rejections are included in drainage. Displacement is an
    // internal transfer and never counts as fresh supply.
    this.totals = {injected:0, drained:0, evaporated:0, retained:0, rejected:0, displaced:0};
    this.px = new Float32Array(n * 4);
    this.tex = new THREE.DataTexture(this.px, GN, GN, THREE.RGBAFormat, THREE.FloatType);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    this.tex.needsUpdate = true;
    U.tW.value = this.tex;
  }

  cell(x,z) {
    const i = index(x), j = index(z);
    return inside(i,j) ? j * GN + i : -1;
  }

  // Coalesce edits between hydraulic steps. A changed sample also affects
  // shared faces and displacement destinations one cell outside the edit.
  invalidate(i0,j0,i1,j1) {
    const a = this.a;
    if (!a || i0 > a[2]+1 || j0 > a[3]+1 || i1 < a[0]-1 || j1 < a[1]-1) return;
    const r = this.dirty || (this.dirty = [MAX,MAX,MIN,MIN]);
    r[0] = Math.min(r[0],i0-1); r[1] = Math.min(r[1],j0-1);
    r[2] = Math.max(r[2],i1+1); r[3] = Math.max(r[3],j1+1);
  }

  structure(b) {
    this.invalidate(index(b.x0),index(b.z0),index(b.x1),index(b.z1));
  }

  grow(i0,j0,i1,j1) {
    const a = this.a;
    if (a && i0 >= a[0] && j0 >= a[1] && i1 <= a[2] && j1 <= a[3]) return;
    const x0 = Math.max(MIN, Math.min(a ? a[0] : i0, i0));
    const z0 = Math.max(MIN, Math.min(a ? a[1] : j0, j0));
    const x1 = Math.min(MAX, Math.max(a ? a[2] : i1, i1));
    const z1 = Math.min(MAX, Math.max(a ? a[3] : j1, j1));
    if (a && x0===a[0] && z0===a[1] && x1===a[2] && z1===a[3]) return;
    this.a = [x0,z0,x1,z1];
    for (let j=z0; j<=z1; j++) for (let i=x0; i<=x1; i++) {
      if (a && i>=a[0] && i<=a[2] && j>=a[1] && j<=a[3]) continue;
      this.probe(i,j);
    }
  }

  probe(i,j) {
    const o = j*GN+i, W = this.W, g = W.gd, x = pos(i), z = pos(j);
    const h = this.bed[o] = g[4*o];
    // Keep a standing foundation solid even if excavation is below street
    // level. On rubble sample just above the bed, below any floating story.
    const y = Math.max(.1,h+.1);
    this.wall[o] = W.solid(x,y,z) ? 1 : 0;
    this.edges[o] = (W.solid(x+T/2,Math.max(y,g[4*(o+1)]+.1),z) ? 1 : 0)
                  | (W.solid(x,Math.max(y,g[4*(o+GN)]+.1),z+T/2) ? 2 : 0);
    // Negative alpha marks a solid for the fragment shader. Smooth colour
    // interpolation alone can otherwise draw water on the wrong side.
    const p = o*4;
    if (this.wall[o]) {
      this.px[p] = this.px[p+1] = this.px[p+2] = 0;
      this.px[p+3] = -1;
    } else if (this.px[p+3] < 0) this.px[p+3] = 0;
  }

  blocked(o,s) {
    return this.edges[s > 0 ? o : o+s] & (Math.abs(s) === 1 ? 1 : 2);
  }

  refresh() {
    if (!this.dirty) return;
    const a = this.a, r = this.dirty, {d,wall,bed,qx,qz,edges} = this;
    const x0 = Math.max(a[0],r[0]), z0 = Math.max(a[1],r[1]);
    const x1 = Math.min(a[2],r[2]), z1 = Math.min(a[3],r[3]);
    this.dirty = null;
    const moves = [];
    let changed = false, prior;
    for (let j=z0; j<=z1; j++) for (let i=x0; i<=x1; i++) {
      const o = j*GN+i, was = wall[o], faces = edges[o], floor = bed[o];
      this.probe(i,j);
      if (was===wall[o] && faces===edges[o] && floor===bed[o]) continue;
      changed = true;
      if (faces!==edges[o]) (prior ??= new Map()).set(o,faces);
      if (wall[o] || bed[o] > floor) {
        qx[o-1] = qx[o] = qz[o-GN] = qz[o] = 0;
        const depth = wall[o] ? d[o] : Math.min(d[o],bed[o]-floor);
        if (depth > 0) {
          moves.push({o,depth,level:floor+d[o]});
          d[o] -= depth;
        }
      }
      if (edges[o]&1) qx[o] = 0;
      if (edges[o]&2) qz[o] = 0;
    }
    // Resolve simultaneous closures only after the entire footprint is known.
    // Never route through a second solid or search beyond an enclosed pocket.
    for (const {o,depth,level} of moves) {
      let weight = 0;
      const open = [];
      for (const s of DIRS) {
        const p = o+s, i = p%GN, j = Math.floor(p/GN);
        if (i<a[0] || i>a[2] || j<a[1] || j>a[3] || wall[p]) continue;
        // A new plug can cover the face it squeezes water through. A face
        // which was already sealed before this edit stays impassable.
        const edge = s>0 ? o : p;
        if ((prior?.get(edge) ?? edges[edge]) & (Math.abs(s)===1 ? 1 : 2)) continue;
        if (bed[p]>=(wall[o] ? level : bed[o]+d[o]) || (!wall[o] && this.blocked(o,s))) continue;
        const w = Math.max(.01,level-bed[p]-d[p]);
        open.push({p,w});
        weight += w;
      }
      if (weight) {
        for (const {p,w} of open) d[p] += depth*w/weight;
        this.totals.displaced += depth*AREA;
      } else if (wall[o]) {
        this.totals.drained += depth*AREA;
        this.vol = this.totals.retained = Math.max(0,this.vol-depth*AREA);
      } else d[o] += depth; // trapped above a raised bed
    }
    if (changed) this.tex.needsUpdate = true;
  }

  add(x,z,m3,nozzle) {
    if (!(m3>0) || !Number.isFinite(m3)) return;
    const target = this.cell(x,z), t = this.totals;
    let o = nozzle ? this.cell(nozzle.x,nozzle.z) : target;
    t.injected += m3;
    if (o<0 || this.W.sea(nozzle ? nozzle.x : x)) {
      t.drained += m3; t.rejected += m3;
      return;
    }
    const i = o%GN, j = Math.floor(o/GN);
    const reach = target===o ? 0 : 1;
    this.grow(i-2-reach,j-2-reach,i+2+reach,j+2+reach);
    this.invalidate(i-reach,j-reach,i+reach,j+reach);
    this.refresh();
    if (this.wall[o]) {
      t.drained += m3; t.rejected += m3;
      return;
    }
    // A main projects its jet 3 m along one axis, at most one grid face.
    // When that route is closed the discharge pools at the mouth.
    const step = target-o;
    if (target>=0 && DIRS.includes(step) && !this.wall[target] && !this.blocked(o,step)
        && this.bed[target]<=this.bed[o]+this.d[o]) o = target;

    // The old 40:15:15:15:15 kernel becomes 8:3 per accessible neighbour.
    // Leave rising ground to the head-driven flux step. An instantaneous
    // splash onto a dry crest can otherwise start a current back uphill.
    const open = [];
    for (const s of DIRS) {
      const p = o+s;
      if (inside(p%GN,Math.floor(p/GN)) && !this.wall[p] &&
          !this.blocked(o,s) && this.bed[p]<=this.bed[o]) open.push(p);
    }
    const unit = m3 / (AREA*(8+3*open.length));
    this.d[o] += 8*unit;
    for (const p of open) this.d[p] += 3*unit;
    this.wet = true;
    t.retained = this.vol += m3;
  }

  at(x,z,out) {
    if (!this.wet) return null;
    const o = this.cell(x,z);
    if (o<0 || this.wall[o] || this.d[o]<.02) return null;
    const d = out.d = this.d[o], k = 1/(2*T*Math.max(d,.15));
    out.y = this.W.gd[o*4]+d;
    out.vx = clamp((this.qx[o-1]+this.qx[o])*k,-13,13);
    out.vz = clamp((this.qz[o-GN]+this.qz[o])*k,-13,13);
    return out;
  }

  flux(o,p,q,h) {
    const {d,bed,wall} = this;
    if ((!d[o] && !d[p]) || wall[o] || wall[p] || this.blocked(o,p-o)) return 0;
    // Only the column above the higher bed can cross a sill. Cap each
    // direction separately so old momentum cannot climb a newly dry step.
    const step = bed[p]-bed[o];
    const a = Math.max(0,d[o]-Math.max(step,0));
    const b = Math.max(0,d[p]+Math.min(step,0));
    const w = Math.max(a,b);
    if (w < .006) return 0;
    const next = (q+h*15*w*(a-b))/(1+h*.05/(w*w+.02));
    return clamp(next,-b*T*14,a*T*14);
  }

  update(dt) {
    if (!this.wet) return;
    // Standalone obstacle fields lack World edit notifications.
    if (this.W.under?.flow !== this) this.invalidate(...this.a);
    this.refresh();
    this.acc += dt;
    if (this.acc < 1/32) return;
    const h = Math.min(this.acc,.05);
    this.acc = 0;
    this.tick++;
    const [i0,j0,i1,j1] = this.a, {d,qx,qz,k,px,bed,wall,totals} = this;
    // Closed outer faces. Every interior flux is applied once with each sign.
    for (let j=j0; j<=j1; j++) for (let i=i0,o=j*GN+i; i<=i1; i++,o++) {
      qx[o] = i<i1 ? this.flux(o,o+1,qx[o],h) : 0;
      qz[o] = j<j1 ? this.flux(o,o+GN,qz[o],h) : 0;
    }
    for (let j=j0; j<=j1; j++) for (let i=i0,o=j*GN+i; i<=i1; i++,o++) {
      const out = Math.max(0,qx[o])-Math.min(0,qx[o-1])+Math.max(0,qz[o])-Math.min(0,qz[o-GN]);
      k[o] = out>0 ? Math.min(1,d[o]*AREA/(out*h)) : 1;
    }
    for (let j=j0; j<=j1; j++) for (let i=i0,o=j*GN+i; i<=i1; i++,o++) {
      qx[o] *= qx[o]>0 ? k[o] : k[o+1];
      qz[o] *= qz[o]>0 ? k[o] : k[o+GN];
    }
    let vol = 0, X0 = GN, X1 = -1, Z0 = GN, Z1 = -1;
    for (let j=j0; j<=j1; j++) for (let i=i0,o=j*GN+i; i<=i1; i++,o++) {
      if (wall[o]) continue;
      let v = Math.max(0,d[o]+(qx[o-1]-qx[o]+qz[o-GN]-qz[o])*h/AREA);
      if (v>0 && bed[o]>-.6) {
        const loss = Math.min(v,h*.0022);
        v -= loss;
        totals.evaporated += loss*AREA;
      }
      // Let a trickle accumulate at the leading edge. Discarding a new film
      // every tick can erase the whole discharge through a small breach.
      if ((v<.003 && v<=d[o]) || (this.W.coast && i>268)) {
        totals.drained += v*AREA;
        v = 0;
      }
      d[o] = v;
      const p = o*4;
      if (v>0) {
        vol += v;
        X0 = Math.min(X0,i); X1 = Math.max(X1,i);
        Z0 = Math.min(Z0,j); Z1 = Math.max(Z1,j);
        const w = 1/(2*T*Math.max(v,.1));
        px[p] = v;
        px[p+1] = clamp((qx[o-1]+qx[o])*w,-14,14);
        px[p+2] = clamp((qz[o-GN]+qz[o])*w,-14,14);
        px[p+3] = 1;
      } else {
        px[p] = px[p+1] = px[p+2] = 0;
        px[p+3] = Math.max(0,px[p+3]-h*.02);
      }
    }
    this.vol = totals.retained = vol*AREA;
    if (X1>=0) this.grow(X0-2,Z0-2,X1+2,Z1+2);
    this.box = X1>=0 ? [X0,Z0,X1,Z1] : null;
    if (this.tick%2===0) this.tex.needsUpdate = true;
  }

  dispose() { this.tex.dispose(); U.tW.value = U.tDry; }
}
