// Vehicle/street fixtures for 7a7e4c4. Use Node 26.15, three@0.186.1 and jolt-physics@1.0.0.
// node "Vehicle probes.mjs" <trusted checkout> > vehicles.json
// RUIN_JOLT_FILE can point to jolt-physics.wasm-compat.js instead.
import {resolve,dirname} from 'node:path';
import {registerHooks} from 'node:module';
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
const {World,Volume}=await mod('destruct'),{Army}=await mod('army'),{CARS,carBody,busGeo,truckGeo,lampGeo}=await mod('models'),{loadJolt}=await mod('physics');
assert(await loadJolt(),'Jolt initialization failed');
const V=(...a)=>new T.Vector3(...a),rd=x=>+x.toFixed(4),vec=a=>a.map(rd);
const create=()=>new World(new T.Scene(),{debris:450,phys:130,slabs:60});
const props={
 sedan:[carBody('sedan'),CARS.sedan.geo],hatch:[carBody('hatch'),CARS.hatch.geo],suv:[carBody('suv'),CARS.suv.geo],
 truck:[{k:'car',w:2.5,h:3.5,l:8.8,m:7,buoy:1.15},truckGeo],
 bus:[{k:'car',w:2.7,h:3.1,l:11.4,m:9,buoy:1.15},busGeo],
 lamp:[{k:'box',w:.3,h:8,l:.3,m:.3},lampGeo]
};
const vel=p=>{let v=p.h?.b.GetLinearVelocity();return v?vec([v.GetX(),v.GetY(),v.GetZ()]):vec(p.v.slice(0,3))};
const fixture=(kind,solver,x=6)=>{
 const w=create(),[body,geo]=props[kind];
 w.propSet(kind,geo(),[{x,z:0,r:0,c:0x454545}],{body,boom:kind!=='lamp'});
 if(solver==='jolt')w.startPhysics();
 return [w,w.props[0]];
};
const controlled=fn=>{const random=Math.random;try{Math.random=()=>.5;return fn()}finally{Math.random=random}};
const launches=[];
for(let solver of ['jolt','simple'])for(let kind of Object.keys(props)){
 const [w,p]=fixture(kind,solver);
 controlled(()=>w.hitProps(V(0,2,0),12,null,80));
 const initial=vel(p);let peak=0,land=null;for(let i=1;i<=420;i++){w.update(1/60);peak=Math.max(peak,p.y);if(!land&&p.y<1.5&&i>50)land=i/60}
 launches.push({solver,kind,nominalMass:p.opt.body.m,actualJoltMass:p.h?.mass,initial,peakOrigin:rd(peak),firstLowOrigin:land&&rd(land),at7s:vec([p.x,p.y,p.z])});
 w.dispose();
}
const repeated=[];
for(let solver of ['jolt'])for(let direction of [-1,1]){
 const [w,p]=fixture('sedan',solver);
 controlled(()=>w.hitProps(V(0,2,0),12,null,80));
 for(let i=0;i<600;i++){w.update(1/60);if(vel(p)[1]<0)break}
 const before=vel(p),pos=vec([p.x,p.y,p.z]);controlled(()=>w.hitProps(V(p.x-6*direction,p.y+2,p.z),12,null,16));
 repeated.push({solver,direction,pos,before,after:vel(p),events:w.killedProps});
 w.dispose();
}
const rates=[];
for(let solver of ['simple','jolt'])for(let hz of [30,45,50,55,56,57,60,90,120,144]){
 const [w,p]=fixture('sedan',solver);controlled(()=>w.hitProps(V(0,2,0),12,null,80));
 let peak=0,first=null;
 for(let i=1;i<=hz*3;i++){
  w.update(1/hz);peak=Math.max(peak,p.y);if(i===1)first={y:rd(p.y),vy:vel(p)[1]};
 }
 rates.push({solver,hz,first,peakY:rd(peak),position3s:vec([p.x,p.y,p.z])});w.dispose();
}
const launchTrial=[];
for(let hz of [30,45,50,55,56,57,60,90,120,144]){
 const [w,p]=fixture('sedan','simple');
 controlled(()=>w.hitProps(V(0,2,0),12,null,80));
 // Fixture-only control. Change the stored origin to the current solver's resting plane before integration.
 p.y=w.height(p.x,p.z)+.5;
 let peak=0;
 for(let i=1;i<=hz*3;i++){w.update(1/hz);peak=Math.max(peak,p.y)}
 launchTrial.push({hz,peakY:rd(peak),position3s:vec([p.x,p.y,p.z])});w.dispose();
}
const military=[];
function makeArmy(kind,hz){
 const w=create(),g={world:w,scene:w.scene,levelTime:0,time:0,shots:[],diff:1,player:{pos:V(120,0,0),center(out){return out.set(120,42,0)}},fx:{boom(){g.explosions++},smoke(){g.smoke++},fire(){}},audio:{hold(){},gun(){},zap(){},whoosh(){},boom(){}},onKillUnit(){g.credited++},credited:0,smoke:0,explosions:0,fragments:[]};
 w.kind=kind==='drone'?'alien':'city';w.add([new Volume(0,0,0,8,40,8,1,.4,true)]);
 const a=new Army(g,{base:0,grow:0});controlled(()=>a.spawn(kind));
 const u=a.units[0],tick=()=>{g.time+=1/hz;g.levelTime=g.time;a.update(1/hz);w.update(1/hz)};
 const finish=()=>{a.dispose();w.dispose()};
 return {w,g,a,u,tick,finish};
}
for(let hz of [30,60,120])for(let kind of ['jet','heli','drone']){
 const {w,g,a,u,tick,finish}=makeArmy(kind,hz);u.p.set(-60,90,0);u.v.set(kind==='jet'?190:43,0,0);u.a=0;u.seed=.6;u.cd=999;
 let inside=0,first=null,last=null;
 for(let i=1;i<=hz*3;i++){tick();if(w.solid(u.p.x,u.p.y,u.p.z)){inside++;if(first===null)first=rd(g.time);last=rd(g.time)}}
 military.push({kind,hz,centerSamplesInside:inside,first,last,finalPos:vec(u.p.toArray()),HP:u.hp,deadBuildingCells:w.dead});finish();
}
const tankGround=[];
for(let hz of [30,60,120]){
 const {w,g,a,u,tick,finish}=makeArmy('tank',hz);u.p.set(245,0,0);u.cd=999;tick();const startY=u.p.y;
 w.crater(245,0,20,9);tick();
 tankGround.push({hz,startY,terrain:rd(w.height(245,0)),firstY:rd(u.p.y),metresPerSecondEquivalent:rd((u.p.y-startY)*hz),pitch:u.pitch,roll:u.roll,health:u.hp});finish();
}
const wrecks=[];
for(let kind of ['tank','heli','jet','drone']){
 const {w,g,a,u,tick,finish}=makeArmy(kind,60);
 const original=w.chunk.bind(w);w.chunk=(...a)=>{g.fragments.push(a.slice(3,6));return original(...a)};
 u.p.set(240,kind==='tank'?0:90,0);u.cd=999;u.v.set(kind==='jet'?190:0,kind==='tank'?0:-22,0);tick();
 const prior=vec(u.v.toArray());controlled(()=>a.area(u.p.clone(),6,100,g.player));tick();
 wrecks.push({kind,prior,fragments:g.fragments.length,firstVelocity:g.fragments[0]&&vec(g.fragments[0]),activeMeshes:a.meshes[kind].count,smoke:g.smoke,explosions:g.explosions,killCredit:g.credited});finish();
}
const cap=[];
for(let saturated of [false,true]){
 const [w,p]=fixture('sedan','simple');
 const {Phys}=await mod('physics');w.phys=new Phys(w,w.q);
 if(saturated)w.phys.full=prop=>!!prop;
 w.body(p,true);controlled(()=>w.hitProps(V(0,2,0),12,null,80));for(let i=0;i<30;i++)w.update(.016);
 cap.push({simulatedPropLimit:saturated,hasBody:!!p.h,st:p.st,registered:w.killedProps,after480ms:vec([p.x,p.y,p.z])});w.dispose();
}
const notes=[
 'Fixture authored against Ruinbringer 7a7e4c4. Node, Three and Jolt WASM. No browser rendering. Test fixture uses the selected checkout’s gameplay methods and a flat native World. Rates are direct physics update rates, bypassing the render loop.',
 'Actual vehicle and lamp geometries. Bus, truck and lamp options mirrored from worldgen.js 144–145. Math.random fixed to 0.5 only for controlled calls, so no burn and no random spin. World.hitProps at (0,2,0), radius 12, damage 80, prop at (6,0,0). Repeated hit at first descent uses local separation 6 and damage 16. Launch tests isolate movement, not an in-game distribution.',
 'launchTrial modifies only the fallback sedan origin to y=0.5 in the fixture after hitProps and before integration. This isolates premature ground contact. Do not raise all game meshes by half a metre.',
 'Army probes use real Army.update, native Volume and World.solid. A 40 by 40 footprint extends to y160. Spawned aircraft staged at (-60,90,0) heading +X. Jet vx=190, helicopter and drone vx=43. Uniform initial velocity direction, cooldown held high, no auto-spawn or fighter motion. Counts are samples of center inside intact geometry, not wing-tip contacts.',
 'A tank at (245,0,0) is stationary. Carve a radius 20, depth 9 crater under it between updates. Vertical rate is finite difference, not a velocity field on the unit. Wreck probe stages one vehicle and applies lethal Army.area, counts chunk calls, FX, credit and visible unit after next update.',
 'Limit case forces Phys.full(true) so it declines a single prop as it would at the body cap. Does not establish that an ordinary map reaches that cap.'
];
console.log(JSON.stringify({notes,launches,repeated,rates,launchTrial,military,tankGround,wrecks,cap},null,2));
