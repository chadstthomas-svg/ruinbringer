// Ticket 75. Node 26.15, three@0.186.1, jolt-physics@1.0.0.
// node ground-contact-gate.mjs <trusted game checkout> [--record]
import {resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
import * as T from 'three';
const root=process.argv[2];
if(!root) throw Error('Pass a trusted game checkout');
const game=k=>import(pathToFileURL(resolve(root,'js',k+'.js')).href);
const three=import.meta.resolve('three'),jolt=process.env.RUIN_JOLT_FILE?
 pathToFileURL(resolve(process.env.RUIN_JOLT_FILE)).href:new URL('node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js',import.meta.url).href;
registerHooks({resolve(s,c,next){
 const url=s==='three'?three:s.startsWith('three/addons/')?new URL('../examples/jsm/'+s.slice(13),three).href:
 s.includes('cdn.jsdelivr.net/npm/jolt-physics@')?jolt:null;
 return url?{url,shortCircuit:true}:next(s,c);
}});
globalThis.location={search:''};
const {World}=await game('destruct'),{loadJolt,joltInfo}=await game('physics'),{GN,HALF}=await game('materials'),{rng}=await game('util');
const {Fighter}=await game('combat'),{drive,trackPlane}=await game('tracks'),{CARS,carBody}=await game('models');
assert(await loadJolt(),'Jolt required');
const V=(...v)=>new T.Vector3(...v),noop=()=>{},round=n=>+n.toFixed(4),rows=[],step=HALF*2/GN;
const proxy=o=>new Proxy(o,{get:(o,k)=>o[k]??noop});
function fixture(test,setup){
 Math.random=rng(37);
 const w=new World(new T.Scene(),{debris:64,phys:130,slabs:12});w.kind='city';
 setup?.(w);w.startPhysics();
 try{test(w)}finally{w.dispose();assert.equal(joltInfo().bodies,0)}
}
// Use the installed Jolt shape's sample centers and 00 to 11 diagonal
// (independently checked with ray casts in ground-jolt-gate). This avoids
// a vertical ray striking the tested car, feet or torso before the earth.
function contact(w,{x,z}){
 const u=(x+HALF)/step-.5,v=(z+HALF)/step-.5,i=Math.floor(u),j=Math.floor(v);
 const a=u-i,b=v-j,h=(dx,dz)=>w.phys.hf.GetPosition(i+dx,j+dz).GetY();
 const y=h(0,0)*(1-Math.max(a,b))+h(1,1)*Math.min(a,b)+Math.abs(a-b)*(a>b?h(1,0):h(0,1));
 const err=Math.abs(y-w.height(x,z));assert(Number.isFinite(err));
 return {y,err};
}
// Independent diagnostic from native skinned geometry. Use vertices with
// the ankle as their strongest influence, including toe tips and the heel.
function soleGaps(w,mesh){
 const {skinIndex,skinWeight}=mesh.geometry.attributes,m=mesh.skeleton.bones;
 const ids=['footL','footR'].map(k=>m.findIndex(b=>b.name===k)),low=[Infinity,Infinity],p=V();
 for(let i=0;i<skinIndex.count;i++){
  let primary=0;
  for(let j=1;j<4;j++)if(skinWeight.getComponent(i,j)>skinWeight.getComponent(i,primary))primary=j;
  const side=ids.indexOf(skinIndex.getComponent(i,primary));
  if(side<0)continue;
  mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);
  low[side]=Math.min(low[side],p.y-w.height(p.x,p.z));
 }
 assert(low.every(Number.isFinite));
 return low.map(round);
}
const cuts=[['shallow',2,2,9.5,5.2,-10.5],['deep',2,2,16,18,-30],['between',0,0,16,18,-30]];
// Feed the production cast loader only the local, baked close-up models.
const {loadCast,castBase}=await game('cast'),fetch0=globalThis.fetch;
const keys=['titan','orren'];
try{
 for(const key of keys){
  const source=pathToFileURL(resolve(root,'cast',key+'.json'));
  globalThis.fetch=async url=>{
   assert.equal(url.href,source.href);
   return new Response(await readFile(source));
  };
  await loadCast(key,'high');
  assert.equal(castBase(key).name,key+' Body','Expected the baked model');
 }
}finally{globalThis.fetch=fetch0}
for(const key of keys)fixture(w=>{
 const G={world:w,scene:w.scene,camera:{position:V()},time:0,fx:proxy({beam:()=>proxy({}),orb:()=>new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial()),scene:w.scene}),audio:proxy({}),shake:noop};
 const f=G.player=new Fighter(G,key);G.fighters=[f];const dt=1/60;
 function settle(x,z){
  const input={mx:0,mz:0,aim:V(x,40,z+200)};
  for(let i=0;i<120;i++){G.time+=dt;f.update(dt,input);f.refreshGround?.();w.update(dt)}
  f.body.group.updateMatrixWorld(true);
 }
 try{
  f.spawn(V(2,0,2),0);w.phys.titan(f);settle(2,2);
  for(const [i,[name,x,z,r,d,floor]] of cuts.entries()){
   const X=x+i*100;f.spawn(V(X,0,z),0);settle(X,z);
   const flatSole=soleGaps(w,f.body.mesh);
   w.crater(X,z,r,d,floor);settle(X,z);
   const root=contact(w,f.pos),feet=['footL','footR'].map(k=>f.body.point(k,0,0,0,V()));
   const ankle=feet.map(v=>v.y-f.body.foot0*f.body.group.scale.y-contact(w,v).y);
   const supportErr=Math.max(root.err,...feet.map(v=>contact(w,v).err));
   const rootGap=f.pos.y-root.y;
   rows.push({kind:key,name,x:X,z,rootGap:round(rootGap),ankleGap:ankle.map(round),flatSole,cutSole:soleGaps(w,f.body.mesh),supportErr:round(supportErr),
     pass:!f.air&&root.y<-.5&&Math.abs(rootGap)<.5&&Math.abs(Math.min(...ankle))<.5&&supportErr<.5});
  }
  // Cross an uphill triangle before descending to rest within the same tick.
  // This catches landing at the previous frame's XZ, even if later fixed by damping.
  w.crater(302,2,9.5,5.2,-10.5);w.update(dt);
  for(const hz of [30,60,120]){
   f.spawn(V(308,0,2),Math.PI/2);
   f.air=true;f.pos.y+=.02;f.vel.set(f.plan.run,-5,0);
   const start=w.height(308,2);
   G.time+=1/hz;f.update(1/hz,{mx:1,mz:0,aim:V(510,40,2),run:true});
   f.refreshGround?.();w.update(1/hz);
   const end=contact(w,f.pos),gap=f.pos.y-end.y,rise=end.y-start;
   rows.push({kind:key,name:'landing',hz,rise:round(rise),rootGap:round(gap),
     pass:!f.air&&rise>.1&&Math.abs(gap)<.25&&end.err<.5});
  }
 }finally{f.dispose()}
});
for(const [name,x,z,r,d,floor] of cuts)fixture(w=>{
 const dt=1/60,yaw=.57;
 const army={G:{world:w,fx:{dust:noop}},kill:u=>{u.hp=0}};
 w.crater(x,z,r,d,floor);
 // Start within reach of the floor. A free fall into the 18 m cut can itself kill a tank.
 const u={p:V(x,w.height(x,z),z),v:V(),yaw,pitch:0,roll:0,hp:40};
 for(let i=0;i<180;i++){assert(drive(army,u,dt,125,yaw));w.update(dt)}
 const plane=trackPlane(w,u.p,yaw,{}),pivot=new T.Euler(0,yaw,0),tilt=new T.Euler(u.pitch,yaw,u.roll,'YXZ');
 const errors=[],clearance=[],anchors=[];
 for(const a of [-2.22,2.22])for(const b of [-3.45,0,3.45]){
  const probe=V(a,0,b).applyEuler(pivot).add(u.p),tread=V(a,0,b).applyEuler(tilt).add(u.p);
  const sample=contact(w,probe);
  errors.push(sample.err);anchors.push(sample.y);
  clearance.push(tread.y-contact(w,tread).y);
 }
 // The native suspension allows 3 m of droop from the highest support.
 const low=Math.max(...anchors)-3,contactY=anchors.reduce((sum,y)=>sum+Math.max(low,y),0)/6;
 const supportErr=Math.max(...errors),fit=Math.abs(u.p.y-contactY);
 rows.push({kind:'tank',name,supportErr:round(supportErr),fit:round(fit),treadGap:clearance.map(round),
   pass:u.hp>0&&!u.airborne&&u.p.y<-.5&&fit<.25&&Math.abs(u.pitch-plane.pitch)<.01&&Math.abs(u.roll-plane.roll)<.01&&supportErr<.5});
});
for(const hz of [30,60,120])for(const name of ['successive','front','side','rotated','control'])fixture(w=>{
 const p=w.props[0],b=p.h.b,dt=1/hz;
 assert(!b.IsActive());
 const edits=name==='successive'?[[2,2,18,1.2],[2,2,18,.8]]:[name==='front'?[2,6,2.1,2]:name==='side'||name==='rotated'?[6,2,2.1,2]:[14,14,2.1,2]];
 for(const [i,cut] of edits.entries()){
  const before=b.GetPosition().GetY();
  const asleep=!b.IsActive();
  w.crater(...cut);w.update(dt);
  const wake=b.IsActive();
  for(let t=1;t<4*hz;t++)w.update(dt);
  const m=new T.Matrix4().fromArray(p.mesh.M,p.i*16);
  const origin=V().setFromMatrixPosition(m),gap=[],errors=[];
  // Sedan model from models.js. Wheels sit at ground zero before scaling.
  for(const axle of [1.42,-1.4])for(const x of [-.8,.8]){
   const point=V(x,0,axle).multiplyScalar(1.15).applyMatrix4(m),sample=contact(w,point);
   gap.push(point.y-sample.y);errors.push(sample.err);
  }
  const supportErr=Math.max(...errors),drop=before-origin.y,sync=Math.abs(origin.y-b.GetPosition().GetY());
  rows.push({kind:'sedan',name,hz,cut:i+1,asleep,wake,drop:round(drop),wheelGap:gap.map(round),supportErr:round(supportErr),
   pass:asleep&&(name==='control'?!wake&&Math.abs(drop)<.02:wake)&&supportErr<.5&&sync<.05&&(name!=='successive'||drop>.25&&gap.every(y=>Math.abs(y)<.5))});
 }
},w=>w.propSet('car-sedan',CARS.sedan.geo(),[{x:2,z:2,r:name==='rotated'?Math.PI/2:0}],{name:'car',boom:true,body:carBody('sedan')}));
const failed=rows.filter(r=>!r.pass).length;
const notes=[
 'Signed clearances in metres. Negative numbers indicate penetration. supportErr compares World.height to the installed Jolt surface.',
 'Idle ankleGap uses each foot bone minus its scaled rest clearance over the local Jolt triangle. The lower relative foot must be within 0.5 m. flatSole and cutSole report extreme foot-weighted vertices over gameplay terrain, including claws, as diagnostics.',
 'Landing uses actual horizontal motion on the uphill bank, checking root height at the end of the first update. No visual renderer or audio device is required.',
 'Tank fit compares the suspended hull height with six Jolt samples allowing the native 3 m of droop. treadGap measures tilted tread points. A rigid tread can bridge ground below it.',
 'Sedan wheelGap uses the scaled model and final instance transform after four seconds. A front or side loss must wake the chassis in one tick but a rigid box can still bridge the gap. Successive cuts check all four wheel gaps and settling. The control is uncut soil in the same block.'
];
console.log(JSON.stringify({notes,passed:rows.length-failed,failed,rows},null,2));
if(!process.argv.includes('--record'))assert.equal(failed,0);
