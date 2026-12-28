// Real touch-capable disposable profile, then deterministic multi-pointer
// sequences on the same canvas. No input hooks are added to the shipped game.
import assert from 'node:assert/strict';
import {session} from './session.mjs';

await session(async page=>{
  await page.evaluate(async()=>{
    (await import('./js/devtools.js')).setup();
    document.getElementById('go').click();
  });
  await page.waitForFunction(()=>__game.state==='play' && !__game.loading);
  const [x,y]=await page.evaluate(()=>{
    const view=document.getElementById('view');
    if (!__game.phone || !__game.gestures || getComputedStyle(view).touchAction!=='none')
      throw Error('Phone controls inactive');
    const x=Math.round(innerWidth*.7), y=Math.round(innerHeight*.5);
    if (document.elementFromPoint(x,y)!==view) throw Error('Canvas aiming area obstructed');
    window.touchTrace=[];
    for (const type of ['pointerdown','pointerup','mousedown']) view.addEventListener(type,e=>{
      touchTrace.push([type,e.isTrusted,view.hasPointerCapture(e.pointerId)]);
    });
    return [x,y];
  });
  await page.touchscreen.tap(x,y);
  const first=await page.evaluate(()=>[touchTrace,__game.input(.02).fire,__game.input(.02).fire]);
  assert.deepEqual(first,[[['pointerdown',true,true],['pointerup',true,false]],true,false]);

  const checks=await page.evaluate(()=>{
    const g=__game, f=g.player, view=document.getElementById('view'), root=document.documentElement;
    let n=0;
    const check=(msg,ok)=>{if(!ok)throw Error(msg);n++};
    // Synthetic events have no browser-managed pointer capture. Age their
    // timestamps for the hold threshold instead of waiting on wall-clock timers.
    function send(type,id,x,y,age=0,pointerType='touch') {
      const event=new PointerEvent(type,{pointerId:id,clientX:x,clientY:y,pointerType,bubbles:true,cancelable:true});
      if (age) Object.defineProperty(event,'timeStamp',{value:performance.now()-age});
      return !view.dispatchEvent(event);
    }
    const down=(id,x,y,age)=>send('pointerdown',id,x,y,age);
    const move=(id,x,y)=>send('pointermove',id,x,y);
    const up=(id,x,y)=>send('pointerup',id,x,y);
    const tap=(id,x)=>{down(id,x,190);up(id,x,190)};
    const read=()=>g.input(1/30);
    function tick(count=1) { for(let i=0;i<count;i++) f.update(1/30,read()); }
    let bolts=0, beams=0;
    f.bolt=()=>bolts++; f.fire=()=>beams++;
    g.cancelInput();
    g.yaw=0;g.pitch=.1;g.lockOn=false;
    check('real mouse pointer ignored',!send('pointerdown',7,690,190,0,'mouse'));
    check('touch owns down during play',down(10,160,230));
    move(10,162,227);
    let i=read();
    check('resting thumb dead zone',!i.run&&!i.mx&&!i.mz&&!i.melee);
    move(10,179,211); i=read();
    check('analog diagonal walk',!i.run&&i.mx<0&&i.mz>0&&Math.hypot(i.mx,i.mz)<1);
    move(10,160,150); i=read();
    check('forward sprint',i.run&&i.mz===1&&!i.mx);
    down(11,700,170);move(11,735,200);
    i=read();
    check('drag aims with inverted pitch while moving',g.yaw<0&&g.pitch<.1&&i.run&&!i.fire);
    down(12,730,188);up(12,730,188);
    move(11,350,240); up(11,350,240); i=read();
    check('same-side extra pointer and crossing centre',i.run&&!i.fire&&!i.melee);
    move(10,160,230);up(10,160,230); i=read();
    check('recentering never taps',!i.mx&&!i.mz&&!i.run&&!i.melee);
    tap(13,160); i=read();
    check('melee edge only',i.melee&&!i.meleeHold&&!read().melee);
    tap(14,720); tap(15,720); tick(5);
    check('separate taps before one frame fire twice',bolts===2&&!f.held);
    down(16,700,170,200);tick(20);
    const yaw=g.yaw;
    move(16,750,170);tick(2);
    check('aiming keeps charge',g.yaw<yaw&&f.charge>.06);
    up(16,750,170);tick(3);
    check('clean beam release',beams===1&&!f.held&&bolts===2);
    for (const type of ['pointercancel','lostpointercapture']) {
      down(17,160,240);move(17,160,160);
      down(18,700,170,210);tick(20);
      check(type+' charged',f.charge>.06);
      send(type,18,700,170);up(18,700,170); i=read();
      check(type+' silences beam while keeping movement',!i.fire&&!f.charge&&!f.held&&i.run);
      up(17,160,160);tick(2);
      check(type+' no phantom shot',bolts===2&&beams===1);
    }
    down(19,170,190,210);i=read();
    check('grab initial press',i.melee&&i.meleeHold);
    f.update(1/30,i);tick(24);i=read();
    check('grab held without repeated hits',!i.melee&&i.meleeHold&&f.wind>.12);
    send('pointercancel',19,170,190);tick();
    check('no breaker on cancel',!f.wind&&!f.gripT&&!f.wantHit&&f.mv!=='breaker');
    g.clashS={};g.mash=0;
    tap(20,700);tap(21,700);i=read();
    check('clash tap reaches mash only',!i.fire&&g.mash===.55);
    read();read();check('two quick clash taps',g.mash===1.1);
    down(22,700,160,230);read();read();read();up(22,700,160);read();
    check('held finger does not auto-mash',Math.abs(g.mash-1.65)<1e-6);
    g.clashS=null;
    down(23,150,240);move(23,150,150);down(24,710,205,220);tick(20);
    check('active before reset',f.charge>.06);
    g.cancelInput();up(23,150,150);up(24,710,205);tick(2);i=read();
    check('all touches cleared on input reset',!i.run&&!i.fire&&!i.melee&&!f.held&&beams===1&&bolts===2);
    tap(25,700);g.cancelInput();check('queued presses cleared',!read().fire);
    root.classList.remove('phone');
    check('touch ignored outside phone mode',!down(26,700,170,220)&&!read().fire);
    root.classList.add('phone');
    down(27,210,237);move(27,210,165);down(28,710,180,200);tick(20);
    check('charging and running before rotation',f.charge>.06&&read().run);
    return n;
  });
  await page.setViewportSize({width:412,height:915});
  await page.waitForFunction(()=>innerWidth<innerHeight&&!__game.player.held);
  const upright=await page.evaluate(()=>{
    const g=__game, i=g.input(.02);
    if (!g.phone || g.player.charge || i.fire || i.run || i.mx || i.mz)
      throw Error('Rotation left input active');
    const x=Math.round(innerWidth*.3), y=Math.round(innerHeight*.5);
    if (document.elementFromPoint(x,y)!==document.getElementById('view'))
      throw Error('Portrait melee area obstructed');
    return [x,y];
  });
  await page.touchscreen.tap(...upright);
  await page.evaluate(()=>{
    const g=__game;
    if (!g.input(.02).melee || g.input(.02).melee) throw Error('Portrait tap lost or duplicated');
    window.dispatchEvent(new Event('blur'));
    const event=new PointerEvent('pointerdown',{pointerId:30,pointerType:'touch',cancelable:true});
    if (g.state!=='pause'||!document.getElementById('view').dispatchEvent(event))
      throw Error('Paused canvas accepted a touch');
  });
  console.log('PASS native touch capture and suppression,',checks,'gesture checks, rotation and portrait tap, pause');
},{mobile:true,options:{inv:true},setup:page=>page.setViewportSize({width:915,height:412})});
