// Node 26.15.0, three@0.186.1 and jolt-physics@1.0.0. Run against a trusted checkout.
// node impact-gate.mjs <game path> [--record]   (#66, adapted from Building checks.mjs)
import {registerHooks} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Scene,BoxGeometry,Vector3} from 'three';
import assert from 'node:assert/strict';
const root=process.argv[2];
if(!root) throw Error('Pass a game checkout path');
const three=import.meta.resolve('three'),jolt=process.env.RUIN_JOLT_FILE?pathToFileURL(resolve(process.env.RUIN_JOLT_FILE)).href:new URL('node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js',import.meta.url).href;
registerHooks({resolve(s,c,n){const url=s==='three'?three:s.includes('cdn.jsdelivr.net/npm/jolt-physics@1.0.0/')?jolt:null;return url?{url,shortCircuit:true}:n(s,c)}});
const mod=k=>import(pathToFileURL(resolve(root,'js',k+'.js')).href);
const {World,Volume,GRAV}=await mod('destruct'),{STYLE}=await mod('materials'),{loadJolt,joltInfo}=await mod('physics');
assert(await loadJolt(),'Jolt unavailable');
const failures=[],check=(ok,label)=>{if(!ok)failures.push(label)};
const dt=1/60,round=x=>+x.toFixed(3),xyz=p=>p.toArray().map(round);
const block=(x,y,nx,ny,nz,style=STYLE.STONE)=>new Volume(x,y,0,nx,ny,nz,style,.6,true);
function run(test){
 const random=Math.random;
 let seed=1;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const w=new World(new Scene(),{phys:260,slabs:130,debris:900});
 const untracked=fn=>{const saved=seed;fn();seed=saved};
 try{return test(w,untracked)}finally{Math.random=random;w.dispose()}
}
// Capture only positive probes in the first frame that reaches the target.
function first(w,target,hz=60){
 const solid=w.solid.bind(w),points=[],events=[];
 let hinge;
 w.solid=(x,y,z,...args)=>{
  if(!solid(x,y,z,...args))return false;
  if(w.hit.v===target){
   const h=w.bodies[0]?.hinge;
   if(!points.length&&h)hinge={pivot:h.p.clone(),omega:h.axis.clone().multiplyScalar(h.wa)};
   points.push(new Vector3(x,y,z));
  }
  return true;
 };
 w.onImpact=(p,speed,n,o)=>events.push({p:p.clone(),speed,n,o});
 for(let frame=1;frame<=hz*5;frame++){
  events.length=0;w.update(1/hz);
  if(target?points.length:events.length)return {frame,points,events,hinge};
 }
 throw Error('Fixture did not collide');
}
const tower=[30,60,120].flatMap(hz=>[false,true].map(jolt=>run((w,untracked)=>{
 const src=block(0,0,6,24,6),wall=block(50,0,5,24,8),name=(jolt?'Jolt':'fallback')+' '+hz+'Hz';
 const b=w.add([src]);w.add([wall]);
 let tags=0;
 // Keep Three's extra witness UUIDs out of the seeded tower sequence.
 untracked(()=>w.propSet('car',new BoxGeometry(2,1.5,4),[{x:24,z:0}],{body:{k:'car',w:2,h:1.5,l:4,m:1.5},onHit(){tags++}}));
 const car=w.props[0];
 if(jolt){w.startPhysics();assert(car.h?.on)}
 for(let i=2;i<6;i++)for(let k=0;k<6;k++)w.kill(src,src.idx(i,2,k));
 const {frame,points,events,hinge}=first(w,wall,hz);
 assert.equal(events.length,1);const {p,n,speed,o}=events[0];
 assert(o.b===b&&hinge&&points.length>=4);
 const center=points.reduce((a,q)=>a.add(q),new Vector3()).divideScalar(points.length);
 const u=hinge.omega.cross(center.clone().sub(hinge.pivot));
 check(p.distanceTo(center)<1.6,name+' impact location');
 check(speed>=u.x-1&&speed<=u.length()+1,name+' closing speed');
 check(n===points.length,name+' single count');
 const carSpeed=jolt?car.h.b.GetLinearVelocity().Length():Math.hypot(...(car.v?.slice(0,3)??[]));
 check(!tags&&!w.killedProps&&carSpeed<.5&&!car.st,name+' street witness');
 return {name,frame,probes:points.length,hits:n,center:xyz(center),reported:xyz(p),normal:round(u.x),magnitude:round(u.length()),speed:round(speed),tags,carSpeed:round(carSpeed)};
})));
// Same stone projectile and trajectory, changing only the target material.
const graze=['GLASS','STONE','SAND','ROCK'].map(key=>run(w=>{
 const src=block(0,40,2,2,2),wall=block(10.01,0,2,24,20,STYLE[key]),hp=wall.hp[0];
 const b=w.add([src]);w.add([wall]);w.detach(b,[[src,0]],0,0);
 w.bodies[0].vel.set(7,0,15);
 const {points}=first(w,wall);
 const damage=wall.hp.reduce((n,q)=>n+hp-q,0);
 return {key,hp,probes:points.length,damage,partial:wall.hp.filter(q=>q&&q<hp).length,fraction:round(damage/(points.length*hp))};
}));
assert(graze.every(g=>g.probes===graze[0].probes));
check(graze.slice(1).every((g,i)=>g.fraction<graze[i].fraction),'material strength');
check(graze.some(g=>g.partial),'sublethal damage');
// A weak hit on an intact wall can slide along the face. Interior grid
// seams should not behave like extra walls and absorb all sideways motion.
const slides=[30,60,120].flatMap(hz=>[false,true].map(jolt=>run(w=>{
 const src=block(0,40,2,2,2),wall=block(10.01,0,2,24,20);
 const b=w.add([src]);w.add([wall]);if(jolt)w.startPhysics();
 w.detach(b,[[src,0]],0,0);
 const o=w.bodies[0];o.vel.set(7,0,15);
 for(let i=0;i<hz*.85;i++)w.update(1/hz);
 const damage=wall.hp.reduce((n,q)=>n+90-q,0);
 check(o.n===8&&o.vel.x<0&&o.vel.z>14&&damage>0&&wall.alive===wall.n,'sliding contact '+hz+' Jolt '+jolt);
 return {hz,jolt,velocity:xyz(o.vel),cells:o.n,damage};
})));
// Tilt +X edge down 18 degrees. Only that edge can strike on the first tick of contact.
const ground=run(w=>{
 const slab=block(0,8,6,3,4),b=w.add([slab]);w.detach(b,[[slab,0]],0,0);
 const o=w.bodies[0];o.sag=null;o.quat.setFromAxisAngle(new Vector3(0,0,1),-Math.PI/10);o.vel.y=-22;
 const edge=new Vector3(12.5,-4,0).applyQuaternion(o.quat);edge.y=0;
 const kicks=[],hitProps=w.hitProps.bind(w);
 w.hitProps=(p,...args)=>{kicks.push(p.clone());return hitProps(p,...args)};
 const {frame,events}=first(w,null);assert.equal(events.length,1);
 const {p,speed,n}=events[0];
 check(p.distanceTo(edge)<2,'ground location');check(n===4,'ground count');
 check(Math.abs(speed-22-GRAV*dt*frame)<1,'ground speed');
 check(kicks.length===1&&kicks.every(c=>c.distanceTo(edge)<2),'ground kick origin');
 return {frame,hits:n,edge:xyz(edge),reported:xyz(p),kicks:kicks.map(xyz),speed:round(speed)};
});
assert.equal(joltInfo().bodies,0);
console.log(JSON.stringify({tower,graze,slides,ground,failures}));
if(!process.argv.includes('--record'))assert.equal(failures.length,0,failures.join(', '));
