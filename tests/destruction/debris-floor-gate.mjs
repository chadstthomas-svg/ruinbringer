// Ticket 22. Node 26.15 and three@0.186.1.
// node debris-floor-gate.mjs <trusted checkout> [--record]
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as T from 'three';
const root=process.argv[2];
if (!root) throw Error('Provide a trusted game checkout');
const three=import.meta.resolve('three');
registerHooks({resolve(s,c,n){
  const url=s==='three'?three:s.startsWith('three/addons/')?new URL('../examples/jsm/'+s.slice(13),three).href:null;
  return url?{url,shortCircuit:true}:n(s,c);
}});
globalThis.location={search:''};
const load=name=>import(pathToFileURL(resolve(root,'js',name+'.js')).href);
const {World}=await load('destruct'),{Under}=await load('underground'),{rng}=await load('util');
const world=(n=80)=>{const w=new World(new T.Scene(),{phys:130,debris:n,slabs:12}); w.kind='city';return w};
const rows=[],check=(name,pass,data)=>rows.push({name,pass:!!pass,...data});
for(const hz of [30,60,120])for(const kind of ['flat','plateau','slope','wet','sea','fresh pit','settled pit']){
  Math.random=rng(124);
  const w=world(),x=kind==='sea'?470:6,z=2,base=kind==='sea'?-7:kind==='flat'?0:46;
  w.coast=kind==='sea';
  w.paint(x,z,80,(o,d,i)=>{w.gd[o]=base+(kind==='slope'?(i-161)*.45:0)});
  if(kind==='wet'){
    const u=w.under=new Under(w,{},rng(21),w.q);
    u.flow.add(x,z,120);
    u.flow.update(1/30);
  }
  w.chunk(x,w.height(x,z)+3,z,kind==='slope'?1.8:0,0,0,.8,1);
  let last=w.dp[1],under=0,jump=0,firstRest=null,after=false;
  for(let i=1;i<=hz*10;i++){
    if ((kind==='fresh pit'&&i===Math.round(.2*hz)) || (kind==='settled pit'&&i===3*hz)) {
      w.crater(x,z,12,6);
    }
    w.stepDebris(1/hz,w.pd);
    w.pd=null;
    if (!w.da[0] && firstRest===null) firstRest=i/hz;
    if (i>3*hz && w.da[0]) after=true;
    const floor=w.height(w.dp[0],w.dp[2]);
    if(w.dp[1]<floor-.001)under++;
    jump=Math.max(jump,Math.abs(last-w.dp[1]));
    last=w.dp[1];
  }
  const floor=w.height(w.dp[0],w.dp[2]);
  check('local terrain contact',under===0&&jump<1&&!w.da[0]&&firstRest<3&&
    (kind==='sea'?w.ds[0]===0:Math.abs(last-floor-.24)<.001)&&
    (kind!=='settled pit'||after),{hz,kind,under,jump,firstRest,last,floor,after});
  w.dispose();
}
{
  const w=world(1280),sample=w.height.bind(w);
  let calls=0;
  w.height=(x,z)=>{calls++;return sample(x,z)};
  w.chunk(0,180,0,0,-1,0,.8,1);
  w.stepDebris(1/60);
  check('far above terrain skips height samples',calls===0,{calls});
  w.dispose();
}
// Informational CPU timing. Compare the same number of fragments at 0 and
// 46 m. Only deterministic work counts are asserted.
for(const altitude of [0,46]){
  const n=1280,w=world(n);
  Math.random=rng(901);
  w.paint(0,0,170,o=>{w.gd[o]=altitude});
  w.pd=null;
  for(let i=0;i<n;i++)w.chunk((i%32-16)*2,altitude+3+(i%10),((i/32|0)-20)*2,
    Math.random()*14-7,Math.random()*18,Math.random()*14-7,.8,i%5);
  const frame=[];
  for(let i=0;i<240;i++){
    const t=performance.now();
    w.stepDebris(1/60);
    frame.push(performance.now()-t);
  }
  const active=w.da.reduce((n,v)=>n+v,0);
  frame.sort((a,b)=>a-b);
  check('busy debris batch',active===0&&w.dp.every(Number.isFinite),
    {altitude,chunks:n,active,medianMs:frame[120],p95Ms:frame[228]});
  w.dispose();
}
const passed=rows.filter(x=>x.pass).length;
console.log(JSON.stringify({passed,total:rows.length,rows},null,2));
if(!process.argv.includes('--record'))assert.equal(passed,rows.length);
