// Handoff 73. Node 26.15, three@0.186.1 and jolt-physics@1.0.0.
// node aircraft-gate.mjs <trusted checkout> [--record]
import {registerHooks} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import * as T from 'three';
const root=process.argv[2];if(!root)throw Error('Provide a trusted game checkout');
const three=import.meta.resolve('three'),jolt=process.env.RUIN_JOLT_FILE?
  pathToFileURL(resolve(process.env.RUIN_JOLT_FILE)).href:new URL('node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js',import.meta.url).href;
registerHooks({resolve(s,c,next){
  const url=s==='three'?three:s.startsWith('three/addons/')?new URL('../examples/jsm/'+s.slice(13),three).href:s.includes('cdn.jsdelivr.net/npm/jolt-physics@1.0.0/')?jolt:null;
  return url?{url,shortCircuit:true}:next(s,c);
}});
globalThis.location={search:''};
const game=k=>import(pathToFileURL(resolve(root,'js',k+'.js')).href);
const {World,Volume}=await game('destruct'),{Army}=await game('army'),{STYLE}=await game('materials'),{loadJolt,joltInfo}=await game('physics');
assert(await loadJolt(),'Jolt unavailable');
const V=(...p)=>new T.Vector3(...p),round=x=>+x.toFixed(3),noop=()=>{};
function trial(kind,route,hz,jolt){
  let seed=73;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const w=new World(new T.Scene(),{debris:450,phys:130,slabs:60});
  const effects={explosions:0,credit:0};
  const fx=new Proxy({boom(){effects.explosions++}},{get:(t,k)=>t[k]??noop});
  const g={world:w,scene:w.scene,levelTime:0,time:0,shots:[],diff:1,fx,audio:new Proxy({},{get:()=>noop}),
    player:{pos:V(120,0,0),center(out){return out.set(120,42,0)}},camera:{position:V()},shake:noop,onKillUnit(){effects.credit++}};
  w.kind=kind==='drone'?'alien':'city';
  const add=(z,nx=8,nz=8)=>{const v=new Volume(0,0,z,nx,40,nz,STYLE.STONE,.4,true);w.add([v]);return v};
  const wing=route==='wing'||route==='wide',open=route==='corridor'||route==='breach'||route==='wide';
  let target;
  if(route==='corridor'){add(-50);add(50)}
  else if(route==='breach')target=add(0,8,28);
  else if(route==='facade')target=add(0,1,16);
  else target=add(wing?(route==='wing'?26:33):0);
  if(jolt)w.startPhysics();
  const army=new Army(g,{base:0,grow:0}),rng=Math.random;
  try{Math.random=()=>.5;army.spawn(kind)}finally{Math.random=rng}
  const u=army.units[0],speed=kind==='jet'?190:43,initial=u.hp;
  const close=route==='facade'||wing;
  u.p.set(route==='avoid'&&kind==='jet'?-210:wing?-36:close?-16:-60,90,0);u.v.set(speed,0,0);
  u.a=0;u.seed=.6;u.cd=999;u.yaw=close?Math.PI/2:0;
  if(route==='breach'){
    // Cut a flight path straight through a previously intact tower. The first
    // AI update sees the live voxels before a mesh or Jolt refresh can run.
    assert(w.solid(0,90,0));
    for(let j=12;j<32;j++)for(let k=8;k<20;k++)for(let i=0;i<8;i++)w.kill(target,target.idx(i,j,k));
    assert(!w.solid(0,90,0)&&w.solid(0,90,31)&&w.solid(0,130,0));
  }
  const before=w.dead,prev=V(),probe=V(),dt=1/hz;
  let centerInside=0,crossings=0,wingInside=0,cleared=false,finite=true,death=null,near=null;
  const edge=V(),q=new T.Quaternion(),e=new T.Euler(0,0,0,'YXZ');
  for(let frame=0;frame<hz*(route==='avoid'?7:close?1:3);frame++){
    prev.copy(u.p);g.time+=dt;g.levelTime=g.time;army.update(dt);
    finite&&=[...u.p,...u.v,u.pitch,u.roll,u.yaw].every(Number.isFinite);
    if(!finite)break;
    if(u.hp<=0){
      death=round(g.time);
      // An already downed unit cannot grant another kill to a follow-up attack.
      army.area(u.p.clone(),8,200,g.player);army.line(prev,V(1,0,0),40,12,200,g.player);
      w.update(dt);army.update(dt);w.update(dt);break;
    }
    // Independently sample the whole just-travelled segment. Endpoints alone
    // can skip a one-cell facade when a jet moves 6.33 m per update.
    const count=Math.max(1,Math.ceil(prev.distanceTo(u.p)/.5));
    for(let i=1;i<=count;i++){
      probe.lerpVectors(prev,u.p,i/count);
      if(w.solid(probe.x,probe.y,probe.z)){crossings++;break}
    }
    if(w.solid(u.p.x,u.p.y,u.p.z))centerInside++;
    if(wing){
      q.setFromEuler(e.set(u.pitch,u.yaw,u.roll));
      // Native detailed jet wing at x=-6.32 and z=-3.20 before the mesh
      // model's 1.35 scale and the Army instance's 1.15 scale.
      edge.set(-6.32,0,-3.20).multiplyScalar(1.35*1.15).applyQuaternion(q).add(u.p);
      if(w.solid(edge.x,edge.y,edge.z))wingInside++;
    }
    if(u.p.x>25)cleared=true;
    if(!near||Math.abs(u.p.x)<Math.abs(near[0]))near=u.p.toArray().map(round);
    w.update(dt);
  }
  const damage=w.dead-before,alive=u.hp>0;
  const creditOK=effects.credit<=1&&army.kills===effects.credit&&(!alive||!effects.credit);
  const visible=alive?army.meshes[kind].count===1:army.meshes[kind].count===0;
  const response=alive||effects.explosions>0||damage>0;
  const clearPath=alive&&u.hp===initial&&cleared&&near&&Math.abs(near[2])<25&&near[1]>48&&near[1]<128&&!damage&&!effects.explosions;
  const ok=finite&&creditOK&&visible&&response&&!centerInside&&!crossings&&!wingInside&&(!open||clearPath)&&(route!=='avoid'||(alive&&cleared&&!damage&&!effects.explosions));
  const row={kind,route,hz,jolt,centerInside,crossings,wingInside,cleared,near,death,hp:u.hp,damage,...effects,creditOK,visible,finite,ok};
  army.dispose();w.dispose();assert.equal(joltInfo().bodies,0);
  return row;
}
const rows=[];
for(const jolt of [false,true])for(const hz of [30,60,120])for(const kind of ['jet','heli','drone']){
  for(const route of ['tower','corridor','breach','facade','avoid'])rows.push(trial(kind,route,hz,jolt));
  if(kind==='jet')for(const route of ['wing','wide'])rows.push(trial(kind,route,hz,jolt));
}
const failed=rows.filter(r=>!r.ok);
console.log(JSON.stringify({notes:[
  'Native Army updates with attack cooldown held, a stationary fighter and no reinforcements. Aircraft approach along +X. Both modes use game aircraft steering. Jolt covers the world geometry when enabled.',
  'Avoid requires survival and a completed seven-second pass. The jet starts 210 m back and the other two start 60 m back. Tower is the original 40 x 40 x 160 m challenge. Corridor is 60 m wide. Breach cuts a matching opening at y 48 to 128 m immediately before the first update. Facade starts 13.5 m ahead and is one cell thick.',
  'The jet wing is tested against 6 m and 13 m lateral clearances. Crossings count steps with a live center inside a remaining cell at any half-meter substep, after Army.update and before World.update. Damage is additional destroyed building cells. Death is in simulation seconds.'
],passed:rows.length-failed.length,rows},null,2));
if(!process.argv.includes('--record'))assert.deepEqual(failed,[]);
