// Usage in duels.md. The test uses a flat street and stubs for
// geometry construction, visual effect meshes and audio. Joint animation, transforms, controllers, combat, projectiles,
// guards, hit stops, movement and beam origins all execute production code.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {registerHooks} from 'node:module';
import {Group,Vector3,Color} from 'three';
import assert from 'node:assert/strict';
const [dir='.',mode='rival',seed0='0',end='1',pick='all',rate='30']=process.argv.slice(2);
assert.ok(['rival','pressure','normal'].includes(mode));
const root=resolve(dir,'js'),mod=k=>pathToFileURL(resolve(root,k+'.js')).href,three=import.meta.resolve('three');
const read=k=>fs.readFileSync(resolve(root,k+'.js'),'utf8').replaceAll('\r','');
const variation=process.argv[8]||'stock', sensitivity=variation==='trial';
assert.ok(['all','mixed','quick'].includes(pick));
assert.ok(Number.isInteger(+seed0)&&+seed0>=0&&Number.isInteger(+end)&&+end>0);
assert.ok(['stock','trial','chain'].includes(variation));
assert.ok(mode!=='normal'||variation==='stock');
const hz=+rate;assert.ok(hz>=20&&hz<=240);
const rig=`const plan=this.plan=PLANS[key];this.key=key;this.form=0;this.extras=[];
  this.u={uHit:{value:0},uAura:{value:0},uChg:{value:0},uCol:{value:new THREE.Color()}};
  this.b={};this.t={};this.c={};
  this.group=new THREE.Group();this.mesh=new THREE.Group();this.group.add(this.mesh);
  for(const n of BONES){const o=this.b[n]=new THREE.Bone();o.name=n;o.rotation.order="YXZ";this.t[n]=[0,0,0];this.c[n]=[0,0,0]}
  for(const n of BONES){const p=plan.j[n],q=PAR[n]?plan.j[PAR[n]]:[0,0,0];this.b[n].position.set(p[0]-q[0],p[1]-q[1],p[2]-q[2]);(PAR[n]?this.b[PAR[n]]:this.mesh).add(this.b[n])}
  this.hipY=plan.j.hips[1];this.foot0=plan.j.footL[1]-plan.k*.75;this.lift=0;this.phase=0;this.lean=V3();this.leanT=V3();
  this.glowUp=this.detail=this.dispose=()=>{};this.setForm=n=>{this.form=n};this.group.updateMatrixWorld(true);`;
registerHooks({
 resolve(s,c,next){return s==='three'?{url:three,shortCircuit:true}:next(s,c)},
 load(url,ctx,next){
  if(url===mod('creature')){
   const s=read('creature'),marker='constructor(key, tint) {',a=s.indexOf(marker),b=s.indexOf('\n  }',a);
   assert(a>0&&b>a);return {format:'module',shortCircuit:true,source:s.slice(0,a+marker.length)+rig+s.slice(b)};
  }
  if(url===mod('skill-fx'))return {format:'module',shortCircuit:true,source:'export function paintSkill(){} export function clearSkill(){}'};
  return next(url,ctx);
 }
});

globalThis.matchMedia=()=>({matches:true});
globalThis.location={search:''};
const {Fighter,Combat}=await import(mod('combat')),{RivalAI}=await import(mod('army'));
const {FORMS}=await import(mod('creature')),{rng}=await import(mod('util'));
const {duelPreset,prepareDuel,pilot,advanceDuel}=await import(mod('duel'));
const {separateFighters}=await import(mod('melee'));
const keys='titan astral harbinger hrimnar vespera nhalos orren kest lyra'.split(' ');
assert.deepEqual(keys.toSorted(),Object.keys(FORMS).toSorted());
const no=()=>{},v=()=>new Vector3(),r=x=>Math.round(x*1000)/1000;
const proxy=o=>new Proxy(o,{get:(o,k)=>o[k]??no});
const fx=proxy({scene:new Group(),
 orb(){const m=new Group();m.material={uniforms:{uCol:{value:new Color()},uPow:{value:0}},dispose:no};m.geometry={dispose:no};return m},
 beam(){return {o:v(),d:v(),grp:{},color:no,form:no,set:no,dispose:no}}
});
const world={height:()=>0,sea:()=>false,waterAt:()=>false,coast:false,damage:()=>0,chunk:no,crater:no,slab:no,scorch:no,hitProps:no,strike:no,
 trace(o,d,l,start=0,H){if(H){H.v=H.b=H.body=H.piece=null;H.id=-1;H.thin.length=0}
 this.rayKind=0;if(d.y<0){const t=Math.max(start,-o.y/d.y);if(t<l){this.rayKind=2;return t}}return l}};

function stage(){
  return {...Combat,world,scene:new Group(),fx,audio:proxy({}),onDown:no,shake:no,toast:no,call:no,
    shots:[],quakes:[],jobs:[],plumes:[],domes:[],camera:{position:v()},time:0,slowT:0,stopT:0,
    armor:1,mash:0,impC:new Color(),rushC:new Color(),state:'play',flash:0,white:0,
    impact(p,f,k){this.stopT=Math.max(this.stopT,.11*k)}};
}
function rules(){
  assert.equal(duelPreset('?duel=toString','kest'),null);
  assert.equal(duelPreset('?duel=kest','kest'),null);
  for(const control of ['neutral','strongA','strongB','off','normal']){
    const G=stage();G.duel=control==='normal'?null:duelPreset('?duel=lyra&xp=9000&form=2&clash='+control,'orren');
    const [a,b]=G.fighters=['orren','lyra'].map((key,i)=>{
      const f=new Fighter(G,key,{ai:true});
      if(G.duel){prepareDuel(f,G.duel);f.gain(4000);assert.equal(f.xp,9000);assert.equal(f.form,2)}
      f.spawn(new Vector3(0,0,i?90:-90),i?Math.PI:0);
      const origin=f.pos.clone().setY(16),to=new Vector3(0,16,i?-90:90);
      f.beam={origin,end:to,radius:6,pow:.8,t:.2,dur:3};
      return f;
    });
    if(control==='strongA')a.power=1.5;
    if(control==='strongB')b.power=1.5;
    G.clash(1/60);
    assert.equal(!!G.clashS,control!=='off');
    for(let n=0;G.clashS&&n<600;n++)G.clash(1/60);
    assert.ok(!G.clashS);
    if(control==='neutral')assert.ok(!a.beam&&!b.beam&&!G.jobs.length);
    if(control==='strongA')assert.ok(a.beam&&!b.beam);
    if(control==='normal'||control==='strongB')assert.ok(!a.beam&&b.beam);
  }
}
function bout(x,y,tier,seed){
  const [i,j]=[x,y].map(k=>keys.indexOf(k));
  const s=(seed*24767+Math.min(i,j)*3947+Math.max(i,j)*17257+311)>>>0;
  const field=rng(s), range=[42,155,310,85,215,360][seed%6], G=stage();
  const normal=mode==='normal';
  if(!normal)G.duel=duelPreset('?duel='+y+'&form='+tier+'&controller='+mode+'&seed='+s+'&range='+range,x);
  Math.random=field;
  let source='skill',actions=0,first=null;
  const slots=[x,y].map((key,idx)=>{
    // Original handoff sensitivity study. This optional variant affects only
    // the disposable test instance, never the playable roster.
    const [hp,power]=!normal&&sensitivity?({
      titan:[1.06,1],astral:[1.23,1.12],harbinger:[1.1,1],
      vespera:[1.19,1.08],nhalos:[1.07,1]
    }[key]||[1,1]):[1,1];
    const f=new Fighter(G,key,{ai:!normal||!!idx,hp:normal&&idx?2.1:hp,power:normal&&idx?.7:power});
    if(!normal)prepareDuel(f,G.duel);
    else f.duelRoll=rng(s+741217*(1+Object.keys(FORMS).indexOf(key)));
    if(variation==='chain'){
      // Limit repeated contacts after an opener. Every tier uses the same
      // numbers. This stress test never runs in a browser or a campaign.
      if(key==='orren'){
        const original=f.deal;
        f.deal=function(target,d,...args){
          const scale=this.hitsT>0 && this.hits>=1 ? .56 : 1;
          return original.call(this,target,d*scale,...args);
        };
      }
      if(key==='lyra')f.plan.melee*=.9;
    }
    f.spawn(new Vector3(0,0,idx?range/2:-range/2),idx?Math.PI:0);
    f.body.group.updateMatrixWorld(true);
    f.brain=new RivalAI(f);
    const act=rng(s+keys.indexOf(key)*25793+76801);
    const stats={key,hp0:r(f.hp),first:null,firstHit:null,received:{},casts:[0,0],shots:0,
      move:0,up:0,locked:0,links:0,tiers:[{tier:f.form,at:0,via:'spawn'}]};
    const hurt=f.hurt;
    f.hurt=function(...args){
      const before=this.hp;
      if(variation==='chain'&&source==='skill'){
        args[0]*=({orren:.8,kest:.6,lyra:.6}[idx?x:y]||1);
      }
      hurt.apply(this,args);
      if(this.hp<before){
        stats.firstHit??=r(G.time);
        stats.received[source]=(stats.received[source]||0)+before-this.hp;
      }
    };
    for(const [fn,kind] of [['deal','melee'],['fly','landing'],['land','landing'],['updateBeam','beam'],['nova','nova']]){
      const orig=f[fn];
      f[fn]=function(...args){
        const was=source;source=kind;
        try{return orig.apply(this,args)}finally{source=was}
      };
    }
    return {f,stats,act};
  });
  const [a,b]=G.fighters=slots.map(q=>q.f);G.player=a;G.rival=b;
  const limit=normal||G.duel.grow?120:60;
  let step=0,clashes=0,minGap=a.gap(b);
  while(!a.dead&&!b.dead&&G.time<limit){
    assert.ok(++step<hz*limit*4);
    let dt=1/hz;
    if(G.slowT>0){G.slowT-=dt;dt*=.35}
    if(G.stopT>0){G.stopT-=1/hz;dt*=.05}
    G.time+=dt;
    for(const {f,stats,act} of slots){
      const target=f===a?b:a;
      const old=f.form,active=f.tech?.active,wasBeam=f.beam,dash=f.dash,pos=f.pos.clone();
      source='skill';Math.random=act;
      let input;
      if(normal){
        Math.random=f.duelRoll;
        // Script the player with the same pilot. It lacks the AI's free
        // transformations and earns no destruction XP on this empty street.
        input=f.brain.think(dt,target,1);
      }else{
        advanceDuel(f);input=pilot(f,target,dt);
      }
      Math.random=act;
      if(!stats.first){
        const command=['signature','special','melee','nova','fire','bomb','deep','rage'].find(k=>input[k]);
        if(command){
          stats.first={command,at:r(G.time),step,order:++actions};
          first??=f.key;
        }
      }
      f.update(dt,input);
      stats.move+=Math.hypot(f.pos.x-pos.x,f.pos.z-pos.z);
      if(f.air)stats.up+=dt;
      if(f.fling||f.seized||f.stag>=.5)stats.locked+=dt;
      if(f.dash&&!dash&&!f.dash.van)stats.links++;
      if(f.tech?.active&&f.tech.active!==active)stats.casts[+(f.tech.active.kind==='special')]++;
      if(f.beam&&!wasBeam)stats.shots++;
      if(f.form!==old)stats.tiers.push({tier:f.form,at:r(G.time),via:old?'30% HP':'50% HP'});
    }
    source='projectileOrWave';Math.random=field;separateFighters(a,b);
    const prev=G.clashS;G.stepCombat(dt);
    if(G.clashS&&!prev)clashes++;
    minGap=Math.min(minGap,a.gap(b));
  }
  for(const {f,stats} of slots){
    assert.ok(Number.isFinite(f.pos.length()+f.vel.length()+f.hp+f.energy+f.yaw));
    if(!normal&&!G.duel.grow)assert.equal(f.form,tier);
    if(normal&&!f.ai)assert.equal(f.form,0);
    stats.hp=r(f.hp);
    for(const k of ['up','move','locked'])stats[k]=r(stats[k]);
    for(const k of Object.keys(stats.received))stats.received[k]=r(stats.received[k]);
    if(normal)assert.ok(f.form<=2);
  }
  const result=a.dead&&b.dead?'double':a.dead||b.dead?'ko':'timeout';
  return {mode,variation,seed,range,hz,tier,first,x,y,result,winner:result==='ko'?(a.dead?y:x):null,
    seconds:r(G.time),clashes,minGap:r(minGap),stats:slots.map(q=>q.stats)};
}
rules();
const tic=Date.now();let runs=0;
for(let seed=+seed0;seed<+seed0+(+end);seed++)for(const tier of mode==='normal'?['grow']:[0,1,2,3,'grow']){
  for(const x of keys)for(const y of keys){
    if(x===y||pick==='mixed'&&(keys.indexOf(x)<6)===(keys.indexOf(y)<6))continue;
    if(pick==='quick'&&!['titan','kest'].includes(x))continue;
    if(pick==='quick'&&!['titan','kest'].includes(y))continue;
    const row=bout(x,y,tier,seed);
    process.stdout.write(JSON.stringify(row)+'\n');runs++;
  }
}
console.error(JSON.stringify({mode,runs,elapsed:r((Date.now()-tic)/1000)}));
