// Short-lived combat debris. Reuse a bounded set of transforms and one
// instance batch per part. Only the tank hull can block line of fire.
import * as T from 'three';
import { V3, rand, clamp } from './util.js';
import { plainMaterial } from './materials.js';
import { salvageGeometry } from './machine-detail.js';
import { trackPlane } from './tracks.js';
import { wallSweep } from './clearance.js';

const M = new T.Matrix4(), euler = new T.Euler(0,0,0,'YXZ');
const rotation = new T.Quaternion(), target = new T.Quaternion(), delta = new T.Quaternion();
const offset = V3(), old = V3(), axis = V3(), size = V3(), floor = {};
const limits = { hull:12, turret:12, wing:16 };

function lease(batch) {
  let f = batch.free.pop();
  if (!f && batch.items.length === batch.limit) f = batch.items.shift();
  if (!f) f = {p:V3(),v:V3(),q:new T.Quaternion(),spin:V3()};
  f.age = 0; f.scale = 1.15; f.wet = false; f.rest = false; f.struck = false;
  batch.items.push(f);
  return f;
}

export class Wreckage {
  constructor(G) {
    this.G = G;
    this.batches = {};
    const geometries = salvageGeometry();
    for (const [name,limit] of Object.entries(limits)) {
      const material = plainMaterial({surf:'paint',color:0x99877c,roughness:.92,metalness:.32,side:T.DoubleSide});
      const mesh = new T.InstancedMesh(geometries[name],material,limit);
      mesh.frustumCulled = false; mesh.castShadow = true; mesh.count = 0;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      G.scene.add(mesh);
      this.batches[name] = {mesh,items:[],free:[],limit};
    }
    G.world.wrecks = this.batches.hull.items;
  }

  release(u) {
    const G = this.G, tank = u.kind === 'tank';
    rotation.setFromEuler(euler.set(u.pitch,u.yaw,u.roll));
    if (tank) {
      const f = lease(this.batches.hull);
      f.p.copy(u.p); f.v.copy(u.v); f.q.copy(rotation);
      f.spin.copy(u.spin || axis.set(0,0,0));
      f.life = u.flooded ? 4 : 18;
      if (!u.flooded) {
        const lid = lease(this.batches.turret);
        lid.q.copy(rotation); lid.life = 7;
        offset.set(0,2.35*1.15,0).applyQuaternion(rotation);
        lid.p.copy(u.p).add(offset);
        lid.v.crossVectors(f.spin,offset).add(u.v).add(axis.set(rand(-3,3),rand(7,12),rand(-4,2)));
        lid.spin.copy(f.spin).add(axis.set(1.8,rand(-2,2),-.7));
      }
    } else if (u.kind === 'jet') {
      for (const sign of [-1,1]) {
        const wing = lease(this.batches.wing);
        wing.life = 4;
        wing.q.copy(rotation);
        if (sign<0) wing.q.multiply(delta.setFromAxisAngle(axis.set(0,0,1),Math.PI));
        wing.p.copy(u.p).add(offset.set(5*sign,0,-2).applyQuaternion(rotation));
        wing.v.copy(u.v).add(axis.set(9*sign,rand(-5,4),-6).applyQuaternion(rotation));
        wing.spin.set(rand(-2,2),rand(-1,1),sign*4);
      }
    }
    // Preserve vertical speed on a diving kill and carry forward momentum.
    for (let i=0; i<6; i++) {
      offset.set(rand(-1.4,1.4),tank ? 1.3 : 0,rand(-2,2)).applyQuaternion(rotation).add(u.p);
      G.world.chunk(offset.x,offset.y,offset.z,u.v.x+rand(-8,8),u.v.y+rand(-4,8),
        u.v.z+rand(-8,8),rand(.65,1.45),3);
    }
  }

  update(dt) {
    const {world:W,fx} = this.G;
    for (const [name,batch] of Object.entries(this.batches)) {
      const {items,free,mesh} = batch, hull = name==='hull';
      for (let i=items.length-1; i>=0; i--) {
        const f = items[i];
        f.age += dt;
        if (f.age >= f.life) { free.push(items.splice(i,1)[0]); continue; }
        const p=f.p, v=f.v;
        old.copy(p);
        const speed = f.spin.length();
        if (speed>.001) f.q.premultiply(delta.setFromAxisAngle(axis.copy(f.spin).divideScalar(speed),speed*dt));
        v.y -= 17*dt;
        p.addScaledVector(v,dt);
        if (v.lengthSq()>4) {
          const t = wallSweep(W,old,p,hull ? .9 : .35);
          if (t<=1) {
            p.lerpVectors(old,p,Math.max(0,t-.02));
            v.x *= -.18; v.z *= -.18;
            if (!f.struck) { fx.sparks?.(p,9,12); f.struck = true; }
          }
        }
        const water = W.waterAt(p.x,p.z);
        if (water && water.d>.4 && p.y < water.y) {
          if (!f.wet) {
            f.wet = true;
            fx.ring?.(axis.set(p.x,water.y,p.z),3,12,14,3,[.65,.8,.9]);
            if (water.d>2.5) f.life = Math.min(f.life,f.age+4);
          }
          v.multiplyScalar(Math.exp(-2.7*dt));
        }
        const yaw = euler.setFromQuaternion(f.q,'YXZ').y;
        const surface = hull ? trackPlane(W,p,yaw,floor).height : W.height(p.x,p.z)+(name==='turret' ? .6 : .18);
        if (p.y <= surface) {
          if (!f.rest && !f.wet && v.y < -6) {
            fx.dust?.(p,hull ? 9 : 4,2,12);
            fx.sparks?.(p,6,10);
          }
          p.y = surface; f.rest = true;
          v.y = v.y < -6 ? -v.y*.18 : 0;
          v.multiplyScalar(Math.exp(-5*dt)); f.spin.multiplyScalar(Math.exp(-7*dt));
          target.setFromEuler(euler.set(hull ? floor.pitch : 0,yaw,hull ? floor.roll : 0));
          f.q.slerp(target,1-Math.exp(-8*dt));
        } else f.rest = false;
        // Shrinking the visible object also shrinks its ray blocker.
        f.scale = 1.15*clamp((f.life-f.age)/1.5);
        size.setScalar(f.scale);
        mesh.setMatrixAt(i,M.compose(p,f.q,size));
      }
      if (items.length || mesh.count) mesh.instanceMatrix.needsUpdate = true;
      mesh.count = items.length;
    }
  }

  dispose() {
    if (this.G.world.wrecks === this.batches.hull.items) this.G.world.wrecks = null;
    for (const {mesh,items,free} of Object.values(this.batches)) {
      this.G.scene.remove(mesh);
      mesh.geometry.dispose(); mesh.material.dispose(); mesh.dispose();
      items.length = free.length = 0;
    }
  }
}
