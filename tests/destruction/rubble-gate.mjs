// Node 26.15, three@0.186.1, jolt-physics@1.0.0. Pass a trusted checkout and optionally --record.
import * as T from 'three';
import {registerHooks} from 'node:module';
import {resolve,dirname} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=process.argv[2];if(!root)throw Error('Provide a trusted game checkout');
const dir=dirname(fileURLToPath(import.meta.url)),three=import.meta.resolve('three');
const jolt=pathToFileURL(resolve(process.env.RUIN_JOLT_FILE||resolve(dir,'node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js'))).href;
registerHooks({resolve(s,c,n){
 const url=s==='three'?three:s.startsWith('https://cdn.jsdelivr.net/npm/jolt-physics@1.0.0/')?jolt:s.startsWith('three/addons/')?new URL('../examples/jsm/'+s.slice(13),three).href:null;
 return url?{url,shortCircuit:true}:n(s,c)
}});
const load=name=>import(pathToFileURL(resolve(root,'js',name+'.js')).href);
const {World,Volume,GRAV,CY}=await load('destruct'),{STYLE}=await load('materials'),{loadJolt,joltInfo}=await load('physics');
if(!await loadJolt())throw Error('Jolt failed to load');
const round=x=>+x.toFixed(4);
function roof(hz,jolt,kind){
 let seed=17;Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 const wet=kind==='water',cut=wet||kind==='crater',full=kind==='full',low=kind==='low';
 const w=new World(new T.Scene(),{phys:130,slabs:full?1:60,debris:full?2:450});
 const n=low?1:2,h=low?CY:15*CY;
 const block=(y,ny)=>new Volume(0,y,0,n,ny,n,STYLE.STONE,.6,y===0);
 const support=block(0,h/CY),cap=block(h,1),b=w.add([support,cap]);
 if(jolt)w.startPhysics();
 w.update(1/hz);
 if(full){
  for(let i=0;i<w.dn;i++)w.chunk(90+i,400,90,0,0,0,.4,STYLE.STONE);
  if(jolt)w.slab(80,400,80,0,0,0,STYLE.STONE);
 }
 const saturated=full&&w.dm.count===w.dn&&(!jolt||w.sm.count===w.sn);
 let tick=0,collapses=0,piece=null,retired=null,firstY=null,midY=null,firstSlots=0,cutHeight=0;
 const deposits=[],rings=[],paint=w.rubble.bind(w);
 w.rubble=(x,z,amount)=>{deposits.push({time:round(tick/hz),x:round(x),ground:round(w.height(x,z))});paint(x,z,amount)};
 w.onCollapse=building=>{if(building)collapses++};
 for(let i=0;i<support.n;i++)w.kill(support,i);
 for(tick=1;tick<=hz*5;tick++){
  if(cut&&tick===hz+1){
   // No networks, props or FX during the cut. Water is injected only after it.
   w.crater(0,0,35,10);
   cutHeight=round(w.height(0,0));
   if(wet){
    w.waterAt=(x,z)=>({d:1-w.height(x,z),y:1,vx:0,vz:0});
    w.fx={ring:()=>rings.push(round(tick/hz)),add(){},dust(){},smoke(){},sparks(){}};
   }
  }
  w.update(1/hz);
  if(tick===1){
   piece=w.bodies[0];firstY=piece?round(piece.pos.y):null;
   firstSlots=piece?.vols[0].slots.length||0;
   if(piece)piece.vel.x=2;
  }
  if(tick===(low?Math.floor(hz/3):hz*2)&&w.bodies.length)midY=round(w.bodies[0].pos.y);
  if(!w.bodies.length&&retired===null)retired=round(tick/hz);
 }
 const arrival=wet?rings[0]:deposits[0]?.time;
 const minTime=Math.sqrt(2*(h-(wet?1:cut?-6:0))/GRAV)-2/hz-.04;
 const visible=firstY>h&&firstSlots>0&&midY>0&&midY<firstY;
 const landed=arrival>=minTime&&arrival<minTime+.4&&arrival===retired
  &&(wet?deposits.length===0&&rings.length===1:deposits.length===1&&rings.length===0&&deposits[0].x>(low?0:1));
 const clear=w.bodies.length===0&&piece?.vols.every(v=>!v.slots.length);
 const score=b.left===0&&w.dead===b.total&&w.killedNow===b.total&&w.levelled===1&&collapses===1;
 const ok=visible&&landed&&clear&&score&&(!full||saturated)&&(!cut||cutHeight<-6)&&(kind!=='crater'||deposits[0]?.ground<-6);
 const result={kind,hz,jolt,cells:cap.n,firstY,midY,firstSlots,retired,cutHeight,saturated,deposits,rings,score,clear,ok};
 w.dispose();return result;
}
function overflow(hz,jolt,wet,strip=false){
 const w=new World(new T.Scene(),{debris:2,phys:130,slabs:1});
 // Four-cell overhang, attached to the roof by one bridge. Its path to ground is clear.
 const v=new Volume(10,0,10,6,16,6,STYLE.STONE,.6,true);
 v.carve((i,j,k)=>j===15?((i<2&&k<2)||(i===2&&k===1)||i>=3||k>=3):i>=2||k>=2);
 const b=w.add([v]),total=b.total;
 // Actual detached sections stay far above and away from the test site.
 for(let i=0;i<23;i++){
  const f=new Volume(120+i*14,400,0,2,2,2,STYLE.STONE,.6);
  w.detach(w.add([f]),[[f,0]],0,0);
 }
 if(jolt)w.startPhysics();
 const prior=w.dead;
 let tick=0,firstY=null,midY=null,count=0,retired=null;
 const deposits=[],rings=[],paint=w.rubble.bind(w);
 w.rubble=(x,z,a)=>{deposits.push({time:round(tick/hz),x:round(x),z:round(z),ground:round(w.height(x,z))});paint(x,z,a)};
 w.kill(v,v.idx(2,15,1));
 for(tick=1;tick<=hz*4;tick++){
  if(tick===hz+1){
   if(strip){
    // A narrow flooded trench under the centroid misses all four cell centers.
    w.height=(x,z)=>Math.abs(x)<2?-8:0;
    w.waterAt=(x,z)=>Math.abs(x)<2?{y:-1,d:7,vx:0,vz:0}:null;
   }else{
    w.crater(0,0,9,10);
    if(wet)w.waterAt=(x,z)=>({y:1,d:1-w.height(x,z),vx:0,vz:0});
   }
   w.fx={ring:p=>rings.push({time:round(tick/hz),y:round(p.y)}),dust(){},add(){}};
  }
  w.update(1/hz);
  const f=w.pendingFalls?.[0];
  if(tick===1&&f){firstY=round(f.p.y);count=f.count}
  if(tick===2*hz&&f)midY=round(f.p.y);
  if(!f&&retired===null)retired=round(tick/hz);
 }
 const t=wet?rings[0]?.time:deposits[0]?.time;
 const landed=t===retired&&t>=(strip?2.60:wet?2.55:2.72)&&t<=(strip?2.70:wet?2.73:3.03)
   &&(wet?rings.length===1&&rings[0].y===1&&!deposits.length:
     deposits.length===1&&!rings.length&&(strip?Math.abs(deposits[0].x)===2.5&&deposits[0].ground===0:deposits[0].ground<-6));
 const score=w.dead-prior===5&&w.killedNow===w.dead&&total-b.left===5&&w.levelled===0;
 const clear=w.pendingFalls?.length===0&&w.bodies.length===23;
 const ok=!!(count===4&&firstY>60&&midY>0&&midY<firstY&&landed&&score&&clear);
 w.dispose();
 return {kind:strip?'overflowBanks':wet?'overflowWater':'overflowDry',hz,jolt,firstY,midY,count,retired,deposits,rings,score,clear,ok};
}
function shelf(hz,jolt){
 const w=new World(new T.Scene(),{debris:2,phys:130,slabs:1});
 const base=new Volume(0,0,0,2,6,2,STYLE.STONE,.6,true);
 const roof=new Volume(0,25,0,2,1,2,STYLE.STONE,.6);
 w.add([base]);const b=w.add([roof]);
 if(jolt)w.startPhysics();
 w.detach(b,[[roof,0]],0,0);
 const o=w.bodies[0],deposits=[],paint=w.rubble.bind(w);
 let tick=0;
 w.rubble=(x,z,a)=>{deposits.push(round(tick/hz));paint(x,z,a)};
 for(;tick<16*hz;tick++)w.update(1/hz);
 const supported=!!o.sleep&&w.bodies.includes(o)&&o.vols[0].slots.length>0;
 const y=round(o.pos.y);
 for(let id=0;id<base.n;id++)if(base.hp[id])w.kill(base,id);
 for(;tick<19*hz;tick++)w.update(1/hz);
 const score=w.dead===w.total&&w.killedNow===w.dead,clear=!w.bodies.length&&!o.vols[0].slots.length;
 const ok=supported&&Math.abs(y-26)<.1&&score&&clear&&deposits.length===1&&deposits[0]>17;
 w.dispose();
 return {kind:'supportedRoof',hz,jolt,y,supported,score,clear,deposits,ok};
}

const rows=[30,60,120].flatMap(hz=>[false,true].flatMap(jolt=>[
 shelf(hz,jolt),...['flat','low','crater','water','full'].map(kind=>roof(hz,jolt,kind)),
 overflow(hz,jolt,false),overflow(hz,jolt,true),overflow(hz,jolt,false,true)
]));
const remaining=joltInfo().bodies;
console.log(JSON.stringify({notes:['High roofs are four cells at 60 m. Low roofs are one cell at 4 m. Support destruction uses World.kill. A surviving piece is given 2 m/s horizontal drift after the first update.','Crater and water cases excavate one second into the fall without any underground network. The wet fixture then supplies a surface at 1 m and counts ring calls. The full fixture fills two visual slots and the Jolt slab slot where available.','Supported roofs rest for 16 seconds before removal of their support, then have three seconds to land. Other roof trials run for five seconds. One building credit, correct cell credit and released draw slots are required. Overflow trials run four seconds with 23 real detached sections in flight, plus a bridge cell removed from an intact tower. The overhang must leave the tower standing and land once.','The bank fixture substitutes a 4 m wide flooded trench beneath the overhang centroid after one second. All four occupied cell centers remain above dry banks. A single dry bank deposit is expected.'],passed:rows.filter(r=>r.ok).length,remaining,rows},null,2));
if(!process.argv.includes('--record')){
 assert.equal(remaining,0);
 assert.deepEqual(rows.filter(r=>!r.ok),[]);
}
