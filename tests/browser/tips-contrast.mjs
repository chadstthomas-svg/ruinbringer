// The tip blocks float straight over the live 3D scene, so both carry the
// same solid chip as the technique panel instead of raw city pixels.
import {session} from './session.mjs';
import assert from 'node:assert/strict';
await session(async page=>{
  await page.setViewportSize({width:1366,height:768});
  const chips=await page.evaluate(()=>{
    document.getElementById('hud').hidden=false;
    for(const id of ['keys','padkeys'])document.getElementById(id).innerHTML='<p>A tip</p>';
    document.getElementById('keys').classList.add('on');
    document.getElementById('padkeys').classList.add('on');
    return Object.fromEntries(['keys','padkeys'].map(id=>{
      const el=document.getElementById(id);
      if(!el.offsetWidth||!el.offsetHeight)throw Error('#'+id+' not laid out at desktop size');
      return [id,getComputedStyle(el).backgroundColor];
    }));
  });
  assert.deepEqual(chips,{keys:'rgba(20, 14, 12, 0.72)',padkeys:'rgba(20, 14, 12, 0.72)'});
  console.log('PASS tip blocks on a dim chip',JSON.stringify(chips));
});
