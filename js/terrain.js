// Jolt stores samples at cell centres, with the diagonal from (i,j) to (i+1,j+1).
// Keep the same vertices across quality levels. Low changes only the index buffer.
import * as THREE from 'three';
import { HALF, GN } from './materials.js';

const STEP = 2 * HALF / GN, TILE = 64, BLOCK = 8, N = GN / BLOCK;
const coord = i => (i + .5) * STEP - HALF;
const sample = i => Math.max(0, Math.min(GN - 1, i));
const dynamic = (array, size) => new THREE.BufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage);

export class Terrain {
  constructor(W, material) {
    this.W = W;
    this.low = W.q.ground < GN;
    this.tiles = [];
    this.base = W.originalGround();
    this.edited = new Set();
    this.active = new Uint8Array(N*N);
    W.terrain = this;
    // Adjacent tiles share their last row. Outside Jolt's +/-638 m extent,
    // the final two metres slope down to the horizon apron.
    for (let z = 0; z < GN; z += TILE) for (let x = 0; x < GN; x += TILE) {
      const x0 = x || -1, z0 = z || -1, x1 = x + TILE, z1 = z + TILE;
      const w = x1-x0+1, h = z1-z0+1, g = new THREE.BufferGeometry();
      g.setAttribute('position', dynamic(new Float32Array(w*h*3), 3));
      g.setAttribute('normal', dynamic(new Float32Array(w*h*3), 3));
      g.setAttribute('cut', dynamic(new Float32Array(w*h), 1));
      g.setIndex(dynamic(new Uint16Array(6*(w-1)*(h-1)), 1));
      g.boundingBox = new THREE.Box3(new THREE.Vector3(coord(x0), -60, coord(z0)), new THREE.Vector3(coord(x1), 100, coord(z1)));
      g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(g, material);
      mesh.receiveShadow = true;
      W.group.add(mesh);
      const t = { mesh, x0, z0, x1, z1, w, dirty: null };
      this.tiles.push(t);
      this.write(t, x0, z0, x1, z1);
      this.index(t);
    }
  }

  mark(i0, j0, i1, j1) {
    // Include the normal stencil on both sides of tile boundaries.
    i0--; j0--; i1++; j1++;
    for (const t of this.tiles) {
      if (i0 > t.x1 || j0 > t.z1 || i1 < t.x0 || j1 < t.z0) continue;
      const d = t.dirty;
      if (!d) t.dirty = [i0, j0, i1, j1];
      else {
        d[0] = Math.min(d[0],i0); d[1] = Math.min(d[1],j0);
        d[2] = Math.max(d[2],i1); d[3] = Math.max(d[3],j1);
      }
    }
    if (!this.low) return;
    for (let z = Math.floor(sample(j0)/BLOCK); z <= Math.floor(sample(j1)/BLOCK); z++)
      for (let x = Math.floor(sample(i0)/BLOCK); x <= Math.floor(sample(i1)/BLOCK); x++)
        this.edited.add(z*N+x);
  }

  flush() {
    for (const t of this.tiles) if (t.dirty) {
      this.write(t, ...t.dirty);
      t.dirty = null;
    }
    if (this.low) this.focus(this.player, this.camera, this.fighters);
  }

  write(t, i0, j0, i1, j1) {
    const { position, normal, cut } = t.mesh.geometry.attributes, gd = this.W.gd;
    const endX = Math.min(i1, t.x1), endZ = Math.min(j1, t.z1);
    for (let j = Math.max(j0,t.z0); j <= endZ; j++) for (let i = Math.max(i0,t.x0); i <= endX; i++) {
      const v = (j-t.z0)*t.w + i-t.x0, n = sample(j)*GN + sample(i);
      const border = i < 0 || i >= GN || j < 0 || j >= GN;
      const y = gd[n*4];
      position.setXYZ(v, THREE.MathUtils.clamp(coord(i),-HALF,HALF), border ? -.25 : y, THREE.MathUtils.clamp(coord(j),-HALF,HALF));
      cut.setX(v, border ? 0 : this.base[n]-y);
      const dx = gd[(sample(j)*GN+sample(i-1))*4] - gd[(sample(j)*GN+sample(i+1))*4];
      const dz = gd[(sample(j-1)*GN+sample(i))*4] - gd[(sample(j+1)*GN+sample(i))*4];
      const s = 1/Math.sqrt(dx*dx + dz*dz + 4*STEP*STEP);
      normal.setXYZ(v, dx*s, 2*STEP*s, dz*s);
    }
    position.needsUpdate = normal.needsUpdate = cut.needsUpdate = true;
  }

  focus(player, camera, fighters) {
    if (!this.low) return;
    this.player = player; this.camera = camera; this.fighters = fighters;
    const near = (p,x,z,r) => p && (x-p.x)**2+(z-p.z)**2 <= r*r;
    for (const n of this.edited) {
      const i = (n%N)*BLOCK, j = Math.floor(n/N)*BLOCK;
      const x = coord(i+BLOCK/2), z = coord(j+BLOCK/2), r = this.active[n] ? 248 : 208;
      const on = near(player,x,z,r) || near(camera,x,z,r) || fighters?.some(f => near(f.pos,x,z,r));
      if (!!on === !!this.active[n]) continue;
      this.active[n] = on ? 1 : 0;
      // The neighbour may need a new edge midpoint even when it stays coarse.
      for (const t of this.tiles) if (i <= t.x1 && j <= t.z1 && i+BLOCK >= t.x0 && j+BLOCK >= t.z0) t.reindex = true;
    }
    for (const t of this.tiles) if (t.reindex) this.index(t);
  }

  index(t) {
    const g = t.mesh.geometry, out = g.index.array, w = t.w;
    let n = 0;
    const tri = (a,b,c) => { out[n++] = a; out[n++] = b; out[n++] = c; };
    const quad = (a,s) => { const d = a+s*(w+1); tri(a,a+s*w,d); tri(a,d,a+s); };
    const fine = (i,j) => !this.low || i < 0 || j < 0 || i >= GN-2 || j >= GN-2 ||
      this.active[Math.floor(j/BLOCK)*N + Math.floor(i/BLOCK)];
    const edge = (o,a,b,split) => {
      if (split) { const m = (a+b)/2; tri(o,a,m); tri(o,m,b); } else tri(o,a,b);
    };
    for (let j = t.z0; j < t.z1; j += j < 0 ? 1 : 2) for (let i = t.x0; i < t.x1; i += i < 0 ? 1 : 2) {
      const a = (j-t.z0)*w+i-t.x0;
      if (fine(i,j)) {
        quad(a,1);
        if (i >= 0) quad(a+1,1);
        if (j >= 0) quad(a+w,1);
        if (i >= 0 && j >= 0) quad(a+1+w,1);
        continue;
      }
      const left = fine(i-2,j), bottom = fine(i,j+2), right = fine(i+2,j), top = fine(i,j-2);
      if (!(left || bottom || right || top)) { quad(a,2); continue; }
      // Fan only transition cells. Both sides of a shared edge use the same vertices.
      const b = a+2, c = a+2*w, d = c+2, o = a+1+w;
      edge(o,a,c,left); edge(o,c,d,bottom); edge(o,d,b,right); edge(o,b,a,top);
    }
    g.setDrawRange(0,n);
    g.index.needsUpdate = true;
    t.reindex = false;
  }
}
