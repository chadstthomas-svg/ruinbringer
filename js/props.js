// Street objects share the same failure thresholds and release momentum in
// both solvers. The collision envelope represents the trunk, never the leaves.
import * as THREE from 'three';
import { V3, clamp, rand } from './util.js';

const thresholds = { tree:22, lamp:14, signal:18, hydrant:26, manhole:32, shard:29 };
const q = new THREE.Quaternion(), inverse = new THREE.Quaternion(), e = new THREE.Euler();
const pos = V3(), dir = V3(), contact = V3(), local = V3(), size = V3(), velocity = V3(), spin = V3();
const m = new THREE.Matrix4(), color = new THREE.Color();
const pole = p => p.name==='lamp' || p.name==='signal';
const read = (to,v) => to.set(v.GetX(),v.GetY(),v.GetZ());

export function fixture(name) { return Object.hasOwn(thresholds,name); }

function rotation(p) {
  const r = p.h?.b.GetRotation();
  return r ? q.set(r.GetX(),r.GetY(),r.GetZ(),r.GetW()) : q.setFromEuler(e.set(...p.r));
}

function pose(p,rot) {
  m.compose(pos.set(p.x,p.y,p.z),rot,size.setScalar(p.s));
  p.mesh.setMatrixAt(p.i,m);
}

// Made while the world loads, so its shader is linked with the others. Built on
// first use it stopped the fight for about 200 ms at the first broken lamp. The
// color buffer has to exist too: it selects a different shader.
const REMNANTS = 192;
export function prepareBases(W) {
  if (W.bases) return W.bases;
  const geometry = new THREE.CylinderGeometry(.85,1,1,7);
  const mesh = new THREE.InstancedMesh(geometry,new THREE.MeshStandardMaterial({roughness:.86}),REMNANTS);
  mesh.setColorAt(0,color.setHex(0xffffff));
  mesh.count=0; mesh.frustumCulled=false; mesh.receiveShadow=mesh.castShadow=true;
  W.group.add(mesh);
  return W.bases={mesh,slots:[],cursor:0};
}

// A single instanced mesh for stumps, sheared posts and broken collars. Cap
// both total and local density. These marks never add bodies or grant credit.
function remnant(W,p,dx,dz) {
  const tree = p.name==='tree', lamp = pole(p);
  if (!tree && !lamp && p.name!=='hydrant') return;
  const cap = REMNANTS;
  const {mesh,slots}=prepareBases(W);
  const x=p.x,z=p.z, block=Math.floor(x/64)*4096+Math.floor(z/64);
  let count=0, first=-1;
  for (let i=0;i<slots.length;i++) if (slots[i].block===block) {
    count++;
    if (first<0 || slots[i].serial<slots[first].serial) first=i;
  }
  const serial=W.bases.cursor++;
  const i=count>=8 ? first : slots.length<cap ? slots.length : serial%cap;
  const h=(tree ? .76:lamp ? .62:.22)*p.s, w=(tree ? .44:lamp ? .16:.32)*p.s;
  const bend=lamp ? .54:tree ? .1:0;
  q.setFromAxisAngle(dir.set(dz,0,-dx),bend);
  pos.set(x+dx*h*Math.sin(bend)*.5,W.height(x,z)+h*Math.cos(bend)*.45,z+dz*h*Math.sin(bend)*.5);
  mesh.setMatrixAt(i,m.compose(pos,q,size.set(w,h,w)));
  mesh.setColorAt(i,color.setHex(tree?0x765039:lamp?0x393a3c:0x792f21));
  slots[i]={x,z,block,serial,offset:pos.y-W.height(x,z)};
  mesh.count=slots.length; mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
}

export function updateBases(W) {
  const bases=W.bases;
  if (!bases) return;
  const {slots,mesh}=bases;
  for(let i=0;i<slots.length;i++){
    const s=slots[i];
    mesh.instanceMatrix.array[i*16+13]=W.height(s.x,s.z)+s.offset;
  }
  mesh.instanceMatrix.needsUpdate=true;
}

// Advance an anchored sway in world space, even for a turned post. The origin
// stays planted. Loose litter leaves a short scrape at first contact.
export function stepFixture(W,p,dt) {
  if (p.sway) {
    const a=p.sway;
    a.time+=dt;
    const bend=a.time>.9 ? 0 : a.angle*Math.sin(14*a.time)*Math.exp(-5*a.time);
    rotation(p);
    q.premultiply(inverse.setFromAxisAngle(dir.set(a.z,0,-a.x),bend));
    pose(p,q);
    if (!bend) p.sway=null;
  }
  if (p.hot>0) {
    p.hot-=dt; p.puff-=dt;
    if (p.puff<=0 && p.h?.on!==false) {
      p.puff+=.2;
      m.fromArray(p.mesh.M,p.i*16);
      contact.fromArray(p.mesh.dents,p.i*4).applyMatrix4(m);
      const water=W.waterAt(contact.x,contact.z);
      if (water && water.y>contact.y) p.hot=0;
      else W.fx?.smoke?.(contact,Math.min(2,p.hot*.8),1,.085,2);
    }
  }
  if (p.scrape>0) {
    p.scrape-=dt;
    const floor=W.height(p.x,p.z);
    const vy=p.h ? W.phys.vy(p.h) : p.v[1];
    if (vy<=0 && p.y<=floor+.32*p.s) {
      if (!W.waterAt(p.x,p.z)) W.fx?.dust?.(contact.set(p.x,floor+.12,p.z),1.4,1,3);
      p.scrape=0;
    }
  }
}

function particles(W,p,x,z,power) {
  if (!W.fx?.add) return;
  const tree=p.name==='tree', crystal=p.name==='shard';
  const n=tree?Math.ceil(clamp(power*.45,3,14)):6;
  const col=tree?[.18,.32,.06]:crystal?[.09,.8,.7]:[.45,.31,.18];
  const y=p.y+(tree?5.1:crystal?2.8:.7)*p.s;
  for (let i=0;i<n;i++) {
    const forward=rand(4,10), lateral=rand(-2,2);
    W.fx.add(p.x+rand(-.45,.45),y+rand(-.3,.3),p.z+rand(-.45,.45),tree ? .48:.25,
      x*forward-z*lateral,rand(1,6),z*forward+x*lateral,0,tree?1.35:.55,tree?1.2:.2,
      tree?-6:-24,...col,.9,tree?0:2);
  }
}

// First contact only. Anchors keep resisting weak impulses, including the
// secondary kicks from nearby hydrants and pressure waves.
function sever(W,p,dx,dz,power) {
  p.anchored=false; p.sway=null;
  remnant(W,p,dx,dz);
  if (pole(p)) {
    p.mesh.setColorAt(p.i,color.setRGB(.17,.16,.15));
    rotation(p);
    local.set(dx,0,dz).applyQuaternion(inverse.copy(q).invert());
    p.mesh.dent(p.i,local.x,0,local.z,-p.opt.body.h);
    W.fx?.sparks?.(contact.set(p.x,p.y+.5,p.z),8,10);
  }
  if (p.name==='tree' || p.name==='shard') particles(W,p,dx,dz,power);
  if (p.name==='manhole') p.blown=true;
  if (p.name==='tree' || pole(p)) {
    // Stage the first few degrees at the pivot before Jolt takes over.
    q.setFromAxisAngle(dir.set(dz,0,-dx),.12).multiply(inverse.setFromEuler(e.set(...p.r)));
    e.setFromQuaternion(q); p.r[0]=e.x;p.r[1]=e.y;p.r[2]=e.z;
    if (p.h) W.phys.pose(p.h,p.x,p.y,p.z,q);
    pose(p,q);
  }
}

function launch(W,p) {
  const h=p.h || (W.phys && p.opt.body && W.body(p,false));
  velocity.clampLength(0,80); spin.clampLength(0,11);
  p.v ||= new Array(6); velocity.toArray(p.v);spin.toArray(p.v,3);
  p.t=0; p.st=h?0:1;
  if (h) W.phys.setMotion(h,velocity,spin);
}

export function liftCover(W,p) {
  if (p.released || p.h?.on===false) return;
  p.blown=p.released=true; p.anchored=false;
  velocity.set(rand(-5,5),rand(24,38),rand(-5,5));
  spin.set(rand(-7,7),rand(-7,7),rand(-7,7));
  launch(W,p);
}

export function hitFixture(W,p,c,r,push,dmg,credit=true) {
  if (p.name==='hole' || p.h?.on===false || !(dmg>0)) return;
  const b=p.opt.body, s=p.s;
  const w=b?.w ?? (b?.r ? b.r*2 : 1), l=b?.l ?? w, h=b?.h ?? 1;
  const rigid=p.h?.b;
  if (rigid) {
    read(pos,rigid.GetPosition());
    p.x=pos.x;p.y=pos.y;p.z=pos.z;
  } else pos.set(p.x,p.y,p.z);
  rotation(p);
  local.subVectors(c,pos).applyQuaternion(inverse.copy(q).invert()).divideScalar(s);
  const bottom=(p.name==='rock'||b?.k==='tube') ? -h*.5 : 0;
  contact.set(clamp(local.x,-w/2,w/2),clamp(local.y,bottom,bottom+h),clamp(local.z,-l/2,l/2));
  const distance=contact.distanceTo(local)*s;
  if (distance>=r) return;
  const power=Math.min(120,dmg*(1-distance/r));
  dir.set(p.x-c.x,0,p.z-c.z);
  if (push) dir.addScaledVector(pos.set(push.x,0,push.z),.16);
  if (dir.lengthSq()<.0001) dir.set(Math.cos(p.r[1]),0,Math.sin(p.r[1]));
  dir.normalize();
  const dx=dir.x,dz=dir.z;
  if (p.anchored) {
    if (power < thresholds[p.name]*Math.sqrt(s)) {
      if (pole(p) || p.name==='tree') {
        if (!p.sway && p.name==='tree') particles(W,p,dx,dz,power);
        if (!p.sway || p.sway.time>.16) p.sway={time:0,x:dx,z:dz,angle:.075+power*.008};
      }
      return;
    }
    sever(W,p,dx,dz,power);
  }
  if (p.name==='rock' && power<8) return;
  if (rigid) {
    read(velocity,rigid.GetLinearVelocity());read(spin,rigid.GetAngularVelocity());
  } else if (p.st===1) {
    velocity.fromArray(p.v);spin.fromArray(p.v,3);
  } else {
    velocity.set(0,0,0);spin.set(0,0,0);
  }
  if (!p.released) {
    if (p.name==='rock') particles(W,p,dx,dz,power);
    if (p.name==='bench' || p.name==='kit') p.scrape=2;
    W.fx?.dust?.(contact.set(p.x,p.y+.1,p.z),Math.min(4,1+.04*power),1,4);
    p.released=true;
    if (credit) {
      p.struck=true;
      W.killedProps=(W.killedProps||0)+1;
    }
    p.opt.onHit?.(p);
  }
  const kick=power/Math.sqrt(s);
  let speed,lift,roll;
  if (pole(p) || p.name==='tree') {
    // Begin with tangential centre-of-mass velocity about the base.
    roll=Math.min(6,1+kick*(pole(p) ? .088:.058));
    speed=roll*(h*s*.28+.1); lift=kick*(pole(p) ? .04:.065);
  } else if (p.name==='rock' || p.name==='shard') {
    speed=kick*(p.name==='rock' ? .11:.17); lift=speed*.22;
    roll=speed/Math.max(.5,h*s*.5);
  } else if (p.name==='hydrant' || p.name==='manhole') {
    speed=kick*.28; lift=kick*(p.name==='hydrant' ? .42:.53);roll=speed*.6;
  } else {
    const mass=Math.max(.1,(b?.m ?? .3)*s*s*s);
    speed=power*.22/Math.pow(mass,.4);
    lift=Math.max(0,speed-5)*.5;
    roll=speed/Math.max(1,h*s);
  }
  velocity.addScaledVector(dir.set(dx,0,dz),speed); velocity.y+=lift;
  spin.x+=dz*roll;spin.z-=dx*roll;
  launch(W,p);
  if (credit && p.boom) dent(W,p,c,power);
}

// Dent in local space so the crease and the smoke source follow the shell.
// Nearby copies share geometry and the atlas, never the damage record.
export function dent(W,p,c,power) {
  if (!(power>8) || p.burnt) return;
  rotation(p);
  const b=p.opt.body;
  const w=(b?.w??1)*.5, l=(b?.l??1)*.5, h=b?.h??1;
  local.subVectors(c,pos.set(p.x,p.y,p.z)).applyQuaternion(inverse.copy(q).invert()).divideScalar(p.s);
  const xFace=Math.abs(local.x/w)>Math.abs(local.z/l);
  local.set(xFace?Math.sign(local.x)*w:clamp(local.x,-w,w),clamp(local.y,h*.25,h*.78),
    xFace?clamp(local.z,-l,l):(Math.sign(local.z)||1)*l);
  const radius=clamp(Math.min(w,l)*1.7,.45,2.4)*clamp(power/20,.65,1);
  p.mesh.dent(p.i,local.x,local.y,local.z,radius);
  if (power<=30) return;
  p.burnt=true;
  p.mesh.setColorAt(p.i,color.setRGB(.035,.03,.028));
  p.hot=4; p.puff=.12;
  W.fx?.boom?.(contact.copy(local).multiplyScalar(p.s).applyQuaternion(q).add(pos),5);
}

// A shallow edit carries the root with the surface. Loss of an entire
// footing frees it once without a second explosion or combat reward.
export function support(W,p) {
  const y=W.height(p.x,p.z);
  if (p.name==='hole' || p.anchored) {
    if (p.anchored && p.y-y>1.2*p.s) {
      hitFixture(W,p,V3(p.x,p.y,p.z),3,null,thresholds[p.name]*Math.sqrt(p.s)+1,false);
    } else if (p.y!==y) {
      p.y=y;
      rotation(p);
      pose(p,q);
      if (p.h) W.phys.pose(p.h,p.x,p.y,p.z,q);
    }
  } else if (!p.h && !p.st && Math.abs(y-p.y)>.16) {
    p.t=0; p.st=1; p.v=[0,0,0,0,0,0];
  }
}

// Vertical extent of the rotated collision box, measured from the mesh
// origin. A fallen lamp lies along the road rather than balancing on its base.
export function fixtureFloor(p,ground) {
  const b=p.opt.body;
  if (!b) return ground;
  m.makeRotationFromEuler(e.set(...p.r));
  const k=m.elements, w=b.w??2*b.r, l=b.l??w;
  const extent=(Math.abs(k[1])*w+Math.abs(k[5])*b.h+Math.abs(k[9])*l)*.5;
  const offset=(p.name==='rock' || b.k==='tube') ? 0 : k[5]*b.h*.5;
  return ground+(extent-offset)*p.s;
}
