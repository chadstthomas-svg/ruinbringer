// Road vehicles and street poles. Distances in metres, angular velocity in
// world radians/s. The road-level mesh origin is below the center of mass.
import * as THREE from 'three';
import { V3, clamp } from './util.js';
import { wallSweep } from './clearance.js';

const rot = new THREE.Quaternion(), inv = new THREE.Quaternion(), angles = new THREE.Euler();
const center = V3(), radial = V3(), local = V3(), point = V3(), dv = V3(), dw = V3(), arm = V3();
const velocity = V3(), spin = V3(), front = V3(), right = V3();
function read(out, v) { return out.set(v.GetX(), v.GetY(), v.GetZ()); }

export function roadProp(p) {
  return p?.opt?.body && (p.opt.body.k === 'car' || p.name === 'lamp' || p.name === 'signal');
}

export function blastVehicle(W, p, c, r, push, damage) {
  const body = p.opt.body, s = p.s, w = body.w*s, h = body.h*s, l = body.l*s;
  const handle = p.h, rigid = handle?.b;
  if (handle && !handle.on) return false;
  if (rigid) {
    const q = rigid.GetRotation();
    rot.set(q.GetX(),q.GetY(),q.GetZ(),q.GetW());
    read(center,rigid.GetCenterOfMassPosition());
    read(velocity,rigid.GetLinearVelocity()); read(spin,rigid.GetAngularVelocity());
  } else {
    if (!p.st && !p.v) p.y = W.height(p.x,p.z);
    rot.setFromEuler(angles.set(...p.r));
    center.set(0,.1+.28*h,0).applyQuaternion(rot).add(point.set(p.x,p.y,p.z));
    velocity.set(0,0,0); spin.set(0,0,0);
    if (p.v && p.st === 1) { velocity.fromArray(p.v); spin.fromArray(p.v,3); }
  }
  const distance = radial.subVectors(center,c).length();
  if (distance >= r || damage <= 0) return false;
  if (distance > .001) radial.divideScalar(distance); else radial.set(0,1,0);
  inv.copy(rot).invert();
  local.copy(radial).applyQuaternion(inv);
  const area = Math.hypot(local.x*h*l, local.y*w*l, local.z*w*h);
  // Three rays across the panel give a partly screened vehicle a partial hit.
  const side = Math.abs(local.x) >= Math.abs(local.z);
  let visible = wallSweep(W,c,center) === Infinity ? 1 : 0;
  for (const sign of [-1,1]) {
    point.set(side ? 0 : sign*w*.36,0,side ? sign*l*.36 : 0).applyQuaternion(rot).add(center);
    if (wallSweep(W,c,point) === Infinity) visible++;
  }
  if (!visible) return false;
  const mass = Math.max(.2,handle?.mass ?? body.m*s*s*s);
  // Normalized to the stock sedan's broadside. Keep some lift for heavy
  // chassis under titan attacks without giving all shapes the same velocity.
  const gain = (.25 + .75*1.5/Math.max(mass,.65+.35*mass)) * Math.pow(area/8,.34) * visible/3;
  const force = Math.min(65, damage*.5) * (1-distance/r) * 1.63;
  dv.copy(radial).multiplyScalar(force);
  if (push) dv.addScaledVector(push,.3*(1-distance/r));
  dv.multiplyScalar(gain).clampLength(0,100);
  // Project the source onto the near face in local space. Torque comes
  // from the panel strike. The arcade lift acts through the mass center.
  arm.set(clamp(-local.x*distance,-w/2,w/2),
    clamp(-local.y*distance,-.28*h,.72*h),clamp(-local.z*distance,-l/2,l/2));
  dw.crossVectors(arm,point.copy(dv).applyQuaternion(inv));
  dw.x *= 3/(h*h+l*l); dw.y *= 3/(w*w+l*l); dw.z *= 3/(w*w+h*h);
  spin.add(dw.applyQuaternion(rot)).clampLength(0,10);
  const lift = clamp((.77-Math.abs(radial.y))/.48);
  dv.y += (force*gain*.9 - radial.y*force*gain)*lift;
  velocity.add(dv.clampLength(0,105)).clampLength(0,160);

  // A body can be admitted to Jolt after several fallback updates.
  const target = handle || (W.phys && W.body(p,false));
  p.v ||= new Array(6);
  velocity.toArray(p.v); spin.toArray(p.v,3);
  p.t = 0; p.st = target ? 0 : 1;
  if (target) W.phys.setMotion(target,velocity,spin);
  return true;
}

// Jolt stores angular velocity in world space. The simple solver must
// rotate about that same axis, including when the car started sideways.
export function rotateVehicle(p,dt) {
  spin.fromArray(p.v,3);
  const rate = spin.length();
  if (rate<1e-6) return;
  rot.setFromEuler(angles.set(...p.r));
  rot.premultiply(inv.setFromAxisAngle(spin.divideScalar(rate),rate*dt));
  angles.setFromQuaternion(rot);
  p.r[0]=angles.x; p.r[1]=angles.y; p.r[2]=angles.z;
}

// Sample both axles with the actual pitch, yaw and roll. A missing patch
// under one wheel can leave the centre of the chassis fully supported.
export function lostSupport(W, p, x, y, z, rotation) {
  if (Math.abs(y-W.height(x,z)) > .25) return true;
  if (rotation) rot.set(rotation.GetX(),rotation.GetY(),rotation.GetZ(),rotation.GetW());
  else rot.setFromEuler(angles.set(...p.r));
  const {w,l} = p.opt.body;
  for (let n = 0; n < 4; n++) {
    point.set((n&1 ? 1 : -1)*w*p.s*.39,0,(n&2 ? 1 : -1)*l*p.s*.31).applyQuaternion(rot);
    if (Math.abs(y+point.y-W.height(x+point.x,z+point.z)) > .25) return true;
  }
  return false;
}

// A front axle can meet a curb before the mesh origin reaches it. Apply
// an upward correction at the leading wheels while the car is near ground.
export function axleFloor(W,p,ground,dt) {
  const {w,l} = p.opt.body;
  rot.setFromEuler(angles.set(...p.r));
  front.set(0,0,1).applyQuaternion(rot);
  right.set(1,0,0).applyQuaternion(rot);
  if (p.y > ground+1.8 || Math.abs(front.y) > .65 || p.v[1] > 1) return ground;
  let floor = ground;
  for (const end of [1,-1]) {
    const span = end*l*p.s*.31;
    let top = -Infinity;
    for (const side of [-1,1]) {
      const x = side*w*p.s*.39;
      top = Math.max(top, W.height(p.x+front.x*span+right.x*x,p.z+front.z*span+right.z*x)-right.y*x);
    }
    const rise = top-ground-front.y*span;
    if (rise <= .02) continue;
    const tilt = Math.min(.32,rise/Math.abs(span))*(1-Math.exp(-14*dt));
    rot.premultiply(inv.setFromAxisAngle(right,-end*tilt));
    floor = Math.max(floor,ground+Math.min(.85,rise)*.5);
  }
  angles.setFromQuaternion(rot);
  p.r[0]=angles.x; p.r[1]=angles.y; p.r[2]=angles.z;
  return floor;
}
