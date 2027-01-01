// Drawing less: detail levels, tree billboards, and leaving out whatever the camera cannot see.
import * as THREE from 'three';
import { U } from './util.js';

const V = new THREE.Vector3(), _m = new THREE.Matrix4();

// ---------- detail levels ----------
// A lighter copy of a mesh: corners that share a grid cell and face the same way become one. Skinned meshes keep each limb apart.
export function simplify(g, cell) {
  const P = g.attributes.position, N = g.attributes.normal, K = g.attributes.aGlow, UV = g.attributes.uv, B = g.attributes.skinIndex, C = g.attributes.color, n = P.count, ids = new Map(), to = new Uint32Array(n), first = [], cnt = [], at = [], sum = [], nor = [];
  const bake = g.attributes.aBake;
  for (let i = 0; i < n; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = N.getX(i), b = N.getY(i), c = N.getZ(i), A = Math.abs(a), D = Math.abs(b), E = Math.abs(c), f = A > D && A > E ? (a > 0 ? 0 : 1) : D > E ? (b > 0 ? 2 : 3) : c > 0 ? 4 : 5;
    const p = Math.round(x / cell) + 512 + 1024 * (Math.round(y / cell) + 512 + 1024 * (Math.round(z / cell) + 512));
    const t = f + 6 * ((K ? Math.round(K.getX(i) * 2) + 8 : 0) + 32 * ((B ? B.getX(i) : 0) + 32 * ((bake ? Math.round(bake.getW(i)) + 1 : 0) + 8 * (UV ? Math.floor(UV.getX(i) * 12) + 16 * Math.floor(UV.getY(i) * 12) : C ? Math.round(Math.sqrt(C.getX(i)) * 3) + 4 * Math.round(Math.sqrt(C.getZ(i)) * 3) : 0))));
    let m = ids.get(p); if (!m) ids.set(p, m = new Map()); let k = m.get(t); if (k === undefined) { k = first.length; m.set(t, k); first.push(i); cnt.push(0); at.push(p); sum.push(0, 0, 0); nor.push(0, 0, 0); }
    to[i] = k; cnt[k]++; sum[k * 3] += x; sum[k * 3 + 1] += y; sum[k * 3 + 2] += z; nor[k * 3] += a; nor[k * 3 + 1] += b; nor[k * 3 + 2] += c;
  }
  const M = first.length, I = [], seen = new Set(), ix = g.index, T = ix ? ix.count : n; for (let i = 0; i < T; i += 3) { const a = to[ix ? ix.getX(i) : i], b = to[ix ? ix.getX(i + 1) : i + 1], c = to[ix ? ix.getX(i + 2) : i + 2]; if (at[a] === at[b] || at[b] === at[c] || at[a] === at[c]) continue; const lo = Math.min(a, b, c), hi = Math.max(a, b, c), key = (lo + M * (a + b + c - lo - hi + M * hi)) * ((a < b) === (b < c) === (a < c) ? 1 : -1) /* two sides of a folded sliver both stay */; if (seen.has(key)) continue; seen.add(key); I.push(a, b, c); }
  const o = new THREE.BufferGeometry(); for (const [k, s] of Object.entries(g.attributes)) { const w = s.itemSize, arr = new s.array.constructor(M * w); for (let i = 0; i < M; i++) for (let j = 0; j < w; j++) arr[i * w + j] = s.array[first[i] * w + j]; o.setAttribute(k, new s.constructor(arr, w, s.normalized)); }
  // A cell can hold several corners, split by facing, bone or colour. Triangles that shrink inside one
  // cell are dropped above, so the corners they joined have to end up in the same place, moved by the
  // same bones, or the surface is left with pinholes along horns, spikes and seams.
  const up = Uint32Array.from({ length: M }, (_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, join = (a, b) => { if (at[a] !== at[b]) return; a = root(a); b = root(b); if (a !== b) up[Math.max(a, b)] = Math.min(a, b); };
  for (let i = 0; i < T; i += 3) { const a = to[ix ? ix.getX(i) : i], b = to[ix ? ix.getX(i + 1) : i + 1], c = to[ix ? ix.getX(i + 2) : i + 2]; join(a, b); join(b, c); join(a, c); }
  let size = 1; while (size < n * 2) size *= 2; const spots = new Int32Array(size).fill(-1), bits = new DataView(new ArrayBuffer(12)); // corners that started in exactly the same place
  for (let i = 0; i < n; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i); bits.setFloat32(0, x); bits.setFloat32(4, y); bits.setFloat32(8, z); let h = Math.imul(bits.getInt32(0), 73856093) ^ Math.imul(bits.getInt32(4), 19349663) ^ Math.imul(bits.getInt32(8), 83492791); h = (h ^ h >>> 15) & size - 1;
    for (let j; (j = spots[h]) >= 0; h = h + 1 & size - 1) if (P.getX(j) === x && P.getY(j) === y && P.getZ(j) === z) break; if (spots[h] < 0) spots[h] = i; else if (to[spots[h]] !== to[i]) join(to[spots[h]], to[i]);
  }
  const lead = Uint32Array.from({ length: M }, (_, i) => root(i)); // the busiest corner of each joined set lends its bones
  for (let i = 0; i < M; i++) { const r = root(i); if (r !== i) { for (let j = 0; j < 3; j++) sum[r * 3 + j] += sum[i * 3 + j]; } if (cnt[i] > cnt[lead[r]]) lead[r] = i; }
  const all = new Float64Array(M); for (let i = 0; i < M; i++) all[root(i)] += cnt[i];
  for (const k of ['skinIndex', 'skinWeight', 'aRoot']) { const e = o.attributes[k]; if (!e) continue; const w = e.itemSize, src = e.array.slice(); for (let i = 0; i < M; i++) { const l = lead[root(i)]; for (let j = 0; j < w; j++) e.array[i * w + j] = src[l * w + j]; } }
  const op = o.attributes.position, on = o.attributes.normal; for (let i = 0; i < M; i++) { const r = root(i); op.setXYZ(i, sum[r * 3] / all[r], sum[r * 3 + 1] / all[r], sum[r * 3 + 2] / all[r]); V.set(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]).normalize(); on.setXYZ(i, V.x, V.y, V.z); }
  o.setIndex(new THREE.BufferAttribute(M > 65535 ? new Uint32Array(I) : new Uint16Array(I), 1)); return o;
}
// Numbers stored in as few bytes as they need. Weights still add up to exactly one, so nothing shifts.
export function pack(g) {
  const swap = (k, arr, w, norm) => g.setAttribute(k, new THREE.BufferAttribute(arr, w, norm)), a = g.attributes, n = a.position.count;
  if (a.normal && a.normal.array instanceof Float32Array) { const s = a.normal.array, d = new Int16Array(n * 4); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) d[i * 4 + j] = Math.round(s[i * 3 + j] * 32767); swap('normal', d, 4, true); }
  if (a.color && a.color.itemSize === 3 && a.color.array instanceof Float32Array) { const s = a.color.array; let top = 0; for (const v of s) top = Math.max(top, v); if (top <= 1) { const d = new Uint16Array(n * 4).fill(65535); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) d[i * 4 + j] = Math.round(s[i * 3 + j] * 65535); swap('color', d, 4, true); } }
  if (a.skinWeight && a.skinWeight.array instanceof Float32Array) { const s = a.skinWeight.array, d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { let t = 0, b = 0; for (let j = 0; j < 4; j++) { t += d[i * 4 + j] = Math.round(s[i * 4 + j] * 255); if (s[i * 4 + j] > s[i * 4 + b]) b = j; } d[i * 4 + b] += 255 - t; } swap('skinWeight', d, 4, true); }
  if (a.skinIndex && !(a.skinIndex.array instanceof Uint8Array)) swap('skinIndex', Uint8Array.from(a.skinIndex.array), 4, false);
  if (a.aBake && a.aBake.array instanceof Float32Array) { const s = a.aBake.array, d = new Uint16Array(n * 4); for (let i = 0; i < s.length; i++) d[i] = THREE.DataUtils.toHalfFloat(s[i]); g.setAttribute('aBake', new THREE.Float16BufferAttribute(d, 4)); }
  return g;
}

// ---------- tree billboards ----------
const VIEWS = 8, TW = 128, TH = 160, TILT = .16;
// Photograph a tree from eight sides, once for colour and once for which way each leaf faces, so far trees are lit like near ones.
function photograph(r, geo) {
  geo.computeBoundingBox(); const b = geo.boundingBox, P = geo.attributes.position; let R = 0; for (let i = 0; i < P.count; i++) R = Math.max(R, Math.hypot(P.getX(i), P.getZ(i))); const cy = (b.max.y + b.min.y) / 2, hh = (b.max.y - b.min.y) / 2 * Math.cos(TILT) + R * Math.sin(TILT);
  const mk = n => new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, uniforms: { tLeaf: U.tLeaf, tNoise: U.tNoise, uCov: U.uCov, uAV: U.uAV },
    vertexShader: 'attribute vec2 aCard;attribute vec3 color;varying vec2 vC;varying vec3 vK,vN,vL;void main(){vC=aCard;vK=color;vN=normal;vL=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D tLeaf,tNoise;uniform vec4 uCov;uniform vec3 uAV[${U.uAV.value.length}];varying vec2 vC;varying vec3 vK,vN,vL;void main(){vec3 c=vK;if(vC.x>=0.){vec4 l=texture2D(tLeaf,vC);if(l.a<.42)discard;c*=l.rgb*7.;}
      ${n ? 'gl_FragColor=vec4(normalize(vN)*.5+.5,1.);' : `c*=.65+.7*texture2D(tNoise,vL.xz*.11+vL.y*.17).r;if(uCov.w>0.){vec3 g=normalize(cross(dFdx(vL),dFdy(vL)));c=mix(c,uCov.rgb*uAV[0],smoothstep(.35,.75,abs(g.y)*.5+.45)*smoothstep(.25,.6,uCov.w)*.95);}gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),1.);`}}` });
  const cam = new THREE.OrthographicCamera(-R, R, hh, -hh, .1, 200), sc = new THREE.Scene(), me = new THREE.Mesh(geo); me.frustumCulled = false; sc.add(me); const old = r.getRenderTarget(), ac = r.autoClear, cc = r.getClearColor(new THREE.Color()).clone(), ca = r.getClearAlpha(), out = [];
  const su = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false; r.autoClear = false; r.setClearColor(0, 0);
  for (const n of [0, 1]) { const t = new THREE.WebGLRenderTarget(TW * VIEWS, TH, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 2 }), m = me.material = mk(n); r.setRenderTarget(t); r.clear(); for (let i = 0; i < VIEWS; i++) { const a = i / VIEWS * Math.PI * 2; cam.position.set(Math.sin(a) * Math.cos(TILT) * 80, cy + Math.sin(TILT) * 80, Math.cos(a) * Math.cos(TILT) * 80); cam.lookAt(0, cy, 0); cam.updateMatrixWorld(); t.viewport.set(i * TW, 0, TW, TH); r.setRenderTarget(t); r.render(sc, cam); } t.viewport.set(0, 0, TW * VIEWS, TH); m.dispose(); out.push(t); }
  r.setRenderTarget(old); r.autoClear = ac; r.setClearColor(cc, ca); r.shadowMap.needsUpdate = su; return { a: out[0], n: out[1], R, cy, hh };
}
function billboard(ph) {
  const m = new THREE.MeshStandardMaterial({ roughness: .62, metalness: 0 }); m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tIA: { value: ph.a.texture }, tIN: { value: ph.n.texture }, uSz: { value: new THREE.Vector3(ph.R, ph.hh, ph.cy) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform vec3 uSz;varying vec2 vIU;varying vec2 vYw;`)
      .replace('#include <beginnormal_vertex>', `mat3 bM=mat3(instanceMatrix);float bS=length(bM[0]);vec3 bC=(instanceMatrix*vec4(0.,uSz.z,0.,1.)).xyz,bD=normalize(cameraPosition-bC);vec3 bR=normalize(vec3(bD.z,0.,-bD.x)),bU=normalize(cross(bD,bR));
        float bY=atan(bM[2].x,bM[2].z),bV=mod(floor((atan(bD.x,bD.z)-bY)/6.28318*${VIEWS}.+.5),${VIEWS}.);vYw=vec2(sin(bY),cos(bY));vIU=vec2((bV+uv.x)/${VIEWS}.,uv.y);vec3 objectNormal=transpose(bM)*bD/bS;`)
      .replace('#include <begin_vertex>', 'vec3 transformed=vec3(0.,uSz.z,0.)+transpose(bM)*(bR*position.x*uSz.x+bU*position.y*uSz.y)/bS;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tIA,tIN;varying vec2 vIU;varying vec2 vYw;')
      .replace('#include <color_fragment>', 'vec4 iA=texture2D(tIA,vIU);if(iA.a<.36)discard;iA.rgb/=iA.a;diffuseColor.rgb=iA.rgb*iA.rgb;')
      .replace('#include <normal_fragment_maps>', 'vec4 iN=texture2D(tIN,vIU);vec3 oN=iN.xyz/max(iN.a,.01)*2.-1.;normal=normalize((viewMatrix*vec4(oN.x*vYw.y+oN.z*vYw.x,oN.y,oN.z*vYw.y-oN.x*vYw.x,0.)).xyz);');
  }; m.customProgramCacheKey = () => 'billboard'; return m;
}

// ---------- one batch per kind of thing ----------
// Holds every car, lamp or tree of one kind. Each frame only those the camera can see are handed over, sorted into detail levels.
export class Herd {
  constructor(W, name, geo, mat, list, opt) {
    const n = Math.max(1, list); this.W = W; this.name = name; this.geo = geo; this.n = list; this.isHerd = true; this.dirty = true; this.M = new Float32Array(n * 16); this.C = null; this.opt = opt; geo.computeBoundingSphere(); this.rad = geo.boundingSphere.center.length() + geo.boundingSphere.radius; this.SC = new Float32Array(n * 4);
    const self = this; this.instanceMatrix = { array: this.M, set needsUpdate(v) { self.dirty = true; } }; this.instanceColor = null;
    const T = (geo.index ? geo.index.count : geo.attributes.position.count) / 3, leaf = !!(opt.mat && opt.mat.leaf); this.leaf = leaf; this.cast = opt.shadow !== false; this.far = opt.far ? Math.min(420, Math.max(100, geo.boundingSphere.radius * opt.far)) : Math.min(leaf ? 1000 : 500, Math.max(170, geo.boundingSphere.radius * 150));
    const mid = !leaf && T > 400 ? simplify(geo, Math.max(.12, geo.boundingSphere.radius * .075)) : null, low = !leaf && T > 400 ? simplify(geo, Math.max(.2, geo.boundingSphere.radius * .17)) : null; this.levels = [];
    const add = (g, to, m = mat) => { const e = new THREE.InstancedMesh(g, m, n); e.count = 0; e.visible = false; e.frustumCulled = false; e.receiveShadow = true; e.castShadow = false; e.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (this.C) this.tint(e); W.group.add(e); const l = { mesh: e, to, k: 0 }; return l; };
    this.add = add; const D = geo.boundingSphere.radius; if (mid) { this.levels.push(add(geo, D * 24), add(mid, D * 85), add(low, 1e9)); } else this.levels.push(add(geo, 1e9));
    if (this.cast) { this.sh = add(mid || geo, 0); this.sh.mesh.castShadow = true; this.sh.mesh.receiveShadow = false; if (leaf) this.sh.mesh.customDepthMaterial = opt.depth; } else this.sh = null;
  }
  get meshes() { return this.sh ? [...this.levels.map(l => l.mesh), this.sh.mesh] : this.levels.map(l => l.mesh); }
  // Keep damage in source-instance order. Each distance bucket is repacked
  // after culling, so its GPU attribute uses the destination slot, like tint.
  enableDents() {
    this.dents = new Float32Array(this.n*4);
    this.setColorAt(0,new THREE.Color(1,1,1));
    for (const l of this.levels) {
      l.dents = new THREE.InstancedBufferAttribute(new Float32Array(this.n*4),4);
      l.dents.setUsage(THREE.DynamicDrawUsage);
      l.mesh.geometry.setAttribute('aDent',l.dents);
    }
  }
  dent(i,x,y,z,r) {
    this.dents.set([x,y,z,r],4*i);
    this.dirty=true;
  }
  tint(e) { e.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.C.length).fill(1), 3); e.instanceColor.setUsage(THREE.DynamicDrawUsage); }
  setMatrixAt(i, m) { m.toArray(this.M, i * 16); this.scale(i); this.dirty = true; }
  // Cached per instance: the three components of the first column the length was taken from, then the length itself.
  scale(i) { const M = this.M, o = i * 16, q = i * 4, SC = this.SC; SC[q] = M[o]; SC[q + 1] = M[o + 1]; SC[q + 2] = M[o + 2]; SC[q + 3] = Math.sqrt(M[o] * M[o] + M[o + 1] * M[o + 1] + M[o + 2] * M[o + 2]); }
  setColorAt(i, c) { if (!this.C) { this.C = new Float32Array(Math.max(1, this.n) * 3).fill(1); const s = this; this.instanceColor = { array: this.C, set needsUpdate(v) { s.dirty = true; } }; for (const e of this.meshes) this.tint(e); } c.toArray(this.C, i * 3); this.dirty = true; }
  // Trees far away become billboards.
  board(renderer) { if (!this.leaf || this.photo || !this.n) return; this.photo = photograph(renderer, this.geo); const l = this.add(new THREE.PlaneGeometry(2, 2), 1e9, billboard(this.photo)); this.levels[0].to = 125; this.levels.push(l); }
  cull(S) {
    const w = this.dirty; this.dirty = false; const { M, C, SC, levels, sh } = this, L = levels.length, far = this.far; for (const l of levels) l.k = 0; if (sh) sh.k = 0;
    for (let i = 0, o = 0, q = 0; i < this.n; i++, o += 16, q += 4) {
      if (M[o + 15] === 0) continue; if (w && (SC[q] !== M[o] || SC[q + 1] !== M[o + 1] || SC[q + 2] !== M[o + 2])) this.scale(i); const x = M[o + 12], y = M[o + 13], z = M[o + 14], dx = x - S.x, dy = y - S.y, dz = z - S.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), s = SC[q + 3], r = this.rad * s; if (d - r > far) continue;
      if (sh && d < 230) this.put(sh, o, i);
      if (!S.sees(x, y, z, r) || S.hides(x, y, z, r)) continue;
      let k = 0; while (k < L - 1 && d > levels[k].to * s) k++; if (this.photo && k && (M[o + 5] < .94 * s || Math.abs(dy) > d * .62)) k = 0; this.put(levels[k], o, i);
    }
    for (const l of levels) {
      this.done(l);
      if (l.dents && l.k) {
        l.dents.clearUpdateRanges(); l.dents.addUpdateRange(0,l.k*4); l.dents.needsUpdate=true;
      }
    }
    if (sh) this.done(sh, true);
  }
  put(l, o, i) {
    const a = l.mesh.instanceMatrix.array, M = this.M, q = l.k * 16;
    for (let j=0; j<16; j++) a[q+j]=M[o+j];
    if (this.C && l!==this.sh) {
      const c=l.mesh.instanceColor.array, C=this.C, e=l.k*3;
      c[e]=C[i*3]; c[e+1]=C[i*3+1]; c[e+2]=C[i*3+2];
    }
    if (l.dents) for (let j=0; j<4; j++) l.dents.array[l.k*4+j]=this.dents[i*4+j];
    l.k++;
  }
  done(l, sh) { const e = l.mesh, k = l.k; e.count = k; e.visible = k > 0 && !sh; e.userData.sh = sh && k > 0; if (!k) return; const m = e.instanceMatrix; m.clearUpdateRanges(); m.addUpdateRange(0, k * 16); m.needsUpdate = true; if (this.C && !sh) { const c = e.instanceColor; c.clearUpdateRanges(); c.addUpdateRange(0, k * 3); c.needsUpdate = true; } }
  dispose() { if (this.photo) { this.photo.a.dispose(); this.photo.n.dispose(); } }
}

// ---------- what the camera can see ----------
const BINS = 512, TAU = Math.PI * 2, RING = 28, RINGS = 46, SC = new Float64Array(4);
// The two corners of a box whose bearings bound the box as seen from a camera at the origin, written to
// out[0..3] as (x,z,x,z). skyline() never puts the camera inside a box (the 6 m test below drops those),
// so a box subtends less than half a turn and exactly two of its four corners bound it. Which two depends
// only on which side of the box the camera is on. Same lo/hi as the four-corner scan it replaces, with
// two atan2 instead of four; tests/destruction/skyline-bake.mjs proves the two agree.
// Frustum test plus a skyline test: from the camera, the nearer buildings form a skyline, and anything lower behind them cannot be seen.
export class Sight {
  constructor(W) { this.W = W; this.x = this.y = this.z = 0; this.F = new THREE.Frustum(); this.pl = new Float32Array(24); this.sky = new Float32Array(BINS * RINGS); this.on = false; this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(1e9, 0, 0); this.dead = -1; this.age = 0; this.hid = 0; }
  // Look again only when the camera has moved a little or something has fallen.
  // Measured 2026-12-30 over 300 frames of a walking chase camera (seed 370000000, 111
  // buildings, 156 volumes, 12 herds): this fires on 117 frames, 39%, and costs 0.26 ms a
  // frame in total -- 0.038 ms of it this call plus the 0.17 ms herd re-cull its `true` return
  // triggers at destruct.js:87. Frequency is frame-rate dependent: 43-63% at 60 fps, 77-96% at
  // 30 fps, 80% under a 2.5 shake with no translation, and 0.18-0.24 ms/frame on a 972-building
  // scene. Do not "optimise" the thresholds upward to cut that down. The rebakes are not
  // redundant: 116 of the 117 produced a skyline different from the one already in this.sky, and
  // that is structural rather than incidental -- skyline() opens with `{x: cx, ...} = this` and
  // this.x/y/z was just set from cam.position, so the array is held in camera-relative coordinates
  // (x0 = v.x - v.W / 2 - cx) and the trigger watches exactly what the data is expressed relative
  // to. Note that hides() reads this.x/y/z, not the live camera, so a bake that is behind the
  // camera is displaced rather than inconsistent -- but displacement is itself visible: baking
  // 9 m behind the true pose changed 6 of 12 test views, max 169/255, a tree disappearing. Also
  // note .99985 is 1.98 degrees, not 0.6, so "raise it to 2 degrees" would change nothing. The
  // 2.2 / .99985 pair is correct as it stands. Backlog item 30.
  look(cam, P) {
    this.age++; const moved = this.p.distanceToSquared(cam.position) > 2.2 || Math.abs(this.q.dot(cam.quaternion)) < .99985 || this.fov !== cam.fov || this.asp !== cam.aspect, fell = this.dead !== this.W.dead && this.age > 5; if (!moved && !fell) return false;
    this.p.copy(cam.position); this.q.copy(cam.quaternion); this.fov = cam.fov; this.asp = cam.aspect; this.dead = this.W.dead; this.age = 0; this.x = cam.position.x; this.y = cam.position.y; this.z = cam.position.z; this.F.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, _m.copy(cam.matrixWorld).invert()));
    for (let i = 0; i < 6; i++) { const p = this.F.planes[i]; this.pl.set([p.normal.x, p.normal.y, p.normal.z, p.constant], i * 4); } this.on = !this.W.org; if (this.on) this.skyline(P); return true;
  }
  sees(x, y, z, r) { const p = this.pl, m = r + 2.5; for (let i = 0; i < 20; i += 4) if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < -m) return false; return true; }
  skyline(P) {
    const s = this.sky.fill(-1e9), { x: cx, y: cy, z: cz } = this, px = P ? P.pos.x - cx : 0, pz = P ? P.pos.z - cz : 0, pl = Math.hypot(px, pz) || 1, cut = P ? 46 * P.sc : 0;
    // Only rings some volume actually landed in need the carry pass below, and every ring above the
    // highest of them is already uniform after it, so the rest is one copyWithin each. Both are exact:
    // an untouched ring is still -1e9 from the fill, and copying the merged row over the rings above it
    // is what the per-bin loop would have produced.
    let lo = RINGS, hi = -1;
    for (const b of this.W.buildings) { if (b.down) continue; for (const v of b.vols) {
      if (v.hurt || v.sculpt || v.hide || v.body || !v.base || v.H < 8) continue; const x0 = v.x - v.W / 2 - cx, x1 = v.x + v.W / 2 - cx, z0 = v.z - v.D / 2 - cz, z1 = v.z + v.D / 2 - cz; if (x0 < 6 && x1 > -6 && z0 < 6 && z1 > -6) continue;
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, far = Math.hypot(Math.max(-x0, x1), Math.max(-z0, z1)), ring = Math.ceil(far / RING); if (ring >= RINGS) continue;
      if (P) { const t = Math.max(0, Math.min(1, (mx * px + mz * pz) / (pl * pl))), e = Math.hypot(mx - px * t, mz - pz * t); if (e < cut + (v.W + v.D) / 2 && e < cut + Math.hypot(v.W, v.D) / 2) continue; } // walls that open up to show the titan hide nothing. (W+D)/2 >= hypot(W,D)/2 always, so the cheap test can only skip a volume the exact test would also have skipped.
      const top = v.y + v.H - 1 - cy, nx = Math.max(0, x0, -x1), nz = Math.max(0, z0, -z1), e = top / (top > 0 ? far : Math.max(1, Math.hypot(nx, nz))), mid = Math.atan2(mx, mz);
      { const X0 = x0, X1 = x1, Z0 = z0, Z1 = z1, C = SC;
        if (X0 <= 0 && X1 >= 0) { if (Z0 > 0) { C[0] = X0; C[1] = Z0; C[2] = X1; C[3] = Z0; } else { C[0] = X1; C[1] = Z1; C[2] = X0; C[3] = Z1; } }
        else if (Z0 <= 0 && Z1 >= 0) { if (X0 > 0) { C[0] = X0; C[1] = Z1; C[2] = X0; C[3] = Z0; } else { C[0] = X1; C[1] = Z0; C[2] = X1; C[3] = Z1; } }
        else if (X0 > 0) { if (Z0 > 0) { C[0] = X0; C[1] = Z1; C[2] = X1; C[3] = Z0; } else { C[0] = X1; C[1] = Z1; C[2] = X0; C[3] = Z0; } }
        else if (Z0 > 0) { C[0] = X0; C[1] = Z0; C[2] = X1; C[3] = Z1; } else { C[0] = X1; C[1] = Z0; C[2] = X0; C[3] = Z1; }
        let a1 = Math.atan2(C[0], C[1]) - mid; a1 -= Math.round(a1 / TAU) * TAU;
        let a2 = Math.atan2(C[2], C[3]) - mid; a2 -= Math.round(a2 / TAU) * TAU;
        const l = a1 < a2 ? a1 : a2, h = a1 < a2 ? a2 : a1, i0 = Math.ceil((mid + l) / TAU * BINS), i1 = Math.floor((mid + h) / TAU * BINS) - 1, o = ring * BINS;
        if (ring < lo) lo = ring; if (ring > hi) hi = ring;
        for (let i = i0; i <= i1; i++) { const k = o + (i & BINS - 1); if (e > s[k]) s[k] = e; } }
    } }
    if (hi >= 0) {
      for (let r = lo + 1; r <= hi; r++) { const o = r * BINS, p = o - BINS; for (let i = 0; i < BINS; i++) { const w = s[p + i]; if (w > s[o + i]) s[o + i] = w; } }
      const hb = hi * BINS; for (let r = hi + 1; r < RINGS; r++) s.copyWithin(r * BINS, hb, hb + BINS);
    }
  }
  hides(x, y, z, r) {
    if (!this.on) return false; const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz); r += 1 + d * .012; const n = d - r; if (n < RING) return false; const ring = Math.min(RINGS - 1, Math.floor(n / RING)), top = y + r - this.y, e = top / (top > 0 ? n : d + r), a = Math.atan2(dx, dz) / TAU * BINS, w = r / d / TAU * BINS * 1.02, s = this.sky, o = ring * BINS;
    for (let i = Math.floor(a - w), j = Math.floor(a + w); i <= j; i++) if (s[o + (i & BINS - 1)] <= e) return false; this.hid++; return true;
  }
}
