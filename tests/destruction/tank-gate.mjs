// Handoff 74. Node 26.15.0, Three 0.186.1 and jolt-physics 1.0.0.
// node tank-gate.mjs <trusted game checkout> [--record]
import {resolve,dirname} from 'node:path';
import {registerHooks} from 'node:module';
import {pathToFileURL,fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import * as T from 'three';
const root=process.argv[2];if(!root)throw Error('Pass a trusted game checkout');
const dir=dirname(fileURLToPath(import.meta.url)),file=(...p)=>pathToFileURL(resolve(...p)).href;
const jolt=file(process.env.RUIN_JOLT_FILE||resolve(dir,'node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js'));
const three=import.meta.resolve('three'),geo=import.meta.resolve('three/addons/utils/BufferGeometryUtils.js');
registerHooks({resolve(s,c,next){
 const url=s==='three'?three:s==='three/addons/utils/BufferGeometryUtils.js'?geo:s.includes('cdn.jsdelivr.net/npm/jolt-physics@1.0.0/')?jolt:null;
 return url?{url,shortCircuit:true}:next(s,c);
}});
globalThis.location={search:''};
const mod=k=>import(file(root,'js',k+'.js'));
const {World,Volume}=await mod('destruct'),{Army}=await mod('army'),{Fighter}=await mod('combat');
const V=(...a)=>new T.Vector3(...a),rd=x=>Number.isFinite(x)?+x.toFixed(4):null,vec=v=>v?.toArray().map(rd)??null;
const X=245,rates=[30,60,120],rows=[];
function run(name,hz,kind,test){
 const random=Math.random;let seed=291;
 Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const w=new World(new T.Scene(),{debris:96,phys:90,slabs:16});
 w.kind=kind==='drone'?'alien':'city';
 w.add([new Volume(-250,0,0,1,1,1,1,.4,true)]);
 const effects={},noop=()=>{},fragments=[];
 const g={scene:w.scene,world:w,levelTime:0,time:0,shots:[],diff:1,credited:0,camera:{position:V(X,8,-15)},
   player:{pos:V(X,0,125),center(out){return out.copy(this.pos).setY(42)}},
   fx:new Proxy({},{get:(_,k)=>()=>{effects[k]=(effects[k]||0)+1}}),
   audio:new Proxy({},{get:()=>noop}),shake:noop,onKillUnit(){this.credited++}};
 const chunk=w.chunk.bind(w);
 w.chunk=(...args)=>{fragments.push(args.slice(3,6));return chunk(...args)};
 const a=g.army=new Army(g,{base:0,grow:0});
 const spawn=(x=X)=>{
   const n=a.units.length;a.spawn(kind);assert.equal(a.units.length,n+1);
   const u=a.units[n];u.p.set(x,kind==='tank'?0:90,0);u.v.set(0,0,0);u.yaw=u.pitch=u.roll=0;u.cd=999;return u;
 };
 const tick=(steps=1)=>{for(let i=0;i<steps;i++){g.time+=1/hz;g.levelTime=g.time;a.update(1/hz);w.update(1/hz)}};
 try{
   const result=test({w,g,a,u:spawn(),tick,spawn,fragments,effects});
   rows.push({name,hz,kind,...result});
 }finally{a.dispose();w.dispose();Math.random=random}
}
function pose(u){return {y:rd(u.p.y),vy:rd(u.v.y),pitch:rd(u.pitch),roll:rd(u.roll)}}
for(const hz of rates){
 for(const axis of ['level','right','front'])run(axis,hz,'tank',({w,a,u,tick})=>{
   tick();
   if(axis!=='level')w.height=(x,z)=>(axis==='right'?x-X:z)>.5?-1:0;
   tick();const first=pose(u);tick(2*hz-1);const last=pose(u);
   const m=new T.Matrix4();a.meshes.tank.getMatrixAt(0,m);
   const lateral=V(1,0,0).transformDirection(m),forward=V(0,0,1).transformDirection(m);
   const dy=axis==='right'?lateral.y:forward.y;
   const check=axis==='level'?Math.abs(u.roll)+Math.abs(u.pitch)+Math.abs(u.p.y)<.02:
     dy<-.04&&Math.abs(axis==='right'?u.roll:u.pitch)>.04&&Math.abs(first.y)<.3&&u.p.y> -1.05&&u.p.y<.1;
   return {first,last,lateralY:rd(lateral.y),forwardY:rd(forward.y),pass:!!(check&&u.hp>0&&a.meshes.tank.count===1)};
 });
 run('drive',hz,'tank',({w,g,u,tick})=>{
   g.player.pos.z=280;w.height=(x,z)=>z>6?-1:0;
   let maxPitch=0,maxStep=0,observed=0,stored=0;
   for(let i=0;i<2*hz;i++){
     const y=u.p.y,z=u.p.z;tick();
     maxPitch=Math.max(maxPitch,u.pitch);maxStep=Math.max(maxStep,Math.abs(u.p.y-y));
     observed=(u.p.z-z)*hz;stored=u.v.z;
   }
   return {distance:rd(u.p.z),maxPitch:rd(maxPitch),maxStep:rd(maxStep),observed:rd(observed),stored:rd(stored),
     pass:u.p.z>10&&maxPitch>.025&&maxStep<.4&&u.p.y<-.5&&observed>3&&Math.abs(observed-stored)<.8};
 });
 run('drop',hz,'tank',({w,g,u,tick})=>{
   tick();w.crater(X,0,20,9);const floor=rd(w.height(X,0));
   tick();const first=pose(u);tick(hz/2-1);const half=pose(u);tick(3.5*hz);const last=pose(u);
   return {floor,first,half,last,pass:floor< -8&&Math.abs(first.y)<.2&&half.y<-.5&&half.y> -4&&half.vy< -3&&
     Math.abs(last.y-floor)<1.5&&Math.abs(last.vy)<1&&u.hp>0&&g.credited===0};
 });
 run('flood',hz,'tank',({w,g,a,u,tick})=>{
   tick();w.crater(X,0,20,9);w.waterAt=(x,z)=>({y:1,d:1-w.height(x,z),vx:0,vz:0});
   tick(hz/2);const half=pose(u);tick(9.5*hz);
   const afloat=a.wrecks?.length??0;
   return {half,health:u.hp,units:a.units.length,afloat,credited:g.credited,pass:u.hp<=0&&!a.units.length&&!afloat&&!g.credited&&!a.kills};
 });
}
for(const kind of ['jet','heli','drone'])run('descending',60,kind,({g,a,u,fragments,effects})=>{
 const speed=kind==='jet'?190:43;
 u.v.set(speed,-22,0);a.area(u.p.clone(),6,100,g.player);
 const mean=V();for(const v of fragments)mean.add(V(...v));mean.divideScalar(fragments.length||1);
 const first=fragments[0]?.map(rd)??null,count=fragments.length;
 a.kill(u,g.player);
 return {prior:[speed,-22,0],count,first,mean:vec(mean),credit:g.credited,pass:count>0&&mean.y< -8&&mean.x>speed*.7&&
   fragments.length===count&&effects.boom===1&&g.credited===1&&a.kills===1};
});
function trace(w,p,h={thin:[]}){
 const d=w.trace(p.clone().add(V(-10,1,0)),V(1,0,0),20,0,h);
 return {distance:rd(d),kind:w.rayKind,wreck:!!h.wreck};
}
for(const hz of rates)run('wreck',hz,'tank',({w,g,a,u,tick,fragments,effects})=>{
 u.p.y=7;u.pitch=.15;u.roll=-.08;u.yaw=.3;u.v.set(7,-10,2);u.spin=V(.22,.16,-.15);
 const p=u.p.clone(),v=u.v.clone(),spin=u.spin.clone();
 const q=new T.Quaternion().setFromEuler(new T.Euler(u.pitch,u.yaw,u.roll,'YXZ'));
 a.area(p,6,100,g.player);
 const hull=a.wrecks?.[0],angle=rd(hull?.q?.angleTo(q));
 const initial={p:vec(hull?.p),v:vec(hull?.v),spin:vec(hull?.spin),angle};
 const transfer=!!(hull&&angle!==null&&angle<.02&&hull.p.distanceTo(p)<.02&&hull.v.distanceTo(v)<.15&&hull.spin?.distanceTo(spin)<.1);
 a.area(p,6,100,g.player);a.stomp(p,5,g.player);a.kill(u,g.player);
 tick();const after=vec(hull?.p),falling=!!hull&&hull.p.y<p.y&&hull.p.x>p.x;
 tick(3*hz-1);const where=hull?.p.clone()??V(X,0,0),hit={thin:[]},cover=trace(w,where,hit),count=a.wrecks?.length??0;
 const above=trace(w,where.clone().add(V(0,7,0)),hit),beside=trace(w,where.clone().add(V(0,0,10)),hit);
 const dead=a.meshes.tank.count===0&&!a.units.length,credit=g.credited===1&&a.kills===1;
 const drawn=a.wreckMesh?.count??0;
 tick(22*hz);const cleared=trace(w,where),left=a.wrecks?.length??0;
 return {initial,after,transfer,falling,count,drawn,at3s:vec(where),cover,above,beside,cleared,fragments:fragments.length,left,credit:g.credited,
   pass:transfer&&falling&&dead&&credit&&count===1&&drawn===1&&effects.boom>=1&&fragments.length>0&&cover.kind===5&&cover.wreck&&
     cover.distance<10&&above.kind===0&&!above.wreck&&beside.kind===0&&cleared.kind===0&&cleared.distance===20&&!left&&a.wreckMesh.count===0};
});
run('beam cover',60,'tank',({w,g,a,u,tick,spawn})=>{
 const noop=()=>{};g.fighters=[];
 a.kill(u,g.player);tick(180);
 const other=spawn(X+6),hp=other.hp;
 const beam=()=>{
   const fighter={G:g,beam:{t:1,dur:3,pow:1,r:1.2,tick:0,len:45},
     bm:{color:noop,set:noop,o:V(),d:V()},aim:V(X+6,1,0),dir:V(1,0,0),col:new T.Color(),k:{beam:1},mul:()=>1,emit:p=>p.set(X-15,1,0)};
   Fighter.prototype.updateBeam.call(fighter,1/60);
 };
 beam();const protectedHp=other.hp;
 tick(16*60);beam();
 return {hp,protectedHp,after:other.hp,pass:protectedHp===hp&&other.hp<=0};
});
run('saturation',30,'tank',({w,g,a,u,tick,spawn})=>{
 const limit=a.wreckLimit??12;if(!Number.isInteger(limit)||limit<1||limit>100)throw Error('Unexpected wreck capacity');
 const total=limit+5;let peak=0;
 for(let i=0;i<total;i++){
   const unit=i?spawn(X-14*i):u;a.area(unit.p.clone(),3,100,g.player);a.sweep();
   peak=Math.max(peak,a.wrecks?.length??0);
 }
 tick(3*30);const active=a.wrecks?.length??0,blocked=(a.wrecks||[]).filter(o=>trace(w,o.p).kind===5).length;
 const drawn=a.wreckMesh?.count??0;
 tick(22*30);const left=a.wrecks?.length??0;
 return {total,limit:a.wreckLimit??null,peak,active,drawn,blocked,left,credit:g.credited,
   pass:a.wreckLimit===peak&&active===peak&&drawn===active&&blocked===active&&left===0&&a.wreckMesh.count===0&&g.credited===total&&a.kills===total};
});
const failures=rows.filter(r=>!r.pass).map(r=>[r.name,r.hz,r.kind]);
console.log(JSON.stringify({notes:[
 'Native Army and World in a Three scene, no rendering or sound. Y is up, +Z is forward. Stationary track lip and flood surfaces are injected after the first update. The drive case approaches a 1 m drop 6 m ahead. Craters use World.crater with the original 20 m radius and 9 m depth.',
 'The descending aircraft trials sample impulse transfer at the instant of destruction. The tank wreck starts 7 m above grade and receives a second damage request, a stomp and a repeat kill. Trace crosses its centerline 1 m up at three seconds and repeats at 25 seconds.',
 'Saturation kills five more tanks than the nominal pool size. A baseline without a pool uses a 17-tank workload. The test counts kill callbacks independently of pooled render state.'
],passed:rows.length-failures.length,failures,rows},null,2));
if(!process.argv.includes('--record'))assert.deepEqual(failures,[]);
