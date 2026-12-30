// Each phone disclosure sits before the panel it controls, so Tab from a
// toggle steps to its sibling and then into that pane instead of past it.
import {session} from './session.mjs';
import assert from 'node:assert/strict';

await session(async page=>{
  const active=()=>page.evaluate(()=>{
    const el=document.activeElement;
    return {tag:el.tagName,id:el.id,controls:el.getAttribute('aria-controls'),
      inFighters:!!el.closest('#fighters'),inMissions:!!el.closest('#missions'),
      firstBody:el===document.querySelector('#bodies button'),
      text:(el.textContent||'').trim().replace(/\s+/g,' ').slice(0,24)};
  });
  const tab=async()=>{await page.keyboard.press('Tab');return active()};
  const open=async id=>{
    await page.locator('[aria-controls="'+id+'"]').tap({timeout:6000});
    await page.waitForFunction(id=>document.getElementById('menu').dataset.pane===id,id);
    assert.ok(await page.evaluate(id=>document.getElementById(id).offsetWidth,id),id+' pane did not open');
  };
  // Fighter pane: the Mission toggle keeps focus between the two, then the list.
  await open('fighters');
  await page.locator('[aria-controls="fighters"]').focus();
  const first=await tab();
  assert.equal(first.controls,'missions','Tab from the Fighter toggle '+JSON.stringify(first));
  const second=await tab();
  assert.ok(second.inFighters&&second.firstBody,'Second Tab should reach the fighter list '+JSON.stringify(second));
  // Mission pane: unchanged, Tab from its toggle lands inside the mission list.
  await open('missions');
  await page.locator('[aria-controls="missions"]').focus();
  const third=await tab();
  assert.ok(third.inMissions,'Tab from the Mission toggle '+JSON.stringify(third));
  console.log('PASS tab order on the phone menu',JSON.stringify({first,second,third}));
},{mobile:true,setup:p=>p.setViewportSize({width:390,height:844})});
