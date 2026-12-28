// Node 26.15.0, three@0.186.1 and jolt-physics@1.0.0. Run against a trusted checkout.
// node structural-gate.mjs <game path> [--record]   (#63â€“64, adapted from Building checks.mjs)
import {registerHooks} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Scene} from 'three';
import assert from 'node:assert/strict';
const root=process.argv[2];
if(!root) throw Error('Pass a game checkout path');
const three=import.meta.resolve('three'),jolt=process.env.RUIN_JOLT_FILE?pathToFileURL(resolve(process.env.RUIN_JOLT_FILE)).href:new URL('node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js',import.meta.url).href;
registerHooks({resolve(s,c,n){const url=s==='three'?three:s.includes('cdn.jsdelivr.net/npm/jolt-physics@1.0.0/')?jolt:null;return url?{url,shortCircuit:true}:n(s,c)}});
const mod=k=>import(pathToFileURL(resolve(root,'js',k+'.js')).href);
const {World,Volume}=await mod('destruct'),{STYLE}=await mod('materials'),{loadJolt,joltInfo}=await mod('physics');
assert(await loadJolt(),'Jolt unavailable');
const failures=[],check=(ok,label)=>{if(!ok)failures.push(label)};
const stone=(width,rows,y=0,x=0,depth=6)=>new Volume(x,y,0,width,rows,depth,STYLE.STONE,.6,y===0);
function cut(v,w,keep){for(let i=0;i<v.nx;i++)for(let k=0;k<v.nz;k++)if(!keep(i,k))w.kill(v,v.idx(i,0,k))}
function trial(name,parts,useJolt,act){
 let seed=2718;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const w=new World(new Scene(),{phys:260,slabs:130,debris:900}),b=w.add(parts);
 let awarded=0,events=0,lean=0,drop=0;
 try{
  if(useJolt){w.startPhysics();assert(w.phys)}
  w.onCollapse=which=>{if(which===b)events++};
  const advance=n=>{while(n--){
   w.update(1/60);awarded+=w.killedNow;w.killedNow=0;
   for(const o of w.bodies){
    if(!lean){const z=-(o.hinge?.axis.z??o.w.z);if(Math.abs(z)>.01)lean=Math.sign(z)}
    const head=o.vols[0]; // initial center height minus current center
    drop=Math.max(drop,head.y-head.rel.y-o.matrix.elements[13]);
   }
  }};
  advance(2);const sample=act(w,b,advance);
  check(b.left===parts.reduce((n,v)=>n+v.hp.filter(Boolean).length,0)&&w.dead===b.total-b.left&&awarded===w.dead&&events===Number(b.down)&&w.levelled===events,name+' cell and collapse credit');
  return {name,standing:b.left,credited:awarded,events,lean,drop:+drop.toFixed(2),...sample};
 }finally{w.dispose()}
}
// Every stack has 828 cells. Remove all but the middle four in the bottom row.
const splits=[[23],[2,21],[2,1,20],[2,1,2,18]].map(layout=>{
 let y=0;const parts=layout.map(h=>{const v=stone(6,h,y);y+=v.H;return v});
 return trial('stack '+layout.join('/'),parts,false,(w,b,advance)=>{
  cut(parts[0],w,(i,k)=>i>=2&&i<=3&&k>=2&&k<=3);advance(12);
  return {falling:w.bodies.reduce((s,o)=>s+o.n,0)};
 });
});
for(const r of splits)check(r.standing===4&&r.falling===792&&r.events===1,r.name+' failure plane');
// Same 4-column support, with a centered or offset 240-cell top section on a 1-story transfer slab.
const moments=[[-1,false],[1,false],[0,false],[-1,true],[1,true]].map(([side,removed])=>{
 const base=stone(8,2),top=stone(2,20,12,side*15);
 return trial('offset '+side+(removed?' unloaded':''),[base,stone(8,1,8),top],false,(w,b,advance)=>{
  if(removed){for(let i=0;i<top.n;i++)w.kill(top,i);advance(12)}
  cut(base,w,i=>i>=2&&i<=5);advance(12);return {side,removed};
 });
});
for(const r of moments)check(r.side&&!r.removed?r.lean===r.side&&r.standing===24:r.lean===0&&r.standing===(r.removed?120:360),r.name+' load');
// Start all 192 cells at y=0. Only terrain edits may trigger foundation failure.
const ground=[];
for(const jolt of [false,true])for(const kind of ['flat','remote','scorch','ring','clear','left','right']){
 const v=stone(4,12,0,0,4),side=kind==='left'?-1:kind==='right'?1:0;
 const r=trial((jolt?'Jolt ':'simple ')+kind,[v],jolt,(w,b,advance)=>{
  if(kind==='remote')w.crater(80,0,20,10);
  if(kind==='scorch')w.scorch(0,0,30,.9);
  if(kind==='ring')w.crater(0,0,5.5,8);
  if(kind==='clear')w.crater(0,0,35,10);
  if(side)w.crater(side*26,0,31,10);
  const under=x=>w.height(x,0);
  if(kind==='ring')assert(under(0)<-2&&under(9)>-1);
  if(kind==='clear')assert(under(-9)<-5&&under(9)<-5);
  if(side)assert(under(side*8)<-4&&under(-side*8)>-1);
  advance(300);
  return {baseY:v.y};
 });
 ground.push(r);
 if(kind==='clear')check((r.standing===0&&r.drop>1&&r.events===1)||r.baseY<-2,r.name+' unsupported');
 else if(side)check((r.lean===side&&r.standing<192)||(!r.lean&&(r.drop>1||r.baseY<-1)),r.name+' tilt or settle');
 else check(r.standing===192&&r.drop===0&&!r.events,r.name+' stable');
}
// Ground variations independent of the test map. The diagonal fixtures isolate
// bearing geometry by withdrawing ground at selected sample points.
const terrain=[];
for(const kind of ['slope','slope cut','buried','elevated','ghost','diagonal','reverse diagonal','minor cut']){
 const w=new World(new Scene(),{phys:130,slabs:60,debris:450});
 const v=stone(4,12,kind==='elevated'?8:0,0,4);
 if(kind.startsWith('slope'))w.paint(0,0,50,(o,d,i)=>{w.gd[o]=(i-160)*.4});
 if(kind==='buried')w.paint(0,0,50,o=>{w.gd[o]=3});
 const b=w.add([v],{ghost:kind==='ghost'});
 if(kind.endsWith('diagonal')){
  const sign=kind==='diagonal'?1:-1;
  w.height=(x,z)=>sign*(x+z)>=0?-8:0;
  b.dirty=true;v.dug=true;
 }else if(kind==='slope')b.dirty=true;
 else w.crater(0,0,35,kind==='buried'?1:kind==='minor cut' ? .2 : 10);
 for(let i=0;i<5;i++)w.update(1/60);
 const angular=w.bodies[0]?.hinge?.axis||w.bodies[0]?.w;
 const sign=kind==='diagonal'?1:kind==='reverse diagonal'?-1:0;
 const falls=!!sign||kind==='slope cut';
 check(b.left===(falls?0:192)&&w.dead===(falls?192:0)&&w.levelled===Number(falls),'terrain '+kind);
 if(sign)check(angular&&Math.sign(angular.x)===sign&&-Math.sign(angular.z)===sign,kind+' direction');
 terrain.push({kind,standing:b.left,credited:w.dead,levelled:w.levelled});
 w.dispose();
}
assert.equal(joltInfo().bodies,0);
console.log(JSON.stringify({splits,moments,ground,terrain,failures}));
if(!process.argv.includes('--record'))assert.equal(failures.length,0,failures.join(', '));
