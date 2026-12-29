// Exercise real touch input in one disposable profile, including a full reload.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {session} from './session.mjs';

const portrait={width:412,height:846}, landscape={width:915,height:375};
const out=process.env.RUIN_SCREENSHOTS;
if(out)mkdirSync(out,{recursive:true});

await session(async(page,ready)=>{
  const tap=sel=>page.locator(sel).tap({timeout:8000});
  const snap=async name=>{if(out)await page.screenshot({path:out+'/layout-'+name+'.jpg',quality:90})};
  const stored=()=>page.evaluate(()=>localStorage.getItem('ruin.layout'));
  const frame=async()=>{
    await page.evaluate(()=>{__game.resize();__game.frame(1/60,true)});
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  };
  const start=async()=>{
    await ready();
    // Step the game ourselves so a stray attack cannot be consumed between taps.
    await page.evaluate(async()=>{(await import('./js/devtools.js')).setup()});
    await tap('#go');
    await page.waitForFunction(()=>__game.state==='play'&&!__game.loading);
    await frame();
  };
  const rotate=async size=>{await page.setViewportSize(size);await frame()};
  const layout=()=>page.evaluate(()=>{
    const boxes={};
    for(const sel of ['#phonePause','#toggleDisplay','#tattack','#tspecial','#morePowers','#liftLabel','.me']){
      const el=document.querySelector(sel),r=el.getBoundingClientRect();
      const x=r.left+r.width/2,y=r.top+r.height/2;
      if(!r.width||!r.height||r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5
        ||getComputedStyle(el).visibility!=='visible'||(sel!=='.me'&&!el.contains(document.elementFromPoint(x,y))))
        throw Error(sel+' unreachable at '+innerWidth+'x'+innerHeight+' '+JSON.stringify(r));
      boxes[sel]={x,y,w:r.width,h:r.height};
    }
    return boxes;
  });
  const same=(a,b,label)=>{
    for(const sel of Object.keys(a))for(const k of ['x','y','w','h'])
      assert.ok(Math.abs(a[sel][k]-b[sel][k])<2,label+' '+sel+' '+k+' '+a[sel][k]+' vs '+b[sel][k]);
  };
  const edit=async()=>{
    await tap('#phonePause');
    await tap('#editLayout');
    await page.locator('#layoutEditor').waitFor({state:'visible',timeout:5000});
  };
  const finish=async button=>{
    await tap(button);
    await page.locator('#layoutEditor').waitFor({state:'hidden',timeout:5000});
    assert.equal(await page.evaluate(()=>__game.state),'pause');
    await tap('#resume');
    await frame();
    const leaked=await page.evaluate(()=>{
      const i=__game.input(.016);
      return ['signature','special','fire','melee','up','mx','mz','change','nova'].filter(key=>i[key]);
    });
    assert.deepEqual(leaked,[],'Editor input leaked into combat');
  };
  // Chromium's native touch stream gives the editor real pointer capture.
  const cdp=await page.context().newCDPSession(page);
  const drag=async(id,u,v)=>{
    const widget=page.locator('#layoutEditor [data-widget="'+id+'"]');
    const r=await widget.boundingBox(),{width,height}=page.viewportSize();
    assert.ok(r,id+' missing from editor');
    const x=r.x+r.width/2,y=r.y+r.height/2;
    const touch=(type,t)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[
      {x:x+(width*u-x)*t,y:y+(height*v-y)*t,id:1}
    ]});
    await touch('touchStart',0);
    // Pace the finger like a drag rather than a fling. Chromium suppresses
    // the next tap's click when it immediately follows a high-speed fling.
    for(let i=1;i<=8;i++){
      await touch('touchMove',i/8);
      await page.waitForTimeout(28);
    }
    await page.waitForTimeout(95);
    await touch('touchEnd');
    await page.waitForTimeout(240);
    const after=await widget.boundingBox();
    assert.ok(Math.hypot(after.x-r.x,after.y-r.y)>40,id+' did not move');
  };

  await start();
  const upright=await layout();
  await rotate(landscape);
  const wide=await layout();
  await edit();
  await drag('lift',.85,.41);
  await drag('attack',.25,.68);
  const slider=page.locator('#layoutSize');
  const before=Number(await slider.inputValue()),bar=await slider.boundingBox();
  await page.touchscreen.tap(bar.x+bar.width*.88,bar.y+bar.height/2);
  assert.ok(Number(await slider.inputValue())>before,'Size slider did not enlarge the selection');
  await snap('editor');
  await finish('#layoutSave');
  const custom=await layout();
  assert.ok(custom['#liftLabel'].y<wide['#liftLabel'].y-60,'Jump did not move');
  assert.ok(custom['#tattack'].x<wide['#tattack'].x-landscape.width*.2);
  assert.ok(custom['#tattack'].w>wide['#tattack'].w*1.05);
  assert.ok(JSON.parse(await stored()),'Layout was not stored');
  await snap('landscape');
  await tap('#tattack');
  assert.ok(await page.evaluate(()=>__game.input(.016).signature),'Moved attack lost its hit target');

  await rotate(portrait);
  same(await layout(),upright,'Landscape edits affected portrait');
  await edit();
  await drag('pause',.84,.28);
  await finish('#layoutSave');
  const tall=await layout(),saved=await stored();
  assert.ok(tall['#phonePause'].y>upright['#phonePause'].y+portrait.height*.1);
  await snap('portrait');
  await edit();
  await tap('#layoutReset');
  await finish('#layoutCancel');
  assert.equal(await stored(),saved,'Cancel wrote the reset to storage');
  same(await layout(),tall,'Cancel changed the active layout');

  await page.reload();
  await start();
  same(await layout(),tall,'Portrait after reload');
  await rotate(landscape);
  same(await layout(),custom,'Landscape after reload');
  await tap('#liftLabel');
  assert.ok(await page.evaluate(()=>__game.input(.016).up),'Moved Jump lost its hit target');
  await rotate({width:780,height:320});
  await layout();
  await rotate(landscape);
  same(await layout(),custom,'Browser resize changed saved positions');
  await edit();
  await tap('#layoutReset');
  await finish('#layoutSave');
  same(await layout(),wide,'Reset landscape');
  await rotate(portrait);
  same(await layout(),tall,'Landscape reset affected portrait');
  await rotate(landscape);
  await edit();
  await tap('#layoutLayer');
  await drag('wave',.18,.58);
  await snap('powers');
  await finish('#layoutSave');
  await tap('#morePowers');
  const wave=page.locator('[data-action=KeyE]');
  assert.ok((await wave.boundingBox()).x<landscape.width*.3,'Moved power reverted');
  await wave.tap();
  assert.ok(await page.evaluate(()=>__game.input(.016).nova),'Power did not fire');
  await edit();
  await page.evaluate(()=>{
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key==='ruin.layout')throw new DOMException('Storage disabled','QuotaExceededError');
      return set.call(this,key,value);
    };
  });
  await drag('eye',.2,.47);
  const lastSaved=await stored();
  await tap('#layoutSave');
  assert.match(await page.locator('#layoutStatus').textContent(),/reload/);
  assert.equal(await stored(),lastSaved);
  await tap('#resume');await frame();
  assert.ok((await layout())['#toggleDisplay'].x<landscape.width*.32,'Session fallback lost the edit');
  assert.deepEqual(await page.evaluate(()=>window.errs),[]);
  console.log('PASS native touch drag and resize, hit targets, orientation, reload, reset, cancel, powers, storage failure and input isolation');
},{mobile:true,setup:p=>p.setViewportSize(portrait)});
