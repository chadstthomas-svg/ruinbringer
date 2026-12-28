// Run with Node 26.15, three@0.186.1 and jolt-physics@1.0.0. See README.md.
import * as T from 'three';
import {registerHooks} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const here=process.argv[2];if(!here)throw Error('Provide a trusted game checkout');
const three=import.meta.resolve('three'),jolt=process.env.RUIN_JOLT_FILE?pathToFileURL(resolve(process.env.RUIN_JOLT_FILE)).href:pathToFileURL(resolve('node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js')).href;
registerHooks({resolve(s,c,n){let url=s==='three'?three:s.startsWith('https://cdn.jsdelivr.net/npm/jolt-physics@1.0.0/')?jolt:s.startsWith('three/addons/')?new URL('../examples/jsm/'+s.slice(13),three).href:null;return url?{url,shortCircuit:true}:n(s,c)}});
const load=k=>import(pathToFileURL(resolve(here,'js',k+'.js')).href);
const {World}=await load('destruct'),{loadJolt,joltInfo}=await load('physics'),{Pipeline,bufferSize}=await load('render');
assert(await loadJolt());
const w=new World(new T.Scene(),{debris:450,slabs:60,phys:130});w.startPhysics();
const f=w.phys,Q=new T.Quaternion(),A=f.boxShape(.7,.9,1),B=f.boxShape(.35,1.2,1.6);
let idx=0;
const create=(shape,mass)=>f.add(shape,10*idx,20,0,Q,{shape,mass,i:idx++,mesh:w.sm});
function sample(h){
 const m=h.b.GetMotionProperties(),v=m.GetInverseInertiaDiagonal();
 return [1/m.GetInverseMass(),v.GetX(),v.GetY(),v.GetZ()];
}
const h=create(A,4),pool=[];
for (const [kind,shape,mass,target] of [['same shape',A,9,9],['new shape',B,9,9],['same target',B,9,9],['change both',A,3,3],['zero',B,0,3],['negative',A,-1,3],['infinite',B,Infinity,3],['absent',A,undefined,3],['invalid stored',B,NaN,1]]){
 if(kind==='invalid stored')h.mass=NaN;
 f.off(h);f.reuse(h,shape,0,20,0,Q,mass);
 const actual=sample(h),fresh=sample(create(shape,target)),maxError=Math.max(...actual.map((v,i)=>Math.abs((v-fresh[i])/fresh[i])));
 pool.push({kind,target,stored:h.mass,actual,fresh,maxError,pass:h.mass===target&&maxError<1e-5&&h.on&&h.age===0});
}
w.dispose();assert.equal(joltInfo().bodies,0);
function run(ao){
 const q={ao,msaa:0},p=new Pipeline({},q);
 let calls=0,repeats=0;const seen=new Set(),released=new Set();
 const watch=()=>{for(const rt of p.rts)if(!seen.has(rt)){seen.add(rt);rt.addEventListener('dispose',()=>{calls++;if(released.has(rt))repeats++;released.add(rt)})}};
 p.size(1280,720);watch();const initial=p.rts.length;
 for(let i=0;i<24;i++){p.size(i%2?1280:960,i%2?720:540);watch()}
 const old=p.sc,out={ao,initial,tracked:p.rts.length,calls,repeats};
 p.size(1280,720);out.kept=p.sc===old;
 // The shared scaler now owns the aspect-preserving floor. Verify reuse
 // on both sides of a sub-floor resize and honor the exact canvas dimensions.
 const low={dpr:.8,max:1.3e6};
 const portrait=k=>p.size(...bufferSize(390,844,1,low,k));
 portrait(.5);const min=p.sc;portrait(.55);
 out.minKept=p.sc===min&&p.w===200&&p.h===433;
 q.ao=!ao;portrait(.55);out.aoUpdated=p.sc!==min&&!!p.aoT===!ao;
 const last=p.sc;q.msaa=4;portrait(.55);out.samplesUpdated=p.sc!==last&&p.sc.samples===4;
 out.pass=out.tracked===initial&&out.calls===24*initial&&!out.repeats&&out.kept&&out.minKept&&out.aoUpdated&&out.samplesUpdated;
 return out;
}
const resize=[run(true),run(false)];
console.log(JSON.stringify({pool,resize},null,2));
if(!process.argv.includes('--record'))assert([...pool,...resize].every(r=>r.pass));
