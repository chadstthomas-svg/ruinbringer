// Ticket 75. Node 26.15, three@0.186.1, jolt-physics@1.0.0.
// node ground-jolt-gate.mjs <trusted game directory> [--record]
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
import * as T from 'three';
if(!process.argv[2]) throw Error('Pass a trusted game checkout');
const root=resolve(process.argv[2]),game=k=>import(pathToFileURL(resolve(root,'js',k+'.js')).href);
const three=import.meta.resolve('three'),jolt=process.env.RUIN_JOLT_FILE?
 pathToFileURL(resolve(process.env.RUIN_JOLT_FILE)).href:new URL('node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js',import.meta.url).href;
// Keep the actual physics system created by the game's loader. No duplicate
// height field and no reimplementation of Jolt's triangle interpolation.
let J,system;
globalThis.initGroundProbe=async()=>{
 J=await (await import(jolt)).default();
 const original=J.JoltInterface.prototype.GetPhysicsSystem;
 J.JoltInterface.prototype.GetPhysicsSystem=function(...args){
   system=original.apply(this,args);
   J.JoltInterface.prototype.GetPhysicsSystem=original;
   return system;
 };
 return J;
};
registerHooks({resolve(s,c,next){
 const url=s==='three'?three:s.startsWith('three/addons/')?new URL('../examples/jsm/'+s.slice(13),three).href:
 s.includes('cdn.jsdelivr.net/npm/jolt-physics@')?'data:text/javascript,export default globalThis.initGroundProbe':null;
 return url?{url,shortCircuit:true}:next(s,c);
}});
globalThis.location={search:''};
const {World}=await game('destruct'),{loadJolt,joltInfo}=await game('physics'),{GN,HALF}=await game('materials'),{rng}=await game('util');
assert(await loadJolt());delete globalThis.initGroundProbe;
const query=system.GetNarrowPhaseQuery(),ray=new J.RRayCast(),hit=new J.CastRayClosestHitCollisionCollector();
const settings=new J.RayCastSettings(),filters=[new J.BroadPhaseLayerFilter(),new J.ObjectLayerFilter(),new J.BodyFilter(),new J.ShapeFilter()];
ray.mDirection.Set(0,-200,0);
function sample(x,z){
 hit.Reset();ray.mOrigin.Set(x,120,z);
 query.CastRay(ray,settings,hit,...filters);
 assert(hit.HadHit(),'Missing terrain at '+x+', '+z);
 return 120-hit.mHit.mFraction*200;
}
const round=x=>+x.toFixed(5),pitch=2*HALF/GN;
function fixture(test,setup){
 Math.random=rng(37);
 const w=new World(new T.Scene(),{debris:64,phys:130,slabs:12});w.kind='city';
 if(setup)setup(w);
 w.startPhysics();
 try{return test(w)}finally{w.dispose();assert.equal(joltInfo().bodies,0)}
}

const rows=[],limit=HALF-pitch*.5;
function compare(name,w,x,z,r=16,hz=60){
 // One-meter lattice. The standard footprint covers 1,257 samples, and
 // the smaller and wider cuts use their original 1.25-radius footprints.
 const radius=r*1.25,extent=Math.ceil(radius),diffs=[];
 let center=null,worst=null,vertexMax=0,vertices=0;
 for(let v=-extent;v<=extent;v++)for(let u=-extent;u<=extent;u++){
  const a=x+u,b=z+v;
  // The Jolt surface spans the sample centers, not the outer texture edge.
  if(Math.hypot(u,v)>radius||Math.max(Math.abs(a),Math.abs(b))>=limit)continue;
  const logic=w.height(a,b),contact=sample(a,b),error=Math.abs(logic-contact);
  assert(Number.isFinite(error));diffs.push(error);
  if(Number.isInteger((a+limit)/pitch)&&Number.isInteger((b+limit)/pitch)){vertices++;vertexMax=Math.max(vertexMax,error)}
  if(!u&&!v||!worst||error>worst.error){
   const q={x:a,z:b,logic:round(logic),contact:round(contact),error:round(error)};
   if(!u&&!v)center=q;
   if(!worst||error>worst.error)worst=q;
  }
 }
 diffs.sort((a,b)=>a-b);
 const n=diffs.length,p50=diffs[Math.floor(n/2)],p95=diffs[Math.ceil(n*.95)-1],max=diffs.at(-1);
 const pass=!!center&&p50<.25&&p95<.5&&max<.5&&(name==='saddle'?Math.abs(center.contact-10)<.1:center.logic<-.5);
 rows.push({name,hz,n,p50:round(p50),p95:round(p95),max:round(max),vertices,vertexMax:vertices?round(vertexMax):null,over1:diffs.filter(v=>v>1).length,center,worst,pass});
}
// Equal high opposite corners make the shared diagonal unambiguous. A
// bilinear query at the center gives 5. The two triangulations give 10 or 0.
fixture(w=>{
 w.update(1/60);compare('saddle',w,4,4,3);
},w=>{
 const mid=GN/2;
 for(const i of [mid,mid+1])w.gd[(i*GN+i)*4]=10;
});
for(const [name,x,z,r,d,floor] of [
 ['shallow',2,2,9.5,5.2,-10.5],['deep',2,2,16,18,-30],['between',0,0,16,18,-30],
 ['wide',2,2,31,9,-10.5],['seam',128,-128,16,18,-30],
 ['off-grid',-127.25,384.5,16,18,-30],['boundary',634,-634,16,18,-30]
])fixture(w=>{w.crater(x,z,r,d,floor);w.update(1/60);compare(name,w,x,z,r)});
for(const hz of [30,60,120])fixture(w=>{
 // Deliberately edit on successive updates, then deposit and re-cut the
 // same rim. No waiting an extra step for the height field to catch up.
 for(const [name,x,z,d] of [['first',2,2,8],['overlap',10,2,9],['adjacent',14,4,4],['recut',10,2,4]]){
  if(name==='recut')w.rubble(x,z,1.2);
  w.crater(x,z,16,d,-30);w.update(1/hz);compare(name,w,x,z,16,hz);
 }
});
for(const item of [ray,hit,settings,...filters])J.destroy(item);
const passed=rows.filter(r=>r.pass).length;
console.log(JSON.stringify({notes:[
 'Native Jolt downward rays from y=120 to -80 on flat diagnostic worlds. Only the game height field is present. No GPU depth or tire contacts are inferred.',
 'Absolute surface errors and distances are metres. The tolerance is median below 0.25, p95 below 0.5, plus a stricter maximum below 0.5 to catch narrow rim defects. Vertex maxima mark grid samples, including quantization and any delayed update.',
 'Each cut is observed immediately after one update. The saddle initializes opposite corners to 10 and the others to zero before the game creates its Jolt shape.'
],passed,total:rows.length,points:rows.reduce((n,r)=>n+r.n,0),remaining:joltInfo().bodies,rows},null,2));
if(!process.argv.includes('--record')){
 assert.equal(rows.find(r=>r.name==='deep').n,1257);
 assert.deepEqual(rows.filter(r=>!r.pass).map(r=>[r.name,r.hz,r.max]),[]);
}
