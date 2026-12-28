// Handoff 72. Run with Node 26.15, three@0.186.1 and jolt-physics@1.0.0.
// node momentum-gate.mjs <trusted game directory> [--record]
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as T from 'three';
const root=process.argv[2];if(!root)throw Error('Provide a trusted game checkout');
const three=import.meta.resolve('three'),jolt=process.env.RUIN_JOLT_FILE?
 pathToFileURL(resolve(process.env.RUIN_JOLT_FILE)).href:new URL('node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js',import.meta.url).href;
registerHooks({resolve(s,c,next){
 const url=s==='three'?three:s.startsWith('three/addons/')?new URL('../examples/jsm/'+s.slice(13),three).href:
  s.includes('cdn.jsdelivr.net/npm/jolt-physics@1.0.0/')?jolt:null;
 return url?{url,shortCircuit:true}:next(s,c);
}});
globalThis.location={search:''};
const load=k=>import(pathToFileURL(resolve(root,'js',k+'.js')).href);
const {World,Volume}=await load('destruct'),{STYLE}=await load('materials'),{CARS,carBody,busGeo,truckGeo}=await load('models');
const {loadJolt,joltInfo}=await load('physics');assert(await loadJolt());
const V=(...a)=>new T.Vector3(...a),rd=x=>+x.toFixed(4),read=v=>V(v.GetX(),v.GetY(),v.GetZ());
const models=Object.fromEntries(Object.keys(CARS).map(k=>[k,[carBody(k),CARS[k].geo]]));
models.truck=[{k:'car',w:2.5,h:3.5,l:8.8,m:7,buoy:1.15},truckGeo];
models.bus=[{k:'car',w:2.7,h:3.1,l:11.4,m:9,buoy:1.15},busGeo];
const solvers=['simple','jolt'],faces={side:V(-8,0,0),front:V(0,0,8),roof:V(0,8,0)};
const controlled=fn=>{const random=Math.random;try{Math.random=()=>.5;return fn()}finally{Math.random=random}};
function fixture(solver,model,opts,test){
 const w=new World(new T.Scene(),{debris:64,phys:130,slabs:12});
 try{
  let callbacks=0;
  const body={...models[model][0],...opts.body};
  w.propSet(model,models[model][1](),[{x:0,z:0,r:opts.yaw||0}],{body,boom:true,onHit(){callbacks++}});
  let wall;
  if(opts.screen){
   wall=new Volume(-4,0,0,1,4,5,STYLE.STONE,.6,true);
   w.add([wall]);
  }
  if(solver==='jolt')w.startPhysics();
  const p=w.props[0],b=p.h?.b;
  assert.equal(!!b,solver==='jolt');
  if(opts.screen==='breached'){
   // Open the three center bays during this update, leaving a standing frame.
   for(let j=0;j<3;j++)for(let k=1;k<=3;k++)w.kill(wall,wall.idx(0,j,k));
  }
  const com=()=>b?read(b.GetCenterOfMassPosition()):V(0,.1+.28*body.h,0)
    .applyEuler(new T.Euler(...p.r)).add(V(p.x,p.y,p.z));
  const linear=()=>b?read(b.GetLinearVelocity()):V(...(p.v||[0,0,0]));
  const angular=()=>b?read(b.GetAngularVelocity()):V(...(p.v?.slice(3)||[0,0,0]));
  const hit=(offset,dmg,push)=>controlled(()=>w.hitProps(com().add(offset),16,push||null,dmg));
  const out=test({w,p,body,linear,angular,hit,com});
  return {...out,credit:w.killedProps||0,callbacks};
 }finally{w.dispose()}
}
const once=r=>r.credit===1&&r.callbacks===1;
const finite=r=>Object.values(r).every(x=>typeof x!=='number'||Number.isFinite(x));
const launches=[];
for(const solver of solvers)for(const model of Object.keys(models))for(const [face,offset] of Object.entries(faces)){
 let prev=0;
 for(const strength of [32,80]){
  const r=fixture(solver,model,{},({hit,body,linear,angular,com})=>{
   const height=rd(com().y);hit(offset,strength);const v=linear();
   return {solver,model,face,strength,mass:body.m,height,v:v.toArray().map(rd),
    away:rd(-offset.dot(v)/offset.length()),speed:rd(v.length()),yaw:rd(angular().y)};
  });
  r.pass=finite(r)&&once(r)&&r.away>prev+.01&&r.speed<=160.001&&Math.abs(r.yaw)<.05;
  prev=r.away;launches.push(r);
 }
}
// Vary mass alone without changing the exposed panel, blast radius or pose.
const controls=[];
for(const solver of solvers){
 for(const [face,offset] of Object.entries(faces)){
  const speed=[1.2,2.4,7].map(m=>fixture(solver,'sedan',{body:{m}},({hit,linear})=>{
   hit(offset,32);return {speed:rd(linear().length())};
  }).speed);
  controls.push({solver,kind:'mass',face,speed,pass:speed[0]>speed[1]&&speed[1]>speed[2]&&speed[2]>0});
 }
 const orientation=[0,Math.PI/2].map(yaw=>fixture(solver,'sedan',{yaw},({hit,linear})=>{
  hit(faces.side,32);return {away:rd(linear().x)};
 }).away);
 controls.push({solver,kind:'exposed area',orientation,pass:orientation[0]>orientation[1]&&orientation[1]>0});
 const spin=[-.36,0,.36].map(k=>fixture(solver,'sedan',{yaw:.67},({hit,angular,body})=>{
  hit(V(-8,0,k*body.l).applyAxisAngle(V(0,1,0),.67),80);return {yaw:rd(angular().y)};
 }).yaw);
 controls.push({solver,kind:'offset torque',spin,pass:Math.abs(spin[1])<.05&&spin[0]*spin[2]<-.01});
 const [clear,blocked,reopened]=[null,'intact','breached'].map(screen=>fixture(solver,'sedan',{screen},({hit,linear})=>{
  hit(faces.side,80);return {speed:rd(linear().length())};
 }).speed);
 controls.push({solver,kind:'screen',clear,blocked,reopened,pass:clear>0&&blocked<clear*.95&&Math.abs(clear-reopened)<.01});
 const capped=fixture(solver,'sedan',{},({hit,linear,angular})=>{
  hit(V(-8,0,1),1e6,V(1e6,0,0));return {speed:rd(linear().length()),spin:rd(angular().length())};
 });
 controls.push({solver,kind:'extreme',...capped,pass:finite(capped)&&capped.speed>0&&capped.speed<=160.001&&once(capped)});
 for(const timing of ['immediate','descending'])for(const sign of [1,-1]){
  const r=fixture(solver,'sedan',{},({w,hit,linear})=>{
   hit(faces.side,80);
   let steps=0;
   while(timing==='descending'&&linear().y>=0&&steps<300){w.update(1/60);steps++}
   const before=linear();hit(V(-8*sign,0,0),16);
   return {solver,kind:'repeat',timing,sign,steps,before:rd(before.x),after:rd(linear().x)};
  });
  r.pass=once(r)&&r.steps<300&&r.before>0&&(r.after-r.before)*sign>.01;
  controls.push(r);
 }
}
// Direct shockwaves enter through Phys.kick, bypassing damage and score.
for(const [face,offset] of Object.entries(faces)){
 const samples=[1.2,2.4,7].map(m=>fixture('jolt','sedan',{body:{m}},({w,com,linear})=>{
   for(let i=0;i<12;i++)w.update(1/60);
   controlled(()=>w.phys.kick(com().add(offset),16,25,null));
   return {speed:rd(linear().length())};
 }));
 const speeds=samples.map(s=>s.speed);
 controls.push({solver:'jolt',kind:'shockwave',face,speeds,
   pass:speeds[0]>speeds[1]&&speeds[1]>speeds[2]&&speeds[2]>0&&samples.every(s=>!s.credit&&!s.callbacks)});
}
// A single step in the terrain sampler isolates front axle response. +Z is the nose.
for(const hz of [30,60,120]){
 const [flat,curb]=[0,.6].map(rise=>fixture('simple','sedan',{},({w,p})=>{
  w.height=(x,z)=>z>=1.4?rise:0;
  p.y=.5;p.st=1;p.v=[0,0,7,0,0,0];p.t=0;
  let pitch=0;
  for(let i=0;i<Math.ceil(hz*.13);i++){
   w.update(1/hz);
   if(p.z>=1.4)break;
   pitch=Math.max(pitch,p.mesh.M[9]);
  }
  return {pitch:rd(pitch),z:rd(p.z)};
 }));
 controls.push({solver:'simple',kind:'curb',hz,flat:flat.pitch,curb:curb.pitch,pass:curb.pitch>flat.pitch+.001});
}
const rows=[...launches,...controls],passed=rows.filter(r=>r.pass).length,remaining=joltInfo().bodies;
console.log(JSON.stringify({notes:[
 'Eight native geometries. Side, front and roof hits come from 8 m away from the mass center, at radius 16. Positive away means motion away from each source. Units are m/s and rad/s.',
 'Mass controls reuse the sedan shape at 1.2, 2.4 and 7 game mass units. Area controls rotate the sedan 90 degrees. Mirrored glancing hits use a car yawed 0.67 radians.',
 'The breach is cut before the next update. Repeated hits use damage 80 then 16, either immediately or on first descent. The curb check samples the rendered local +Z axis before the center reaches a 0.6 m rise.'
],passed,total:rows.length,remaining,launches,controls},null,2));
if(!process.argv.includes('--record')){
 assert.equal(remaining,0);
 const failed=rows.filter(r=>!r.pass);
 assert.equal(failed.length,0,'Vehicle check failures (first three) '+JSON.stringify(failed.slice(0,3)));
}
