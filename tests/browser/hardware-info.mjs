import {session} from './session.mjs';
import assert from 'node:assert/strict';

await session(async page=>{
  const startup = await page.evaluate(()=>window.__probeCalls);
  assert.deepEqual(startup,{gpu:0,ml:0},'optional hardware probes do not delay game startup');

  await page.locator('#helpb').click();
  await page.waitForFunction(()=>document.querySelector('#computeinfo').textContent.includes('WebNN NPU is available'));
  const info = await page.evaluate(()=>({
    gpu: document.querySelector('#gpuinfo').textContent,
    compute: document.querySelector('#computeinfo').textContent,
    role: document.querySelector('#hwinfo').getAttribute('role'),
    calls: window.__probeCalls,
  }));
  assert.match(info.gpu,/Detected renderer: .+ Automatic tier: .+ Current preset: low\./);
  assert.match(info.compute,/WebGPU device available \(QA Adapter \/ Test Architecture\)/);
  assert.match(info.compute,/WebNN NPU is available/);
  assert.match(info.compute,/does not dispatch workloads to WebGPU or WebNN/);
  assert.equal(info.role,'status');
  assert.deepEqual(info.calls,{gpu:1,ml:1},'each optional capability probe runs once');

  await page.locator('#settingtabs [data-panel="sound"]').click();
  await page.locator('#settingtabs [data-panel="graphics"]').click();
  await page.setViewportSize({width:390,height:844});
  const layout = await page.locator('#hwinfo').evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth}));
  assert.ok(layout.width>0 && layout.scroll<=layout.width,'hardware details wrap at a phone-width viewport');
  assert.deepEqual(await page.evaluate(()=>window.__probeCalls),{gpu:1,ml:1},'returning to Graphics does not reprobe');
  console.log('PASS Graphics hardware readout and deferred WebGPU/WebNN detection',JSON.stringify(info));
},{quality:'low',setup:async page=>{
  await page.addInitScript(()=>{
    window.__probeCalls={gpu:0,ml:0};
    Object.defineProperty(navigator,'gpu',{configurable:true,value:{requestAdapter:async()=>{
      window.__probeCalls.gpu++;
      return {info:{vendor:'QA Adapter',architecture:'Test Architecture'},requestDevice:async()=>({destroy(){}})};
    }}});
    Object.defineProperty(navigator,'ml',{configurable:true,value:{createContext:async({deviceType})=>{
      window.__probeCalls.ml++;
      if(deviceType!=='npu')throw Error('test expects NPU first');
      return {deviceType:'npu',destroy(){}};
    }}});
  });
}});
