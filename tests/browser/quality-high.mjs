// What High actually is on the machine the game is running on. The high
// preset's sample count is a rule in caps.js (highMsaa) applied to the detected
// GPU, and until now the clamp was silent: pick High and the 4x resolve was
// dropped without a word. This asserts the rule, the render target it reaches,
// and the line Graphics now shows — on this machine the clamp fires, so all
// three must agree that High runs without MSAA, and that the player is told.
// node quality-high.mjs <checkout>
import {session} from './session.mjs';
import assert from 'node:assert/strict';

const seen={};
for (const quality of ['low','medium','high']) {
  await session(async(page,ready)=>{
    await ready();
    seen[quality]=await page.evaluate(async()=>{
      const {detectSync,highMsaa,weakGpu,gpuTier}=await import('./js/caps.js');
      const caps=detectSync(), g=window.__game;
      return {
        tier:gpuTier(caps), weak:weakGpu(caps), rule:highMsaa(caps),
        renderer:caps.renderer, cores:caps.cores, deviceMemory:caps.deviceMemory,
        qmsaa:g.q.msaa, samples:g.pipe.sc.samples, shadow:g.q.shadow, dpr:g.q.dpr, max:g.q.max,
      };
    });
  },{quality,mode:'free'});
}

const low=seen.low, med=seen.medium, high=seen.high;
assert.equal(high.shadow,3072,'the high preset is the one under test');
assert.equal(low.shadow,1024);
assert.equal(med.shadow,2048);
// One rule, applied to whatever the machine reported: 4 only where the detected
// GPU is not weak. This machine is the Adreno X1-45, so the clamp fires.
assert.equal(high.qmsaa,high.rule,'the high preset msaa is the caps.js rule applied to the detected GPU');
assert.equal(high.rule,high.weak?0:4,'the rule is: 4x only where the GPU is not weak');
assert.equal(high.samples,high.qmsaa,'the clamp reaches the render target, it is not just a number in the preset');
assert.equal(low.qmsaa,0,'low asks for no MSAA');
assert.equal(med.qmsaa,0,'medium asks for no MSAA');
assert.equal(low.samples,0);
assert.equal(med.samples,0);
assert.equal(high.weak,true,'this machine is a weak GPU — an assertion, not an assumption');
assert.equal(high.qmsaa,0,'so High runs without MSAA here');

// And the player is told. The disclosure is a statement about this machine, so
// it is shown whatever preset is selected and it is shown exactly when the
// clamp is in effect.
await session(async(page,ready)=>{
  await ready();
  await page.evaluate(()=>{
    document.getElementById('helpb').click();
  });
  await page.waitForFunction(()=>!document.getElementById('help').hidden);
  seen.note=await page.evaluate(async()=>{
    const {detectSync,highMsaa}=await import('./js/caps.js');
    const e=document.getElementById('msaanote'), r=e.getBoundingClientRect(), cs=getComputedStyle(e);
    return {
      text:e.textContent.trim(), hidden:e.hidden, display:cs.display,
      onScreen:r.width>0&&r.height>0&&r.bottom<=innerHeight+.01,
      clamped:highMsaa(detectSync())===0,
      quality:document.getElementById('quality').value,
    };
  });
},{quality:'high',mode:'free'});
assert.equal(seen.note.quality,'high');
assert.equal(seen.note.clamped,true,'the clamp is in effect on this machine');
assert.equal(seen.note.hidden,!seen.note.clamped,'the note is hidden exactly when the clamp did not fire');
assert.equal(seen.note.display,'block','the note is rendered, not just present');
assert.equal(seen.note.onScreen,true,'the note is on screen in the Graphics panel');
assert.match(seen.note.text,/without 4× MSAA/i,'the note says what High is here');
assert.match(seen.note.text,/did not qualify/i,'the note says why');

console.log('PASS high preset msaa follows the caps rule, reaches the render target, and Graphics says so',
  JSON.stringify({renderer:high.renderer.slice(0,46),tier:high.tier,cores:high.cores,memory:high.deviceMemory,highMsaa:high.qmsaa,samples:high.samples}));
