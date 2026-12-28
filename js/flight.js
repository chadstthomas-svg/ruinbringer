// The army mesh faces +Z. Probe offsets include the renderer's 1.15 scale
// and the jet's additional 1.35 model scale. Sweep each contact independently
// so a void between buildings or an opening in a floor stays traversable.
import * as THREE from 'three';
import { V3, clamp } from './util.js';
import { wallSweep } from './clearance.js';

const probes = {
  jet: [[0,0,0,1.9],[0,0,5,1.3],[0,0,11,.7],[0,0,-5,1.5],[0,0,-9,1]],
  heli: [[0,0,0,1.65],[0,0,3.6,1],[0,.5,-4,.65],[0,1,-9.3,.7]],
  drone: [[0,0,0,1.6],[0,0,3,.95],[0,.5,-4,.8]]
};
for (const sign of [-1,1]) {
  for (const x of [3,6.5,9.8]) probes.jet.push([sign*x,.12,-.45*x,.55]);
  probes.jet.push([sign*3.3,2,-8.7,.8]);
  probes.drone.push([sign*2.8,0,-.7,.52]);
}
for (let i=0; i<16; i++) {
  const a=i*Math.PI/8;
  probes.heli.push([8.3*Math.cos(a),2,8.3*Math.sin(a),.45]);
}

const prev = new THREE.Quaternion(), next = new THREE.Quaternion();
const angles = new THREE.Euler(0,0,0,'YXZ');
const from = V3(), to = V3(), planned = V3(), point = V3(), side = V3();
const obstacle = {}, hit = {};
function pose(q,u) { q.setFromEuler(angles.set(u.pitch,u.yaw,u.roll)); }

// Look beyond the next step. Jets bank toward the clearer side. Rotors and
// drones have time to brake and climb before committing to a blocked route.
function avoid(W,u,dt) {
  const jet = u.kind === 'jet', ahead = jet ? 1.12 : 1.45;
  const span = jet ? 9.8 : u.kind === 'heli' ? 8.4 : 2.9;
  side.set(u.v.z,0,-u.v.x).normalize();
  let threat = Infinity;
  for (const fraction of [0,1,-1]) {
    from.copy(u.p).addScaledVector(side,span*fraction);
    // Keep looking along the intended route even while braking. A lookahead
    // that shrinks with speed makes a hovering aircraft creep into the wall.
    if (jet) to.copy(from).addScaledVector(u.v,ahead);
    else {
      to.set(-side.z,0,side.x).multiplyScalar(65).add(from);
      to.y += Math.min(0,u.v.y)*ahead;
    }
    threat = Math.min(threat,wallSweep(W,from,to,fraction ? .6 : 1.7));
  }
  if (jet) {
    if (threat < 1 && !(u.bankTime > 0)) {
      const route = sign => {
        to.copy(u.p).addScaledVector(u.v,ahead).addScaledVector(side,sign*100);
        return wallSweep(W,u.p,to,5);
      };
      u.turn = route(1) >= route(-1) ? 1 : -1;
      u.bankTime = .65;
    }
    const turn = u.bankTime > 0 ? u.turn : 0;
    if (turn) {
      const heading = Math.atan2(u.v.x,u.v.z) + turn*.96*dt;
      const speed = Math.hypot(u.v.x,u.v.z);
      u.v.x = Math.sin(heading)*speed; u.v.z = Math.cos(heading)*speed;
      u.bankTime -= dt;
    }
    u.yaw = Math.atan2(u.v.x,u.v.z);
    u.pitch = -Math.atan2(u.v.y,Math.hypot(u.v.x,u.v.z));
    u.roll += ((turn ? -.85*turn : Math.sin(u.t*.8)*.25)-u.roll)*(1-Math.exp(-4*dt));
  } else if (threat < 1) {
    const distance = Math.max(0,65*threat-span-3);
    const safeSpeed = Math.sqrt(2*34*distance);
    const speed = Math.hypot(u.v.x,u.v.z);
    const brake = Math.min(1,Math.max(safeSpeed,(u.approach ?? speed)-38*dt)/Math.max(.001,speed));
    u.v.x *= brake; u.v.z *= brake; u.approach = speed*brake;
    u.v.y += (36-u.v.y)*(1-Math.exp(-4*dt));
  } else u.approach = undefined;
  // A nose beyond the far parapet does not imply the tail has cleared.
  // Hold altitude above occupied roof cells until the footprint is clear.
  if (!jet && u.v.y < 0) {
    const extent = u.kind === 'heli' ? 9.6 : 5.8;
    to.copy(u.p); to.y -= 4-u.v.y*.3;
    if (wallSweep(W,u.p,to,extent) <= 1) u.v.y = 0;
  }
}

export function fly(army,u,dt,yaw) {
  const W = army.G.world;
  if (u.kind === 'jet' && !u.flying) u.yaw = Math.atan2(u.v.x,u.v.z);
  u.flying = true;
  pose(prev,u);
  avoid(W,u,dt);
  if (u.kind !== 'jet') {
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    u.yaw = yaw;
    u.pitch = clamp((u.v.x*sy + u.v.z*cy)*.011,-.4,.4);
    u.roll = clamp((u.v.x*cy - u.v.z*sy)*-.012,-.4,.4);
  }
  pose(next,u);
  planned.copy(u.p).addScaledVector(u.v,dt);
  let best = Infinity;
  for (const [x,y,z,radius] of probes[u.kind]) {
    from.set(x,y,z).applyQuaternion(prev).add(u.p);
    to.set(x,y,z).applyQuaternion(next).add(planned);
    const t = wallSweep(W,from,to,radius,obstacle);
    if (t < best) {
      best = t; hit.v = obstacle.v; hit.id = obstacle.id;
      point.lerpVectors(from,to,t);
    }
  }
  if (best > 1) { u.p.copy(planned); return true; }

  // A blade or wing can hit before the center. Stop on the incoming side.
  const safe = Math.max(0,best-.05/Math.max(.05,planned.distanceTo(u.p)));
  u.p.lerp(planned,safe);
  const damage = Math.max(3, Math.round(.009*u.v.lengthSq()));
  if (damage >= hit.v.hp[hit.id]) W.kill(hit.v,hit.id,side.copy(u.v).multiplyScalar(.14));
  else hit.v.hp[hit.id] -= damage;
  hit.v = obstacle.v = null;
  army.G.fx.sparks?.(point,12,26);
  army.G.fx.dust?.(point,8,2,12);
  army.kill(u,u); // An environmental crash never pays a player kill bonus.
  return false;
}
