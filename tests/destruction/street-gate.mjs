// Ticket 80. Node 26.15.0, three@0.186.1.
// node street-gate.mjs <trusted game checkout> [--record] [--overlays <directory>]
import * as T from 'three';
import {resolve} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
const root=process.argv[2];if(!root)throw Error('Provide a trusted game checkout');
const three=import.meta.resolve('three');
registerHooks({resolve(s,c,n){
 const url=s==='three'?three:s.startsWith('three/addons/')?new URL('../examples/jsm/'+s.slice(13),three).href:null;
 return url?{url,shortCircuit:true}:n(s,c);
}});
globalThis.location={search:''};
const load=name=>import(pathToFileURL(resolve(root,'js',name+'.js')).href);
// Local city and furniture geometry. Image pixels have no effect on street routing.
globalThis.fetch=async path=>new Response(readFileSync(resolve(root,path)));
globalThis.createImageBitmap=async()=>({width:8,height:8,close(){}});
globalThis.OffscreenCanvas=class{
 getContext(){return {drawImage(){},getImageData(){return {data:new Uint8Array(8*8*4)}}}}
};
const {gather,CITIES}=await load('real'),{buildWorld}=await load('worldgen');
const {Under}=await load('underground'),{rng}=await load('util');
const q={phys:130,debris:64,slabs:12},seed=22;
async function city(key){
 const sc={city:key,kind:'city'}, map=await gather(sc,seed);
 assert(map.city && map.kit);
 const W=buildWorld(new T.Scene(),sc,seed,q,null,map);
 const u=W.under=new Under(W,sc,rng(seed+5),q);
 return {W,u,map:map.city};
}

const {World}=await load('destruct');
const {V3}=await load('util');
const rows=[], checks=[];
const check=(name,pass,detail={})=>checks.push({name,pass:!!pass,...detail});
const near=(a,b)=>Math.abs(a-b)<.001;
function fixture(plan,props=[]) {
 const W=new World(new T.Scene(),q);
 W.kind='city'; W.utilityPlan=plan;
 for(const [name,list] of props) W.propSet(name,new T.BoxGeometry(1,1,1),list,{body:{k:'box',w:.5,h:1,l:.5,m:.2}});
 W.under=new Under(W,{},rng(11),q);
 return W;
}
const grid=fixture(),water=grid.under.nets.find(n=>n.k==='water'),original=[];
for(let axis=0;axis<2;axis++)for(const a of water.ax[axis])if(Math.abs(a)<600)
 for(let b=-596;b<=596;b+=8)original.push(axis?[b,a]:[a,b]);
check('Procedural city retains 96 m blocks and water offset',original.length===3600&&
 !grid.under.route&&water.ax.every(a=>a.includes(52.6)&&a.includes(-43.4)));
grid.crater(52.6,4,6,8); grid.under.update(1/60);
check('Procedural cut leaves opposing outlets',grid.under.leaks.filter(l=>l.k==='water'&&l.line).length===2);
grid.dispose();

function rawLegs(key) {
 const legs=[];
 for(const s of JSON.parse(readFileSync(resolve(root,'city',key+'.json'),'utf8')).s) {
  const path=[];let length=0;
  for(let i=1;i<s.length-2;i+=2) {
   const x=s[i],z=s[i+1],dx=s[i+2]-x,dz=s[i+3]-z;
   length+=Math.hypot(dx,dz);
   if(dx||dz)path.push([s[0],x,z,dx,dz,1/(dx*dx+dz*dz)]);
  }
  if(length>8)legs.push(...path);
 }
 return legs;
}
// Same 4 m tolerance and road-edge distance as the original handoff.
function beyond(legs,x,z) {
 for(const [r,a,b,dx,dz,k] of legs) {
  const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)*k));
  if((x-a-t*dx)**2+(z-b-t*dz)**2<(r+4)**2)return false;
 }
 return true;
}
const at=(e,t)=>[e.a.x+(e.b.x-e.a.x)*t,e.a.z+(e.b.z-e.a.z)*t];
const hasPose=p=>near(p.mesh.instanceMatrix.array[16*p.i+12],p.x)&&near(p.mesh.instanceMatrix.array[16*p.i+14],p.z);
function tied(p){
 const e=p.supply?.main;
 if(!e)return false;
 const {x,z}=p.supply;
 return near(Math.hypot(x-e.a.x,z-e.a.z)+Math.hypot(x-e.b.x,z-e.b.z),e.len);
}

for(const key of Object.keys(CITIES)){
 const {W,u,map}=await city(key);
 const g=u.route?.graph,legs=rawLegs(key);
 const before=original.filter(([x,z])=>beyond(legs,x,z)).length;
 if(!g){rows.push({key,before,after:before,pass:false});W.dispose();continue;}
 let length=0,bad=0,blocked=0,outside=0,marked=0;
 for(const e of g.pieces){
  length+=e.len;
  if(e.mark)marked++;
  if(e.len>8.001||!e.line||!e.a.edges.includes(e)||!e.b.edges.includes(e)||
    (e.index>0&&e.line.path[e.index-1].b!==e.a))bad++;
  for(const t of [0,.5,1]){
   const [x,z]=at(e,t);
   if(!e.mark && map.at(x,z)>4)outside++;
   if(W.utilityPlan.plots.some(p=>Math.abs(x-p.x)<p.w/2+5.999 && Math.abs(z-p.z)<p.d/2+5.999))blocked++;
  }
 }
 // Resample the whole main at 3,600 equal-length intervals, including links.
 let k=0,run=0,after=0,unmarked=0;
 for(let i=0;i<3600;i++) {
  const s=length*(i+.5)/3600;
  while(run+g.pieces[k].len<s){run+=g.pieces[k++].len}
  const e=g.pieces[k];
  if(beyond(legs,...at(e,(s-run)/e.len))) {after++;if(!e.mark)unmarked++}
 }
 // Prove every service has a route to a feed using an independent search.
 const visited=new Set(g.feeds),todo=[...visited];
 for(const a of todo)for(const e of a.edges)for(const b of [e.a,e.b])if(!visited.has(b)){visited.add(b);todo.push(b)}
 const isolated=g.pieces.filter(p=>!visited.has(p.a)||!visited.has(p.b)).length;
 const hydrants=W.props.filter(p=>p.name==='hydrant'),holes=W.props.filter(p=>p.name==='hole');
 const looseH=hydrants.filter(p=>{
  if(!tied(p)||!hasPose(p)||!u.route.supplied(p.supply))return true;
  const e=g.branches[p.supply.branch];
  return !e||!near(p.x,e.b.x)||!near(p.z,e.b.z)||!near(e.a.x,p.supply.x)||!near(e.a.z,p.supply.z)||
    e.len<=0||e.len>e.main.w+4||!visited.has(e.main.a);
 }).length;
 const looseC=u.covers.filter((p,i)=>{
  const h=holes[i];
  return !h||!tied(p)||!hasPose(p)||!hasPose(h)||!near(p.x,h.x)||!near(p.z,h.z)||
   !near(p.x,p.supply.x)||!near(p.z,p.supply.z)||!u.route.supplied(p.supply)||W.solid(p.x,.5,p.z);
 }).length;
 const row={key,before,after,unmarked,marked,segments:g.pieces.length,metres:Math.round(length),
  districts:g.districts,junctions:g.nodes.filter(a=>a.edges.length>=3).length,
  services:hydrants.length,covers:u.covers.length,unserved:g.unserved.length,looseH,looseC,isolated,bad,outside,blocked};
 row.pass=length>10000&&row.junctions>0&&row.covers>100&&
  !(unmarked+row.unserved+looseH+looseC+isolated+bad+outside+blocked);
 rows.push(row);
 if(process.argv.includes('--overlays')&&['Los_Angeles','Mexico_City'].includes(key))overlay(row,map,g,W.utilityPlan.plots);
 if(key==='Los_Angeles') {
  const p=hydrants.find(p=>p.supply?.d>10 && Math.max(Math.abs(p.x),Math.abs(p.z))<500);
  if(p){
   const {x,z}=p;
   W.hitProps(V3(x,.5,z),1.5,null,150);
   const jet=u.leaks.find(l=>l.k==='hydrant'&&l.tap===p.supply);
   check('In-game hydrant hit opens its anchored branch',jet&&near(jet.x,x)&&near(jet.z,z));
   const {x:tx,z:tz}=p.supply;
   u.calm=true;
   W.crater(tx,tz,6,8);u.update(1/30);
   check('Main cut shuts off the connected hydrant',!u.route.supplied(p.supply)&&!u.leaks.includes(jet));
  }else check('Wide road service',false);
 }
 W.dispose();
}

// Coordinate-controlled probes isolate bends, graph cuts and ignition.
if(rows.some(r=>r.segments)) {
 const w=fixture({streets:[{w:6,p:[[-120,-90],[0,0],[120,90],[180,90]]}]});
 const u=w.under, n=u.nets.find(t=>t.k==='water'), g=u.route.graph;
 const pose=piece=>{
  const slot=n.vis.get(piece.id);
  if(slot===undefined)return false;
  const a=new T.Vector3(0,0,-4),b=new T.Vector3(0,0,4),m=new T.Matrix4();
  n.mesh.getMatrixAt(slot,m);
  a.applyMatrix4(m);b.applyMatrix4(m);
  return near(a.x,piece.a.x)&&near(b.x,piece.b.x)&&near(a.z,piece.a.z)&&near(b.z,piece.b.z);
 };
 const point=g.pieces.find(p=>p.a.x>20&&p.a.x<40);
 const [x,z]=at(point,.5);
 w.paint(x,z,45,o=>{w.gd[o]=-6});
 u.open(x,z,3,8,true);
 const pair=u.leaks.filter(l=>l.k==='water');
 check('Skewed main exposes two directed outlets',pair.length===2&&pair.every(l=>near(l.dx,l.dir*.8)&&near(l.dz,l.dir*.6))
  &&near(pair[0].rate+pair[1].rate,190)&&pair[0].key!==pair[1].key);
 check('Instanced tubes follow the skewed survey segment to both endpoints',
   pose(point.line.path[point.index-1])&&pose(point.line.path[point.index+1]));
 u.update(1/30);
 const times=pair.map(l=>l.t);
 u.open(x,z,12,8,true);
 check('Widening preserves identities and supply clocks',pair.length===2&&pair.every((l,i)=>u.leaks.includes(l)&&l.t===times[i]&&l.span>8));
 u.update(1/30);
 check('Water passes through Flow after widening',u.flow.vol>1&&u.flow.totals.injected>0);
 w.dispose();

 const branchPlan={streets:[{w:8,p:[[-630,0],[630,0]]},{w:8,p:[[0,0],[0,120]]}]};
 const h=fixture(branchPlan,[['hydrant',[{x:9,z:78},{x:9,z:99}]]]);
 const a=h.under, hydrants=h.props.filter(p=>p.name==='hydrant');
 const [first,second]=hydrants;
 check('T connection shares a node',a.route.graph.districts===1&&a.route.graph.nodes.some(v=>v.edges.length===3&&near(v.x,0)&&near(v.z,0)));
 a.hydrant(first);
 check('Connected fixture has pressure',a.leaks.some(l=>l.k==='hydrant'));
 h.paint(0,38,24,o=>{h.gd[o]=-7});
 a.open(0,38,6,8,true);
 a.hydrant(second);
 check('An isolated branch loses both existing and future hydrant pressure',
  hydrants.every(p=>!a.route.supplied(p.supply))&&!a.leaks.some(l=>l.k==='hydrant'));
 check('An isolated pipe stub has no feed',a.leaks.filter(l=>l.k==='water').length===1);
 h.dispose();

 const side=fixture({streets:[{w:11,p:[[-160,0],[160,0]]}]},[['hydrant',[{x:42,z:12}]]]);
 const su=side.under,tap=side.props[0].supply;
 side.paint(42,10,14,o=>{side.gd[o]=-6});
 su.open(42,9,2,8,true);
 su.hydrant(side.props[0]);
 check('A cut lateral leaks once while the street main remains intact',tap&&su.nets[0].st[1][tap.branch]===1&&
  !su.nets[0].st[0][tap.main.id]&&su.leaks.filter(l=>l.rate===22&&l.k==='water').length===1&&
  !su.leaks.some(l=>l.k==='hydrant'));
 side.dispose();

 const xing=fixture({streets:[{w:5,p:[[-160,0],[-30,0]]},{w:5,p:[[30,0],[160,0]]}],
  links:[{kind:'crossing',p:[[-30,0],[30,0]]},{kind:'service',p:[[80,0],[80,33]]}]});
 const xg=xing.under.route.graph;
 check('Marked river and service links connect the supplied road pieces',xg.districts===1&&
  xg.pieces.some(p=>p.mark==='crossing')&&xg.pieces.some(p=>p.mark==='service'));
 xing.dispose();

 const cut=fixture({streets:[{w:8,p:[[-60,0],[60,0]]}],plots:[{x:0,z:0,w:14,d:18}]});
 const cg=cut.under.route.graph;
 check('A landmark ends both road stubs at its apron',cg.districts===2&&
  cg.pieces.every(e=>Math.abs(e.a.x)>=12.999&&Math.abs(e.b.x)>=12.999&&e.a.x*e.b.x>0));
 cut.dispose();

 const gas=fixture({streets:[{w:8,p:[[-80,-60],[80,60]]}]});
 gas.paint(0,0,48,o=>{gas.gd[o]=-6});
 const gu=gas.under,gn=gu.nets.find(n=>n.k==='gas');
 gu.open(0,0,6,9,false);
 const count=gn.st[0].reduce((v,q)=>v+q,0);
 let firstBoom;
 gu.boom=p=>{firstBoom??=p};
 const random=Math.random;
 try{Math.random=()=>.5;for(let i=0;i<16;i++)gu.update(1/30)}finally{Math.random=random}
 check('A gas fuse advances along a diagonal duct',count>0&&gn.st[0].reduce((v,q)=>v+q,0)>count&&
  firstBoom&&near(Math.abs(firstBoom.x*.6-firstBoom.z*.8),2.5));
 gas.dispose();
}

const summary={cities:rows.length,samples:rows.length*3600,before:0,after:0,marked:0,
 segments:0,metres:0,services:0,covers:0,unserved:0,checks:checks.length};
for(const row of rows)for(const k of ['before','after','marked','segments','metres','services','covers','unserved'])summary[k]+=row[k]||0;
const passed=[...rows,...checks].filter(t=>t.pass).length,total=rows.length+checks.length;
console.log(JSON.stringify({summary,passed,total,rows,checks},null,2));
if(!process.argv.includes('--record')){
 assert.equal(rows.length,17);
 assert.equal(summary.before,45868);
 assert.equal(summary.services>350,true);
 assert.equal(summary.covers>5000,true);
 assert.deepEqual([...rows,...checks].filter(t=>!t.pass).map(t=>t.key||t.name),[]);
}
function overlay(row,map,g,plots) {
 const dir=process.argv[process.argv.indexOf('--overlays')+1];
 if(!dir)throw Error('Supply an output directory after --overlays');
 mkdirSync(dir,{recursive:true});
 const fmt=v=>v.toFixed(2);
 const line=(x,z,X,Z)=>'M'+fmt(x)+' '+fmt(z)+'L'+fmt(X)+' '+fmt(Z);
 const roads=map.streets.map(s=>'<polyline points="'+s.p.join(' ')+'" stroke="#4d6171" stroke-width="'+2*s.w+'"/>').join('');
 const apron=plots.map(p=>'<rect x="'+(p.x-p.w/2-6)+'" y="'+(p.z-p.d/2-6)+'" width="'+(p.w+12)+'" height="'+(p.d+12)+'" fill="#15202a"/><rect x="'+(p.x-p.w/2)+'" y="'+(p.z-p.d/2)+'" width="'+p.w+'" height="'+p.d+'" fill="#ab93d3" opacity=".72"/>').join('');
 const lines=l=>l.map(e=>line(e.a.x,e.a.z,e.b.x,e.b.z)).join('');
 let before='';
 for(const l of water.ax[0])before+=line(l,-640,l,640)+line(-640,l,640,l);
 const panels=[before,lines(g.pieces)].map((d,i)=>{
  const x=34+i*710,col=i?'#70e3ce':'#ffab68';
  return '<text font-size="19" font-weight="bold" x="'+x+'" y="107" fill="'+col+'">'+
    (i?'STREET ROUTES':'ORIGINAL GRID')+' · '+(i?row.after:row.before)+' / 3,600 beyond tolerance</text>'+
    '<svg x="'+x+'" y="126" width="666" height="666" viewBox="-640 -640 1280 1280" fill="none" stroke-linecap="round" stroke-linejoin="round">'+
    '<rect x="-640" y="-640" width="1280" height="1280" fill="#15202a"/>'+roads+apron+
    '<path d="'+d+'" stroke="'+col+'" stroke-width="3.3"/>'+
    (i?'<path d="'+lines(g.branches)+'" stroke="#ffe07c" stroke-width="4"/>'+
      g.branches.map(e=>'<circle cx="'+e.b.x+'" cy="'+e.b.z+'" r="4.6" fill="#ffe07c"/>').join(''):'')+'</svg>';
 }).join('');
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1444 892" width="1444" height="892" font-family="Segoe UI,Arial,sans-serif" fill="#e6f1f5">'+
  '<rect width="1444" height="892" fill="#0f161d"/>'+
  '<text x="34" y="56" font-size="34" font-weight="bold">Water mains · '+row.key.replaceAll('_',' ')+'</text>'+
  '<text x="1410" y="52" font-size="18" text-anchor="end" fill="#86adc4">RUINBRINGER  /  80     ·     STREET PLAN     ·     SEED 22</text>'+
  panels+'<text x="34" y="831" font-size="18">Grey streets · Violet landmark sites · Gold hydrant services · Each panel spans 1,280 m</text>'+
  '<text x="34" y="864" font-size="16" fill="#b8cad8">Samples over 4 m beyond the road edge count against alignment. The updated route uses '+row.segments+' pieces, '+row.covers+' covers and '+row.services+' service branches.</text>'+
  '<text x="1410" y="864" font-size="15" text-anchor="end" fill="#b8cad8">Street data © OpenStreetMap contributors</text></svg>';
 writeFileSync(resolve(dir,row.key+'.svg'),svg);
}
