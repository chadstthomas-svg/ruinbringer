// Exercise both level-three and level-four wells in a real loaded city.
// Keep the flight lane above the rooftops so wall contacts cannot mask a bend.
import {session} from '../browser/session.mjs';
import assert from 'node:assert/strict';
await session(async page=>{
 const cases=await page.evaluate(async()=>{
   (await import('./js/devtools.js')).setup();
   const {Fighter}=await import('./js/combat.js'),{FORMS}=await import('./js/creature.js');
   const {loadCast}=await import('./js/cast.js');
   const {stepTech}=await import('./js/techniques.js');
   const {Vector3}=await import('three');
   await loadCast('nhalos','low');
   const G=__game,F=new Fighter(G,'nhalos'),T=G.player;
   G.state='play';G.menu=false;G.fighters=[F,T];
   const out=[];
   const aim=new Vector3(0,210,0);
   for(const form of [2,3])for(const mode of ['enemy missile','allied missile','player bolt','own bolt']){
     const ai=mode==='allied missile'||mode==='player bolt';
     G.player=ai?T:F;G.rival=ai?F:T;F.ai=ai;T.ai=!ai;
     F.form=form;F.size(FORMS[F.key][form].sc);F.body.setForm(form);
     F.pos.set(0,180,-155);F.sync(0);T.pos.set(0,180,225);T.sync(0);
     F.tech=null;F.energy=100;G.shots.length=0;
     const dt=1/60;
     const tick=first=>stepTech(F,dt,{aim,special:first,mx:0,mz:0});
     for(let k=0;k<52;k++)tick(k===0);
     const pos=aim.clone().add(new Vector3(0,0,40));
     if(mode.endsWith('missile')){
       G.army.missile({kind:'heli',hp:90,yaw:Math.PI/2,p:pos.clone().add(new Vector3(-9,-.36,0))},13);
     }else{
       const caster=mode==='player bolt'?T:F;
       caster.aim=aim;caster.bolt();
       const b=G.shots.at(-1);b.p.copy(pos);b.v.set(270,0,0);
     }
     const s=G.shots.at(-1),home=s.home,before=s.v.clone();
     for(let k=0;k<10;k++){tick(false);G.stepCombat(dt)}
     out.push({form,mode,active:G.shots.includes(s),locked:!!s.home,kept:s.home===home,
       speed:s.v.length(),delta:s.v.distanceTo(before),x:s.p.x,z:s.p.z});
   }
   return out;
 });
 for (const c of cases){
   const bend=['enemy missile','player bolt'].includes(c.mode);
   assert(c.active&&c.x>0&&Number.isFinite(c.speed));
   if(bend)assert(!c.locked&&c.z<39&&c.delta>5);
   else assert(c.kept&&Math.abs(c.z-40)<1e-6&&c.delta===0);
 }

// Render the actual custom toll graph silently. The lower reply should retain
// a distinct fundamental, leave headroom and fall away by the end of a second.
 const tones=await page.evaluate(async()=>{
   const {Audio}=await import('./js/audio.js');
   const render=async second=>{
     const a=new Audio(),c=new OfflineAudioContext(1,48000,48000);
     a.on=true;a.c=c;a.out=c.createGain();a.out.connect(c.destination);
     a.rev=c.createGain();a.bb=c.createBuffer(1,48000,48000);
     const data=a.bb.getChannelData(0);
     for(let i=0;i<data.length;i++)data[i]=.08*Math.sin(i*i*.0005);
     a.toll(second);
     const samples=(await c.startRendering()).getChannelData(0);
     let peak=0,tail=0;
     for (let i=0;i<samples.length;i++){
       peak=Math.max(peak,Math.abs(samples[i]));
       if (i>44500)tail=Math.max(tail,Math.abs(samples[i]));
     }
     const magnitude=f=>{
       let x=0,y=0;
       for(let i=2400;i<11000;i++){
         const theta=2*Math.PI*f*i/48000;
         x+=samples[i]*Math.cos(theta);
         y+=samples[i]*Math.sin(theta);
       }
       return Math.hypot(x,y);
     };
     return {second,peak,tail,low:magnitude(121),high:magnitude(174)};
   };
   return [await render(false),await render(true)];
 });
 for(const t of tones)assert(t.peak>.05&&t.peak<1&&t.tail<.001);
 assert(tones[0].high>tones[0].low*3&&tones[1].low>tones[1].high*3);
 console.log(JSON.stringify({cases,tones}));
});
