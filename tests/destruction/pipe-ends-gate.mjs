// Ticket 78. Node 26.15 and three@0.186.1.
// node pipe-ends-gate.mjs <trusted game checkout> [--record]
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {registerHooks} from 'node:module';
import * as T from 'three';
if(!process.argv[2])throw Error('Pass a trusted game checkout');
const game=name=>import(pathToFileURL(resolve(process.argv[2],'js',name+'.js')).href);
const three=import.meta.resolve('three');
registerHooks({resolve(s,c,next){
 const url=s==='three'?three:s.startsWith('three/addons/')?new URL('../examples/jsm/'+s.slice(13),three).href:null;
 return url?{url,shortCircuit:true}:next(s,c);
}});
globalThis.location={search:''};
const {World}=await game('destruct'),{Under}=await game('underground'),{rng}=await game('util');
const rows=[];
const dt=1/60;
function fixture(test){
 Math.random=rng(37);
 const q={phys:130,debris:64,slabs:12},w=new World(new T.Scene(),q);
 w.kind='city';
 const u=w.under=new Under(w,{},rng(11),q);
 u.calm=true;
 const tick=(n=1)=>{for(let i=0;i<n;i++)w.update(dt)};
 function cut(x,z,r=6,d=8){w.crater(x,z,r,d);tick()}
 try{test({w,u,tick,cut})}finally{w.dispose()}
}

// A line along Z holds X fixed (axis 0), and a line along X holds Z
// fixed (axis 1). Numbers below are world coordinates, not segment IDs.
const main=l=>l.k==='water'||l.k==='steam';
const point=(ax,line,v)=>ax?[v,line]:[line,v];
const axis=l=>l.dx!==0?1:0;
const feed=l=>[l.k,l.dx?l.z:l.x,l.dx,l.dz].join('/');
const pose=l=>[l.k,l.x,l.y,l.z,l.dx,l.dz].join('/');
function ends(ax,lo,hi,lines=[52.6,55.8]){
 const out=[];
 for(const [i,k] of ['water','steam'].entries()){
  for(const [v,dir] of [[lo,1],[hi,-1]])if(v!==null){
   const [x,z]=point(ax,lines[i],v);
   out.push({k,x,y:i?-2.5:-4.3,z,dx:ax?dir:0,dz:ax?0:dir});
  }
 }
 return out;
}
function snapshot(u){
 return new Map(u.leaks.filter(main).map(l=>[feed(l),{object:l,key:l.key,t:l.t,pose:pose(l)}]));
}
function check(name,u,expected,previous,onlyAxis){
 const live=u.leaks.filter(l=>main(l)&&(onlyAxis===undefined||axis(l)===onlyAxis));
 const actual=live.map(pose).sort(),want=expected.map(pose).sort();
 const match=actual.length===want.length&&actual.every((p,i)=>p===want[i]);
 const keys=live.map(l=>l.key);
 const unique=keys.every(k=>k!=null)&&new Set(keys).size===keys.length;
 let stable=true,moved=0;
 if(previous)for(const l of live){
  const prior=previous.get(feed(l));
  if(!prior){stable=false;continue}
  const changed=prior.pose!==pose(l);
  if(changed)moved++;
  // The moving mouth inherits its timer and object. Its boundary key
  // changes only when the actual endpoint changes.
  if(prior.object!==l||Math.abs(l.t-prior.t-dt)>1e-6||changed!==(l.key!==prior.key))stable=false;
 }
 rows.push({name,expected:want,actual,unique,stable,moved,pass:match&&unique&&stable});
}

fixture(({u,cut})=>{
 cut(52.6,4,6,1);
 check('shallow control',u,[]);
});
for(const ax of [0,1]){
 const run=(label,test)=>fixture(a=>test({...a,hit:(v,r=6,d=8,line=52.6)=>a.cut(...point(ax,line,v),r,d),
  verify:(stage,expected,previous,local=false)=>check((ax?'X ':'Z ')+label+' '+stage,a.u,expected,previous,local?ax:undefined)}));
 run('single',({u,tick,hit,verify})=>{
  hit(4);
  verify('8 m gap',ends(ax,0,8));
  // Wait past the old 3 second age reset, then replay and expand each side.
  tick(240);
  for(const [v,lo,hi,label] of [[4,0,8,'repeat'],[12,0,16,'extend high'],[-4,-8,16,'extend low']]){
   const previous=snapshot(u),count=u.stats.breaks;
   hit(v);
   assert.equal(u.stats.breaks-count,label==='repeat'?0:2);
   verify(label,ends(ax,lo,hi),previous);
  }
 });
 run('island',({u,hit,verify})=>{
  hit(4);
  let previous=snapshot(u);
  hit(20);
  // Intact 8..16 has a break on each side, so neither inner face has supply.
  verify('separated',ends(ax,0,24),previous);
  previous=snapshot(u);hit(12);
  verify('joined',ends(ax,0,24),previous);
 });
 for(const order of [[4,12,20],[20,12,4],[4,20,12]]){
  run('batch',({w,tick,verify})=>{
   for(const v of order)w.crater(...point(ax,52.6,v),6,8);
   tick();
   verify(order.join(','),ends(ax,0,24));
  });
 }
 // Use both axes and map edges. The cuts can also cross an unrelated
 // perpendicular main. Here we measure only the line that reaches the edge.
 for(const sign of [-1,1])run('edge '+sign,({u,hit,verify})=>{
  hit(sign*620);
  const previous=snapshot(u);
  hit(sign*636,16);
  verify('single feed',ends(ax,sign<0?null:616,sign<0?-616:null),previous,true);
 });
 // Tightly packed utilities stress the line identity independent of city
 // spacing. Keep water and steam on identical centerlines but at their own depths.
 for(const count of [2,3,4,5,6])run('parallel '+count,({u,hit,verify})=>{
  const lines=Array.from({length:count},(_,i)=>49+i*6/(count-1));
  for(const n of u.nets.filter(main)){
   const segments=n.st[ax].length/n.ax[ax].length;
   n.ax[ax]=lines.slice();n.st[ax]=new Uint8Array(segments*count);
  }
  hit(4,6,10,52);
  verify('paired',lines.flatMap(l=>ends(ax,0,8,[l,l])));
  if(count===2){
   const previous=snapshot(u);
   hit(12,4.5,12,49);
   verify('extend first only',[...ends(ax,0,16,[49,49]),...ends(ax,0,8,[55,55])],previous);
  }
 });
}
fixture(({u,cut})=>{
 cut(52.6,52.6);
 check('crossing',u,[...ends(0,48,56),...ends(1,48,56)]);
 const previous=snapshot(u);
 cut(52.6,60);
 check('crossing extend Z only',u,[...ends(0,48,64),...ends(1,48,56)],previous);
});
const passed=rows.filter(r=>r.pass).length;
console.log(JSON.stringify({notes:[
 'Real World.crater, Under.dig and World.update on a flat city world at 60 Hz. The parallel fixtures change only line coordinates and their initial damage masks.',
 'Poses are kind/X/Y/Z/directionX/directionZ. Mouths point into missing segments. Only ends connected to an intact supply count.',
 'Unique checks require distinct non-null keys. Stable checks preserve object identity and elapsed age and update the key precisely when its boundary moves.'
],passed,total:rows.length,rows},null,2));
if(!process.argv.includes('--record'))assert.deepEqual(rows.filter(r=>!r.pass).map(r=>r.name),[]);
