// The frame loop of the hardware pass: the shadow map redraws when a caster, the
// sun or the camera has moved instead of on a frame parity, the resolution
// controller steps on the clock rather than on a frame count, its frame time is
// the GPU reading of the frame that actually drew, and the high tier drops MSAA
// where the GPU has no room for it.
import {session} from './session.mjs';
import assert from 'node:assert/strict';

await session(async page=>{
  await page.click('#go');
  await page.waitForFunction(()=>window.__game?.state==='play'&&!window.__game.loading);
  await page.waitForTimeout(2000); // let the chase camera and the player settle
  // Count the passes that actually draw: the renderer's own wrapper only reaches
  // the shadow pass when needsUpdate is set, so a parity gate shows up as a pass
  // every other frame even with nothing moving.
  await page.evaluate(()=>{
    const sm=window.__game.renderer.shadowMap, draw=sm.render;
    window.__sh=0;
    sm.render=function(...a){ if(sm.needsUpdate) window.__sh++; return draw.apply(this,a); };
  });
  await page.evaluate(()=>{window.__sh=0;});
  await page.waitForTimeout(1000);
  const still=await page.evaluate(()=>window.__sh);
  const turn=await page.evaluate(async()=>{
    const G=window.__game, yaw=G.yaw; window.__sh=0;
    let frames=0; const t0=performance.now();
    while(performance.now()-t0<800){ G.yaw+=.05; frames++; await new Promise(r=>requestAnimationFrame(r)); }
    const passes=window.__sh; G.yaw=yaw; return {passes,frames};
  });
  assert(still<=8, 'a still scene redrew the shadow map '+still+' times a second: the gate is not on movement');
  assert(turn.passes>=10, 'a turning camera did not open the shadow gate: '+JSON.stringify({still,turn}));

  // A caster that is not a fighter: the machines cast (js/army.js:28, rotors
  // excepted) and a tank's shadow has to follow it with the camera and the
  // player standing still. The army is off in this scene, so hand one slot on
  // the mesh and drive its instance. The chase camera is still springing back
  // from the turn above, so let it settle before counting.
  await page.waitForTimeout(2000);
  const caster=await page.evaluate(async()=>{
    const G=window.__game, m=G.army.meshes.tank, a=m.instanceMatrix.array, P=G.player.pos;
    const at=(dx,dz)=>{const x=P.x+dx,z=P.z+dz;a.set([1,0,0,0,0,1,0,0,0,0,1,0,x,G.world.height(x,z),z,1],0);m.instanceMatrix.needsUpdate=true;};
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    const drive=async ms=>{let n=0;const t0=performance.now();while(performance.now()-t0<ms){n++;at(n%2?40:0,0);await new Promise(r=>requestAnimationFrame(r));}return n;};
    m.count=1; at(0,0);
    window.__sh=0; await wait(600); const still=window.__sh;
    window.__sh=0; const frames=await drive(800); const moved=window.__sh;
    at(0,0); window.__sh=0; await wait(600); const settled=window.__sh;
    return {still,moved,settled,frames};
  });
  assert(caster.still<=3, 'a parked army machine redrew the shadow map before it moved: '+JSON.stringify(caster));
  assert(caster.moved>=10, 'a moving army machine did not open the shadow gate: '+JSON.stringify(caster));
  assert(caster.settled<=caster.still+2, 'the shadow gate stayed open after the machine stopped: '+JSON.stringify(caster));

  // The controller: drive loop() by hand with a fixed frame time, the way the
  // old 71-frame gate was driven, and time the travel to the floor.
  const drive=await page.evaluate(()=>{
    const G=window.__game, loop=G.loop.bind(G), frame=G.frame, raf=window.requestAnimationFrame;
    G.frame=()=>{}; window.requestAnimationFrame=()=>0;
    const run=ms=>{
      G.res=1; G.resize(); G.ft=16; G.fc=0; G.resT=0; G.last=100; G.state='play';
      const seq=[]; let t=100, n=0, first=null;
      while(G.res>.5&&n<4000){ const before=G.res; t+=ms; loop(t); n++; if(G.res!==before){ seq.push(+G.res.toFixed(3)); if(first===null) first=t-100; } }
      return {ms:n*ms, firstStepMs:first, seq};
    };
    const slow=run(60);   // 60 ms frames: over the 27 ms budget, under the 50 ms cut
    const hard=run(120);  // 120 ms frames: over 50, so each step cuts by 0.7
    // The frame time prefers the disjoint timer's reading of the frame that drew.
    G.res=1; G.resize(); G.ft=16; G.fc=0; G.resT=0;
    G.raw=60; G.gpuFrame=40; G.stepRes(performance.now()+1e4);
    const withGpu=+G.ft.toFixed(3);
    G.ft=16; G.gpuFrame=null; G.stepRes(performance.now()+2e4);
    const withoutGpu=+G.ft.toFixed(3);
    // Put the live loop back the way it was found.
    G.frame=frame; window.requestAnimationFrame=raf; G.res=1; G.resize();
    G.ft=16; G.fc=0; G.resT=0; G.last=performance.now(); raf(t=>G.loop(t));
    return {slow,hard,withGpu,withoutGpu};
  });
  assert(drive.slow.firstStepMs<=700, 'the first resolution step took '+drive.slow.firstStepMs+' ms: the gate is still a frame count');
  assert(drive.slow.ms<=4000, '1.0 -> 0.5 at 60 ms a frame took '+drive.slow.ms+' ms');
  assert(drive.hard.ms<=2500, '1.0 -> 0.5 at 120 ms a frame took '+drive.hard.ms+' ms');
  const drops=drive.hard.seq.map((v,i,a)=>i?+(a[i-1]-v).toFixed(3):0);
  assert(Math.max(...drops)>=.2, 'no step cut harder than 0.86: '+JSON.stringify(drive.hard.seq));
  assert(Math.abs(drive.withGpu-17.44)<.02, 'the GPU reading did not drive the frame time: '+JSON.stringify(drive));
  assert(Math.abs(drive.withoutGpu-18.64)<.02, 'the rAF delta did not stand in without a reading: '+JSON.stringify(drive));
  console.log('frame loop', JSON.stringify({still,turn,caster,drive}));
  console.log('PASS shadows follow movement and the resolution steps on the clock');
}, {quality:'medium'});

// The high tier keeps MSAA only where the GPU has the room: on the hardware this
// pass measured, 4x resolve cost 33.2 -> 26 ms a frame, so a weak GPU gets 0.
await session(async page=>{
  const r=await page.evaluate(async()=>{
    const {detectSync,weakGpu}=await import('./js/caps.js'), G=window.__game;
    return {msaa:G.q.msaa, expect:weakGpu(detectSync())?0:4, tier:weakGpu(detectSync())?'weak':'strong'};
  });
  assert.equal(r.msaa,r.expect,'QUAL.high.msaa does not follow the GPU: '+JSON.stringify(r));
  console.log('PASS high tier MSAA follows the detected GPU '+JSON.stringify(r));
}, {quality:'high'});
