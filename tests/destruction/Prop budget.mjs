// Vehicle/street fixtures for 7a7e4c4. Use Node 26.15, three@0.186.1 and jolt-physics@1.0.0.
// node "Prop budget.mjs" <trusted checkout> > prop-budget.json
// Append --base to read the original destruct.js at 7a7e4c4 from the same checkout.
// RUIN_JOLT_FILE can point to jolt-physics.wasm-compat.js instead.
import {resolve,dirname} from 'node:path';
import {registerHooks} from 'node:module';
import {execFileSync} from 'node:child_process';
import {pathToFileURL,fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import * as T from 'three';
const root=process.argv[2];if(!root)throw Error('Provide trusted game directory');
const dir=dirname(fileURLToPath(import.meta.url));
const file=(...parts)=>pathToFileURL(resolve(...parts)).href;
const jolt=file(process.env.RUIN_JOLT_FILE||resolve(dir,'node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js'));
const three=import.meta.resolve('three'),geo=import.meta.resolve('three/addons/utils/BufferGeometryUtils.js');
registerHooks({resolve(s,c,n){const u=s==='three'?three:s==='three/addons/utils/BufferGeometryUtils.js'?geo:s.includes('cdn.jsdelivr.net/npm/jolt-physics@1.0.0/')?jolt:null;return u?{url:u,shortCircuit:true}:n(s,c)}});
globalThis.location={search:''};
const mod=k=>import(file(root,'js',k+'.js'));
if(process.argv.includes('--base')) {
 const original=execFileSync('git',['--no-optional-locks','-C',root,'show','7a7e4c4:js/destruct.js']);
 registerHooks({load(url,c,next){return url===file(root,'js','destruct.js')?{format:'module',shortCircuit:true,source:original}:next(url,c)}});
}
const {World}=await mod('destruct'),{CARS,carBody}=await mod('models'),{loadJolt,joltInfo}=await mod('physics');
assert(await loadJolt(),'Jolt initialization failed');
const V=(...a)=>new T.Vector3(...a),rd=x=>+x.toFixed(4),vec=a=>a.map(rd);
const create=()=>new World(new T.Scene(),{debris:450,phys:130,slabs:60});

// Exercise the real Jolt prop budget while isolating one car from the sleeping controls.
const results=[];
for(const full of [false,true]) {
 const w=create(),fleet=[];
 if(full)for(let x=-580;x<=580&&fleet.length<10999;x+=10)for(let z=-580;z<=580&&fleet.length<10999;z+=10)if(Math.hypot(x,z)>170)fleet.push({x,z});
 fleet.push({x:6,z:0});
 w.propSet('sedans',CARS.sedan.geo(),fleet,{body:carBody('sedan')});
 w.startPhysics();
 const p=w.props.at(-1),count=joltInfo().bodies;
 assert.equal(count,full?11000:2);assert.equal(w.phys.full(true),full);assert.equal(!!p.h,!full);
 const original=Math.random;
 try{Math.random=()=>.5;w.hitProps(V(0,2,0),12,null,80)}finally{Math.random=original}
 const snap=()=>({coords:vec([p.x,p.y,p.z]),mesh:vec(Array.from(p.mesh.M.slice(p.i*16+12,p.i*16+15))),simpleActive:p.st===1});
 const data={full,bodiesIncludingGround:count,hasBody:!!p.h,killedProps:w.killedProps,start:snap()};let peak=0;
 for(let i=1;i<=420;i++){w.update(1/60);peak=Math.max(peak,p.y);if(i===30)data.halfSecond=snap()}
 data.peakOriginY=rd(peak);data.sevenSeconds=snap();data.bodiesAtEnd=joltInfo().bodies;results.push(data);
 assert.equal(w.killedProps,1);assert.equal(data.bodiesAtEnd,count);
 w.dispose();assert.equal(joltInfo().bodies,0);
}
console.log(JSON.stringify({method:'Native Jolt, one ground plus zero or 10,999 dormant cars and a target. 12 m hit, damage 80, random 0.5, 60 Hz for seven seconds. No forged limit or graphics loop.',results},null,2));
