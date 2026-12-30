// Tickets 39–44. Run node tests/combat/melee-gate.mjs . with Node 26 and three@0.186.1.
// Real Fighter, Body, RivalAI, skills and structural sweeps, without a renderer.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {registerHooks} from 'node:module';
import * as T from 'three';
import {method} from '../lib/extract.mjs';
const root=process.argv[2] || '.', game=k=>import(pathToFileURL(resolve(root,'js',k+'.js')).href);
const three=import.meta.resolve('three');
registerHooks({resolve(s,c,next){return s==='three'?{url:three,shortCircuit:true}:next(s,c)}});
globalThis.matchMedia=()=>({matches:true});
globalThis.location={search:''};
const {Fighter,Combat}=await game('combat'),{RivalAI}=await game('army');
const {MOVES,STRINGS}=await game('moves'),{FORMS}=await game('creature'),{rng}=await game('util');
const {separateFighters,canTransform,lowAim}=await game('melee');
const keys=Object.keys(STRINGS);
const noop=()=>{}, p=(...v)=>new T.Vector3(...v), proxy=obj=>new Proxy(obj,{get:(o,k)=>o[k]??noop});
const {loadCast,castBase}=await game('cast'), fetch0=globalThis.fetch;
try{
  for(const key of keys){
    const source=pathToFileURL(resolve(root,'cast',key+'.json'));
    globalThis.fetch=async url=>{
      assert.equal(url.href,source.href);
      return new Response(await readFile(source));
    };
    await loadCast(key,'high');
    assert.equal(castBase(key).name,key+' Body');
  }
}finally{globalThis.fetch=fetch0}
const fx=proxy({scene:new T.Group(),orb:()=>new T.Group(),beam:()=>proxy({})});
function pair(x='harbinger',y='kest',t=0,reverse=false,gap=5) {
  Math.random=rng(103);
  const world={height:()=>0,sea:()=>false,waterAt:()=>false,damage:()=>0,chunk:noop,crater:noop,slab:noop,scorch:noop,hitProps:noop};
  const G={...Combat,world,scene:new T.Group(),fx,audio:proxy({}),onDown:noop,shake:noop,toast:noop,
    calls:[],call(name){this.calls.push(name)},shots:[],quakes:[],jobs:[],plumes:[],domes:[],camera:{position:p()},
    time:0,slowT:0,stopT:0,armor:1,mash:0,impC:new T.Color(),rushC:new T.Color(),state:'play',flash:0,white:0,
    impacts:[],impact(hit){this.impacts.push(hit.clone())}};
  const [a,b]=[x,y].map((key,i)=>{
    const f=new Fighter(G,key,{ai:reverse?!i:!!i}), F=FORMS[key][t];
    f.form=t;f.size(F.sc);f.body.setForm(t);f.hp0=f.maxHp;f.maxHp=f.hp=f.hp0*(F.hp||1);
    f.spawn(p(),i?Math.PI:0);
    return f;
  });
  b.pos.z=a.plan.rad+b.plan.rad+gap;
  G.player=reverse?b:a;G.rival=reverse?a:b;G.fighters=[G.player,G.rival];
  return {a,b,G};
}
function step(f,g,dt=1/60,I={}) {
  f.G.time+=dt;
  f.update(dt,{mx:0,mz:0,aim:g.center(p()),lock:true,...I});
}

let rushes=0, openers=0, grabs=0, touches=0, strings=0, changes=0;
const short=k=>['orren','kest','lyra'].includes(k);
const dt=1/60, ordered=[];
for(const x of keys)for(const y of keys)if(x!==y)for(let t=0;t<4;t++)ordered.push([x,y,t]);

// 120 m, still and crossing, including like-size controls. Advance the real
// fighter on each tick, with a controlled moving target on an open street.
for(const [x,y,t] of ordered)for(const crossing of [false,true]){
  const {a,b}=pair(x,y,t); b.pos.z=120;
  const hp=b.hp;
  for(let i=0;i<92;i++){
    if(crossing)b.pos.x+=32*dt;
    step(a,b,dt,{melee:i===0,run:true});
    if(!a.rush)break;
  }
  assert.ok(b.hp<hp && a.hits===1,[x,y,t,crossing,'rush',a.gap(b)].join(' '));
  rushes++;
}

// Inputs arrive as a shared strike edge plus hold from mouse or gamepad.
// Verify the baked hand positions in addition to HP and the grab decision.
for(const [x,y,t] of ordered){
  const {a,b}=pair(x,y,t), mixed=short(x)!==short(y);
  const hp=b.hp, reach=!short(x)&&short(y);
  let tap=false, closest=Infinity;
  for(let i=0;i<32;i++){
    step(a,b,dt,{melee:i===0,meleeHold:mixed});
    if(i===0)assert.equal(a.mv,STRINGS[x][0]);
    if(a.meleeHit && a.meleeT>0 && !a.grab){
      tap ||= b.hp<hp;
      if(reach){
        const hand=a.body.point(a.side>0?'handL':'handR',0,0,0,p());
        closest=Math.min(closest,b.near(hand)-b.plan.rad);
      }
    }
    step(b,a);
    separateFighters(a,b);
    if(a.grab || (!mixed&&tap))break;
  }
  assert.ok(tap,[x,y,t,'opener'].join(' ')); openers++;
  if(reach){
    assert.ok(closest<.25,[x,y,t,'wrist distance outside target capsule',closest].join(' '));
    touches++;
  }
  if(mixed){
    assert.ok(a.grab?.f===b&&b.seized===a&&!b.fling,[x,y,t,'grab',a.gap(b)].join(' '));
    grabs++;
  }
}

// Keep targets in place to isolate launch credit across both assignments,
// including the two early smashes. Count launch calls as well as outcomes.
function blow(a,id) {
  a.begin(id);
  if(MOVES[id].big)a.smash(0);else a.strike(0,MOVES[id]);
}
for(const x of keys)for(let t=0;t<4;t++)for(const reverse of [false,true]){
  const {a,b}=pair(x,'titan',t,reverse), chain=STRINGS[x];
  b.hp=10000;
  let calls=0;const launch=b.launch;
  b.launch=function(...args){calls++;return launch.apply(this,args)};
  for(const [i,id] of chain.entries()){
    const hp=b.hp;
    a.combo=i+1;blow(a,id);
    assert.ok(b.hp<hp,[x,t,id,'damage'].join(' '));
    assert.equal(calls,+(i===chain.length-1),[x,t,id,'launch count'].join(' '));
  }
  assert.ok(b.fling?.by===a);
  b.fling.t=.14;a.chase(b);assert.ok(!a.dash);assert.equal(a.energy,100);
  b.fling.t=.15;a.brawl(dt,{melee:true},0,0);
  assert.ok(a.dash?.foe===b); assert.equal(a.energy,92);
  const hp=b.hp;b.fling=null;a.dashing(.6);
  assert.ok(!a.dash && !b.fling && b.hp===hp);
  strings++;
}
// Slope, overhead pass, sidestep, beyond the arc and rear, including aim
// changes while the body is facing the other way.
for(const [how,hit] of [['slope',true],['jump',false],['side',false],['far',false],['rear',false],['turn',false],['roof',false]]){
  const {a,b,G}=pair();
  if(how==='slope')b.pos.y+=6;
  if(how==='jump')b.pos.y+=180;
  if(how==='side')b.pos.set(13,0,1);
  if(how==='far')b.pos.z=a.plan.rad+13+MOVES.cross.r+b.plan.rad+.25;
  if(how==='rear'||how==='turn')b.pos.z*=-1;
  if(how==='roof'){
    const v={alive:true,x:0,y:30,z:10,W:40,D:40,nx:8,ny:1,nz:8,idx:()=>0,hp:[1]};
    const block={left:1,top:34,y0:30,x0:-20,x1:20,z0:-10,z1:30,vols:[v]};
    Object.assign(G.world,{key:()=>0,grid:new Map([[0,[block]]]),damage:()=>{v.alive=false;return 1}});
  }
  a.begin('cross');a.strike(how==='turn'?Math.PI:0,MOVES.cross);
  assert.equal(!!a.hits,hit,how);
  if(how==='roof'){blow(a,'cross');assert.equal(a.hits,1,'second hit through breach')}
}
for(const [x,y,z,dy,push] of [
  ['kest','astral',1,40,false],['hrimnar','astral',1,55,true],['nhalos','harbinger',1,3,true],
  ['kest','orren',0,0,true],['titan','astral',1,180,false],['kest','lyra',1,16,true],
]){
  const {a,b}=pair(x,y);b.pos.set(0,a.pos.y+dy,z);separateFighters(a,b);
  const d=Math.abs(a.pos.z-b.pos.z);
  assert.equal(d>z,push,[x,y,dy].join(' '));
  const p0=a.pos.clone();for(let i=0;i<120;i++)separateFighters(a,b);
  assert.ok(p0.distanceTo(a.pos)<1e-6,'resting jitter');
}
{
  const {a,b}=pair('kest','astral');a.seize(b);b.pos.copy(a.pos);
  separateFighters(a,b);assert.ok(a.pos.equals(b.pos));
  a.grabbing(1,0,{});separateFighters(a,b);
  assert.ok(!a.grab && b.fling?.by===a && !a.pos.equals(b.pos));
}

// A fast sidestep can outrun the turn, while a true evasion, Burst and
// vanish must all survive overlapping body volumes.
for(const how of ['sidestep','evade','burst','vanish','high']){
  const {a,b,G}=pair('titan','kest');
  if(how==='vanish'){
    a.brawl(dt,{melee:true,power:true},0,0);assert.ok(a.dash?.van);
    a.dashing(.18);assert.ok(b.fling?.by===a);assert.equal(a.energy,80);
    continue;
  }
  if(how==='high'){
    b.pos.y+=180;assert.ok(a.gap(b)>90);assert.equal(a.gap(b),b.gap(a));
    a.dashIn(b,{aim:b.center(p())});a.rushing(dt,{});assert.ok(!a.hits);continue;
  }
  if(how==='evade'){
    b.tech={active:{kind:'special',form:0,t:.3,wind:.1}};
    const hp=b.hp;
    b.hurt(340,p(0,0,1),true);b.launch(p(0,0,1),45,18,a);
    a.seize(b);blow(a,'cross');blow(a,'rise');blow(a,'smash');
    a.dashIn(b,{aim:b.center(p())});a.rushing(dt,{});
    assert.ok(!a.hits && !b.stag && !b.fling && !a.grab && hp===b.hp && !G.impacts.length);
    continue;
  }
  b.pos.z=120;
  a.dashIn(b,{aim:b.center(p())});
  for(let i=0;i<96 && a.rush;i++){
    if(how==='sidestep')b.pos.x+=dt*235;
    if(how==='burst' && i===21)b.burst();
    a.rushing(dt,{});a.pos.addScaledVector(a.vel,dt);
  }
  assert.ok(!a.hits,how);
}
// Execute the checkout's input method with pointer and controller state,
// without starting the WebGL menu or relying on a physical controller.
//
// The method used to be sliced out by searching for '  input(dt) {' and then for
// the next '\n  }'. Reindenting input from two spaces to six did not break that
// search -- '      input(dt) {' still contains '  input(dt) {' -- so the slice
// moved to a different region, the assertion still held, and this gate passed
// while running something that was not the input method. The definition is now
// located by name and its closing brace found by counting braces, so reindenting
// cannot change what is extracted and renaming input fails here instead.
const main=await readFile(resolve(root,'js/main.js'),'utf8');
const input=method(main,'input','js/main.js');
assert.equal(input.header,'input(dt) {','input was not extracted from its own definition: '+input.header);
assert.ok(input.body.includes('dt'),'the extracted input body does not use dt, so it is not the input method');
const pad={lx:0,ly:0,rx:0,ry:0};
const read=new Function('pad','V3','opt','clamp','practice',
  'return ({'+input.source+'\n}).input')(pad,p,{sens:1},T.MathUtils.clamp,noop);
for(const input of ['mouse','pad'])for(const how of ['tap','breaker','up','interrupt','burst']){
  const {a,b,G}=pair('lyra','orren',2,true,how==='breaker'?90:5);
  const controls={player:a,yaw:0,pitch:0,keys:{},aim:b.center(p())};
  pad.pad=input==='pad';
  for(let i=0;i<60;i++){
    if(i===13&&how==='interrupt')a.hurt(50,null,true);
    const held=how!=='tap'&&!(how==='breaker'&&i>=49), up=how==='up';
    pad.hit={melee:pad.pad&&!i};pad.held={melee:pad.pad&&held,up:pad.pad&&up};
    controls.keys.Space=!pad.pad&&up;controls.mouse={2:!pad.pad&&held};controls.edge={m2:!pad.pad&&!i};
    b.center(controls.aim);step(a,b,dt,read.call(controls,dt));
    if(a.grab)break;
  }
  if(how==='burst'){
    assert.ok(b.seized===a);
    const old=b.energy;step(b,a,dt,{nova:true});step(b,a,dt,{nova:true});
    assert.ok(!a.grab && !b.seized && b.burstCd>8.9 && Math.abs(old-b.energy-25)<.5,[!!a.grab,!!b.seized,b.burstCd,old,b.energy,b.novaCd].join(' '));
    assert.equal(G.calls.filter(name=>name==='Burst').length,1);continue;
  }
  assert.ok(!a.grab,how);
  if(how==='tap')assert.ok(a.hits===1&&!b.fling);
  if(how==='breaker')assert.equal(a.mv,'breaker');
  if(how==='up')assert.equal(b.fling?.by===a,true);
  if(how==='interrupt')assert.ok(!a.gripT&&!a.wind&&!a.wantHit);
}
for(const how of ['guard','rush','death','machine','morph','god','payout']){
  const {a,b,G}=pair('orren','titan',0,true);
  if(how==='guard')b.tech={guard:1,shield:1000,counterCd:0};
  if(how==='death')b.hp=1;
  if(how==='rush')b.rush={t:.1};
  if(how==='machine'){
    b.machine=true;let sampled;
    b.near=q=>{sampled=q.clone();return b.plan.rad+10};
    a.gap(b);assert.ok(sampled.equals(a.center(p())));
  }
  if(how==='morph')b.morph={};
  if(how==='god')G.god=true;
  if(how==='payout')G.payout={};
  a.combo=4;blow(a,'smash');
  assert.ok(!b.fling,how);
  assert.equal(a.hits,+['death','rush','machine'].includes(how),how);
  if(how==='death')assert.ok(b.dead);
}
for(const rate of [30,60,120])for(const mode of ['boss','ordinary','player']){
  for(const t of mode==='boss'?[0,1,2]:[0,1])for(const state of ['grip','throw','pursuit']){
    const {a,b}=pair('hrimnar','kest',t,mode==='player');
    const ai=new RivalAI(b); b.boss=mode==='boss';
    const threshold=b.maxHp*(t?.3:.5);b.hp=threshold+10;b.xp=1e10;
    const tick=()=>mode==='player'?step(b,a,1/rate,{change:true}):ai.think(1/rate,a,1);
    if(state==='grip'){a.seize(b);for(let i=0;i<rate*.32;i++)a.grabbing(1/rate,0,{})}
    else {
      b.launch(p(0,0,1),110,34,a);b.fling.t=.2;
      if(state==='pursuit')a.chase(b);
      a.deal(b,30,null,false);
    }
    assert.ok(b.hp<threshold);
    tick();
    assert.ok(!b.morph && !canTransform(b) && b.energy===100 && !b.burstCd,mode+' '+state);
    if(mode!=='player')assert.equal(ai.pendingForm,t+1);
    b.fling=null;a.dash=null;a.grab=null;b.seized=null;
    b.hp=b.maxHp;b.stag=.7;tick();assert.ok(!b.morph);
    b.stag=0;tick();assert.equal(b.morph?.n,t+1);
    changes++;
  }
}
console.log(JSON.stringify({rushes,openers,touches,grabs,strings,changes}));
