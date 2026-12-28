// Ticket 78. Node 26.15 and three@0.186.1.
// node pipe-reserve-gate.mjs <trusted game checkout> [--record]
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
const rows=[],record=(name,pass,detail)=>rows.push({name,...detail,pass:!!pass});
const rate=a=>a.reduce((sum,l)=>sum+l.rate,0);
function fixture(fn,kind='city'){
 Math.random=rng(37);
 const q={phys:130,debris:48,slabs:16},w=new World(new T.Scene(),q);w.kind=kind;
 // Expose the grid to isolate the hit masks and the stock network definitions.
 for(let i=0;i<w.gd.length;i+=4)w.gd[i]=-11;
 const u=w.under=new Under(w,{},rng(11),q);
 const cut=(x,z=20)=>u.open(x,z,6,12,true);
 const all=k=>u.leaks.filter(l=>l.k===k);
 try{fn(w,u,cut,all)}finally{w.dispose()}
}
const x=i=>52.6+96*(i-3);
const paired=(u,k)=> {
 const mouths=u.leaks.filter(l=>l.k===k&&!l.up);
 return mouths.every(a=>mouths.filter(b=>b.x===a.x&&b.dz===-a.dz&&b.dz).length===1);
};
for(const single of [false,true])fixture((w,u,cut,all)=>{
 for(let i=0;i<7;i++)cut(x(i));
 const first=all('water')[0],initial=all('water').length;
 if(single){
  u.hydrant({x:10,z:20});
  u.leak({k:'steam',up:1,x:10,y:0,z:20,dx:0,dz:0,rate:0,life:14,r:.8});
 }else cut(x(7));
 const name=single?'standalone at capacity':'pair at capacity';
 const wet=all('water'),dry=all('steam').filter(l=>!l.up);
 const expected=single?12:14;
 record(name,initial===14&&wet.length===expected&&dry.length===expected&&!wet.includes(first)&&
  paired(u,'water')&&paired(u,'steam')&&rate(wet)===expected*95&&
  u.leaks.length===(single?26:28),{initial,water:wet.length,steam:dry.length,rate:rate(wet),live:u.leaks.length});
 cut(x(0),28);
 record(name+' then extend retired line',!all('water').some(l=>l.x===x(0))&&
  u.leaks.length===(single?26:28),{live:u.leaks.length});
});
fixture((w,u,cut,all)=>{
 cut(52.6);
 const unchanged=all('water');
 for(let i=0;i<18;i++)u.leak({k:'steam',up:1,x:i,y:0,z:0,dx:0,dz:0,rate:0,life:14,r:.8});
 record('dry overflow never evicts water',all('steam').length===14&&unchanged.length===2&&
   unchanged.every(l=>u.leaks.includes(l)),{water:all('water').length,dry:all('steam').length});
});
fixture((w,u,cut,all)=>{
 const cap={k:'steam',up:1,x:55.8,y:0,z:16,dx:0,dz:0,rate:0,life:14,r:.8};
 u.leak(cap);cut(52.6);
 record('standalone steam beside main',cap.dz===0&&cap.z===16&&all('steam').length===3,{count:all('steam').length,vertical:cap.dz===0});
});
fixture((w,u,cut)=>{
 u.covers=Array.from({length:10},(_,i)=>({x:60+i*2,z:20}));
 cut(52.6);const before=u.queue.length;
 cut(52.6);cut(52.6,28);cut(52.6,12);
 record('one cover surge per supplied line',before===3&&u.queue.length===3,{before,after:u.queue.length});
});
for(const X of [420,428])fixture((w,u,cut,all)=>{
 w.coast=true;cut(X,52.6);
 const wet=all('water'),dry=all('steam'),ends=X===420?2:1;
 record('coast at '+X,wet.length===ends&&dry.length===ends&&rate(wet)===95*ends&&
   wet.concat(dry).every(l=>l.x<=434&&(ends===2||l.dx===1)),
   {water:wet.length,steam:dry.length,rate:rate(wet)});
});
fixture((w,u,cut,all)=>{
 cut(0);
 const sewer=all('sewer');
 record('sewer rate',sewer.length===2&&rate(sewer)===60,{ends:sewer.length,rate:rate(sewer)});
});
for(const kind of ['alien','desert'])fixture((w,u,cut,all)=>{
 cut(48);
 const a=all('water');
 record(kind+' water main',a.length===2&&rate(a)===190&&paired(u,'water')&&!all('steam').length,
   {water:a.length,rate:rate(a),steam:all('steam').length});
},kind);
const passed=rows.filter(r=>r.pass).length;
console.log(JSON.stringify({notes:[
 'The exposed fixture puts terrain at -11 m and opens real network segments directly with gas fuses disabled. Flow and FX are tested separately.',
 'Dry and hydraulic groups allow 14 live sources each. A retired pair leaves one spare slot if its replacement is a standalone source.'
],passed,total:rows.length,rows},null,2));
if(!process.argv.includes('--record'))assert.deepEqual(rows.filter(r=>!r.pass),[]);
