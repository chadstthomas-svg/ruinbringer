// Ticket 75. Node 26.15 and three@0.186.1. Run on a trusted game checkout.
// node ground-mesh-gate.mjs <game path> [--record]
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
import * as T from 'three';
if(!process.argv[2])throw Error('Pass a trusted game directory');
const root=resolve(process.argv[2]),path=k=>resolve(root,'js',k+'.js');
const game=k=>import(pathToFileURL(path(k)).href),three=import.meta.resolve('three');
registerHooks({resolve(s,c,n){
 const url=s==='three'?three:s.startsWith('three/addons/')?new URL('../examples/jsm/'+s.slice(13),three).href:null;
 return url?{url,shortCircuit:true}:n(s,c);
}});
globalThis.location={search:''};
const {World}=await game('destruct'),{HALF,GN}=await game('materials'),{rng}=await game('util');
const Terrain=existsSync(path('terrain'))?(await game('terrain')).Terrain:null;
const round=x=>+x.toFixed(5),pitch=HALF*2/GN,rows=[],stitches=[],lod=[];
const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0)),hits=[];

// Only pre-75 builds need this reconstruction. Reproduce the texture's
// bilinear sampling independently of the gameplay height function.
function legacy(w,material){
 const tiles=[],tw=HALF*2/5,seg=Math.round(w.q.ground/5),d=w.gd;
 for(let i=0;i<5;i++)for(let j=0;j<5;j++){
  const g=new T.PlaneGeometry(tw,tw,seg,seg).rotateX(-Math.PI/2).translate((i+.5)*tw-HALF,0,(j+.5)*tw-HALF);
  const mesh=new T.Mesh(g,material);w.group.add(mesh);tiles.push({mesh});
 }
 return {tiles,focus(){
  for(const {mesh} of tiles){
   const g=mesh.geometry,p=g.attributes.position;
   for(let k=0;k<p.count;k++){
    const x=p.getX(k),z=p.getZ(k);
    if(Math.max(Math.abs(x),Math.abs(z))>=HALF-5)continue;
    const u=(x+HALF)/pitch-.5,v=(z+HALF)/pitch-.5,i=Math.floor(u),j=Math.floor(v);
    const a=u-i,b=v-j,o=(j*GN+i)*4;
    p.setY(k,((1-a)*d[o]+a*d[o+4])*(1-b)+((1-a)*d[o+GN*4]+a*d[o+GN*4+4])*b);
   }
   g.computeBoundingSphere();
  }
 }};
}
function fixture(quality,f){
 Math.random=rng(37);
 const w=new World(new T.Scene(),{debris:48,slabs:12,phys:130,ground:quality==='low'?160:320});
 const mat=new T.MeshBasicMaterial(),surface=Terrain?new Terrain(w,mat):legacy(w,mat);
 if(Terrain)w.terrain=surface;
 const meshes=surface.tiles.map(t=>t.mesh);
 const focus=(x,z,camera,fighters)=>{
  w.flush();surface.focus({x,z},camera,fighters);w.group.updateMatrixWorld(true);
  return meshes.reduce((n,m)=>n+Math.min(m.geometry.index.count,m.geometry.drawRange.count)/3,0);
 };
 try{f(w,focus,meshes)}finally{w.dispose()}
}

// Validate each active edge exactly once from either side, across tile
// boundaries as well as at 4-to-8 m transitions. Ignore unused index capacity.
function topology(quality,stage,meshes){
 const side=HALF*2+1,N=side*side,heights=new Map(),edges=new Map();
 let seams=0,seamMax=0,invalid=0,area=0,triangles=0;
 function edge(a,b){
  const k=(a<b?a*N+b:b*N+a),old=edges.get(k);
  if(old===undefined)edges.set(k,a<b?1:-1);
  else if(old===(a<b?-1:1))edges.set(k,0);
  else invalid++;
 }
 for(const m of meshes){
  const g=m.geometry,p=g.attributes.position,index=g.index,ids=[];
  const start=g.drawRange.start,end=Math.min(index.count,start+g.drawRange.count);
  assert.equal((end-start)%3,0);
  function id(i){
   if(ids[i]!==undefined)return ids[i];
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   assert(Number.isInteger(x)&&Number.isInteger(z)&&Number.isFinite(y)&&Math.max(Math.abs(x),Math.abs(z))<=HALF);
   const key=(x+HALF)*side+z+HALF;
   if(heights.has(key)){seams++;seamMax=Math.max(seamMax,Math.abs(y-heights.get(key)))}
   else heights.set(key,y);
   return ids[i]=key;
  }
  for(let k=start;k<end;k+=3){
   const a=index.getX(k),b=index.getX(k+1),c=index.getX(k+2),A=id(a),B=id(b),C=id(c);
   edge(A,B);edge(B,C);edge(C,A);triangles++;
   const twice=(p.getZ(b)-p.getZ(a))*(p.getX(c)-p.getX(a))-(p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a));
   if(!(twice>0))invalid++;area+=twice*.5;
  }
 }
 let holes=0;
 for(const [k,open] of edges)if(open){
  const a=Math.floor(k/N),b=k%N;
  if((a<side&&b<side)||(a>=N-side&&b>=N-side)||(a%side===0&&b%side===0)||(a%side===side-1&&b%side===side-1))continue;
  holes++;
 }
 const pass=area===(2*HALF)**2&&!holes&&!invalid&&seamMax<.0001;
 stitches.push({quality,stage,triangles,area,seams,seamMax:round(seamMax),holes,invalid,pass});
}

function scan(quality,name,w,meshes,x,z,r){
 const radius=r*1.25,n=Math.ceil(radius),diffs=[];
 let center,worst,missing=0,split=0;
 for(let dz=-n;dz<=n;dz++)for(let dx=-n;dx<=n;dx++){
  const a=x+dx,b=z+dz;
  if(Math.hypot(dx,dz)>radius||Math.max(Math.abs(a),Math.abs(b))>HALF-pitch/2)continue;
  ray.ray.origin.set(a,140,b);hits.length=0;ray.intersectObjects(meshes,false,hits);
  if(!hits.length){missing++;continue}
  if(hits[0].point.y-hits.at(-1).point.y>.0001)split++;
  const logic=w.height(a,b),mesh=hits[0].point.y,err=Math.abs(mesh-logic);
  diffs.push(err);
  if(!dx&&!dz||!worst||err>worst.error){
   const item={x:a,z:b,logic:round(logic),mesh:round(mesh),error:round(err)};
   if(!dx&&!dz)center=item;
   if(!worst||err>worst.error)worst=item;
  }
 }
 diffs.sort((a,b)=>a-b);
 const points=diffs.length,p50=diffs[Math.floor(points/2)],p95=diffs[Math.ceil(points*.95)-1],max=diffs.at(-1);
 const pass=!!center&&center.logic<-.5&&!missing&&!split&&p50<.25&&p95<.5&&max<.5;
 rows.push({quality,name,points,missing,split,p50:round(p50??Infinity),p95:round(p95??Infinity),max:round(max??Infinity),over1:diffs.filter(d=>d>1).length,center,worst,pass});
}

for(const quality of ['low','medium','high']){
 for(const [name,x,z,r,d,floor] of [
  ['shallow',2,2,9.5,5.2,-10.5],['deep',2,2,16,18,-30],['between',0,0,16,18,-30],
  ['wide',2,2,31,9,-10.5],['seam',130,-126,16,18,-30],
  ['off-grid',-127.25,384.5,16,18,-30],['boundary',634,-634,16,18,-30]
 ])fixture(quality,(w,focus,meshes)=>{
  const flat=focus(x,z);w.crater(x,z,r,d,floor);
  const near=focus(x,z);scan(quality,name,w,meshes,x,z,r);
  if(name!=='seam')return;
  topology(quality,'near',meshes);
  const away=focus(-500,500);topology(quality,'away',meshes);
  const back=focus(x,z);topology(quality,'return',meshes);
  scan(quality,'return',w,meshes,x,z,r);
  const camera=focus(-500,500,{x,z}),fighters=focus(-500,500,null,[{pos:{x,z}}]);
  const pass=(quality==='low'?near>flat&&away===flat:near===flat&&away===flat)&&[back,camera,fighters].every(n=>n===near);
  lod.push({quality,flat,near,away,back,camera,fighters,pass});
  w.rubble(x,z,1.2);w.crater(x+8,z,16,9,-30);focus(x,z);
  scan(quality,'overlap',w,meshes,x+8,z,r);
 });
}
const all=[...rows,...stitches,...lod],passed=all.filter(r=>r.pass).length;
console.log(JSON.stringify({notes:[
 'Vertical Three.js raycasts against current draw ranges. No GPU pixel readback. Legacy builds reconstruct their vertex shader using the original linearly sampled texture and the 5 by 5 grid of planes.',
 'The sample lattice has one-metre spacing and radius 1.25 times the crater radius within the physics footprint (±638 m). Median must stay below 0.25 m and p95 below 0.5 m. The maximum must also stay below 0.5 m.',
 'Topology checks paired, opposing edges, full map area, upward triangle winding and tile-boundary heights. LOD records active triangles before the cut, near it, from the far side of the map and on return.'
],legacy:!Terrain,passed,total:all.length,points:rows.reduce((n,r)=>n+r.points,0),rows,stitches,lod},null,2));
if(!process.argv.includes('--record')){
 assert(Terrain,'This gate requires the terrain implementation');
 assert(rows.filter(r=>r.name==='deep').every(r=>r.points===1257));
 assert.deepEqual(all.filter(r=>!r.pass).map(r=>[r.quality,r.name||r.stage||'LOD',r.max]),[]);
}
