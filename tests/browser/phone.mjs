// Measure real UI boxes in CSS pixels, including shorter toolbars and rotation.
import {session} from './session.mjs';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';

const out=process.env.RUIN_SCREENSHOTS;
if(out)mkdirSync(out,{recursive:true});
const views=[[412,846],[915,375],[384,824],[854,384],[360,740],[780,320],[320,690],[640,300],[820,1180],[1180,820]];
await session(async(page,ready)=>{
  const tap=sel=>page.locator(sel).tap({timeout:6000});
  const snap=async name=>{if(out)await page.screenshot({path:out+'/'+name+'.jpg',quality:90})};
  const check=async(settings,area='')=>{
    const result=await page.evaluate(({settings,area})=>{
      const fail=[],boxes=[],W=innerWidth,H=innerHeight;
      for(const sel of settings){
        const el=document.querySelector(sel);
        const r=el.getBoundingClientRect();
        if(!r.width||r.left<-.1||r.top<-.1||r.right>W+.1||r.bottom>H+.1)
          fail.push([sel,'edges',r.toJSON()]);
        if(area==='hud' && r.top<H*.67 && r.bottom>H*.33 && r.left<W*.7 && r.right>W*.3)
          fail.push([sel,'aim lane',r.toJSON()]);
        if(el.matches('select,button,[role=button]')){
          const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
          if(r.height<43.9||r.width<43.9||!el.contains(hit))fail.push([sel,'tap',r.toJSON(),hit?.id]);
        }
        for(const [k,b] of boxes){
          if(r.bottom>b.top+1 && r.top<b.bottom-1 && r.right>b.left+1 && r.left<b.right-1)
            fail.push([sel,k,'overlap']);
        }
        boxes.push([sel,r]);
      }
      if(document.scrollingElement.scrollWidth>W)fail.push(['document too wide']);
      return {W,H,area,percent:Math.round(1000*boxes.reduce((a,[_,b])=>a+b.width*b.height,0)/(W*H))/10,fail};
    },{settings,area});
    if(result.fail.length)console.log(JSON.stringify(result));
    assert.deepEqual(result.fail,[]);
    return result.percent;
  };
  const fit=async(width,height)=>{
    await page.setViewportSize({width,height});
    await page.evaluate(()=>{__game.resize();__game.frame(1/60,true)});
  };
  await page.evaluate(async()=>{await (await import('./js/devtools.js')).ready()});
  const menu=['#phoneChoices button:first-child','#phoneChoices button:last-child','#diff','#go','#helpb'];
  for(const [w,h] of views){
    await fit(w,h);
    await check(menu);
    if(w===412||w===915)await snap(w+'-home');
    for(const id of ['fighters','missions']){
      const sel='[aria-controls="'+id+'"]';
      await tap(sel);await page.evaluate(()=>__game.frame(.016,true));
      await check([...menu,'#'+id]);
      if(w===412||w===915||w===780)await snap(w+'-'+id);
      await tap(sel);
    }
  }
  await fit(412,846);
  await tap('#helpb');await check(['#helpx','#quality','#graphics .fullscreen']);
  await tap('#graphics .fullscreen');
  await page.waitForFunction(()=>!!document.fullscreenElement,null,{timeout:5000});
  await tap('#graphics .fullscreen');
  await page.waitForFunction(()=>!document.fullscreenElement,null,{timeout:5000});
  await tap('#helpx');await tap('[aria-controls="fighters"]');await tap('[data-b=kest]');
  await page.waitForFunction(()=>__game.player.key==='kest');
  await tap('[aria-controls="missions"]');
  await tap('#mfree');await ready();
  await tap('[data-s=free]');await ready();
  await tap('#prac');
  await tap('#riv');
  await tap('[aria-controls="missions"]');
  assert.equal((await page.locator('#pickedFighter').textContent()).toLowerCase(),'kest');
  await tap('#go');await page.waitForFunction(()=>__game.state==='play'&&!__game.loading);
  await page.evaluate(()=>{
    const g=__game;
    g.god=true;g.player.xp=30000;g.player.rage=100;g.sc.time=600;
    g.chain.reset();g.chain.add(85);g.toast('First Steps','A close-range attack');g.frame(1/60);
  });
  const hud=['.goal','#clock','#phonePause','#toggleDisplay','#rivalbar','#toast','#combo','.me','#cue','#tattack','#tspecial','#morePowers','#liftLabel','#diveButton'];
  const footprint=[];
  for(const [w,h] of views){
    await fit(w,h);
    const area=await check(hud,'hud');
    footprint.push([w,h,area]);assert.ok(area<31,`display covers ${area}% at ${w}x${h}`);
    const cue=await page.evaluate(()=>{const c=getComputedStyle(document.querySelector('#cue')),l=v=>{const [r,g,b]=v.match(/[\d.]+/g).map(Number);return .2126*r+.7152*g+.0722*b};return Math.abs(l(c.color)-l(c.backgroundColor))});
    assert.ok(cue>110,'the touch cue blends into its button: '+cue);
    if(w===412||w===915)await snap(w+'-combat');
    await tap('#morePowers');await check(['#powers','#morePowers','#phonePause','#liftLabel','#diveButton']);
    if(w===915)await snap(w+'-actions');
    await tap('#morePowers');await tap('#toggleDisplay');
    assert.equal(await page.evaluate(()=>document.querySelector('#hud').classList.contains('off')&&
      getComputedStyle(document.querySelector('#toast')).visibility==='hidden'&&
      !['morePowers','diveButton','liftLabel'].some(id=>document.getElementById(id).offsetWidth)&&
      document.elementFromPoint(innerWidth-75,innerHeight-30).id==='view'),true);
    if(w===412||w===915)await snap(w+'-clear');
    if(w===915){await tap('#phonePause');await tap('#resume');await check(['#toggleDisplay','#phonePause']);}
    await tap('#toggleDisplay');
    await tap('#phonePause');await check(['#resume','#psettings','#quit','#restart']);
    if(w===412||w===915||w===780)await snap(w+'-pause');
    await tap('#resume');
  }
  await tap('#tattack');
  assert.ok(await page.evaluate(()=>__game.input(.016).signature));
  await tap('#tspecial');
  assert.ok(await page.evaluate(()=>__game.input(.016).special));
  // Closing the tray must not release a charged attack into the city.
  await tap('#morePowers');
  const bomb=await page.locator('[data-hold=KeyF]').boundingBox();
  await page.mouse.move(bomb.x+bomb.width/2,bomb.y+bomb.height/2);
  await page.mouse.down();
  assert.ok(await page.evaluate(()=>__game.input(.016).bomb));
  await page.evaluate(()=>{__game.player.bomb=.4;document.querySelector('#morePowers').click()});
  assert.ok(await page.evaluate(()=>!__game.input(.016).bomb&&!__game.player.bomb));
  await page.mouse.up();
  await tap('#morePowers');await tap('[data-action=KeyE]');
  assert.ok(await page.evaluate(()=>__game.input(.016).nova));
  await tap('#cue');
  assert.ok(await page.evaluate(()=>__game.input(.016).change));
  assert.deepEqual(await page.evaluate(()=>window.errs),[]);
  console.log('HUD screen coverage including temporary notices and touch targets (%)',JSON.stringify(footprint));
  console.log('PASS portrait and landscape, pickers, practice, moves, transformation, clear view, pause and resume');
},{mobile:true,mode:'camp',options:{mission:'c1m1'},setup:p=>p.setViewportSize({width:412,height:846})});
