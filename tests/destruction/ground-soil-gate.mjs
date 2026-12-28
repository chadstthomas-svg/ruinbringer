// Ticket 75. Node 26.15 and three@0.186.1. Run on a trusted game checkout.
// node ground-soil-gate.mjs <game path> [--record]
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
const {CARS,carBody}=await game('models');
const rows=[],round=x=>+x.toFixed(5),fixture=(fn,high=false)=>{
 Math.random=rng(37);
 const w=new World(new T.Scene(),{debris:48,slabs:12,phys:130,ground:160});
 if(high)for(let i=0;i<GN*GN;i++)w.gd[i*4]=52;
 const mat=new T.MeshBasicMaterial();
 if(Terrain)new Terrain(w,mat);
 try{fn(w)}finally{w.dispose();if(!Terrain)mat.dispose()}
};
fixture(w=>{
 const x=130,z=-126;
 w.crater(x,z,16,7,49);w.flush();w.terrain?.focus({x,z});
 let removed=0,raised=0,deepestRim=0;
 for(let j=0;j<GN;j++)for(let i=0;i<GN;i++){
  const d=Math.hypot((i+.5)*4-HALF-x,(j+.5)*4-HALF-z);
  const delta=w.gd[(j*GN+i)*4]-52;
  if(d>=16)deepestRim=Math.min(deepestRim,delta);
  removed-=Math.min(0,delta);raised+=Math.max(0,delta);
 }
 const fraction=raised/removed;
 rows.push({name:'plateau',deepestRim,returnedFraction:round(fraction),pass:removed>0&&raised>0&&deepestRim===0&&fraction<=.2501});
 const normals=[],depths=[];
 for(const t of w.terrain?.tiles??[]){
  const {position,normal,cut}=t.mesh.geometry.attributes;
  for(let i=0;i<position.count;i++)if(position.getX(i)===x&&position.getZ(i)===z){
    depths.push(cut.getX(i));
    normals.push(new T.Vector3().fromBufferAttribute(normal,i));
  }
 }
 const shared=normals.length===4&&normals.every(n=>n.equals(normals[0])&&Math.abs(n.length()-1)<1e-5&&n.y<.999999);
 rows.push({name:'normals',copies:normals.length,normal:normals[0]?.toArray().map(round),depths,pass:shared&&depths.every(h=>h>0&&Math.abs(h+w.height(x,z)-52)<1e-5)});
},true);
fixture(w=>{
 for(let i=0;i<80;i++)w.crater(2,2,16,18,-10.5);
 const before=w.gd.slice();
 w.crater(2,2,16,18,-10.5);
 let movement=0;
 for(let i=0;i<before.length;i+=4)movement+=Math.abs(before[i]-w.gd[i]);
 rows.push({name:'floor',movement:round(movement),pass:movement===0});
});
fixture(w=>{
 const version=w.gtex.version;
 w.scorch(2,2,10,.8);w.flush();
 const char=w.gd[(160*GN+160)*4+1];
 rows.push({name:'scorch',char:round(char),pass:w.gtex.version>version&&char>.5&&!w.pd&&!w.terrain?.edited.size});
});
for(const hz of [30,60,120])for(const side of [false,true])fixture(w=>{
 w.propSet('car-sedan',CARS.sedan.geo(),[{x:2,z:2,r:0},{x:62,z:2,r:0}],{name:'car',boom:true,body:carBody('sedan')});
 const [p,control]=w.props;
 if(side)w.crater(6,2,2.1,2);
 else w.crater(2,2,9.5,5.2);
 w.update(1/hz);
 const awake=p.st===1;
 for(let i=1;i<4*hz;i++)w.update(1/hz);
 const gap=p.mesh.instanceMatrix.array[13]-w.height(2,2);
 const pass=awake&&!p.st&&Math.abs(gap)<.5&&!control.v&&!w.killedProps;
 rows.push({name:side?'side':'bowl',hz,awake,gap:round(gap),pass});
});
const passed=rows.filter(r=>r.pass).length;
console.log(JSON.stringify({passed,total:rows.length,rows},null,2));
if(!process.argv.includes('--record'))assert.deepEqual(rows.filter(r=>!r.pass),[]);
