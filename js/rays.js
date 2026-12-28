import { V3, clamp } from './util.js';
import { newHit } from './strike.js';

const offset=V3(), edgeA=V3(), edgeB=V3(), nearA=V3(), nearB=V3();
const probe=V3(), hit=newHit();
export function clearLine(W,p,q) {
  const n=probe.subVectors(q,p).length();
  return n<1e-5 || W.trace(p,probe.multiplyScalar(1/n),n,0,hit)>=n-1e-5;
}

// Distance between the *visible* finite centre lines, including anti-parallel
// or unequal lengths. The connecting span and the actual clash axis need
// clearance even if beam radii overlap across a thin screen.
export function meet(W,a,b) {
  const p=a.origin,q=b.origin;
  if (!p || !q || !a.end || !b.end) return false;
  const aa=edgeA.subVectors(a.end,p).lengthSq();
  const bb=edgeB.subVectors(b.end,q).lengthSq();
  if (aa<1e-6 || bb<1e-6 || offset.subVectors(p,q).lengthSq()<2500) return false;
  const ab=edgeA.dot(edgeB), ax=edgeA.dot(offset), bx=edgeB.dot(offset);
  if (ab>-.86*Math.sqrt(aa*bb) || ax>-.9*Math.sqrt(aa*offset.lengthSq()) || bx<.9*Math.sqrt(bb*offset.lengthSq())) return false;
  const det=aa*bb-ab*ab;
  let s=det>aa*bb*1e-9 ? clamp((ab*bx-bb*ax)/det) : 0;
  const t=clamp((bx+ab*s)/bb);
  s=clamp((ab*t-ax)/aa);
  nearA.copy(p).addScaledVector(edgeA,s);
  nearB.copy(q).addScaledVector(edgeB,t);
  return nearA.distanceToSquared(nearB)<=(a.radius+b.radius)**2 && clearLine(W,nearA,nearB) && clearLine(W,p,q);
}

// Boss.near measures the exact distance to its boxes, live parts and legs,
// plus the combat radius. Advance by the available surface clearance so a
// short crossing or grazing shot cannot step straight past a weapon.
export function machineContact(machine,origin,axis,length,radius) {
  let t=0;
  for (let n=0;n<64 && t<=length;n++) {
    const gap=machine.near(probe.copy(origin).addScaledVector(axis,t))-machine.plan.rad-radius;
    if (gap<.001) return t;
    t+=gap;
  }
  return Infinity;
}

const disposed = new WeakSet();
export function dropOrb(o) {
  if (!o || disposed.has(o)) return;
  disposed.add(o);
  o.removeFromParent();
  o.geometry.dispose();
  o.material.dispose();
}
