// Node 26.15, three@0.186.1 and jolt-physics@1.0.0. Pass a trusted checkout, then optionally --record.
import * as T from 'three';
import {registerHooks} from 'node:module';
import {resolve,dirname} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=process.argv[2];if(!root)throw Error('Provide a trusted game checkout');
const dir=dirname(fileURLToPath(import.meta.url));
const three=import.meta.resolve('three');
const jolt=pathToFileURL(resolve(process.env.RUIN_JOLT_FILE||resolve(dir,'node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js'))).href;
registerHooks({resolve(s,c,n){
 const url=s==='three'?three:s.startsWith('https://cdn.jsdelivr.net/npm/jolt-physics@1.0.0/')?jolt:s.startsWith('three/addons/')?new URL('../examples/jsm/'+s.slice(13),three).href:null;
 return url?{url,shortCircuit:true}:n(s,c)
}});
const load=name=>import(pathToFileURL(resolve(root,'js',name+'.js')).href);
const {World,CX,CY,CZ}=await load('destruct'),{raise,SITES}=await load('landmarks'),{loadJolt,joltInfo}=await load('physics');
if(!await loadJolt())throw Error('Jolt failed to load');
const rows=[],colliderErrors=[],summary={cities:Object.keys(SITES).length,sites:0,stacks:0,volumes:0,elevatedRoots:0,maxRuns:0,over110:0,colliders:0,missingCellVolume:0};
for(const [city,sites] of Object.entries(SITES))for(const [name] of sites){
 const w=new World(new T.Scene(),{debris:450,slabs:60,phys:130});
 const put=(vols,mark)=>w.add(vols,{mark});
 const bs=raise(name,{x:0,z:0},put,put),vols=bs.flatMap(b=>b.vols);
 summary.sites++;summary.stacks+=bs.length;summary.volumes+=vols.length;
 w.startPhysics();
 let frames=0;while(w.phys.pend.size&&frames<120){w.update(1/60);frames++}
 for(const [i,v] of vols.entries()){
  if(!v.parent&&v.y>0)summary.elevatedRoots++;
  summary.maxRuns=Math.max(summary.maxRuns,v.core.length);
  if(v.core.length>110)summary.over110++;
  if(v.pb)summary.colliders++;
  const cells=v.pb?v.pb.GetShape().GetVolume()/(CX*CY*CZ):0;
  if(!Number.isFinite(cells)||Math.abs(cells-v.alive)>.01){
   colliderErrors.push({name,i,runs:v.core.length,expectedCells:v.alive,measuredCells:cells});
   summary.missingCellVolume+=v.alive-cells;
  }
 }
 const before=w.height(0,0);let callbacks=0;w.onCollapse=()=>callbacks++;
 w.scorch(0,0,8,.8);
 const dirty=bs.filter(b=>b.dirty).length;
 for(let i=0;i<8;i++)w.update(1/60);
 const scorchLoss=w.dead,delta=w.height(0,0)-before;
 for(const b of bs)w.inspect(b);
 rows.push({city,name,stacks:bs.length,volumes:vols.length,frames,pending:w.phys.pend.size,dirty,delta,scorchLoss,total:w.total,lost:w.dead,levelled:w.levelled,callbacks,moving:w.bodies.length});
 w.dispose();
}
summary.failedSites=rows.filter(r=>r.lost||r.levelled||r.callbacks||r.moving||r.scorchLoss||r.dirty||r.delta||r.pending).map(r=>r.name);
summary.remainingBodies=joltInfo().bodies;
console.log(JSON.stringify({notes:['Each authored site is placed on flat ground in isolation, using the native landmark volumes without optional city dressing.','Coverage compares static Jolt shape volume with live voxel volume before damage. This cannot detect misplaced cells of equal volume.','Scorch checks cosmetics. An explicit inspection then tests structural stability without damage.'],summary,colliderErrors,rows},null,2));
if(!process.argv.includes('--record')){
 assert.equal(summary.volumes,129);assert.equal(summary.stacks,78);
 assert.equal(summary.remainingBodies,0);assert.equal(summary.colliders,summary.volumes);
 assert.deepEqual(summary.failedSites,[]);assert.deepEqual(colliderErrors,[]);
}
