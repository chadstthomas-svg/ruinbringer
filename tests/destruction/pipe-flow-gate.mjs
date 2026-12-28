// Ticket 78. Node 26.15, three@0.186.1. Use --record for a pre-fix checkout.
// node pipe-flow-gate.mjs <trusted game checkout> [--record]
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
const round=x=>+x.toFixed(5),close=(a,b)=>Math.abs(a-b)<1e-5,rows=[];
const counts=u=>['water','steam'].map(kind=>u.leaks.filter(l=>l.k===kind).length);
const pair=(v,n)=>v.every(x=>close(x,n));
const positive=v=>v.every(x=>x>0);

// Only the renderer and impulse receiver are counters. Exercise the real
// crater queue, underground update, source injection and flood transport.
function trial(ax,hz,phys,hidden,run){
 Math.random=rng(37);
 const q={phys,debris:48,slabs:16},w=new World(new T.Scene(),q);w.kind='city';
 const u=w.under=new Under(w,{},rng(11),q),flow=u.flow,add=flow.add.bind(flow);
 u.cam=hidden?{x:610,z:610}:{x:24,z:24};
 const along=(x,z)=>ax?x:z,across=(x,z)=>ax?z:x;
 let mid=4,m,stepRate,stepForce,stepPush;
 function dig(line,v,r,d,center=v){
  mid=center;
  w.crater(ax?v:line,ax?line:v,r,d);
 }
 flow.add=(x,z,amount)=>{
  assert(Number.isFinite(amount)&&amount>=0);
  m.inlet[along(x,z)<mid?0:1]+=amount;
  stepRate+=amount*hz;
  add(x,z,amount);
 };
 w.phys={
  // Use the existing shard overload path to exclude collision debris.
  cap:1,awake:2,dispose(){},
  kick(p,r,f,push){
   const sign=push&&Math.sign(along(push.x,push.z));
   if(!sign||(mid-along(p.x,p.z))*sign<=0)m.badKick++;
   m.kicks[sign>0?0:1]++;
   stepForce+=f;
   stepPush+=push?Math.abs(along(push.x,push.z)):0;
  }
 };
 w.fx={
  smoke(){},flash(){},sparks(){},heat(){},
  add(x,y,z,size,vx,vy,vz){
   const side=along(x,z)<mid?0:1,kind=across(x,z)<54.2?'water':'steam';
   m[kind][side]++;
   if((side?-1:1)*along(vx,vz)>0&&vy>0)m.inward[kind][side]++;
  }
 };
 function advance(ticks){
  m={inlet:[0,0],kicks:[0,0],water:[0,0],steam:[0,0],inward:{water:[0,0],steam:[0,0]},
   peakRate:0,peakForce:0,peakPush:0,badKick:0};
  for(let i=0;i<ticks;i++){
   stepRate=stepForce=stepPush=0;
   u.update(1/hz);
   m.peakRate=Math.max(m.peakRate,stepRate);
   m.peakForce=Math.max(m.peakForce,stepForce);
   m.peakPush=Math.max(m.peakPush,stepPush);
  }
  m.supplied=round(m.inlet[0]+m.inlet[1]);m.inlet=m.inlet.map(round);
  m.retained=round(flow.vol);m.ends=counts(u);
  for(const k of ['peakRate','peakForce','peakPush'])m[k]=round(m[k]);
  return m;
 }
 try{return run({w,u,dig,advance})}finally{w.dispose()}
}
function power(m,water){
 if(!water)return m.supplied===0&&m.retained===0&&!m.kicks.some(Boolean);
 return close(m.peakRate,190)&&close(m.inlet[0],m.inlet[1])&&m.supplied>165&&m.supplied<190&&
   m.retained>150&&m.retained<=m.supplied+.01&&positive(m.kicks)&&!m.badKick&&
   m.peakForce>0&&m.peakForce<=5&&m.peakPush>0&&m.peakPush<=26;
}
function spray(m,k,visible){
 if(!visible)return !m[k].some(Boolean);
 // Native spray cadence is .07 s per steam cloud and .035 s per
 // water streak, with at most one secondary droplet per streak.
 const cap=k==='steam'?Math.floor(1/.07):2*Math.floor(1/.035);
 return m[k][0]+m[k][1]<=cap&&m[k].every((n,i)=>n>0&&m.inward[k][i]>=.8*n);
}
for(const ax of [0,1])for(const hz of [30,60,120]){
 let depth,kicks;
 for(const phys of [130,260,420])for(const hidden of [false,true]){
  trial(ax,hz,phys,hidden,({u,dig,advance})=>{
   dig(52.6,4,6,8);
   const m=advance(hz);
   depth??=u.flow.d.slice();kicks??=m.kicks;
   const equalGrid=depth.every((v,i)=>v===u.flow.d[i]),equalKicks=kicks.every((v,i)=>v===m.kicks[i]);
   const pass=pair(m.ends,2)&&power(m,true)&&spray(m,'water',!hidden)&&spray(m,'steam',!hidden)&&equalGrid&&equalKicks;
   rows.push({name:'single',ax,hz,phys,hidden,...m,equalGrid,equalKicks,pass});
  });
 }
 for(const name of ['water-only','steam-only','double'])trial(ax,hz,260,false,({dig,advance})=>{
  const water=name!=='steam-only',steam=name!=='water-only';
  if(name==='double')dig(52.6,8,9,9);
  else dig(water?52.6:55.8,4,3.2,12);
  const m=advance(hz);
  const pass=m.ends[0]===(water?2:0)&&m.ends[1]===(steam?2:0)&&power(m,water)&&spray(m,'water',water)&&spray(m,'steam',steam);
  rows.push({name,ax,hz,...m,pass});
 });
}
// Move the high end while steam and then water are losing pressure.
// The original life clock must survive both expansions and the repeat.
for(const hz of [30,60,120])trial(0,hz,130,false,({u,dig,advance})=>{
 dig(52.6,4,6,8);advance(27*hz);
 dig(52.6,12,6,8,8);
 const steamTail=advance(hz);
 const steamAge=u.leaks.filter(l=>l.k==='steam').map(l=>round(l.t));
 const steamGone=advance(3*hz);
 const middle=advance(21*hz);
 dig(52.6,20,6,8,12);
 const waterTail=advance(hz);
 const waterAge=u.leaks.filter(l=>l.k==='water').map(l=>round(l.t));
 dig(52.6,20,6,8,12);
 const repeat=advance(hz);
 advance(2*hz);
 const dry=advance(hz);
 const pass=steamAge.length===2&&pair(steamAge,28)&&positive(steamTail.steam)&&
  steamGone.ends[1]===0&&!middle.steam.some(Boolean)&&waterAge.length===2&&pair(waterAge,53)&&
  !waterTail.steam.some(Boolean)&&waterTail.peakRate<=95&&waterTail.supplied>0&&
  repeat.peakRate<=190/3&&repeat.supplied>0&&repeat.supplied<waterTail.supplied&&
  repeat.peakForce<waterTail.peakForce&&repeat.peakPush<waterTail.peakPush&&
  u.leaks.length===0&&u.emitters.length===0&&!dry.supplied&&!dry.peakForce&&!dry.water.some(Boolean)&&!dry.steam.some(Boolean);
 rows.push({name:'lifetime',hz,steamAge,waterAge,steamTail,afterSteam:steamGone.ends,waterTail,repeat,dry,pass});
});
const failed=rows.filter(r=>!r.pass);
console.log(JSON.stringify({notes:[
 'Steady and startup tests run one second. Axis 0 follows Z and axis 1 follows X. End counts are [water, steam]. Inlet, kick and particle pairs are [lower boundary, upper boundary].',
 'Volume in cubic metres. Supplied amounts are measured on calls into native Flow.add. Retained volume is read from Flow.vol after transport and surface losses.',
 'peakRate is the maximum combined input per second. peakForce and peakPush sum the requested impulse magnitude and absolute axial push component per update, before any contact response.',
 'Particles count requests to fx.add. Inward means rising and aimed toward the breach. Camera and quality controls compare the entire depth field at each simulation rate.',
 'Lifetime cases widen at 27 and 52 s, repeat at 53 s and inspect the final second from 56 to 57 s. The surface can remain wet after both supplies stop.'
],passed:rows.length-failed.length,total:rows.length,rows},null,2));
if(!process.argv.includes('--record'))assert.deepEqual(failed.map(r=>[r.name,r.ax,r.hz,r.phys,r.hidden]),[]);
