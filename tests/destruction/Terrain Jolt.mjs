// Node 26.15, three@0.186.1, jolt-physics@1.0.0.
// node "Terrain Jolt.mjs" "/path/to/trusted/ruinbringer" > terrain-jolt.json
// Optional RUIN_JOLT_FILE may point at a local jolt-physics.wasm-compat.js instead.
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {registerHooks} from 'node:module';
import * as T from 'three';
if(!process.argv[2])throw Error('Supply a game directory');
const dir=resolve(process.argv[2]),mod=s=>import(pathToFileURL(resolve(dir,'js/'+s+'.js')).href);
const url=pathToFileURL(resolve(process.env.RUIN_JOLT_FILE||'node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js')).href;
const three=import.meta.resolve('three'),geo=import.meta.resolve('three/addons/utils/BufferGeometryUtils.js');
registerHooks({resolve(s,c,n){return s==='three'?{url:three,shortCircuit:true}:s==='three/addons/utils/BufferGeometryUtils.js'?{url:geo,shortCircuit:true}:s.includes('/jolt-physics@')?{url,shortCircuit:true}:n(s,c)}});
globalThis.location={search:''};
const {World}=await mod('destruct'),{loadJolt}=await mod('physics'),{rng}=await mod('util');
Math.random=rng(37);if(!await loadJolt())throw Error('Jolt required');
const rd=x=>+x.toFixed(5),q={debris:450,slabs:60,phys:260};
function probe(d,r,floor){
 const w=new World(new T.Scene(),q);w.kind='city';w.startPhysics();const f=w.phys;
 function read(){let p=f.hf.GetPosition(160,160);return [rd(p.GetX()),rd(p.GetY()),rd(p.GetZ())]}
 const before=read();w.crater(2,2,r,d,floor);f.step(1/60);
 const after=read(),logic=rd(w.height(2,2));w.dispose();
 return{r,d,floor,before,after,logic}
}
const {CARS,carBody}=await mod('models');
function sleeper(d,k='sedan',wake=false){
 const w=new World(new T.Scene(),q);w.kind='city';w.propSet('car-'+k,CARS[k].geo(),[{x:2,z:2}],{name:'car',boom:true,body:carBody(k)});w.startPhysics();const f=w.phys;
 const body=w.props[0].h;
 const inspect=()=>({ground:rd(w.height(2,2)),origin:rd(body.b.GetPosition().GetY()),active:body.b.IsActive()});
 const before=inspect();w.crater(2,2,18,d);f.step(1/60);const first=inspect();if(wake)f.vel(body,0,0,0);for(let i=0;i<180;i++)f.step(1/60);
 const later=inspect();w.dispose();return {k,r:18,d,wake,before,first,later}
}
console.log(JSON.stringify({notes:['Jolt height after updating cut surface from World.crater on flat city fixture. GetPosition measures a shape sample, not a triangle hit or GPU depth.','Parked car probes use stock models, carBody parameters and World.startPhysics. World.crater only, no blast impulse. After 1 step the wake control explicitly activates a car at zero speed. Later is 180 more steps at 60 Hz.'],heights:[probe(5.2,9.5,-10.5),probe(18,16,-30),probe(9,31,-10.5)],parked:Object.keys(CARS).flatMap(k=>[0,.8,1.2,4].flatMap(d=>[sleeper(d,k),sleeper(d,k,true)]))},null,2));
