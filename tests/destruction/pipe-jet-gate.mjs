// Ticket 78. Node 26.15, three@0.186.1. Requires the continuous jet mesh.
// node pipe-jet-gate.mjs <trusted game checkout>
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {registerHooks} from 'node:module';
import * as T from 'three';
if(!process.argv[2])throw Error('Game path required');
const game=k=>import(pathToFileURL(resolve(process.argv[2],'js',k+'.js')).href);
const three=import.meta.resolve('three');
registerHooks({resolve(s,c,next){
 const url=s==='three'?three:s.startsWith('three/addons/')?new URL('../examples/jsm/'+s.slice(13),three).href:null;
 return url?{shortCircuit:true,url}:next(s,c);
}});
globalThis.location={search:''};
const {World}=await game('destruct'),{Under}=await game('underground'),{rng}=await game('util');
const {HALF,GN}=await game('materials');
const round=x=>+x.toFixed(4),rows=[],noop=()=>{};
const cell=2*HALF/GN,saddle=(i,j)=>2+((i+j)&1)*3;
// Give alternate vertices of the flood mesh different heights. Cast a ray
// into its native triangle indices to check the diagonal at the visible jet.
function reference(water,x,z){
 const g=water.geometry.clone(),p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  const a=Math.floor((water.position.x+p.getX(i)+HALF)/cell);
  const b=Math.floor((water.position.z+p.getZ(i)+HALF)/cell);
  p.setY(i,saddle(a,b));
 }
 g.computeBoundingSphere();
 const m=new T.Mesh(g,water.material);m.position.copy(water.position);m.updateMatrixWorld(true);
 const ray=new T.Raycaster(new T.Vector3(x,20,z),new T.Vector3(0,-1,0));
 const hit=ray.intersectObject(m,false)[0];g.dispose();
 assert(hit,'Expected a water triangle at the mouth');
 return hit.point.y;
}
function fixture(phys,run){
 Math.random=rng(37);
 const q={phys,debris:48,slabs:16},w=new World(new T.Scene(),q);w.kind='city';
 const u=w.under=new Under(w,{},rng(11),q);
 const fx=w.fx={smoke:noop,flash:noop,sparks:noop,heat:noop,add:noop};
 u.cam={x:20,z:20};
 const mesh=u.jets.mesh,g=mesh.geometry;
 let disposed=0;
 g.addEventListener('dispose',()=>disposed++);
 mesh.material.addEventListener('dispose',()=>disposed++);
 // During the final display tick only, hold a known water surface over
 // the actual crater. A uniform depth would copy the crater's shape, so
 // subtract the local elevation to make the pool level.
 function display(level){
  if(level===undefined){u.update(1/60);return}
  const f=u.flow,d=f.d.slice(),px=f.px.slice(),wet=f.wet;
  try{
   f.add=f.update=noop;
   f.wet=level!==-Infinity;f.d.fill(0);f.px.fill(0);
   if(f.wet)for(let n=0;n<d.length;n++){
    const h=level==='saddle'?saddle(n%GN,Math.floor(n/GN)):level;
    f.px[4*n]=f.d[n]=Math.max(0,h-w.gd[4*n]);
   }
   u.update(1/60);
  }finally{
   delete f.add;delete f.update;
   f.d.set(d);f.px.set(px);f.wet=wet;
  }
 }
 function measure(ticks,expected,level){
  for(let k=1;k<ticks;k++)u.update(1/60);
  display(level);
  const {start,count}=g.drawRange,{position:p,color:c}=g.attributes;
  assert.equal(mesh.geometry,g);assert.equal(u.jets.count,expected);
  assert.equal(mesh.visible,expected>0);
  assert.equal(start,0);assert(count>=0&&count%3===0&&count<=g.index.count);
  if(!expected){assert.equal(count,0);return []}
  // Each outlet appends an equally sized strip. Follow only the live
  // triangles, even when a previous frame used more of the same buffer.
  const stride=count/expected;
  assert(stride>0&&stride%3===0);
  const seen=new Set(),parts=[];
  for(let n=0;n<expected;n++){
   const ids=new Set();
   for(let i=n*stride;i<(n+1)*stride;i++)ids.add(g.index.getX(i));
   const points=[];
   for(const i of ids){
    assert(!seen.has(i)&&i>=0&&i<p.count&&i<c.count);seen.add(i);
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=c.getW(i);
    for(const attr of Object.values(g.attributes))for(let k=0;k<attr.itemSize;k++)
     assert(Number.isFinite(attr.getComponent(i,k)));
    assert(a>=0&&a<=1);points.push({x,y,z,a});
   }
   assert(points.length>=3&&points.some(v=>v.a>0));parts.push(points);
  }
  return parts;
 }
 try{run(w,u,fx,measure)}finally{w.dispose()}
 assert.equal(disposed,2);
}
const mean=(list,read)=>list.reduce((sum,v)=>sum+read(v),0)/list.length;
for(const phys of [130,260,420])for(const ax of [0,1])fixture(phys,(w,u,fx,measure)=>{
 const along=v=>ax?v.x:v.z,across=v=>ax?v.z:v.x;
 function sample(label,ticks,expected,level){
  const parts=measure(ticks,expected,level),cores={};
  for(const list of parts){
   const side=mean(list,along)<4?1:-1,medium=mean(list,across)<54.2?'water':'steam';
   const key=medium+(side>0?'Low':'High');
   assert(!cores[key]);
   // Resolve cap centres from positions. No assumption about tube radius,
   // number of rings, colour palette or emission order.
   const d=v=>(along(v)-4)*side;
   const a=Math.min(...list.map(d)),b=Math.max(...list.map(d));
   const base=list.filter(v=>Math.abs(d(v)-a)<1e-4),tip=list.filter(v=>Math.abs(d(v)-b)<1e-4);
   const reach=b-a,y=mean(base,v=>v.y),rise=mean(tip,v=>v.y)-y;
   const opacity=mean(base,v=>v.a);
   assert(reach>0&&a>=-4.01&&b<=.01,'Jet must point into its own half of the gap');
   assert(mean(tip,v=>v.a)<opacity,'Tip must fade');
   if(medium==='steam')assert(rise>0,'Steam must bend upward');
   const clearance=Math.min(...list.map(v=>v.y-w.height(v.x,v.z)));
   cores[key]={reach:round(reach),rise:round(rise),y:round(y),opacity:round(opacity),clearance:round(clearance)};
   if(level==='saddle'){
    const line=medium==='water'?52.6:55.8,v=4+a*side;
    const ref=reference(u.water,ax?v:line,ax?line:v);
    const err=Math.abs(y-ref);
    assert(err<.1,'Jet height must follow the flood triangle');
    cores[key].surfaceError=round(err);
   }
  }
  if(expected)assert(cores.waterLow&&cores.waterHigh);
  if(expected===4)assert(cores.steamLow&&cores.steamHigh);
  rows.push({label,phys,ax,count:parts.length,triangles:u.jets.mesh.geometry.drawRange.count/3,cores});
  return cores;
 }
 sample('intact',1,0);
 w.crater(ax?4:52.6,ax?52.6:4,6,8);
 sample('onset',1,4);
 const full=sample('open',29,4,-Infinity);
 u.cam={x:610,z:610};sample('hidden',30,0);
 u.cam={x:20,z:20};w.fx=null;sample('effects off',30,0);
 w.fx=fx;sample('return',1,4,'saddle');
 const wet=sample('flooded',209,4,2);
 for(const key of ['waterLow','waterHigh']){
  assert(wet[key].reach<full[key].reach,'Submerged stream must shorten');
  assert(wet[key].y>full[key].y,'Foam must rise with the pool');
  assert(Math.abs(wet[key].y-2)<.25,'Foam must follow the test water surface');
 }
 sample('steam expired',26*60,2);
 const tail=sample('water fading',22*60,2,2);
 for(const key of ['waterLow','waterHigh'])assert(tail[key].opacity<wet[key].opacity);
 sample('both expired',3*60,0);
});
for(const phys of [130,260,420])fixture(phys,(w,u,fx,measure)=>{
 for(let n=0;n<4;n++)w.crater(52.6+n*96,4,6,8);
 const cap=phys===130?9:14,parts=measure(20,cap);
 assert.equal(u.leaks.length,16);
 assert.equal(u.emitters.length,cap);
 rows.push({label:'capacity',phys,count:parts.length,triangles:u.jets.mesh.geometry.drawRange.count/3});
});
console.log(JSON.stringify({notes:[
 'Indexed jet geometry from a real city excavation at 60 Hz. No GPU rasterization. Low and High suffixes are the two ends of a cut, independent of graphics quality.',
 'The last display tick is dry for open, at +2 m for flooded and fading, and alternates +2 and +5 m between vertices on return. All other frames use live flow.',
 'On return, surfaceError compares the base ring centre with a raycast into the displaced water mesh. Vertex ripples are allowed a 0.1 m tolerance.',
 'Reach, vertical rise, initial centre height and minimum ground clearance are in metres. A negative clearance means part of a ring enters the bank.',
 'Visibility, emitter saturation, geometry reuse and disposal use the live objects. Particle requests and injected volumes are covered by pipe-flow-gate.mjs.'
],passed:rows.length,total:rows.length,rows},null,2));
