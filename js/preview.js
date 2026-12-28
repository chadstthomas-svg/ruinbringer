// Character portraits and transformations share sight lines. Only discard
// intervening instances from this frame's render lists, never gameplay cover.
import * as T from 'three';
import {wallSweep} from './clearance.js';

const samples = ['head','chest','armL','armR'];
const points = samples.map(()=>new T.Vector3());
const ray = new T.Ray(), hit = new T.Vector3(), mid = new T.Vector3();
const mat = new T.Matrix4(), aim = new T.Vector3(), trial = new T.Vector3();
const offsets = [0,.14,-.14,.32,-.32,.53,-.53,.77,-.77];
const boxes = [];
let count = 0;

function prepare(w,p,radius) {
  for (let i=0; i<samples.length; i++) p.body.b[samples[i]].getWorldPosition(points[i]);
  // The arm joints are the wing roots on flying rigs. Widen the test around
  // the face and shoulders to catch a pole crossing the eye between samples.
  const margin = Math.min(1.6,p.plan.h*.052);
  count = 0;
  for (const prop of w.props) {
    const mesh = prop.mesh, o = prop.i*16, M = mesh.M;
    if (!M?.[o+15]) continue;
    const limit = radius+mesh.rad*prop.s;
    if (Math.abs(M[o+12]-p.pos.x)>limit || Math.abs(M[o+14]-p.pos.z)>limit) continue;
    if (!mesh.geo.boundingBox) mesh.geo.computeBoundingBox();
    const record = boxes[count++] ??= {bounds:new T.Box3()};
    record.prop = prop;
    record.bounds.copy(mesh.geo.boundingBox).applyMatrix4(mat.fromArray(M,o)).expandByScalar(margin);
  }
}

function obstructs(bounds,eye) {
  ray.origin.copy(eye);
  if (bounds.containsPoint(eye)) return true;
  for (const point of points) {
    ray.direction.subVectors(point,eye).normalize();
    if (ray.intersectBox(bounds,hit) && eye.distanceToSquared(hit)<eye.distanceToSquared(point)) return true;
  }
  return false;
}

function score(w,eye,h) {
  let cost = 0;
  for (const point of points) {
    if (wallSweep(w,eye,point,.016*h)<1) cost+=100;
    for (let step=1; step<6; step++) {
      mid.lerpVectors(eye,point,step/6);
      if (mid.y<w.height(mid.x,mid.z)+.2) {cost+=100;break;}
    }
  }
  for (let i=0;i<count;i++) if (obstructs(boxes[i].bounds,eye)) cost++;
  return cost;
}

// Use an off-axis lens so the roster can sit beside the fighter without
// tilting the skyline or pointing the camera away from the selected face.
export function portrait(g,p,cam,quiet) {
  const w = g.world, h = p.plan.h, narrow = innerWidth<=560, phase = quiet ? 0 : g.time;
  const arc = Math.sin(phase*.12)*(w.kind==='city' ? .14 : .65);
  const phone = g.phone, vertical = phone && innerWidth<=innerHeight;
  const sheet = vertical && !!document.getElementById('menu').dataset.pane;
  const framing = phone ? (vertical ? (sheet?.225:.51) : .66) : narrow ? .257 : innerHeight<650 || p.plan.fly ? .48 : .535;
  const radius = h/(2*Math.tan(cam.fov*Math.PI/360)*framing);
  const lens = p.pos.y+h*(.43+Math.sin(phase*.11)*.045);
  prepare(w,p,radius+h);
  let best=Infinity;
  for (const angle of offsets) {
    const yaw = p.yaw+arc+angle;
    trial.set(p.pos.x+Math.sin(yaw)*radius,lens,p.pos.z+Math.cos(yaw)*radius);
    trial.y = Math.max(trial.y,w.height(trial.x,trial.z)+3);
    const cost = score(w,trial,h);
    if (cost<best) {
      best=cost;
      cam.position.copy(trial);
      if (!cost) break;
    }
  }
  cam.lookAt(aim.copy(p.pos).setY(p.pos.y+h*.52));
  const x = phone ? (vertical?.5:.728) : narrow ? .5 : Math.max(.635,Math.min(.75,.53+172/innerWidth));
  const y = phone ? (vertical?(sheet?.205:.424):.49) : narrow ? .203 : .315;
  cam.setViewOffset(innerWidth,innerHeight,(.5-x)*innerWidth,(.5-y)*innerHeight,innerWidth,innerHeight);
  cam.updateMatrixWorld();
}

// Herd.cull packs each visible instance from its source matrix. Clear the
// occupancy word only while packing. The next regular cull rebuilds the
// affected herds even if the camera has barely moved.
export function framePortrait(g,menu,cut,inside) {
  const w=g.world, p=g.player, cam=g.camera, eye=cam.position;
  if (!menu) prepare(w,p,eye.distanceTo(p.pos)+p.plan.h);
  const hidden = [];
  for (let i=0;i<count;i++) {
    const b=boxes[i];
    if (obstructs(b.bounds,eye)) hidden.push(b.prop);
    b.prop=null;
  }
  const block={};
  for (const point of points) {
    if (wallSweep(w,eye,point,.01*p.plan.h,block)<1) {
      const v=block.v;
      inside.set(v.x,v.z,v.W/2+1,v.D/2+1);
      cut.set(p.pos.x,p.pos.y+p.plan.h*.55,p.pos.z,p.plan.h*.5);
      break;
    }
  }
  try {
    for (const q of hidden) {q.mesh.M[q.i*16+15]=0; q.mesh.dirty=true;}
    w.cull(cam,menu ? null : p,g.renderer,g.fighters);
  } finally {
    for (const q of hidden) {q.mesh.M[q.i*16+15]=1; q.mesh.dirty=true;}
  }
}
