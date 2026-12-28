// Native gameplay with deterministic target geometry and silent effects.
import assert from 'node:assert/strict';
import * as T from 'three';
globalThis.location={search:''};
const {V3,rng}=await import('../../js/util.js');
const {Strike,newHit}=await import('../../js/strike.js');
const {Fighter,Combat}=await import('../../js/combat.js');
const {Boss,makeBoss}=await import('../../js/boss.js');
const {World,Volume}=await import('../../js/destruct.js');
const {quad,pitched}=await import('../../js/landmarks.js');
const {machineContact}=await import('../../js/rays.js');
const noop=()=>{}, rows=[];
Math.random=rng(117);
function test(name,ok,detail){
 if(!ok)console.error(name,detail);
 rows.push({name,ok:!!ok,...detail});
}
function lane(){
 const world={...Strike,gmax:0,height:()=>0,sea:()=>false,bodies:[],grid:new Map(),
  key:(x,z)=>x+','+z,hit:newHit(),hitProps:noop,crater:noop,scorch:noop,damage:noop,strike:noop,rivalSpawn:V3(90,0,0)};
 const quiet=new Proxy({},{get:()=>noop});
 const fx=new Proxy({beam:()=>({grp:{},o:V3(),d:V3(),form:noop,color:noop,set:noop}),orb:()=>({})},{get:(o,k)=>o[k]||noop});
 return {...Combat,world,fx,scene:new T.Scene(),audio:quiet,shake:noop,time:0,camera:{position:V3()},
  fighters:[],jobs:[],quakes:[],domes:[],plumes:[],shots:[]};
}
function wall(w,x){
 const v={x,y:0,z:0,W:5,H:80,D:60,nx:1,ny:20,nz:12,hp:new Uint8Array(240).fill(255),alive:240,boxes:[]};
 const b={left:240,vols:[v]};w.fit(b);
 w.grid.set(w.key(Math.floor(x/64),0),[b]);
}
function fighter(G,x=0,z=0){
 const sign=x===0?1:-1;
 return Object.assign(Object.create(Fighter.prototype),{
  G,ai:!!x,pos:V3(x,0,z),vel:V3(),plan:{rad:10,h:70},sc:1,form:0,hurt:noop,
  k:{beam:1},mul:()=>1,energy:100,col:new T.Color(0x55aaff),key:'titan',
  aim:V3(x+sign*240,40,z),emit:o=>o.set(x,40,z),dir:V3(sign,0,0),bm:G.fx.beam()
 });
}
const cadence={};
for(const type of ['fighter','army','wall']) {
 const hits=[];
 for(const rate of [24,30,40,60,120,144,'mixed']){
  const G=lane(),a=fighter(G),b=fighter(G,100);
  let n=0,amount=0;
  if(type==='fighter'){G.fighters=[a,b];b.hurt=damage=>{n++;amount+=damage}}
  if(type==='army')G.army={line(o,d,length,r,damage){if(length>=92){n++;amount+=damage}}};
  if(type==='wall'){
    wall(G.world,94.5);G.world.strike=(h,p,r,damage)=>{if(r>15){n++;amount+=damage}};
  }
  a.fire(1);
  for(let i=0;a.beam&&i<1000;i++){
   const dt=rate==='mixed'?[1/24,1/40,1/144,1/60,.062][i%5]:1/rate;
   G.time+=dt;a.updateBeam(dt);
  }
  test(type+' '+rate,!a.beam&&n>=60&&n<=65&&amount>0,{hits:n,amount});hits.push(n);
 }
 cadence[type]=hits;
 test(type+' tick spread',Math.max(...hits)-Math.min(...hits)<=1,{hits});
}
for(const reverse of [true,false])for(const barrier of ['open','wall','new wall','offset','short']){
 const G=lane(),a=fighter(G),b=fighter(G,barrier==='short'?35:240,barrier==='offset'?34:0);
 G.fighters=reverse?[b,a]:[a,b];
 if(barrier==='wall'){wall(G.world,22.5);wall(G.world,217.5)}
 a.fire(1);b.fire(1);
 for(let i=0;i<40&&!G.clashS;i++){a.updateBeam(1/60);b.updateBeam(1/60);G.clash(1/60)}
 const prior=!!G.clashS;
 test('clash '+barrier+' reversed '+reverse,prior===['new wall','open'].includes(barrier),{prior});
 if(barrier==='wall'){
  G.world.grid.clear();a.updateBeam(1/60);b.updateBeam(1/60);G.clash(1/60);
  test('clash after breach '+reverse,G.clashS);
 }
 if(barrier==='new wall'){
  wall(G.world,120);G.clash(1/60);test('new cover stops clash '+reverse,!G.clashS);
 }
}
for(const machine of ['titan','warship','walker','fortress']){
 const G=lane(),a=fighter(G),b=machine==='titan'?fighter(G,90):makeBoss(G,machine,{hp:1,pow:1});
 if(b.machine){
   b.yaw=0;b.pos.set(90,40-b.lift,0);
   const axis=V3(1,0,0),m=b.parts[0],end=b.world(m.at,V3());
   const start=end.clone().addScaledVector(axis,-m.r-2);
   const gun=machineContact(b,start,axis,30,1.25);
   test(machine+' live part',gun<2,{gun});
   const part=m.at.clone();
   m.at.set(0,500,0);const p=b.world(m.at,V3()).addScaledVector(axis,-m.r-2);
   test(machine+' near miss',!Number.isFinite(machineContact(b,p.clone().add(V3(0,m.r+1.4,0)),axis,50,1.25)));
   m.alive=false;test(machine+' inactive',!Number.isFinite(machineContact(b,p,axis,50,1.25)));
   m.at.copy(part);m.alive=true;
 }
 G.fighters=[a,b];
 const hits=[];G.blast=p=>hits.push(p.x);
 a.bolt();for(let i=0;i<45;i++)G.stepCombat(1/60);
 test(machine+' direct',hits.length===1&&hits[0]>20&&hits[0]<90&&!G.shots.length,{hits:[...hits]});
 hits.length=0;wall(G.world,22.5);a.bolt();G.stepCombat(.45);
 test(machine+' cover first',hits.length===1&&Math.abs(hits[0]-20)<.001,{hits});
}
for(const poleFirst of [true,false])for(const z of [4,30]){
 const pole={},wall={},h=newHit(),o=V3(),d=V3(0,0,1);
 const box=(e,w,z)=>({x:0,y:0,z:0,alive:0,from:[e],in:[{kind:1}],boxes:[new T.Matrix4().makeScale(w,5,w).setPosition(0,0,z).elements]});
 const a=box(pole,.3,z),b=box(wall,4,10),world={...Strike,damage:()=>0};
 let end=80;
 for(const v of poleFirst?[a,b]:[b,a])end=world.pieces(v,o,d,0,end,h,null,null);
 world.strike(h,V3(0,0,end),1,1,null);
 test('pole '+z+' first '+poleFirst,end===8&&!!pole.gone===(z<8),{end});
}
for(const y of [175,5,-50]){
 let craters=0,hits=0;
 const G=lane();
 G.world.trace=function(){this.rayKind=2;return 200};
 G.world.crater=()=>craters++;
 G.player={near:p=>Math.abs(p.y-y),plan:{rad:1},hurt(){hits++}};
 Boss.prototype.lance.call({G,pow:1,bm:{set:noop}},1/60,V3(0,200,0),V3(0,-1,0),1,20);
 test('downward laser '+y,craters===(y<0?1:0)&&hits===(y<0?0:1),{hits,craters});
}
function fresh(h=0){
 const w=new World(new T.Scene(),{debris:8,slabs:3});
 for(let i=0;i<w.gd.length;i+=4)w.gd[i]=h;
 w.gmax=h+14;return w;
}
for(const rotate of [false,true]){
 const w=fresh(),v=new Volume(0,0,0,rotate?6:4,3,rotate?4:6,0,.3);
 pitched(v,'gable',{maxPitch:10},rng(25));w.add([v]);
 for(const [x,y,expected] of [[0,18,true],[8,18,false],[8,12.5,true],[11,18,false]]){
  const h=newHit(),t=w.trace(rotate?V3(40,y,x):V3(x,y,40),rotate?V3(-1,0,0):V3(0,0,-1),80,0,h);
  test('gable '+[rotate,x,y],!!h.v===expected,{t});
 }
 w.dispose();
}
{
 const w=fresh(),v=new Volume(0,0,0,4,3,1,0,.3);v.hide=true;
 quad(v,[-10,0,0],[10,0,0],[2,10,0],[-2,10,0],0,.3);w.add([v]);
 for(const [x,y,expected] of [[0,9,true],[8,9,false],[8,1,true],[11,1,false]]){
  const h=newHit();w.trace(V3(x,y,24),V3(0,0,-1),48,0,h);test('panel '+[x,y],!!h.v===expected);
 }
 const h=newHit(),t=w.trace(V3(9,9,0),V3(-1,0,0),30,0,h);
 test('sloped entry',!!h.v&&Math.abs(t-6.2)<.01,{t});
 test('inside start',w.trace(V3(0,5,0),V3(-1,0,0),30,0,newHit())===0);
 w.dispose();
}
for(const ghost of [false,true])for(const direct of [true,false]){
 const w=fresh(),x=ghost?750:450,v=new Volume(x,0,0,5,6,5,0,.3),b=w.add([v],{ghost});
 if(direct)w.damage(V3(x,12,0),40,500);else w.detach(b,[[v,0]],0,0);
 test('scenery '+[ghost,direct],!b.left&&w.killedNow===(ghost?0:150)&&w.dead===(ghost?0:150),{credited:w.killedNow});
 w.dispose();
}
for(const h of [0,46]){
 const w=fresh(h);
 Fighter.prototype.step.call({G:{world:w,audio:{thud:noop},shake:noop,fx:{dust:noop}},body:{point:(k,x,y,z,o)=>o.set(550,h,2)},dist:()=>90,sc:1,plan:{fly:false}},'footL',15);
 test('footstep '+h,w.height(550,2)<h&&w.height(550,2)>h-.5&&w.height(558,2)>=h);
 w.dispose();
}
console.log(JSON.stringify({passed:rows.filter(t=>t.ok).length,total:rows.length,cadence,rows},null,2));
assert.deepEqual(rows.filter(t=>!t.ok).map(t=>t.name),[]);
