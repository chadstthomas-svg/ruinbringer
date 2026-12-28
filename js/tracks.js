import { V3, clamp, wrapAngle } from './util.js';

const HALF_TRACK = 2.22, HALF_RUN = 3.45, GRAVITY = 17;
const samples = new Float64Array(6);

// Three road contacts on each tread. Limit the effect of a hanging contact
// when one side is still supported by a tall bank. +Z forward, YXZ Euler.
export function trackPlane(W,p,yaw,out) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  let top = -Infinity, i = 0;
  for (let side=-1; side<=1; side+=2) for (let end=-1; end<=1; end++) {
    const x = side*HALF_TRACK, z = end*HALF_RUN;
    const h = W.height(p.x+c*x+s*z,p.z-s*x+c*z);
    samples[i++] = h; top = Math.max(top,h);
  }
  let sum = 0, across = 0, along = 0;
  for (i=0; i<6; i++) {
    const h = Math.max(top-3,samples[i]);
    sum += h;
    across += i<3 ? -h : h;
    along += (i%3-1)*h;
  }
  out.height = sum/6;
  out.pitch = Math.atan2(-along,4*HALF_RUN);
  out.roll = Math.atan2(across,6*HALF_TRACK);
  out.top = top;
  return out;
}

const ground = {};
export function drive(army,u,dt,distance,heading) {
  const {world: W,fx} = army.G;
  const oldYaw = u.yaw, oldPitch = u.pitch, oldRoll = u.roll;
  trackPlane(W,u.p,u.yaw,ground);
  if (u.p.y-ground.top > .6) u.airborne = true;
  if (!u.airborne) {
    const desired = distance > 170 ? 13 : distance < 80 ? -11 : 0;
    u.speed = (u.speed || 0)+clamp(desired-(u.speed || 0),-15*dt,11*dt);
    u.yaw += clamp(wrapAngle(heading-u.yaw),-1.3*dt,1.3*dt);
    const s = Math.sin(u.yaw), c = Math.cos(u.yaw);
    const ahead = Math.sign(u.speed)*4.5+u.speed*dt;
    for (const side of [-HALF_TRACK,0,HALF_TRACK]) {
      const x = u.p.x+s*ahead+c*side, z = u.p.z+c*ahead-s*side;
      if (W.solid(x,u.p.y+1.3,z) || W.height(x,z)>u.p.y+1.6) {
        u.speed = 0; break;
      }
    }
    u.v.x = s*u.speed; u.v.z = c*u.speed;
  }
  u.p.x += u.v.x*dt; u.p.z += u.v.z*dt;
  trackPlane(W,u.p,u.yaw,ground);
  if (u.airborne || u.p.y-ground.top > .6) {
    u.airborne = true;
    u.p.y += u.v.y*dt-.5*GRAVITY*dt*dt;
    u.v.y -= GRAVITY*dt;
    if (u.p.y <= ground.height) {
      const speed = -u.v.y;
      u.p.y = ground.height; u.airborne = false;
      if (speed>7) fx.dust?.(u.p,7,3,Math.min(18,speed));
      if (speed>23) { army.kill(u,u); return false; }
      u.v.y = 0;
    }
  } else {
    // Critically damped suspension, integrated analytically at the frame rate.
    const offset = u.p.y-ground.height, b = u.v.y+12*offset, decay = Math.exp(-12*dt);
    u.p.y = ground.height+(offset+b*dt)*decay;
    u.v.y = (u.v.y-12*b*dt)*decay;
    const blend = 1-Math.exp(-8*dt);
    u.pitch += (ground.pitch-u.pitch)*blend;
    u.roll += (ground.roll-u.roll)*blend;
  }
  const dp = u.pitch-oldPitch, dr = u.roll-oldRoll;
  const s = Math.sin(u.yaw), c = Math.cos(u.yaw);
  (u.spin ||= V3()).set(c*dp+s*dr,u.yaw-oldYaw,c*dr-s*dp).divideScalar(dt);
  const water = W.waterAt(u.p.x,u.p.z);
  if (water && water.d>2.5 && water.y-u.p.y>2.25) {
    u.flooded = true; army.kill(u,u);
    return false;
  }
  return true;
}
