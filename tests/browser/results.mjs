import {session} from './session.mjs';
import assert from 'node:assert/strict';
await session(async (page,ready)=>{
 const selection=async expected=>{
   const a=await page.evaluate(()=>{
     const card=document.querySelector('#scenes [aria-pressed=true]');
     return {card:card?.dataset.m,preview:__game.sc.id,saved:JSON.parse(localStorage.getItem('ruin.opt')).mission,
       brief:document.querySelector('#brief').textContent};
   });
   assert.deepEqual([a.card,a.preview,a.saved],Array(3).fill(expected));
   const text=await page.evaluate(async k=>(await import('./js/campaign.js')).mission(k).text,expected);
   assert(a.brief.includes(text));console.log('Selected',expected);
 };
 await selection('c1m1');
 await page.evaluate(async()=>{await __camp.award('c1m1',true,'B',0,200)});
 await page.reload();await ready();await selection('c1m2');
 await page.locator('[data-m="c1m1"]').click();await ready();await selection('c1m1');
 await page.reload();await ready();await selection('c1m1');
 await page.locator('#go').click();await page.waitForFunction(()=>__game.state==='play'&&!__game.loading);
 assert.equal(await page.evaluate(()=>__game.sc.id),'c1m1');
 await page.evaluate(async()=>{
   (await import('./js/devtools.js')).setup();
   for(const k of ['c1m2','c1m3','c1m4'])await __camp.award(k,true,'A',0,300);
   const opt=JSON.parse(localStorage.getItem('ruin.opt'));opt.mission='c1m4';opt.replay='';
   localStorage.setItem('ruin.opt',JSON.stringify(opt));
 });
 await page.reload();await ready();await selection('c2m1');
 await page.evaluate(async()=>{
   for(const m of (await import('./js/campaign.js')).MISSIONS.slice(4))await __camp.award(m.id,true,'B',0,500);
 });
 await page.reload();await ready();await selection('c4m4');
 console.log('PASS campaign selection, replay, chapter advance and completion');
 const outcomes=await page.evaluate(async()=>{
   const G=__game,C=__camp,rows=[];
   (await import('./js/devtools.js')).setup();
   const frame=G.pipe.render;G.pipe.render=()=>{};
   const award=C.award.bind(C);let awards=0;
   C.award=(...args)=>{awards++;return award(...args)};
   const step=(n,hz)=>{for(let i=0;i<n;i++)G.frame(1/hz)};
   const check=(v,msg)=>{if(!v)throw Error(msg)};
   for(const hz of [30,120]){
     await C.restart();
     await G.load('c1m4',false);G.state='play';G.pipe.render=()=>{};
     const P=G.player,W=G.world,R=G.rival;
     W.dead=0;G.score=1234;G.levelTime=179;P.hp=P.maxHp;
     const prev=awards;
     R.hp=0;R.dead=true;R.dt=0;G.onDown(R);
     const frozen=G.outcome;
     check(frozen.win&&frozen.rank==='S'&&frozen.time===179&&frozen.hp===1,'ship grading');
     P.hp=P.maxHp*.3;
     step(7*hz+2,hz);
     await G.payout.pay;await Promise.resolve();
     check(G.state==='end'&&C.s.earn===450&&C.s.done.c1m4.score===1234,'wrong payout '+JSON.stringify({state:G.state,earn:C.s.earn,done:C.s.done.c1m4}));
     const xp=P.xp;W.killedNow=250;G.addScore(1000);P.gain(80);G.onKillUnit({});step(3,hz);
     await G.finish(true);
     check(awards===prev+1&&G.outcome===frozen&&G.score===1234&&G.levelTime===179&&P.xp===xp&&document.getElementById('rank').textContent==='S','changed result');
     rows.push({hz,rank:frozen.rank,earned:C.s.earn,awards:awards-prev});
   }
   await G.load('c1m2',false);G.state='play';G.pipe.render=()=>{};
   G.levelTime=G.sc.time-.005;G.world.levelled=G.sc.goal.n;
   step(1,60);
   check(G.outcome.win,'deadline objective');
   window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyP'}));await G.payout.pay;
   check(G.state==='end','skip did not settle');
   await G.load('c1m2',false);G.state='play';G.pipe.render=()=>{};
   G.levelTime=G.sc.time-.005;step(1,60);await G.payout.pay;
   check(!G.outcome.win&&G.outcome.rank==='D','timeout');
   await G.load('c1m4',false);G.state='play';G.pipe.render=()=>{};
   G.onDown(G.rival);G.player.dead=true;G.onDown(G.player);
   check(!G.outcome.win,'tie must be a loss');
   await G.finish(true);check(!G.outcome.win,'skip overrode loss');
   G.pipe.render=frame;
   return rows;
 });
 console.log('PASS warship, deadline, timeout, skip, idle and simultaneous death',JSON.stringify(outcomes));
},{mode:'camp'});
