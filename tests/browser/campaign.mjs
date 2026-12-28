// Full progression smoke test. Use the same launch setup as results.mjs.
// The browser profile is disposable. No campaign records are injected.
// Shortcuts: drive the real frame loop manually at 30 Hz, skip intermediate
// draws, preload the two destruction counters to one short of their goals,
// place high-damage strikes, spawn army targets, hit boss parts directly,
// advance the survival clock, and use Pause to skip the victory animation.
import {session} from './session.mjs';
import assert from 'node:assert/strict';

await session(async(page,ready)=>{
 const click=async id=>page.evaluate(id=>{
   const b=document.getElementById(id);
   if (!b||b.hidden||b.disabled)throw Error('Unavailable button '+id);
   b.click();
 },id);
 const waitPlay=async id=>page.waitForFunction(id=>
   __game.sc.id===id&&__game.state==='play'&&!__game.loading,id);
 const install=()=>page.evaluate(async()=>{
   (await import('./js/devtools.js')).setup();
   const {joltReady,joltInfo}=await import('./js/physics.js');
   const {MISSIONS}=await import('./js/campaign.js');
   const {Vector3}=await import('three');
   const G=__game,C=__camp;
   const expect=(v,why)=>{if(!v)throw Error(G.sc.id+' '+why)};
   const key=(code,down=true)=>dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}));
   const step=(n=1,draw=false)=>{
     const render=G.pipe.render;
     try {
       G.pipe.render=()=>{};
       for (let i=0;i<n;i++){
         if (draw&&i===n-1)G.pipe.render=render;
         G.frame(1/30);
       }
     } finally { G.pipe.render=render; }
     expect(!window.errs.length,window.errs.join(', '));
     expect(G.player.pos.toArray().every(Number.isFinite)&&Number.isFinite(G.score),'invalid player');
   };
   window.runAttempt=async replay=>{
     const W=G.world,P=G.player,R=G.rival,A=G.army,goal=G.sc.goal;
     const id=G.sc.id, type=goal.type, was=C.s.earn;
     const info=joltInfo();
     expect(W.phys&&joltReady()&&info.bodies>0&&info.bodies<=info.max,'Jolt not active');
     expect(G.state==='play'&&!G.outcome&&!G.payout&&!G.over,'old result leaked');
     if (G.sc.camp)expect(C.open(id)&&!!C.s.done[id]===replay,'invalid mission availability');
     const start=P.pos.clone();
     key('KeyW');step(7);key('KeyW',false);
     const moved=P.pos.distanceTo(start);
     key('KeyZ');step();key('KeyZ',false);
     expect(P.tech?.active?.kind==='attack','signature did not start');
     const cast=P.tech.active;
     step(28,true);
     expect(cast.fired&&cast.pulse>0&&G.levelTime>0,'signature did not land');
     const report={id,type,bodies:info.bodies,heap:info.heapMB,free:info.freeMB,moved,pulses:cast.pulse};
     if(type==='free'){
       expect(!G.sc.time&&!G.outcome,'free mode should stay open');
       key('KeyP');key('KeyP',false);
       expect(G.state==='pause','pause failed');
       return report;
     }
     const damage=b=>{
       const [x0,y0,z0,x1,y1,z1]=b.q;
       const p=new Vector3((x0+x1)/2,(y0+y1)/2,(z0+z1)/2);
       W.damage(p,Math.hypot(x1-x0,y1-y0,z1-z0)*.67+5,2000);
     };
     if(type==='level'||type==='towers'){
       expect(type==='level'?W.total>0:W.buildings.length>=goal.n,'insufficient buildings');
       if(type==='level')W.dead=Math.ceil(W.total*goal.pct/100)-1;
       else W.levelled=goal.n-1;
       expect(G.progress()[0]<1,'threshold already exceeded');
       const candidates=W.buildings.filter(b=>!b.down&&b.left>10).sort((a,b)=>a.total-b.total);
       damage(candidates[0]);
     }else if(type==='targets'){
       expect(W.targets.length>=goal.n,'too few targets');
       for(const b of W.targets)if(!b.done)damage(b);
       report.targets=W.targets.length;
     }else if(type==='army'){
       for(let i=0;i<goal.n*4&&A.kills<goal.n;i++){
         A.spawn(A.alien?'drone':'heli');
         const u=A.units.find(x=>x.hp>0);
         if (u)A.area(u.p,5,5000,P);
         A.sweep();
       }
       report.kills=A.kills;
       expect(A.kills>=goal.n,'army kills');
     }else if(type==='survive'){
       G.levelTime=goal.sec-.005;
     }else if(R.machine){
       const initial=R.left;
       for(let i=0;i<initial&&!R.dead;i++){
         const part=R.parts.find(p=>p.alive);
         if(!part)break;
         R.near(R.world(part.at,new Vector3()));
         R.hurt(part.hp+1);
         step(2);
       }
       report.boss=G.sc.boss;report.parts=initial-R.left;
       expect(report.parts>0,'weak points did not break');
       for(let i=0;i<10&&!R.dead;i++){
         R.near(R.center(new Vector3()));
         R.hurt(.36*R.maxHp/R.armour);
         step(3);
       }
       expect(R.dead,'machine boss survived');
     }else{
       report.boss=G.sc.boss||R.key;report.forms=[];
       const tiers=R.boss?3:1;
       for(let n=1;n<=tiers;n++){
         R.hurt(Math.max(0,R.hp-R.maxHp*.21),null,false);
         for(let i=0;i<230&&(R.form<n||R.morph);i++)step();
         expect(R.form===n&&!R.morph,'rival transformation '+n);
         report.forms.push(n);
       }
       R.hurt(R.hp*3,null,false);
       expect(R.dead,'rival survived');
     }
     for(let i=0;i<120&&!G.outcome;i++)step();
     expect(G.outcome?.win,'unfinished '+JSON.stringify(G.progress()));
     step(4,true);
     expect(G.payout.first===!replay,'first clear flag');
     key('KeyP');key('KeyP',false);
     const earned=await G.payout.pay;
     await Promise.resolve();
     expect(G.state==='end'&&earned>0&&C.s.earn===was+earned,'award');
     expect(C.s.done[id]&&C.s.done[id].score>=G.outcome.score,'progress missing');
     const idx=MISSIONS.findIndex(m=>m.id===id),next=MISSIONS[idx+1]?.id;
     if(next)expect(C.open(next),'next mission locked');
     const label=k=>document.getElementById(k).textContent;
     expect(!document.getElementById('end').hidden&&label('rank')===G.outcome.rank,'results UI');
     expect(document.getElementById('next').hidden===!next,'next button');
     if(!next)expect(/campaign is complete/i.test(label('endp')),'victory text');
     return {...report,earned,total:C.s.earn,rank:G.outcome.rank,next,replay,
       note:label('endp'),cleared:Object.keys(C.s.done).length};
   };
   return MISSIONS.map(m=>m.id);
 });
 const list=await install();
 assert.equal(list.length,16);
 let action='go',total=0;
 for(const [i,id] of list.entries()){
   for(const replay of i===0?[false,true]:[false]){
     await click(replay?'retry':action);
     await waitPlay(id);
     const row=await page.evaluate(r=>window.runAttempt(r),replay);
     console.log(JSON.stringify(row));
     assert.equal(row.id,id);
     assert.equal(row.cleared,i+1);
     assert.equal(row.next,list[i+1]);
     total+=row.earned;
     assert.equal(total,row.total);
     action='next';
   }
 }
 await page.reload();
 await ready();
 await install();
 const progress=await page.evaluate(()=>({earned:__camp.s.earn,done:Object.keys(__camp.s.done).sort(),selected:__game.sc.id}));
 assert.deepEqual(progress,{earned:total,done:list,selected:list.at(-1)});
 await click('mfree');await ready();
 await click('go');await waitPlay('free');
 const free=await page.evaluate(()=>window.runAttempt(false));
 await click('quit');await ready();
 assert.equal(await page.evaluate(()=>__game.state),'menu');
 assert.equal(await page.evaluate(()=>__camp.s.earn),total);
 console.log(JSON.stringify({progress,free,passed:true}));
},{mode:'camp'});
