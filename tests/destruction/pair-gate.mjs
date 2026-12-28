// Handoff 67. Node 26.15, three@0.186.1 and jolt-physics@1.0.0.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as T from 'three';
const root=process.argv[2]; if(!root)throw Error('Provide a trusted game checkout');
const three=import.meta.resolve('three'),jolt=process.env.RUIN_JOLT_FILE?
  pathToFileURL(resolve(process.env.RUIN_JOLT_FILE)).href:new URL('node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js',import.meta.url).href;
registerHooks({resolve(s,c,next){
  const url=s==='three'?three:s.includes('cdn.jsdelivr.net/npm/jolt-physics@1.0.0/')?jolt:s.startsWith('three/addons/')?new URL('../examples/jsm/'+s.slice(13),three).href:null;
  return url?{url,shortCircuit:true}:next(s,c);
}});
globalThis.location={search:''};
const load=k=>import(pathToFileURL(resolve(root,'js',k+'.js')).href);
const {World,Volume}=await load('destruct'),{STYLE}=await load('materials'),{loadJolt,joltInfo}=await load('physics'),{Fighter,Combat}=await load('combat');
assert(await loadJolt());
const V=(...p)=>new T.Vector3(...p),Y=V(0,1,0),rd=x=>+x.toFixed(4);
function fixture(vols,jolt){
  let seed=2718;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const w=new World(new T.Scene(),{phys:260,slabs:130,debris:900}),buildings=vols.map(v=>w.add([v]));
  if(jolt)w.startPhysics();
  vols.forEach((v,i)=>w.detach(buildings[i],[[v,0]],0,0));
  assert.equal(w.dead,w.total);assert.equal(w.killedNow,w.total);w.killedNow=0;
  return w;
}
function check(w,parts){
  const valid=w.dead===w.total&&!w.killedNow&&parts.every(o=>o.n===o.vols.reduce((n,v)=>n+v.alive,0)
    &&o.vols.every(v=>v.alive===v.hp.filter(Boolean).length));
  w.dispose();assert.equal(joltInfo().bodies,0);return valid;
}
function pair(kind,hz,jolt){
  // Parallel 20 x 5 m bars pass with 0.5 m clearance despite overlapping world bounds.
  const bars=kind==='rotated miss',yaw=bars?Math.PI/4:0,offset=bars?5.5:kind==='miss'?10.5:kind==='glance'?6:0;
  const axis=V(1,0,0).applyAxisAngle(Y,yaw);
  const w=fixture([-1,1].map(s=>{
    const p=V(s*(bars?15:10),40,s*offset/2).applyAxisAngle(Y,yaw);
    return new Volume(p.x,p.y,p.z,bars?4:2,2,bars?1:2,STYLE.STONE,.6,true);
  }),jolt),parts=[...w.bodies];
  parts.forEach((o,i)=>{
    o.quat.setFromAxisAngle(Y,yaw);o.matrix.makeRotationFromQuaternion(o.quat).setPosition(o.pos);
    o.vel.copy(axis).multiplyScalar(i?-40:40);
  });
  let impacts=0,minGap=Infinity,exchanged=false;
  w.onImpact=()=>impacts++;
  for(let i=0;i<hz/2;i++){
    w.update(1/hz);if(w.bodies.length!==2)continue;
    minGap=Math.min(minGap,parts[0].pos.distanceTo(parts[1].pos));
    if(parts[1].pos.clone().sub(parts[0].pos).dot(axis)<0)exchanged=true;
  }
  const loss=parts.reduce((n,o)=>n+o.n0-o.n,0),closing=parts[0].vel.clone().sub(parts[1].vel).dot(axis);
  const change=Math.abs(closing-80)>.01||parts.some(o=>o.w.length()>.01||Math.abs(o.vel.dot(V(-axis.z,0,axis.x)))>.01);
  const valid=check(w,parts),pass=valid&&(kind.includes('miss')?!impacts&&!loss&&!change&&exchanged:
    impacts>0&&change&&(kind!=='head'||!exchanged));
  return {kind,hz,jolt,impacts,loss,change,exchanged,minGap:rd(minGap),closing:rd(closing),valid,pass};
}
function blast(kind,jolt){
  const w=fixture([new Volume(0,0,0,4,8,4,STYLE.STONE,.6,true)],jolt),o=w.bodies[0],v=o.vols[0],hp=v.hp.slice();
  let direct=0,area=0,repeat=0;
  if(kind.startsWith('beam')){
    // Native beam tick uses a trace, direct strike and a second sphere. Disable side brushes via radius.
    const noop=()=>{},fx=new Proxy({},{get:()=>noop}),mul=kind==='beam weak'?.1:3;
    const fighter={G:{world:w,fx,time:0,fighters:[],audio:{hold:noop},shake:noop},beam:{t:1,dur:3,pow:1,r:1.2,tick:0,len:45},
      bm:{color:noop,set:noop,o:V(),d:V()},aim:V(0,16,0),dir:V(0,0,1),col:new T.Color(),k:{beam:1},mul:()=>mul,emit:p=>p.set(0,16,-30)};
    const strike=w.strike.bind(w),damage=w.damage.bind(w);
    w.strike=(h,...args)=>{if(h.body===o)direct++;return strike(h,...args)};
    w.damage=(...args)=>{area++;return damage(...args)};
    Fighter.prototype.updateBeam.call(fighter,1/60);
  }else{
    if(kind==='rotated'){o.pos.set(80,55,40);o.quat.setFromAxisAngle(Y,Math.PI/2);o.matrix.makeRotationFromQuaternion(o.quat).setPosition(o.pos)}
    const point=V(0,0,-10).applyMatrix4(o.matrix);
    w.damage(point,9,400);const after=o.n;w.damage(point,9,400);repeat=after-o.n;
  }
  const lost=Array.from(hp.keys()).filter(i=>!v.hp[i]),maxDamage=Math.max(...hp.map((n,i)=>n-v.hp[i]));
  const valid=check(w,[o]),pass=valid&&(kind.startsWith('beam')?
    direct===1&&area===1&&(kind==='beam weak'?maxDamage===12:lost.length>0):lost.length>0&&!repeat);
  return {kind,jolt,direct,area,maxDamage,lost,repeat,valid,pass};
}
function stress(kind,hz,jolt){
  const box=(x,nx=2,ny=2,nz=2,y=40,z=0)=>new Volume(x,y,z,nx,ny,nz,STYLE.STONE,.6,true);
  let vols,speeds,steps=hz;
  if(kind==='fast'){
    // With no contact the 5 m slabs clear one another entirely in one 30 Hz step.
    vols=[box(-3.5,1,3),box(3.5,1,3)];speeds=[240,-240];steps=1;
  }else if(kind==='aperture'||kind==='rim'){
    // A 10 x 8 m cross section fits a 20 x 16 m opening. Offset it to hit the rim.
    const frame=box(0,1,6,6);
    for(let j=1;j<=4;j++)for(let k=1;k<=4;k++){frame.hp[frame.idx(0,j,k)]=0;frame.alive--}
    frame.n0=frame.alive;frame.hurt=true;
    vols=[box(-11,2,2,2,48,kind==='rim'?8:0),frame];speeds=[24,0];
  }else if(kind==='unequal'){
    vols=[box(-12),box(7,4)];speeds=[10,-10];
  }else{
    vols=[box(-13),box(0),box(13)];speeds=[24,0,0];
  }
  const w=fixture(vols,jolt),parts=[...w.bodies];
  parts.forEach((o,i)=>o.vel.x=speeds[i]);
  let impacts=0,finite=true,ordered=true;
  w.onImpact=(p,speed)=>{impacts++;finite&&=[...p.toArray(),speed].every(Number.isFinite)};
  for(let frame=0;frame<steps;frame++){
    w.update(1/hz);
    finite&&=parts.every(o=>[...o.matrix.elements,...o.pos.toArray(),...o.vel.toArray(),...o.w.toArray()].every(Number.isFinite));
    ordered&&=parts.every((o,i)=>!i||parts[i-1].pos.x<o.pos.x);
  }
  const dx=parts.map((o,i)=>o.vel.x-speeds[i]),x=parts.map(o=>o.pos.x);
  const drift=dx.reduce((s,d,i)=>s+d*parts[i].n0,0),loss=parts.reduce((s,o)=>s+o.n0-o.n,0);
  const valid=check(w,parts)&&finite,conserved=!loss&&Math.abs(drift)<1e-5;
  let pass;
  if(kind==='fast')pass=impacts===1&&ordered&&x[1]-x[0]>=4.999&&dx[0]<0&&dx[1]>0;
  if(kind==='aperture')pass=!impacts&&conserved&&x[0]>8&&dx.every(d=>Math.abs(d)<1e-6);
  if(kind==='rim')pass=impacts>0&&dx[0]<0&&dx[1]>0;
  if(kind==='unequal')pass=impacts===1&&conserved&&ordered&&dx[0]<0&&dx[1]>0&&Math.abs(dx[0]+2*dx[1])<1e-5;
  if(kind==='chain')pass=impacts>=2&&ordered&&conserved&&dx[2]>0;
  return {kind,hz,jolt,impacts,loss,finite,ordered,x:x.map(rd),deltaV:dx.map(rd),valid,pass:valid&&pass};
}
// Exercise the projectile path including its larger secondary blast, plus a
// stand-alone expanding wave. A new attack can damage the same cell again.
function attack(kind,jolt){
  const w=fixture([new Volume(0,0,0,4,8,4,STYLE.STONE,.6,true)],jolt),o=w.bodies[0],v=o.vols[0];
  const noop=()=>{},fx=new Proxy({},{get:()=>noop});
  const g={...Combat,world:w,fx,army:null,stepQuakes:noop,camera:{position:V()},audio:{boom:noop},
    shake:noop,hitFighters:noop,shots:[],fighters:[],jobs:[],domes:[],plumes:[]};
  const P=V(0,16,-10),max=()=>Math.max(...v.hp.map(h=>90-h)),count=()=>v.hp.filter(h=>h<90).length;
  const shoot=()=>{
    if(kind==='wave')g.wave(P,3,29,15,null,.5);
    else g.shots.push({kind:'bolt',p:V(0,16,-12),v:V(0,0,240),r:9,dmg:35,life:1,t:0,col:new T.Color()});
    for(let i=0;i<35;i++)g.stepCombat(1/60);
  };
  shoot();const first=max(),spread=count();shoot();const second=max();
  const valid=check(w,[o]),pass=valid&&!g.jobs.length&&!g.shots.length&&(kind==='wave'?
    first>0&&first<=18&&spread===v.n&&second===2*first:
    first===35&&second===70&&spread===24);
  return {kind,jolt,first,spread,second,pass,valid};
}
const attacks=[false,true].flatMap(j=>['wave','projectile'].map(k=>attack(k,j)));

const pairs=[false,true].flatMap(j=>[30,60,120].flatMap(h=>['head','glance','miss','rotated miss'].map(k=>pair(k,h,j))));
const blasts=[false,true].flatMap(j=>['fresh','rotated','beam weak','beam strong'].map(k=>blast(k,j)));
for(const r of blasts.filter(r=>r.kind==='rotated')){
  const fresh=blasts.find(q=>q.kind==='fresh'&&q.jolt===r.jolt);
  r.pass&&=String(r.lost)===String(fresh.lost);
}
const extra=[false,true].flatMap(j=>[stress('fast',30,j),...[30,60,120].flatMap(h=>
  ['aperture','rim','unequal','chain'].map(k=>stress(k,h,j)))]);
console.log(JSON.stringify({pairs,blasts,extra,attacks},null,2));
if(!process.argv.includes('--record'))assert([...pairs,...blasts,...extra,...attacks].every(r=>r.pass),'Check contact, aperture, score or beam damage');
