import {session} from './session.mjs';
import assert from 'node:assert/strict';
await session(async(page,ready)=>{
 const result=await page.evaluate(async()=>{
   const g=window.__game,p=__pad,el=id=>document.getElementById(id),view=el('view'),rows=[];
   const check=(name,val)=>{if(!val)throw Error(name);rows.push(name)};
   const loop=g.loop.bind(g);
   (await import('./js/devtools.js')).setup();
   const poll=()=>loop(performance.now()+1);
   const key=(code)=>{window.dispatchEvent(new KeyboardEvent('keydown',{code}));window.dispatchEvent(new KeyboardEvent('keyup',{code}))};
   el('helpb').click();
   check('saved ranges',+el('vol').value===.2&&+el('sens').value===1.9&&el('inv').checked);
   const device={buttons:Array.from({length:17},()=>({pressed:false})),mapping:'standard',axes:[0,0,0,0],connected:true,index:0,id:'Virtual pad'};
   let pads=[device];
   Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>pads});
   poll();
   const press=(i,v)=>{device.buttons[i].pressed=v;poll()};
   const arm=()=>el('padmap').querySelector('[data-a=fire]').click();
   for(const via of ['mouse','keyboard','pad','disconnect','blur']){
     p.active=via==='pad';arm();
     check('armed '+via,p.wait==='fire');
     if(via==='mouse')el('helpx').click();
     if(via==='keyboard')key('Escape');
     if(via==='pad'){press(1,true);press(1,false)}
     if(via==='blur')window.dispatchEvent(new Event('blur'));
     if(via==='disconnect'){pads=[];poll();pads=[device];poll()}
     check('canceled '+via,!p.wait);
     press(0,true);press(0,false);
     check('unchanged '+via,p.map.fire===7&&p.map.up===0);
     el('helpb').click();
   }
   arm();press(13,true);press(13,false);
   check('explicit remap',p.map.fire===13&&JSON.parse(localStorage.getItem('ruin.pad')).map.fire===13);
   el('helpx').click();
   await g.load('free',false);g.state='play';g.freeLook=true;
   const f=g.player;
   const mouse=down=>view.dispatchEvent(new MouseEvent(down?'mousedown':'mouseup',{button:0,bubbles:true}));
   const count={bolt:0,beam:0,bomb:0,deep:0};
   // Observe the real fighter decision while excluding projectiles from later trials.
   f.bolt=()=>count.bolt++;f.fire=()=>count.beam++;f.throwBomb=()=>count.bomb++;g.earthbreak=()=>count.deep++;
   mouse(true);mouse(false);run(.12);
   check('tap fires once',count.bolt===1&&!f.held);
   mouse(true);run(.8);mouse(false);run(.1);
   check('normal release fires once',count.beam===1);
   for (const via of ['pause','blur','disconnect']) {
     mouse(true);run(.65);
     check('charged '+via,f.charge>.06);
     f.bomb=f.wind=f.deep=.8;f.gripT=.26;f.wantHit=.21;
     if(via==='pause'){key('KeyT');key('KeyP')}
     else if(via==='blur')window.dispatchEvent(new Event('blur'));
     else {pads=[];poll()}
     mouse(false);
     check('clear '+via,g.state==='pause'&&!f.held&&!f.charge&&!f.bomb&&!f.wind&&!f.deep&&!f.gripT&&!f.wantHit&&!g.edge.KeyT);
     el('resume').click();g.freeLook=true;run(.15);
     check('silent resume '+via,count.beam===1&&count.bolt===1&&!count.bomb&&!count.deep&&!f.morph);
   }
   g.clashS={};g.mash=0;mouse(true);mouse(false);check('clash mash',!g.input(.01).fire&&g.mash===.55);g.clashS=null;
   return rows;
 });
 console.log('PASS',result.length,'input checks');
 await page.reload();await ready();
 assert.equal(await page.evaluate(()=>__pad.map.fire),13);
 console.log('PASS controller mapping after reload');
},{mode:'camp',options:{vol:.2,sens:1.9,inv:true}});
