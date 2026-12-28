// Handoff 65. Run with Node 26.15, three@0.186.1 and jolt-physics@1.0.0.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as T from 'three';
const root=process.argv[2]; if(!root) throw Error('Provide a trusted game checkout');
const three=import.meta.resolve('three'),jolt=process.env.RUIN_JOLT_FILE?
  pathToFileURL(resolve(process.env.RUIN_JOLT_FILE)).href:new URL('node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js',import.meta.url).href;
registerHooks({resolve(s,c,next){
  const url=s==='three'?three:s.includes('cdn.jsdelivr.net/npm/jolt-physics@1.0.0/')?jolt:null;
  return url?{url,shortCircuit:true}:next(s,c);
}});
const load=k=>import(pathToFileURL(resolve(root,'js',k+'.js')).href);
const {World,Volume}=await load('destruct'),{STYLE}=await load('materials'),{loadJolt,joltInfo}=await load('physics');
assert(await loadJolt());
let seed=2718; Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
function trial(hz,kind,count=1){
  const world=new World(new T.Scene(),{phys:260,slabs:130,debris:900});
  const tall=kind==='fragmented',walls=[],shots=[],dt=1/hz;
  const step=n=>{for(let i=0;i<n;i++)world.update(dt)};
  for(let i=0;i<count;i++){
    const v=new Volume(0,0,(i-(count-1)/2)*25,1,tall?40:6,tall?6:4,STYLE.STONE,.6,true);
    walls.push(v);world.add([v]);
  }
  world.startPhysics();step(3);
  const f=world.phys;
  function shoot(y,z,solid){
    assert.equal(world.solid(0,y,z),solid,'Unexpected target occupancy');
    const h=f.add(f.boxShape(.5,.5,.5),-5,y,z,null,{mesh:world.dm,i:shots.length,mass:2,half:.5});
    f.vel(h,55,0,0);shots.push({y,z,h,solid});
  }
  if(tall){
    // 220 occupied cells in narrow runs. Test both ends and an open notch after settling.
    const v=walls[0];for(let j=1;j<40;j+=2)world.kill(v,v.idx(0,j,5));
    step(hz/2);assert.equal(v.alive,220);
    shoot(9,2.5,true);shoot(121,2.5,true);shoot(126,12.5,false);
  }else{
    // Launch before the first update, including walls beyond the mesh inspection budget.
    for(const v of walls){
      if(kind!=='intact')world.kill(v,v.idx(0,2,2));
      shoot(10,v.z-7.5,true);shoot(10,v.z+2.5,kind==='intact');
    }
  }
  step(hz/2);
  const failures=shots.filter(({solid,h})=>!(solid?h.x < -2.5:h.x>8));
  const result={hz,kind,count,shots:shots.length,passed:shots.length-failures.length,
    failures:failures.slice(0,3).map(({y,z,solid,h})=>({y,z,solid,finalX:+h.x.toFixed(3)}))};
  for(const v of walls)for(let id=0;id<v.n;id++)if(v.hp[id])world.kill(v,id);
  step(hz/2);
  result.extraBodies=joltInfo().bodies-1-shots.length;
  world.dispose();assert.equal(joltInfo().bodies,0,'Jolt bodies leaked after world disposal');
  return result;
}
// Test exact placement as well as total volume. Include ragged grids, a checkerboard
// and a large intact block. Coordinates are local to the unrotated volume.
const {wallBoxes}=await load('physics');
function packing(){
 let occupied=0,packed=0;
 for(let run=0;run<128;run++){
  const nx=1+run%11,nz=1+(run*5)%9,ny=1+(run*7)%17;
  const v=new Volume(0,0,0,nx,ny,nz,STYLE.STONE,.4,true);
  if(run%8)v.carve((x,y,z)=>run%8===1?(x+y+z)%2===0:Math.random()<.65);
  const seen=new Uint8Array(v.n),before=v.hp.slice(),boxes=wallBoxes(v);
  for(const [x,y,z,w,h,d] of boxes){
   const x0=(x-w/2+v.W/2)/5,y0=(y-h/2)/4,z0=(z-d/2+v.D/2)/5;
   assert([x0,y0,z0,w/5,h/4,d/5].every(Number.isInteger));
   assert(x0>=0&&y0>=0&&z0>=0&&x0+w/5<=nx&&y0+h/4<=ny&&z0+d/5<=nz);
   for(let i=x0;i<x0+w/5;i++)for(let j=y0;j<y0+h/4;j++)for(let k=z0;k<z0+d/5;k++)seen[v.idx(i,j,k)]++;
  }
  assert.deepEqual(v.hp,before);
  assert.deepEqual(seen,before.map(n=>Number(!!n)));
  occupied+=v.alive;packed+=boxes.length;
 }
 return {cases:128,occupied,packed};
}
// Cycle between a centered box, a compound and a single off-center survivor.
// The renderer intentionally never rebuilds here. Verify native body count and position.
function churn(){
 const w=new World(new T.Scene(),{phys:130,slabs:60,debris:450});
 const v=new Volume(0,0,0,5,4,3,STYLE.STONE,.6,true);
 w.add([v]);w.startPhysics();const f=w.phys;
 f.walls();const id=v.pb.GetID().GetIndexAndSequenceNumber(),initial=joltInfo().bodies;
 let start,minimum=Infinity;
 for(let n=0;n<900;n++){
  v.hp.fill(n%3===2?0:1);
  if(n%3===1)v.hp[v.idx(2,0,1)]=0;
  if(n%3===2)v.hp[v.idx(4,3,0)]=1;
  v.alive=v.hp.reduce((a,x)=>a+Number(!!x),0);
  f.crack(v);f.walls();
  assert.equal(v.pb.GetID().GetIndexAndSequenceNumber(),id);
  assert.equal(joltInfo().bodies,initial);assert.equal(f.changed.size,0);
  assert(Math.abs(v.pb.GetShape().GetVolume()/100-v.alive)<.001);
  if(n%3===2){
   const p=v.pb.GetPosition();assert.deepEqual([p.GetX(),p.GetY(),p.GetZ()],[10,14,-5]);
  }
  if(n===89)start=joltInfo().freeMB;
  if(n>89)minimum=Math.min(minimum,joltInfo().freeMB);
 }
 const end=joltInfo().freeMB;
 assert(start-end < .05,'Jolt lost free memory after warmup');
 w.dispose();assert.equal(joltInfo().bodies,0);
 return {swaps:900,peakBodies:initial,freeMB:{start,minimum,end},remaining:joltInfo().bodies};
}

const rows=[30,60,120].flatMap(hz=>[trial(hz,'intact'),trial(hz,'breach'),trial(hz,'fragmented'),trial(hz,'burst',48)]);
console.log(JSON.stringify({rows,packing:wallBoxes?packing():null,churn:wallBoxes?churn():null},null,2));
if(!process.argv.includes('--record'))assert(wallBoxes&&rows.every(r=>r.shots===r.passed&&!r.extraBodies),'Check failed routes or stale wall bodies');
