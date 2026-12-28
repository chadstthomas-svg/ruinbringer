// Native cast clocks, collision, army contact and defense in a controlled lane.
// Node 26.15.0 and three@0.186.1. Pass a trusted checkout or run in this tree.
import * as T from 'three';
import {registerHooks} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {dirname,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

const script=fileURLToPath(import.meta.url);
const root=process.argv[2]||resolve(dirname(script),'../..'), three=import.meta.resolve('three');
registerHooks({resolve(s,c,next){
 const url=s==='three'?three:s.startsWith('three/addons/')?new URL('../examples/jsm/'+s.slice(13),three).href:null;
 return url?{url,shortCircuit:true}:next(s,c);
}});
const quiet=process.argv.includes('--quiet');
globalThis.location={search:quiet?'?motion=quiet':''};
const load=name=>import(pathToFileURL(resolve(root,'js',name+'.js')).href);
const {Fighter,Combat}=await load('combat'), {Army}=await load('army');
const {BOOK,stepTech}=await load('techniques'),{projectPulse}=await load('direction');
const {MOVES,Brawl}=await load('moves'),{chooseSkill}=await load('rival');
const {PLANS}=await load('creature');
const noop=()=>{},V=(...a)=>new T.Vector3(...a),near=(a,b)=>Math.abs(a-b)<.0001;
const checks=[], meters=[];
function check(name,pass,detail={}){checks.push({name,pass:!!pass,...detail})}
function fixture(key,form,special=false,hz=60) {
 const cues=[],damage=[],dt=1/hz;
 const camera=new T.PerspectiveCamera(55,1.6,.1,2000);
 camera.position.set(0,28,-250);camera.lookAt(0,28,140);camera.updateMatrixWorld();
 const G={...Combat,world:{
   height:()=>0,trace:(o,d,l)=>l,damage(p,r,d){damage.push({p:p.clone(),t:G.time,r,d});return 0},
   crater:noop,chunk:noop,scorch:noop,slab:noop
  },shots:[],state:'play',camera,fx:new Proxy({},{get:()=>noop}),
  audio:new Proxy({},{get:(_,k)=>(...args)=>cues.push({k,args,t:G.time})}),
  onKillUnit:noop,onDown:noop,toast:noop,armor:1,shake:noop,impact:noop,time:0,
  domes:[],plumes:[],quakes:[],jobs:[],fighters:[],stopT:0};
 const fighter=(k,n,pos,ai)=>{
   const plan={...PLANS[k],...({orren:{h:19},lyra:{h:18},kest:{h:16}}[k]||{})};
   const ratio=plan.h/PLANS[k].h;
   plan.rad*=ratio;
   if(plan.hover)plan.hover*=ratio;
   const f=Object.assign(Object.create(Fighter.prototype),{
    key:k,form:n,sc:1,plan,k:{beam:1,blast:1,grow:1},G,pos,vel:V(),yaw:0,hp:550,maxHp:1100,energy:100,
    stag:0,slow:1,hitT:0,rage:0,power:1,xp:0,ratio,ai,side:1,hits:0,hitsT:0,hitDmg:0,
    emit(o){return this.center(o)},col:new T.Color(0xffffff),body:{u:{uCol:{value:new T.Color()}}}
   });
   G.fighters.push(f);return f;
 };
 const f=G.player=fighter(key,form,V(),false);
 const army=G.army=Object.assign(Object.create(Army.prototype),{G,kills:0,units:[],salvage:{release:noop}});
 const rival=(x,y,z,k='astral',n=0)=>{
   const u=G.rival=fighter(k,n,V(x,y,z),true);
   u.hp=u.maxHp=10000;return u;
 };
 const unit=(x,y,z,hp=40,kind='tank')=>{
   const u={kind,hp,p:V(x,y,z),v:V(),cd:.1,yaw:0};
   army.units.push(u);return u;
 };
 let cast;
 const tick=(aim=V(0,3,220))=>{
   G.time+=dt;
   stepTech(f,dt,{aim,mx:0,mz:0,signature:!cast&&!special,special:!cast&&special});
   cast??=f.tech?.active;
   return cast;
 };
 function run(to,aim,each=noop) {
   while(G.time<to-1e-7){each(G.time+dt);tick(aim)}
   return cast;
 }
 return {G,f,army,rival,unit,cues,damage,dt,run,tick};
}
const counts={
 titan:[[1,3,5,6],[1,2,2,3]],astral:[[1,2,4,5],[2,3,4,6]],
 harbinger:[[1,2,3,5],[1,1,1,1]],orren:[[1,2,3,5],[1,1,2,2]],
 kest:[[2,3,4,6],[2,3,4,6]],lyra:[[2,2,2,3],[2,3,4,6]],
 hrimnar:[[5,6,7,8],[1,1,1,1]],vespera:[[3,5,7,9],[1,1,3,3]],
 nhalos:[[4,4,4,4],[6,6,6,7]]
};
for(const hz of [30,60,120])for(const key of Object.keys(BOOK))for(let n=0;n<4;n++)for(const special of [false,true]){
 const {G,f,dt,tick,cues,damage}=fixture(key,n,special,hz);
 const A=tick(),u={uBreak:{value:new T.Vector4()},uBurstTint:{value:new T.Color()}};
 let was=false,windows=0,first=null,last=null;
 const name=BOOK[key][n][special?'special':'attack']+' '+hz+' Hz';
 while(f.tech.active&&G.time<4){
   projectPulse(G,f,u);
   if(u.uBreak.value.w>0){
     first??=A.t;last=A.t;
     if(!was)windows++;
     was=true;
   }else was=false;
   tick();
 }
 const count=counts[key][+special][n];
 const ordered=!A.events||A.events.every((e,i)=>e.p===A.points[i]&&(!i||e.time>=A.events[i-1].time));
 const contact=quiet?windows===0:windows===1&&near(first,A.contactTime)&&last-first<.275+1e-7;
 const sounds=cues.filter(e=>e.k==='boom').length;
 check(name+' timeline',A.pulse===count&&ordered&&contact&&sounds===1&&G.stopT===0&&!f.tech.active,
  {pulses:A.pulse,count,windows,first,sounds});
 if(key==='titan'&&!special&&n>=2){
  check(name+' vent clocks',A.events.filter(e=>e.tag==='vent').length===2&&
   A.events.every((e,i)=>damage[i]?.t>=e.time-1e-6&&damage[i].t<=e.time+dt+1e-6&&damage[i].p.equals(e.p))&&
   (n!==3||A.events.at(-1).tag==='eruption'));
 }
 if(key==='orren'&&special) {
   const tones=cues.filter(e=>e.k==='toll');
   check(name+' discharge cues',tones.length===count&&!tones[0].args[0]&&(count===1||tones[1].args[0]));
 }
 if(!quiet){
   const lane=fixture(key,n,special,hz);
   lane.tick();lane.f.stag=1;lane.tick();
   check(name+' cancelled before release',!lane.f.tech.active&&!lane.cues.some(e=>e.k==='boom'||e.k==='toll'));
 }
}
if(quiet){assert.deepEqual(checks.filter(c=>!c.pass),[]);console.log(checks.length);process.exit(0)}
{
 const {G,f,run}=fixture('orren',3,true);
 const A=run(1.56);
 const u={uBreak:{value:new T.Vector4()},uBurstTint:{value:new T.Color()}};
 G.camera.lookAt(0,0,-500);G.camera.updateMatrixWorld();
 projectPulse(G,f,u);
 check('Offscreen discharge is suppressed',A.fired&&u.uBreak.value.w===0);
}

function round(own,p,v,army=true){
 return {own,p,v,army,kind:'shell',r:4.5,dmg:34,fd:7,t:.64,life:3};
}
for(const form of [2,3])for(const withRival of [false,true]){
 const {G,f,unit,rival,run}=fixture('harbinger',form,true,120);
 const tank=unit(200,0,0),other=withRival?rival(-240,0,0):null;
 const s=round(tank,V(50,32,0),V(-230,44,0));G.shots.push(s);
 const A=run(.27);
 const target=s.home?.center(V());
 for(let i=0;i<160&&G.shots.length;i++)G.stepCombat(1/120);
 check('Return to tank '+form+' rival '+withRival,A.caught===1&&s.own===f&&target?.equals(tank.p)&&
  tank.hp<40&&(!other||other.hp===10000)&&near(s.dmg,34*(form===3?1.65:1)),{tank:tank.hp});
}
for(const kind of ['jet','dead','titan']){
 const {G,f,unit,rival,run}=fixture('harbinger',2,true);
 const other=rival(-240,0,0),shooter=kind==='titan'?other:unit(180,30,0,80,'jet');
 if(kind==='dead')shooter.hp=0;
 const s=round(shooter,V(40,30,0),V(-220,0,0),kind!=='titan');G.shots.push(s);
 run(.28);
 let pass=s.own===f;
 if(kind==='jet'){
  shooter.p.z+=70;G.stepCombat(1/60);
  pass&&=s.home?.center(V()).equals(shooter.p)&&s.v.z>0;
  shooter.hp=0;const previous=s.v.clone();G.stepCombat(1/60);
  pass&&=s.home.dead&&s.v.equals(previous);
 }else if(kind==='dead')pass&&=!s.home&&s.v.x>0;
 else pass&&=s.home===other&&s.v.x<0;
 check('Moving center and lock death '+kind,pass);
}
{
 const {G,unit,run}=fixture('harbinger',0,true);
 G.shots.push(round(unit(200,0,0),V(50,32,0),V(-220,0,0)));
 run(.28);check('Mirror Array still erases rounds',!G.shots.length);
}

for(const form of [0,1,2,3])for(const z of [110,220,305]) {
 const {f,unit,run}=fixture('lyra',form,false,120);
 const aim=V(0,85,220);f.pos.y=85-f.plan.h*.58;
 unit(0,85,220,40,'heli');
 const jet=unit(-215,85,z,50,'jet');
 run(1.22,aim,t=>{jet.p.x=-215+190*t});
 const expected=form>=2&&z!==305?44:0;
 check('Blade return '+form+' at '+z+' m',near(f.hp-550,expected)&&(jet.hp===0)===(z!==305),{heal:f.hp-550});
}
for(const key of ['astral','kest','lyra'])for(const test of ['survives','lethal','bolt','swept','miss','double']){
 const lyra=key==='lyra',star=key==='astral',form=lyra?2:1;
 const {G,f,unit,run,army}=fixture(key,form,!lyra);
 const aim=V(0,10,220);
 const A=run(lyra?1:star?.86:.29,aim);
 const e=A.events[star?2:lyra?1:0];
 const {x,y,z}=e.p, p=lyra?A.origin.clone().lerp(e.p,.5):V(x,y,z);
 if(test==='miss')p.x+=150;
 const u=unit(p.x,p.y,p.z,test==='survives'?10000:30,'jet');
 if(test==='double')unit(x,y,z);
 if(test==='bolt'||test==='swept'){
  G.shots.push({own:f,kind:'bolt',p:p.clone().add(V(0,0,-1)),v:V(0,0,220),r:6,dmg:200,t:.2,life:2,col:f.col});
  G.stepCombat(1/60);
  assert.equal(u.hp,0);
  if(test==='swept')army.sweep();
 }
 const was=lyra?f.hp:f.energy;
 run(e.time+.005,aim);
 const delta=(lyra?f.hp:f.energy)-was;
 const amount=['lethal','survives','double'].includes(test)?lyra?44:star?6:2:0;
 check(key+' contact '+test,near(delta,amount),{delta,amount});
}
{
 const {f,unit,run}=fixture('lyra',3);
 const A=run(1),p=A.events[1].p;
 unit(p.x,p.y,p.z,9999);run(1.5);
 check('Harvest and flower pay separately',near(f.hp,616));
 const cap=fixture('lyra',3);
 cap.f.hp=1090;cap.unit(0,3,220,9999);cap.run(1.5);
 check('Return heal respects max HP',cap.f.hp===1100);
}
{
 const {f,unit,run}=fixture('astral',2,true);
 const a=unit(-60,8,220,9999),b=unit(60,8,220,9999);
 const A=run(1.05,V(0,8,220));
 const last=A.events.at(-1),p=last.p.clone().lerp(last.link,.5).add(V(0,0,14));
 a.p.x=-180;b.p.x=180;
 const cross=unit(p.x,p.y,p.z,9999);
 const before=f.energy;run(last.time+.01);
 check('Linked star line rewards a single fresh contact',a.hp<9999&&b.hp<9999&&cross.hp<9999&&f.energy-before===6);
}


{
 const {f,unit,army}=fixture('lyra',2);
 const a=unit(0,0,14,100),b=unit(3,0,16,4),c=unit(0,0,11,0),d=unit(6,0,65,50);
 const pulse=army.line(V(),V(0,0,1),18,8,10,f);
 const result=army.area(V(0,0,13),20,10,f,pulse);
 check('Army contact set survives lethal, skips stale, shares overlapping samples',
  result===pulse&&pulse.size===2&&pulse.has(a)&&pulse.has(b)&&a.hp===90&&b.hp===0&&c.hp===0&&d.hp===50);
}
for(const n of [0,1,2,3])for(const when of ['early','dodge','late']){
 const {f,rival,run}=fixture('kest',n,true,120);
 const u=rival(0,0,-21);
 const t=when==='early'?.13:when==='dodge'?.20:.57+n*.12;
 const A=run(t,u.center(V()));
 Brawl.strike.call(u,0,MOVES.rise);
 run(t+.035);
 const dodged=f.hp===550&&!f.fling&&f.vel.y===0&&f.stag===0&&u.hits===0&&f.tech.active===A;
 const hit=f.hp<550&&f.fling&&f.vel.y>0&&f.stag===1&&u.hits===1&&!f.tech.active;
 check('Kest '+n+' rising blow '+when,when==='dodge'?dodged:hit,
  {hp:f.hp,lift:f.vel.y,stagger:f.stag,hits:u.hits,active:!!f.tech.active});
}
for(const n of [0,1,2,3]){
 const {f,run}=fixture('orren',n,true);
 const A=run(.42);
 f.hurt(100,V(0,0,-1),false);
 check('Orren bank preserved '+n,near(A.bank,[55,65,75,90][n])&&near(f.hp,450+A.bank));
}
{
 const {Audio}=await load('audio'),a=new Audio();
 const tones=[];
 Object.assign(a,{gate:()=>false,tone:(...args)=>tones.push(args),noise:noop});
 a.toll(false);a.toll(true);
 check('Two distinct layered toll envelopes',tones.length===6&&tones[0][2]>tones[3][2]&&
  tones.every(t=>t.slice(1).every(x=>Number.isFinite(x)&&x>0)));
}
for(const key of ['nhalos','kest'])for(const mode of ['beam','charge','clash']){
 const well=key==='nhalos';
 const {G,run,rival,unit,f}=fixture(key,1,well);
 const u=rival(0,0,95),tank=unit(3,6,95,2000);
 const beam=u.beam=mode==='charge'?null:{pow:.8,t:.36,clash:mode==='clash'};
 u.charge=mode==='charge'?.7:0;
 const clash=G.clashS=mode==='clash'?{t:1.1}:null;
 const A=run(.75,V(0,26,104));
 const card=BOOK[key][1][well?'specialText':'attackText'];
 const hit=clash?(!A&&f.energy===100&&tank.cd===.1&&u.slow===1):(
  A.pulse>0&&u.slow===.19&&near(tank.cd,well?.84:1.4)&&(!well||u.vel.z>0));
 check(key+' slow with '+mode,hit&&u.beam===beam&&u.charge===(mode==='charge'?.7:0)&&
  G.clashS===clash&&card.includes('rival movement')&&card.includes('army fire'),
  {slow:u.slow,cd:tank.cd,pull:u.vel.z});
}

for(const [test,y,slope,k,fly] of [
 ['ground',0,0,'astral',false],['hill',0,.15,'astral',false],
 ['hover',10,0,'harbinger',true],['low flight',.15,.15,'astral',true],
 ['clear',30,0,'astral',false],['flight',30,0,'astral',true],['distant',60,0,'astral',true]
]){
 const {G,run,rival}=fixture('hrimnar',3);
 G.world.height=(x,z)=>z*slope;
 const z=109.8,u=rival(0,y+z*slope,z,k);u.air=fly;
 run(1.35,V(0,10,z));
 const lift=y===0,contact=y<=30;
 check('Continental Rift '+test,!!u.fling===lift&&(u.hp<10000)===contact&&(u.slow===.19)===contact&&
  (!lift||near(u.vel.y,73)&&near(u.vel.z,92)),{damage:10000-u.hp,slow:u.slow,lift:u.vel.y});
}
{
 const {run,rival}=fixture('titan',3,true);
 const u=rival(0,30,75);u.air=true;
 run(.59);
 check('Worldfall keeps its aerial launch',u.fling&&u.vel.y===73);
}
for(const hz of [30,60,120])for(const z of [100,180,300])for(const mode of ['still','dodge','cover']){
 const {G,f,rival,run,dt}=fixture('vespera',3,false,hz);
 const u=rival(0,0,z,'titan'),aim=u.center(V());
 const A=run(.50,aim),first=G.shots.length;
 run(.65,aim);
 const s=G.shots.at(-1);
 const fans=first===5&&G.shots.length===9&&G.shots.every((b,i)=>b.home===u&&
  b.r===(i===8?26:13)&&near(b.v.length(),i<5?213:263)&&
  near(Math.atan2(b.v.x,b.v.z),i===8?0:(i%2?-1:1)*Math.ceil(i/2)*.041));
 G.shots=[s];
 let gap=null,wallZ=null;
 G.blast=function(p,...args){gap=u.near(p)-u.plan.rad;wallZ=p.z;Combat.blast.call(this,p,...args)};
 if(mode==='cover')G.world.trace=(o,d,l)=>o.z<=50&&d.z>0?Math.min(l,(50-o.z)/d.z):l;
 for(let i=0;i<4*hz&&G.shots.length;i++){
   if(mode==='dodge')u.pos.x+=100*dt;
   G.stepCombat(dt);
 }
 const target=mode==='still'?gap<26&&u.hp<10000:gap>26&&u.hp===10000;
 check('Nine Suns '+z+'m '+mode+' '+hz+' Hz',fans&&A.pulse===9&&gap!=null&&target&&
  (mode!=='cover'||near(wallZ,50)),{fans,gap,wallZ,hp:u.hp});
}
for(const [offset,vertical] of [[0,false],[0,true],[.01,false],[-.01,false],[20,false],[-20,false]]){
 const {run,f,rival}=fixture('nhalos',3,true);
 f.yaw=Math.PI/2;
 const aim=vertical?V(0,160,0):V(0,40,140);
 const A=run(2.38,aim);
 const u=rival(offset,A.target.y-37,A.target.z);
 let launches=0;
 u.launch=function(...args){launches++;Fighter.prototype.launch.apply(this,args)};
 run(2.63,aim);
 check('Hadal echo offset '+offset+' vertical '+vertical,
  A.echo&&launches===1&&u.fling&&near(u.vel.y,73)&&
  near(u.vel.x,offset?148*Math.sign(offset):vertical?148:0)&&near(u.vel.z,offset||vertical?0:148),
  {velocity:u.vel.toArray(),launches});
}


for(const [test,fuel,shield,room,count] of [
 ['dry',0,0,18,1],['partial',5,0,18,1],['full',100,0,18,1],
 ['limited',100,0,2,1],['capped',100,0,0,1],['guard',100,315,18,1],
 ['breaking',100,100,18,1],['four locks',1,0,18,4],['army',0,0,18,0]
]){
 const {f,rival,unit,run}=fixture('nhalos',3);
 const aim=V(0,35,132),victims=[];
 for(let j=0;j<count;j++){
   const u=rival(-54+36*j,0,132,'hrimnar',2);
   u.energy=j?100:fuel;
   u.tech={guard:6,shield,counterCd:0,guardForm:2};
   victims.push(u);
 }
 if(!count)unit(0,35,132,1000,'jet');
 const A=run(.1,aim);
 f.energy=100-room;
 const read=()=>({energy:f.energy,hp:f.hp,targets:victims.map(u=>({energy:u.energy,hp:u.hp,shield:u.tech.shield}))});
 let prev=read(),valid=true;
 const record=[prev];
 for(let i=0;i<4;i++){
   run(.34+i*.24,aim);
   const curr=read();
   record.push(curr);
   const lost=curr.targets.reduce((a,u,j)=>a+prev.targets[j].energy-u.energy,0);
   const possible=curr.targets.reduce((a,u,j)=>a+(u.hp<prev.targets[j].hp?prev.targets[j].energy:0),0);
   const expected=Math.min(3,100-prev.energy,possible);
   valid&&=near(lost,expected)&&near(curr.energy-prev.energy,expected)&&
    curr.targets.every((u,j)=>u.energy>=0&&u.hp<=prev.targets[j].hp&&u.shield<=prev.targets[j].shield&&
     (prev.targets[j].energy===u.energy||u.hp<prev.targets[j].hp));
   prev=curr;
 }
 meters.push({test,record});
 const expected={dry:0,partial:5,full:12,limited:2,capped:0,guard:0,breaking:9,'four locks':12,army:0}[test];
 const net=f.energy-record[0].energy;
 check('Blackwater '+test,A.locks.length===Math.max(1,count)&&A.pulse===4&&valid&&near(net,expected)&&
  (test==='guard'?f.hp===550&&near(victims[0].tech.shield,7.8):f.hp>550),{net,expected,locks:A.locks.length});
}

function switchSides(G,f,T){ f.ai=true;T.ai=false;G.player=T;G.rival=f; }
function forced(f,T,dt){
 const random=Math.random;
 try{Math.random=()=>0;return chooseSkill({f,skillT:0},T,f.pos.distanceTo(T.pos),dt,1)}
 finally{Math.random=random}
}
for(const hz of [30,60,120])for(const [key,n] of [['titan',1],['titan',3],['harbinger',1]]){
 for(const test of ['approach','warned','cross','recede','past','bomb','army','own','expired','offense']){
  const {G,f,rival,dt,tick}=fixture(key,n,true,hz);
  const T=rival(0,0,test==='offense'?42:490);
  switchSides(G,f,T);
  const s=round(test==='own'?f:T,f.center(V()),V(0,0,-270),test==='army');
  s.p.z=test==='past'?-17:test==='warned'?260:129;
  if(test==='recede')s.v.negate();
  if(test==='cross')s.v.set(270,0,0);
  if(test==='expired')s.life=.8;
  s.kind=test==='bomb'?'bomb':'bolt';s.col=T.col;
  if(test!=='offense')G.shots.push(s);
  const decision=forced(f,T,dt);
  const answers=test==='warned'||test==='offense'||test==='approach'&&key==='harbinger';
  let pass=answers?decision==='special':!decision;
  if(answers&&test!=='offense'){
    let A;
    for(let i=0;i<hz*1.05;i++){
      A=tick(T.center(V()));G.stepCombat(dt);
      if(A.caught)break;
    }
    pass&&=A.caught===1&&f.hp===550&&f.energy===68;
  }
  check('Guard '+key+' '+n+' '+test+' '+hz+' Hz',pass,{decision,hp:f.hp,energy:f.energy});
 }
}

for(const n of [2,3])for(const test of ['player vs army','rival vs player','rival vs army','own']){
 const {G,f,rival,unit,run,dt,tick}=fixture('nhalos',n,true);
 const T=rival(0,0,355),army=test.endsWith('army');
 if(test.startsWith('rival'))switchSides(G,f,T);
 const aim=V(0,40,150);
 const A=run(.85,aim);
 const owner=army?unit(175,43,320,150,'heli'):test==='own'?f:T;
 const s=round(owner,A.target.clone().add(V(0,0,40)),V(90,0,0),army);
 s.t=0;s.kind='missile';s.home=test==='rival vs player'?f:T;
 const home=s.home,hostile=test==='player vs army'||test==='rival vs player';
 G.shots.push(s);
 for(let i=0;i<10;i++){tick(aim);G.stepCombat(dt)}
 const bent=!s.home&&s.v.z<0&&s.p.z<190;
 const straight=s.home===home&&s.v.equals(V(90,0,0))&&s.p.z===190;
 check('Moving missile form '+n+' '+test,G.shots.includes(s)&&s.p.x>0&&near(s.v.length(),90)&&
  (hostile?bent:straight),{lock:!!s.home,velocity:s.v.toArray(),z:s.p.z});
}


for(const n of [0,1,2,3]){
 const {f,run}=fixture('hrimnar',n,true);
 run(.3);f.hurt(100,V(0,0,-1),false);
 check('Hrimnar guard keeps its own absorption '+n,
  f.hp===550&&f.tech.shield===[60,135,215,320][n]&&f.tech.retaliate);
}
for(const n of [0,3]){
 const {f,rival,run}=fixture('kest',n,true,120);
 const u=rival(0,0,-21),aim=u.center(V());
 const A=run(.2,aim);
 Brawl.strike.call(u,0,MOVES.rise);
 run(1.84,aim);
 check('Kest full sequence after dodge '+n,A.pulse===(n===3?6:2)&&u.hp<10000&&!f.fling&&f.hp===550);
}
{
 const {G,f,cues,tick,run,dt}=fixture('titan',3);
 tick();f.stag=1;tick();f.stag=0;
 run(5.3);
 const aim=V(0,3,220);
 for(let i=0;i<120;i++){
  G.time+=dt;
  stepTech(f,dt,{aim,mx:0,mz:0,signature:!i});
 }
 check('Release latch resets after cancelled cast and cooldown',
  cues.filter(e=>e.k==='boom').length===1&&f.energy===64&&!f.tech.active);
}
const quietCases=Number(execFileSync(process.execPath,[script,root,'--quiet'],{encoding:'utf8'}));
const failed=checks.filter(c=>!c.pass),total=checks.length+quietCases;
console.log(JSON.stringify({passed:total-failed.length,total,quietCases,meters,failed,checks},null,2));
assert.deepEqual(failed.map(c=>c.name),[]);
