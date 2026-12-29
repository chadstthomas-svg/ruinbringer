// Native touch events, with fighter movement advanced independently of GPU speed.
import {session} from './session.mjs';
import assert from 'node:assert/strict';

const wide={width:915,height:375}, tall={width:412,height:846};
await session(async(page,ready)=>{
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  const tap=selector=>page.locator(selector).tap({timeout:8000});
  const target=selector=>page.locator(selector).evaluate(el=>{
    const button=el.closest('button')||el;
    const r=button.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    if(r.width<44||r.height<44||!button.contains(document.elementFromPoint(x,y)))
      throw Error('Unreachable control '+el.id+' '+JSON.stringify(r));
    return {id:1,x,y};
  });
  const tick=(frames=1)=>page.evaluate(frames=>{
    const g=__game,p=g.player,dt=1/30;
    let input;
    for(let n=0;n<frames;n++){
      input=g.input(dt);
      if(input.fire||input.melee||input.meleeHold||input.signature||input.special||input.nova)
        throw Error('Vertical control triggered an attack');
      p.update(dt,input);
    }
    const base=g.world.height(p.pos.x,p.pos.z)+(p.plan.hover||0);
    return {height:p.pos.y-base,vy:p.vel.y,air:p.air,yaw:g.yaw,up:input.up,down:input.down,
      moving:Math.hypot(input.mx,input.mz)>.2,speed:Math.hypot(p.vel.x,p.vel.z)};
  },frames);
  const released=async()=>{
    const i=await tick();
    assert.ok(!i.up&&!i.down&&!i.moving,'Stuck vertical or movement input');
  };
  const frame=()=>page.evaluate(()=>{__game.resize();__game.frame(1/60,true)});
  const start=async key=>{
    if(key!=='titan'){
      await tap('#phonePause');await tap('#quit');await ready();
      await tap('[aria-controls="fighters"]');await tap('[data-b="'+key+'"]');
      await page.waitForFunction(key=>__game.player?.key===key,key);
    }
    await tap('#go');
    await page.waitForFunction(key=>__game.state==='play'&&!__game.loading&&__game.player?.key===key,key);
    await frame();
    assert.equal(await page.locator('#morePowers').getAttribute('aria-expanded'),'false');
    assert.match(await page.locator('#liftLabel').textContent(),key==='titan'?/Jump/i:/Rise/i);
  };

  await page.evaluate(async()=>{(await import('./js/devtools.js')).setup()});
  await start('titan');
  const jump=await target('#liftLabel');
  // Both edges occur between frames. A single fast tap must still launch once.
  await page.touchscreen.tap(jump.x,jump.y);
  const leap=await tick();
  assert.ok(leap.air&&leap.height>0&&leap.vy>0,'Gorrath failed to jump on tap');
  await released();
  assert.ok(!(await tick(120)).air,'Gorrath did not land');

  await start('kest');
  const rise=await target('#liftLabel');
  await touch('touchStart',rise);
  const climb=await tick(30);
  assert.ok(climb.air&&climb.up&&climb.height>25,'Holding Rise failed to climb');
  await touch('touchEnd');
  const hover=await tick(42);
  assert.ok(hover.air&&!hover.up&&hover.height>25&&Math.abs(hover.vy)<1,'Release failed to hover');
  const dive=await target('#diveButton');
  await touch('touchStart',dive);
  const descent=await tick(10);
  assert.ok(descent.down&&descent.vy<0&&descent.height<hover.height,'Dive failed to descend');
  assert.ok(!(await tick(65)).air,'Kest did not land');
  await touch('touchEnd');await released();

  // The HUD and canvas must each keep ownership of their own fingers.
  const move={id:2,x:180,y:205}, aim={id:3,x:575,y:166};
  await touch('touchStart',rise);
  await touch('touchStart',rise,move);
  move.y-=75;
  await touch('touchMove',rise,move);
  await touch('touchStart',rise,move,aim);
  aim.x+=56;
  await touch('touchMove',rise,move,aim);
  // Chromium can coalesce the last pointermove until the next animation frame.
  await page.waitForFunction(yaw=>Math.abs(__game.yaw-yaw)>.01,hover.yaw,{timeout:4000});
  const steering=await tick(6);
  assert.ok(steering.up&&steering.moving&&steering.speed>0&&Math.abs(steering.yaw-hover.yaw)>.01,
    'Cannot steer or aim while climbing');
  await touch('touchCancel');await released();

  await touch('touchStart',rise);
  assert.ok((await tick()).up);
  await page.setViewportSize(tall);
  await page.waitForFunction(()=>innerWidth<innerHeight);
  await frame();await released();
  await touch('touchEnd');
  await touch('touchStart',await target('#diveButton'));
  assert.ok((await tick()).down);
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  assert.equal(await page.evaluate(()=>__game.state),'pause');
  await touch('touchEnd');await tap('#resume');await released();

  await start('harbinger');
  const lift=await target('#liftLabel'),lower=await target('#diveButton');
  await page.touchscreen.tap(lift.x,lift.y);
  const step=await tick(42);
  assert.ok(!step.up&&step.height>2&&step.height<14,'Ixion tap should gain a few metres then hover');
  await touch('touchStart',lift);
  assert.ok((await tick(26)).height>step.height+18,'Ixion did not climb above hover height');
  await touch('touchMove',lower);
  await page.waitForFunction(()=>document.querySelector('#diveButton').classList.contains('held'),null,{timeout:4000});
  const reverse=await tick(12);
  assert.ok(reverse.down&&!reverse.up&&reverse.vy<0,'Sliding from Rise to Dive failed to reverse direction');
  await touch('touchCancel');await released();
  const settled=await tick(42);
  assert.ok(!settled.down&&Math.abs(settled.vy)<1&&settled.height>0,'Cancelled descent did not return to hover');
  await touch('touchStart',lower);
  const landed=await tick(80);
  assert.ok(landed.air&&Math.abs(landed.height)<.05,'Ixion lost its normal hover height');
  await touch('touchEnd');await released();
  assert.deepEqual(await page.evaluate(()=>window.errs),[]);
  console.log('PASS Gorrath jump, Kest climb/hover/dive and simultaneous steering, cancellation, rotation, pause, Ixion hover tap and slide reversal');
},{mobile:true,setup:page=>page.setViewportSize(wide)});
