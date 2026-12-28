// Rigid-body physics by Jolt (WebAssembly). Loose rubble, cars, pipes and manhole covers are Jolt bodies;
// the ground is a Jolt height field that is re-cut whenever a crater is dug. If Jolt cannot load, the game
// falls back to its own simple solver, so everything here is optional.
import * as THREE from 'three';
import { clamp, rand } from './util.js';
import { HALF, GN } from './materials.js';
import { blastVehicle, roadProp, lostSupport } from './vehicles.js';
import { hitFixture } from './props.js';

const URL_ = 'https://cdn.jsdelivr.net/npm/jolt-physics@1.0.0/dist/jolt-physics.wasm-compat.js';
let J = null, jolt = null, ps = null, I = null, job = null, V, V2, P, Q, Q0, N0;
const ST = 0, MOV = 1, KIN = 2, T = HALF * 2 / GN, GRAVITY = 20;
export const joltReady = () => !!J;
const BODIES = 16000, PROPS = 11000; // Jolt corrupts memory past its limit, so props stop early and leave room for walls and rubble
export const joltInfo = () => J && { bodies: ps.GetNumBodies(), max: ps.GetMaxBodies(), heapMB: J.HEAPF32.buffer.byteLength / 1048576, freeMB: +(J.JoltInterface.prototype.sGetFreeMemory() / 1048576).toFixed(2), shapes: cache.size };

export function loadJolt() {
  return job || (job = (async () => {
    const m = await import(URL_), j = await m.default(), S = new j.JoltSettings(); S.mMaxWorkerThreads = 0; S.mMaxBodies = BODIES; S.mMaxBodyPairs = 12000; S.mMaxContactConstraints = 6000;
    const of = new j.ObjectLayerPairFilterTable(3); of.EnableCollision(ST, MOV); of.EnableCollision(MOV, MOV); of.EnableCollision(KIN, MOV);
    const bi = new j.BroadPhaseLayerInterfaceTable(3, 2); bi.MapObjectToBroadPhaseLayer(ST, new j.BroadPhaseLayer(0)); bi.MapObjectToBroadPhaseLayer(MOV, new j.BroadPhaseLayer(1)); bi.MapObjectToBroadPhaseLayer(KIN, new j.BroadPhaseLayer(1));
    S.mObjectLayerPairFilter = of; S.mBroadPhaseLayerInterface = bi; S.mObjectVsBroadPhaseLayerFilter = new j.ObjectVsBroadPhaseLayerFilterTable(bi, 2, of, 3);
    jolt = new j.JoltInterface(S); ps = jolt.GetPhysicsSystem(); I = ps.GetBodyInterface(); ps.SetGravity(new j.Vec3(0, -GRAVITY, 0));
    const p = ps.GetPhysicsSettings(); p.mNumVelocitySteps = 5; p.mNumPositionSteps = 1; p.mTimeBeforeSleep = .3; p.mPointVelocitySleepThreshold = .35; ps.SetPhysicsSettings(p);
    V = new j.Vec3(0, 0, 0); V2 = new j.Vec3(0, 0, 0); P = new j.RVec3(0, 0, 0); Q = new j.Quat(0, 0, 0, 1); Q0 = new j.Quat(0, 0, 0, 1); N0 = new j.Vec3(0, 1, 0); J = j; return true;
  })().catch(e => { console.warn('Jolt physics did not load; using the simple solver.', e); return false; }));
}

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const cache = new Map(), keep = (k, f) => { let s = cache.get(k); if (!s) { s = f(); s.AddRef(); cache.set(k, s); } return s; };
// BoxShape copies its half extents. Reuse the scratch vector rather than
// allocating a native Vec3 for every subshape of every breach.
const box = (x, y, z) => {
  V2.Set(x, y, z);
  return new J.BoxShape(V2, Math.min(.05, x * .4, y * .4, z * .4));
};

// The same shape, shifted and turned. s: shape settings
const moved = (x, y, z, rot, s) => { const m = new J.RotatedTranslatedShapeSettings(new J.Vec3(x, y, z), rot, s), r = m.Create(), o = r.Get(); o.AddRef(); J.destroy(m); return o; };

// Pack the live grid independently of the renderer's decorative runs. Each
// extension must fill the entire new face, so a hole can never be bridged.
export function wallBoxes(v) {
  const { nx, ny, nz, W, H, D } = v;
  if (v.alive === v.n) return [[0, H / 2, 0, W, H, D]];
  const cells = v.hp.slice(), layer = nx * nz, out = [];
  const dx = W / nx, dy = H / ny, dz = D / nz;
  for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const start = j * layer + k * nx + i;
    if (!cells[start]) continue;
    let w = 1, d = 1, h = 1;
    while (i + w < nx && cells[start + w]) w++;
    depth: while (k + d < nz) {
      for (let x = 0; x < w; x++) if (!cells[start + d * nx + x]) break depth;
      d++;
    }
    height: while (j + h < ny) {
      for (let z = 0; z < d; z++) for (let x = 0; x < w; x++)
        if (!cells[start + h * layer + z * nx + x]) break height;
      h++;
    }
    for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) {
      const a = start + y * layer + z * nx;
      cells.fill(0, a, a + w);
    }
    out.push([(i + w / 2) * dx - W / 2, (j + h / 2) * dy, (k + d / 2) * dz - D / 2, w * dx, h * dy, d * dz]);
  }
  return out;
}

export class Phys {
  constructor(W, q) {
    this.W = W; this.cap = q.phys; this.list = []; this.stat = []; this.kin = []; this.pend = new Set(); this.changed = new Set(); this.awake = 0; this.ms = 0; this.ground();
  }
  // ---------- the ground ----------
  ground() {
    const s = new J.HeightFieldShapeSettings(); s.mOffset = new J.Vec3(-HALF + T / 2, 0, -HALF + T / 2); s.mScale = new J.Vec3(T, 1, T); s.mSampleCount = GN; s.mBlockSize = 5; s.mMinHeightValue = -60; s.mMaxHeightValue = 100; s.mBitsPerSample = 8;
    s.mHeightSamples.resize(GN * GN); const a = new Float32Array(J.HEAPF32.buffer, J.getPointer(s.mHeightSamples.data()), GN * GN), g = this.W.gd; for (let i = 0; i < GN * GN; i++) a[i] = clamp(g[i * 4], -59, 99);
    const r = s.Create(), sh = r.Get(); sh.AddRef(); this.hf = J.castObject(sh, J.HeightFieldShape); this.hfs = sh; const c = new J.BodyCreationSettings(sh, new J.RVec3(0, 0, 0), Q0, J.EMotionType_Static, ST); c.mFriction = .9;
    this.gb = I.CreateBody(c); this.gid = this.gb.GetID(); I.AddBody(this.gid, J.EActivation_DontActivate); J.destroy(c); J.destroy(s); this.buf = new J.ArrayFloat();
  }
  dig() { // push changed ground heights into Jolt, in whole blocks
    const d = this.W.pd; if (!d) return; this.W.pd = null; const B = 5, i0 = Math.max(0, Math.floor(d[0] / B) * B), j0 = Math.max(0, Math.floor(d[1] / B) * B), w = Math.min(GN, (Math.floor(d[2] / B) + 1) * B) - i0, h = Math.min(GN, (Math.floor(d[3] / B) + 1) * B) - j0, g = this.W.gd; if (w <= 0 || h <= 0) return; // a crater past the edge of the map
    if (this.buf.size() < w * h) this.buf.resize(w * h); const a = new Float32Array(J.HEAPF32.buffer, J.getPointer(this.buf.data()), w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) a[j * w + i] = clamp(g[((j + j0) * GN + i + i0) * 4], -59, 99);
    this.hf.SetHeights(i0, j0, w, h, this.buf.data(), w, jolt.GetTempAllocator()); V.Set(0, 0, 0); I.NotifyShapeChanged(this.gid, V, false, J.EActivation_DontActivate);
    const x0 = i0 * T - HALF, x1 = x0 + w * T, z0 = j0 * T - HALF, z1 = z0 + h * T;
    for (const k of this.list) {
      if (this.awake >= this.cap * 1.6) break;
      const body = k.prop?.opt?.body, car = body?.k === 'car';
      const reach = car ? (body.w+body.l)*.5*k.prop.s + T : 0;
      if (!k.on || k.prop?.anchored || k.x < x0-reach || k.x > x1+reach || k.z < z0-reach || k.z > z1+reach || k.b.IsActive()) continue;
      const wake = car ? lostSupport(this.W,k.prop,k.x,k.y,k.z,k.b.GetRotation())
        : Math.abs(k.y-this.W.height(k.x,k.z)) > .8+k.half;
      if (wake) { this.unpin(k); I.ActivateBody(k.id); this.awake++; }
    }
  }
  // ---------- buildings ----------
  // Only intact, newly loaded walls wait for the startup budget. A breach must be
  // visible to the next Jolt step even if that building's mesh hasn't rebuilt yet.
  wall(v) { if (!v.pb && !this.changed.has(v)) this.pend.add(v); }
  crack(v) {
    if (v.b?.ghost || this.changed.has(v)) return;
    this.pend.delete(v);
    this.changed.add(v);
  }
  walls() {
    for (const v of this.changed) if (this.syncWall(v)) this.changed.delete(v);
    let budget = 40;
    for (const v of this.pend) {
      if (!budget-- || this.full()) break;
      if (this.syncWall(v)) this.pend.delete(v);
    }
  }
  syncWall(v) {
    if (!v.alive || v.body || v.b?.ghost) {
      if (v.pb) { const id = v.pb.GetID(); I.RemoveBody(id); I.DestroyBody(id); v.pb = null; }
      return true;
    }
    if (!v.pb && this.full()) return false;
    const boxes = wallBoxes(v);
    let shape, x = v.x, y = v.y, z = v.z;
    if (boxes.length === 1) {
      const c = boxes[0];
      shape = box(c[3] / 2, c[4] / 2, c[5] / 2);
      x += c[0]; y += c[1]; z += c[2];
    } else {
      const s = new J.StaticCompoundShapeSettings();
      for (const c of boxes) {
        V.Set(c[0], c[1], c[2]);
        s.AddShapeShape(V, Q0, box(c[3] / 2, c[4] / 2, c[5] / 2), 0);
      }
      const r = s.Create();
      if (r.HasError()) { J.destroy(s); return false; }
      shape = r.Get(); shape.AddRef(); J.destroy(s);
    }
    if (v.pb) {
      // Keep the body ID and broad-phase slot. A single surviving box can be off-center.
      const id = v.pb.GetID();
      I.SetShape(id, shape, false, J.EActivation_DontActivate);
      P.Set(x, y, z); I.SetPosition(id, P, J.EActivation_DontActivate);
    } else v.pb = this.fixed(shape, x, y, z);
    if (boxes.length !== 1) shape.Release();
    return true;
  }
  fixed(sh, x, y, z) { P.Set(x, y, z); const c = new J.BodyCreationSettings(sh, P, Q0, J.EMotionType_Static, ST); c.mFriction = .8; const b = I.CreateBody(c); J.destroy(c); I.AddBody(b.GetID(), J.EActivation_DontActivate); return b; }
  full(prop) { return ps.GetNumBodies() >= (prop ? PROPS : BODIES - 200); }
  // ---------- shapes ----------
  hull(key, geo, s) { return keep(key + s, () => { const h = new J.ConvexHullShapeSettings(), a = geo.attributes.position; for (let i = 0; i < a.count; i++) { V.Set(a.getX(i) * s, a.getY(i) * s, a.getZ(i) * s); h.mPoints.push_back(V); } h.mMaxConvexRadius = .03; const r = h.Create(); const o = r.Get(); o.AddRef(); J.destroy(h); return o; }); }
  boxShape(x, y, z) { return keep(`b${x},${y},${z}`, () => box(x, y, z)); }
  tube(r, h, ax) { return keep(`t${r},${h},${ax}`, () => { const cr = Math.min(.04, r * .3, h * .2); return ax ? moved(0, 0, 0, new J.Quat(Math.SQRT1_2, 0, 0, Math.SQRT1_2), new J.CylinderShapeSettings(h / 2, r, cr)) : new J.CylinderShape(h / 2, r, cr); }); }
  // A box whose origin sits on the ground, with its weight low down so it lands on its wheels.
  carShape(w, h, l) { return keep(`c${w},${h},${l}`, () => { const o = moved(0, h / 2 + .1, 0, Q0, new J.BoxShapeSettings(new J.Vec3(w / 2, h / 2, l / 2), .05)); V.Set(0, -h * .22, 0); return new J.OffsetCenterOfMassShape(o, V); }); }
  // ---------- moving bodies ----------
  // o: mesh + i (instance to drive), sx sy sz (its scale), half, buoy, mass, asleep, friction, prop
  add(shape, x, y, z, rot, o) {
    P.Set(x, y, z); Q.Set(rot ? rot.x : 0, rot ? rot.y : 0, rot ? rot.z : 0, rot ? rot.w : 1); const c = new J.BodyCreationSettings(shape, P, Q, J.EMotionType_Dynamic, MOV); c.mFriction = o.friction ?? .75; c.mRestitution = o.bounce ?? .12; c.mAngularDamping = .15; c.mLinearDamping = .03; c.mMaxLinearVelocity = 160;
    c.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; c.mMassPropertiesOverride.mMass = o.mass || 1; const b = I.CreateBody(c); J.destroy(c); const h = { b, id: b.GetID(), on: true, x, y, z, half: .5, buoy: .4, sx: 1, sy: 1, sz: 1, age: 0, ...o }; I.AddBody(h.id, o.asleep ? J.EActivation_DontActivate : J.EActivation_Activate); this.list.push(h); if (!o.asleep) this.awake++; return h;
  }
  // Give an old piece a new life somewhere else.
  reuse(h, shape, x, y, z, rot, mass) {
    const previous = Number.isFinite(h.mass) && h.mass > 0 ? h.mass : 1;
    const target = Number.isFinite(mass) && mass > 0 ? mass : previous;
    const shapeChanged = h.shape !== shape;
    if (shapeChanged) {
      I.SetShape(h.id, shape, true, J.EActivation_DontActivate);
      h.shape = shape;
    }
    // SetShape recomputes mass and inertia from density, even at the same target mass.
    if (shapeChanged || target !== h.mass) h.b.GetMotionProperties().ScaleToMass(target);
    h.mass = target;
    P.Set(x, y, z);
    Q.Set(rot.x, rot.y, rot.z, rot.w);
    I.SetPositionAndRotation(h.id, P, Q, J.EActivation_Activate);
    h.x = x; h.y = y; h.z = z; h.age = 0;
    if (!h.on) { h.on = true; I.AddBody(h.id, J.EActivation_Activate); }
    this.awake++;
  }
  // Retain the collision shape and the visible herd instance. Roots are held
  // until severed. Distant settled props can still stop other moving objects.
  pin(h) {
    if (h.pinned) return;
    I.SetMotionType(h.id,J.EMotionType_Static,J.EActivation_DontActivate);
    I.SetObjectLayer(h.id,ST);
    h.pinned = true; h.new = false;
  }
  unpin(h) {
    if (!h.pinned) return;
    I.SetObjectLayer(h.id,MOV);
    I.SetMotionType(h.id,J.EMotionType_Dynamic,J.EActivation_DontActivate);
    h.pinned = false;
  }
  pose(h,x,y,z,q) {
    P.Set(x,y,z); Q.Set(q.x,q.y,q.z,q.w);
    I.SetPositionAndRotation(h.id,P,Q,J.EActivation_DontActivate);
    h.x=x; h.y=y; h.z=z;
  }
  setMotion(h, velocity, spin) {
    this.unpin(h);
    V.Set(velocity.x,velocity.y,velocity.z);
    V2.Set(spin.x,spin.y,spin.z);
    const sleeping = !h.b.IsActive();
    I.SetLinearAndAngularVelocity(h.id,V,V2);
    if (sleeping) { I.ActivateBody(h.id); this.awake++; }
  }
  vel(h, x, y, z, a = 0) { V.Set(x, y, z); V2.Set(rand(-a, a), rand(-a, a), rand(-a, a)); I.SetLinearAndAngularVelocity(h.id, V, V2); if (!h.b.IsActive()) { I.ActivateBody(h.id); this.awake++; } }
  push(h, x, y, z) { if (!h.b.IsActive()) { if (this.awake > this.cap * 1.6) return; I.ActivateBody(h.id); this.awake++; } V.Set(x, y, z); I.AddLinearVelocity(h.id, V); }
  // Blast wave: throws everything loose inside a sphere outwards.
  kick(c, r, f, push, skipProps) {
    const r2 = r*r;
    for (const h of this.list) {
      if (!h.on || (skipProps && h.prop) || h.age < .15) continue;
      const dx = h.x-c.x, dy = h.y-c.y, dz = h.z-c.z, d2 = dx*dx+dy*dy+dz*dz;
      if (d2 > r2) continue;
      if (h.prop && h.prop.opt.body?.k !== 'car') {
        if (h.b.IsActive() || this.awake <= this.cap*1.6) hitFixture(this.W,h.prop,c,r,push,f*1.25,false);
        continue;
      }
      if (roadProp(h.prop)) {
        // Direct shockwaves can move props without claiming destruction credit.
        if (h.b.IsActive() || this.awake <= this.cap*1.6) blastVehicle(this.W,h.prop,c,r,push,f*1.25);
        continue;
      }
      const d = Math.sqrt(d2)+.5, k = f*(1.15-d/r)/(h.heavy || 1);
      this.push(h,dx/d*k+(push ? push.x*.25 : 0),Math.abs(dy/d)*k*.5+k*rand(.35,.8),dz/d*k+(push ? push.z*.25 : 0));
    }
  }
  // Titans shove things about with solid feet and a solid body.
  titan(f) {
    let k = f.kin; const s = f.sc || 1, z = s * (f.ratio || 1); if (!k || k.s !== s || k.w !== this) { if (k && k.w === this) this.drop(f); const mk = sh => { P.Set(f.pos.x, f.pos.y + 200, f.pos.z); const c = new J.BodyCreationSettings(sh, P, Q0, J.EMotionType_Kinematic, KIN); c.mFriction = .6; const b = I.CreateBody(c); J.destroy(c); I.AddBody(b.GetID(), J.EActivation_Activate); this.kin.push(b); return b; }; k = f.kin = { s, w: this, b: [mk(box(3.6 * z, 3 * z, 6.5 * z)), mk(box(3.6 * z, 3 * z, 6.5 * z)), mk(new J.CapsuleShape(f.plan.h * .24, f.plan.rad * .8))] }; } if (!this.fs.includes(f)) this.fs.push(f);
  }
  drop(f) { const k = f.kin; if (!k || k.w !== this) return; for (const b of k.b) { this.kin.splice(this.kin.indexOf(b), 1); I.RemoveBody(b.GetID()); I.DestroyBody(b.GetID()); } f.kin = null; const i = this.fs.indexOf(f); if (i >= 0) this.fs.splice(i, 1); }
  fs = [];
  feet(dt) {
    for (const f of [...this.fs]) {
      const s = f.sc || 1, d = Math.abs(f.kin.s/s-1);
      if (d > .04 || d && !f.morph) this.titan(f);
      const k = f.kin, ratio = f.ratio || 1;
      Q.Set(0, Math.sin(f.yaw/2), 0, Math.cos(f.yaw/2));
      for (let i = 0; i < 2; i++) {
        f.body.point(i ? 'footR' : 'footL', 0, 0, 3, _p);
        // While transforming, use the half-height of the last installed box.
        const floor = f.grounded ? this.W.height(_p.x,_p.z) + 3*k.s*ratio : -Infinity;
        P.Set(_p.x, Math.max(floor, Math.max(_p.y, f.pos.y) + .5*s*ratio), _p.z);
        I.MoveKinematic(k.b[i].GetID(), P, Q, dt);
      }
      P.Set(f.pos.x, f.pos.y + f.plan.h*.58, f.pos.z);
      I.MoveKinematic(k.b[2].GetID(), P, Q, dt);
    }
  }
  // ---------- each frame ----------
  step(dt) {
    if (dt <= 0) return; const t0 = performance.now(), W = this.W, wet = W.under && W.under.flow.wet; this.dig(); this.walls(); this.feet(dt); let n = 0;
    for (const h of this.list) { // floating and drifting
      if (!h.on) continue;
      h.age += dt;
      if (h.prop?.anchored) continue;
      const act = h.b.IsActive();
      if (act) n++;
      // Check settled fragments at one-second intervals. Hysteresis avoids
      // alternating static and dynamic bodies near the distance threshold.
      if (!act && h.prop?.released && h.age>=2 && (h.age|0)!==((h.age-dt)|0)) {
        const eye = W.sight.p;
        const d2 = (h.x-eye.x)**2 + (h.z-eye.z)**2;
        if (d2<160**2) this.unpin(h);
        else if (d2>210**2 && Math.abs(eye.x)<1e8) this.pin(h);
      }
      if (!wet && !(W.coast && h.x > 434)) continue;
      const w = W.waterAt(h.x, h.z);
      if (!w || w.d < .12 || h.y - h.half > w.y) continue;
      const sp = Math.hypot(w.vx, w.vz);
      if (!act) { if (sp < 1.1 || w.d < h.half * .45 || n > this.cap) continue; this.unpin(h); I.ActivateBody(h.id); n++; }
      P.Set(h.x, w.y, h.z); V.Set(w.vx * 1.5, 0, w.vz * 1.5); V2.Set(0, -GRAVITY, 0); h.b.ApplyBuoyancyImpulse(P, N0, h.buoy, 1.1, .12, V, V2, dt); h.wetT = (h.wetT || 0) + dt; if (h.prop && h.wetT > 14 && h.buoy > .8) h.buoy -= dt * .05;
    }
    jolt.Step(Math.min(dt, .05), dt > .024 ? 2 : 1); this.awake = n;
    for (const h of this.list) {
      if (!h.on || h.pinned || !(h.b.IsActive() || h.new !== false)) continue; h.new = h.b.IsActive(); const p = h.b.GetPosition(), r = h.b.GetRotation(); h.x = p.GetX(); h.y = p.GetY(); h.z = p.GetZ();
      if (h.y < -70 || Math.abs(h.x) > HALF + 60 || Math.abs(h.z) > HALF + 60) { this.off(h); continue; }
      const u = this.W.height(h.x, h.z); if (h.y < u - 3 - h.half) { P.Set(h.x, u + h.half + .3, h.z); I.SetPosition(h.id, P, J.EActivation_Activate); } // popped through thin ground
      _m.compose(_p.set(h.x, h.y, h.z), _q.set(r.GetX(), r.GetY(), r.GetZ(), r.GetW()), _s.set(h.sx, h.sy, h.sz)); h.mesh.instanceMatrix.array.set(_m.elements, h.i * 16); h.mesh.instanceMatrix.needsUpdate = true;
      if (h.prop) { h.prop.x = h.x; h.prop.y = h.y; h.prop.z = h.z; }
    }
    this.ms = this.ms * .95 + (performance.now() - t0) * .05;
  }
  off(h) { if (!h.on) return; h.on = false; I.RemoveBody(h.id); h.mesh.instanceMatrix.array.fill(0, h.i * 16, h.i * 16 + 16); h.mesh.instanceMatrix.needsUpdate = true; }
  spin(h) { return h.b.GetLinearVelocity().Length(); }
  vy(h) { return h.b.GetLinearVelocity().GetY(); }
  dispose() {
    const kill = (b, added) => { if (added) I.RemoveBody(b.GetID()); I.DestroyBody(b.GetID()); }; for (const h of this.list) kill(h.b, h.on); for (const b of this.W.buildings) for (const v of b.vols) if (v.pb) { kill(v.pb, true); v.pb = null; } for (const f of this.fs) f.kin = null; this.fs = [];
    for (const b of this.kin) { kill(b, true); } kill(this.gb, true); this.pend.clear(); this.changed.clear(); this.hfs.Release(); J.destroy(this.buf); this.list = []; this.kin = [];
  }
}
