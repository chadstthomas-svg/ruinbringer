// Run with Node 26.15 and a trusted checkout, three@0.186.1 + jolt-physics@1.0.0 installed in the test folder.
import * as T from 'three';
import {registerHooks} from 'node:module';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const here=process.argv[2];if(!here)throw Error('Provide a trusted game checkout');
const three=import.meta.resolve('three'),jolt=pathToFileURL(path.resolve(process.env.RUIN_JOLT_FILE||'node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js')).href;
registerHooks({resolve(s,c,n){let url=s==='three'?three:s.startsWith('https://cdn.jsdelivr.net/npm/jolt-physics@1.0.0/')?jolt:s.startsWith('three/addons/')?new URL('../examples/jsm/'+s.slice(13),three).href:null;return url?{url,shortCircuit:true}:n(s,c)}});
const load=k=>import(pathToFileURL(path.resolve(here,'js',k+'.js')).href);
const {World,Volume}=await load('destruct'),{loadJolt,joltInfo}=await load('physics');
assert(await loadJolt());let seed=17;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const round=x=>Math.round(x*10000)/10000,opts={debris:450,slabs:60,phys:130},make=()=>new World(new T.Scene(),opts),vec=(...x)=>new T.Vector3(...x);
function wall(hz,mode){
 const w=make(),v=new Volume(0,0,0,4,3,1,1,1);w.add([v]);w.startPhysics();let f=w.phys;
 w.update(1/hz);assert(v.pb);
 const h=f.add(f.boxShape(.45,.45,.45),6,3,-4,null,{mesh:w.sm,i:0,half:.45,mass:4});
 f.vel(h,0,0,42);
 if(mode!=='intact'){w.kill(v,v.idx(0,2,0));if(mode==='expedite')v.pt=0}
 let first=null,through=false,disagreement=0,trail=[];
 for(let i=1;i<=Math.round(hz*.4);i++){
  w.update(1/hz);if(v.pb&&first===null)first=round(i/hz);
  if(w.solid(h.x,h.y,h.z))disagreement++;
  if(h.z>2.95)through=true;
  if(i%(hz/30)===0)trail.push([round(i/hz),round(h.z),!!v.pb]);
 }
 let q={mode,hz,firstCollider:first,through,disagreement,finalZ:round(h.z),solidOnRoute:w.solid(6,3,0),trail};
 w.dispose();return q
}
function mass(){
 const w=make();w.startPhysics();let f=w.phys;
 const m=h=>round(1/h.b.GetMotionProperties().GetInverseMass()),rows=[];
 for(let [j,s] of [1,1.25,1.5,2.25,1].entries()){
  const expected=s**3*4,sh=f.hull('lump',w.dm.geometry,s),q=new T.Quaternion();
  let a=f.add(sh,0,20,0,q,{mass:expected,mesh:w.dm,i:j,shape:sh});
  if(!j)w.recycled=f.add(sh,10,20,10,q,{mass:expected,mesh:w.dm,i:12,shape:sh});
  else {f.off(w.recycled);f.reuse(w.recycled,sh,10,20,10,q,expected)}
  rows.push({scale:s,expected:round(expected),newBody:m(a),reused:m(w.recycled),storedMass:w.recycled.mass});
 }
 w.dispose();return rows
}
function pool(){
 const w=make();w.startPhysics();const f=w.phys;
 let a=[];for(let k=0;k<121;k++){w.slab(2*k,20,0,0,0,0,1,1);const h=w.sh[k%60];let expected=h.sx*h.sy*h.sz*2.2,actual=1/h.b.GetMotionProperties().GetInverseMass();a.push({call:k+1,slot:k%60,dims:[h.sx,h.sy,h.sz],expected:round(expected),actual:round(actual),ratio:round(actual/expected)})}
 w.dispose();return a
}
const walls=[30,60,120].flatMap(hz=>['intact','chip','expedite'].map(m=>wall(hz,m)));
const result={walls,mass:mass(),pool:pool(),remaining:joltInfo().bodies};
console.log(JSON.stringify(result,null,2))
