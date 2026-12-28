// Ticket 79. Node 26.15 and three@0.186.1.
// node flood-source-gate.mjs <trusted game checkout> [--record]
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {registerHooks} from 'node:module';
if(!process.argv[2])throw Error('Pass a trusted game checkout');
const game=name=>import(pathToFileURL(resolve(process.argv[2],'js',name+'.js')).href);
const three=import.meta.resolve('three');
registerHooks({resolve(s,c,next){
 const url=s==='three'?three:s.startsWith('three/addons/')?new URL('../examples/jsm/'+s.slice(13),three).href:null;
 return url?{url,shortCircuit:true}:next(s,c);
}});
globalThis.location={search:''};
const {Flow}=await game('underground'),{GN,HALF}=await game('materials');
const rows=[],T=2*HALF/GN,A=T*T;
const near=(a,b)=>Math.abs(a-b)<=Math.max(.0001,Math.abs(b)*5e-6);
const record=(name,pass,values)=>rows.push({name,pass:Boolean(pass),...values});
function fixture({solid=()=>false,coast=false,bed=0}={},test){
 const gd=new Float32Array(GN*GN*4);
 if(bed)for(let i=0;i<gd.length;i+=4)gd[i]=bed;
 const f=new Flow({gd,solid,coast,sea:x=>coast&&x>434});
 try{test(f)}finally{f.dispose()}
}
function advance(f,seconds,hz=60){
 for(let i=0;i<seconds*hz;i++)f.update(1/hz);
}
// Count what is actually stored, including guard cells outside the active box.
// A balanced ledger alone cannot prove that water did not land inside a wall.
function measured(f){
 let volume=0,guard=0,blocked=0,bad=0;
 for(let o=0;o<f.d.length;o++){
  const v=f.d[o]*A;
  if(!Number.isFinite(v)||v<0)bad++;
  if(!v)continue;
  volume+=v;
  if(f.wall[o])blocked+=v;
  const i=o%GN,j=Math.floor(o/GN);
  if(i<2||j<2||i>GN-3||j>GN-3)guard+=v;
 }
 return {volume,guard,blocked,bad};
}
function account(name,f,supply,check=()=>true){
 const m=measured(f),t=f.totals;
 const valid=t&&['injected','drained','evaporated','retained','rejected','displaced']
  .every(k=>Number.isFinite(t[k])&&t[k]>=0);
 const pass=valid&&t.rejected<=t.drained+.0001&&near(t.injected,supply)&&
  near(m.volume,t.retained)&&near(f.vol,m.volume)&&near(m.volume+t.evaporated+t.drained,supply)&&
  m.bad===0&&m.guard===0&&m.blocked===0&&check(t,m);
 record(name,pass,{supply,...m,ledger:t?{...t}:null});
}

// Include the open control and an isolated pocket. Order is center, E, W, S, N.
const stencil=[[2,2],[6,2],[-2,2],[2,6],[2,-2]];
const read=f=>stencil.map(([x,z])=>f.d[f.cell(x,z)]*A);
for(let mask=0;mask<16;mask++){
 const solid=(x,y,z)=>!!(mask&((x>4?1:x<0?2:0)|(z>4?4:z<0?8:0)));
 fixture({solid},f=>{
  f.add(2,2,160);
  const weights=[40,...[1,2,4,8].map(bit=>mask&bit?0:15)];
  const sum=weights.reduce((a,b)=>a+b),expected=weights.map(k=>160*k/sum),actual=read(f);
  const pass=actual.every((v,i)=>expected[i]?near(v,expected[i]):v===0);
  record('open weights '+mask.toString(2).padStart(4,'0'),pass,{actual,expected});
  if(mask===1)account('wall supply before first step',f,160,t=>t.drained===0&&t.evaporated===0);
 });
}

for(const [side,solid,x,z] of [
 ['east',(x,y,z)=>x>4,6,2],['west',(x,y,z)=>x<0,-2,2],
 ['south',(x,y,z)=>z>4,2,6],['north',(x,y,z)=>z<0,2,-2]
]){
 fixture({solid},f=>{
  f.add(2,2,160);
  const o=f.cell(x,z);
  let peak=f.d[o];
  for(let i=0;i<300;i++){f.update(1/60);peak=Math.max(peak,f.d[o])}
  const depth=f.d[o],blocked=measured(f).blocked;
  record(side+' sealed for five seconds',f.wall[o]===1&&peak===0&&blocked===0&&
   f.px[o*4]===0&&!f.at(x,z,{}),{depth,m3:depth*A,peak,blocked,texel:f.px[o*4]});
  account(side+' five-second balance',f,160,(t,m)=>m.volume>0&&t.evaporated>0&&t.rejected===0);
 });
}

// A pressurized water main supplies up to 190 m³/s. Sum every cell behind the
// barrier independently of the solver's wall flags while feeding and draining.
for(const hz of [30,60,120]){
 fixture({solid:x=>x>4},f=>{
  let peakBehind=0,peakImbalance=0;
  const first=f.cell(6,2)%GN;
  for(let frame=1;frame<=3*hz;frame++){
   if(frame<=2*hz)f.add(2,2,190/hz);
   f.update(1/hz);
   if(frame%(hz/2))continue;
   let behind=0;
   for(let j=0;j<GN;j++)for(let i=first;i<GN;i++)behind+=f.d[j*GN+i]*A;
   peakBehind=Math.max(peakBehind,behind);
   const t=f.totals;
   if(t)peakImbalance=Math.max(peakImbalance,Math.abs(measured(f).volume+t.drained+t.evaporated-190*Math.min(2,frame/hz)));
  }
  account('sustained feed at '+hz+' Hz',f,380,(t,m)=>peakBehind===0&&peakImbalance<.002&&m.volume>0&&t.rejected===0);
  Object.assign(rows.at(-1),{peakBehind,peakImbalance:f.totals?peakImbalance:null});
 });
}

// The two samples remain open. Only their shared face intersects this 20 cm
// barrier. Reverse the direction as well to test ownership by the lower index.
for(const [x,z] of stencil.slice(1)){
 const name='thin face toward ('+x+', '+z+')';
 let sealed=true,plug=false;
 const solid=(a,y,b)=>sealed&&Math.abs(x!==2?a-(2+x)/2:b-(2+z)/2)<.1 ||
  plug&&Math.abs(a-2)<2&&Math.abs(b-2)<2;
 fixture({solid},f=>{
  const o=f.cell(2,2),p=f.cell(x,z),q=x!==2?f.qx:f.qz;
  const flux=()=>Math.sign(p-o)*q[Math.min(o,p)];
  f.add(2,2,85);
  const initial=f.d[p]*A,center=f.d[o]*A;
  advance(f,.5);
  const sealedVolume=f.d[p]*A;
  const dry=!f.wall[o]&&!f.wall[p]&&initial===0&&near(center,40)&&sealedVolume===0&&flux()===0;
  sealed=false;
  f.update(1/30);
  const openFlux=flux();
  f.update(1/30); // A single trickle can fall below the 3 mm film cutoff.
  const admitted=f.d[p]*A;
  sealed=true;
  f.update(1/30);
  record(name+' opens then stops',dry&&openFlux>0&&admitted>0&&flux()===0,
   {initial,center,sealedVolume,openFlux,admitted,reclosedFlux:flux()});
 });
 fixture({solid},f=>{
  f.add(2,2,85);
  plug=true;
  f.update(1/30);
  const across=f.d[f.cell(x,z)]*A;
  account(name+' survives adjacent displacement',f,85,(t,m)=>across===0&&near(t.displaced,40)&&m.volume>84);
  rows.at(-1).across=across;
 });
}

// Prime the same active box from farther west. The next supply must respect a
// brand-new barrier before any update has run, then use the reopened cell.
{
 let sealed=false;
 fixture({solid:x=>sealed&&x>4},f=>{
  f.add(-2,2,10);
  const o=f.cell(6,2);
  sealed=true;
  f.add(2,2,85);
  const closed=f.d[o]*A;
  sealed=false;
  f.add(2,2,100);
  const reopened=f.d[o]*A;
  record('cached stencil closes and reopens between deposits',closed===0&&near(reopened,15),{closed,reopened});
  account('cached stencil balance',f,195,t=>t.drained===0);
 });
}
for(const [name,solid] of [
 ['sealed center',(x,y,z)=>x>0&&x<4&&z>0&&z<4],
 ['buried outlet',()=>true]
]){
 fixture({solid},f=>{
  f.add(2,2,160);
  const atDeposit=measured(f).volume;
  advance(f,1);
  account(name,f,160,(t,m)=>atDeposit===0&&m.volume===0&&near(t.rejected,160)&&near(t.drained,160)&&t.evaporated===0);
 });
}
for(const [name,x,z] of [['outside map',-HALF-1,2],['open ocean',450,2]]){
 fixture({coast:true},f=>{
  f.add(x,z,160);
  advance(f,1);
  account(name,f,160,(t,m)=>m.volume===0&&near(t.drained,160)&&t.evaporated===0);
 });
}
for(const [name,x,z] of [
 ['northwest',-HALF+2.5*T,-HALF+2.5*T],['southeast',HALF-2.5*T,HALF-2.5*T]
]){
 fixture({},f=>{
  f.add(x,z,160);
  advance(f,2);
  account(name+' simulation edge',f,160,(t,m)=>m.volume>0&&t.rejected<160);
 });
}
fixture({coast:true,bed:-2},f=>{
 f.add(434,2,160);
 advance(f,2);
 account('shoreline outflow',f,160,(t,m)=>t.drained>0&&m.volume>0&&t.evaporated===0);
});
const pocket=(x,y,z)=>x<0||x>4||z<0||z>4;
for(const bed of [0,-2]){
 fixture({solid:pocket,bed},f=>{
  f.add(2,2,32);
  advance(f,2);
  account('isolated pool bed '+bed,f,32,(t,m)=>t.drained===0&&
   (bed===0?t.evaporated>0&&m.volume>31:t.evaporated===0&&near(m.volume,32)));
 });
}
fixture({solid:pocket},f=>{
 f.add(2,2,.001);
 advance(f,1);
 account('sub-threshold film',f,.001,(t,m)=>m.volume===0&&near(t.drained+t.evaporated,.001));
});
// The centre receives only its weighted share. A pulse big enough to
// overtop a sill if concentrated in one cell can still fall short in play.
fixture({},f=>{
 for(let j=0;j<GN;j++)f.W.gd[(j*GN+f.cell(6,2)%GN)*4]=2;
 f.add(2,2,48);
 const crest=f.cell(6,2);
 record('distributed head below crest',f.d[crest]===0&&f.d[crest-1]<2,
  {upstream:f.d[crest-1],crest:f.d[crest]});
 f.add(2,2,32);
 const initial=f.d[crest];
 f.update(1/30);
 record('raised head overtops crest',f.d[crest]>initial&&f.qx[crest-1]>0,
  {initial,crest:f.d[crest],flux:f.qx[crest-1]});
 account('overtopping balance',f,80);
});
{
 let sealed=false;
 fixture({solid:()=>sealed},f=>{
  for(let turn=1;turn<=5;turn++){
   sealed=false;
   f.add(2,2,80);
   sealed=true;
   f.update(1/30);
   f.update(1/30);
   account('fully enclosed reclosure '+turn,f,turn*80,(t,m)=>m.volume===0&&near(t.drained,turn*80));
  }
 });
}
const passed=rows.filter(r=>r.pass).length;
console.log(JSON.stringify({notes:[
 'Production Flow on a synthetic bed and obstacle field. Volumes in cubic meters, depths in meters. The wall stencil uses bits 1, 2, 4, 8 for east, west, south, north.',
 'Each balance independently sums the entire depth grid. Rejected supply is part of drainage. Displacement is an internal transfer.',
 'The east half-plane is the ticket 79 reproduction at 60 Hz. These fixtures isolate injection and accounting from real building topology.'
],passed,total:rows.length,rows},null,2));
if(!process.argv.includes('--record'))assert.deepEqual(rows.filter(r=>!r.pass).map(r=>r.name),[]);
