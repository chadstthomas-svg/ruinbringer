// Auto quality steps down only when it should, a frame rate limit is not taken
// for a slow machine, and lower resolution is undone where it does not help.
import {session} from './session.mjs';
import assert from 'node:assert/strict';

await session(async page=>{
  const r=await page.evaluate(async()=>{
    const G=window.__game, stored=()=>JSON.parse(localStorage.getItem('ruin.opt'));
    document.getElementById('go').click();
    while(G.state!=='play'||G.loading) await new Promise(r=>setTimeout(r,50));
    const raf=window.requestAnimationFrame; window.requestAnimationFrame=()=>0;
    const out={}; let t=performance.now()+1e5;
    // raw is what a frame took at this resolution, gpu what the timer said about it
    const play=(secs,raw,gpu=()=>null)=>{for(let left=secs*1000;left>0;){G.raw=raw(G.res);G.gpuFrame=gpu(G.res);t+=G.raw;left-=G.raw;G.stepRes(t);}};
    const reset=()=>{G.res=1;G.ft=G.pace=G.ftNow=16;G.resHold=G.slowS=G.resT=0;G.resize();};
    play(30,()=>16);out.smooth=[G.res,stored().quality];
    reset();play(20,()=>33.3);out.held30=[G.res,stored().quality]; // no timer, display held at 30
    reset();play(40,res=>12+30*res*res);out.pixels=[G.res<1,stored().quality]; // resolution is enough
    reset();play(9,res=>25+60*res);out.partial=[G.res,stored().quality]; // helps, but not enough
    reset();play(60,()=>60,()=>9);out.cpu=[G.res,stored().quality,G.sun.shadow.mapSize.x];
    reset();for(let i=0;i<4;i++)G.frame(1/60);out.shadow=G.sun.shadow.map?.width;out.error=G.renderer.getContext().getError();
    window.requestAnimationFrame=raf;
    return out;
  });
  console.log(JSON.stringify(r));
  assert.deepEqual(r.smooth,[1,'high'],'a smooth game changed its quality');
  assert.deepEqual(r.held30,[1,'high'],'a display held at 30 lost its resolution for nothing');
  assert.deepEqual(r.pixels,[true,'high'],'resolution alone should have been enough');
  assert.equal(r.partial[0],.5,'resolution that helped was given back');
  assert.equal(r.cpu[1],'low','a slow processor should step down through medium to low');
  assert.equal(r.cpu[2],1024);assert.equal(r.shadow,1024,'the shadow map was not rebuilt at its new size');assert.equal(r.error,0);

  // The limiter: about 30 drawn frames a second, on whatever display this is.
  const drawn=await page.evaluate(async()=>{
    const G=window.__game,f=document.getElementById('fps'),frame=G.frame;f.value='30';f.dispatchEvent(new Event('change'));
    let n=0;G.frame=function(...a){n++;return frame.apply(this,a);};G.res=.5;G.resize();
    await new Promise(r=>setTimeout(r,500));n=0;const at=performance.now();await new Promise(r=>setTimeout(r,2000));
    const rate=n/(performance.now()-at)*1000;delete G.frame;return rate;
  });
  console.log('limited to 30, drew',drawn.toFixed(1));
  assert(drawn>18&&drawn<34,'the 30 limit drew '+drawn.toFixed(1)+' frames a second');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ruin.opt')).fps),30);

  // Asking for a new world in free play gives one, now that its seed is kept.
  const seeds=await page.evaluate(async()=>{const G=window.__game,a=G.seed;document.getElementById('restart').click();await new Promise(r=>setTimeout(r,100));while(G.loading)await new Promise(r=>setTimeout(r,50));return [a,G.seed];});
  assert.notEqual(seeds[0],seeds[1],'Restart in a new world rebuilt the same one');
  console.log('PASS auto quality, frame rate limit, new world on restart');
},{quality:'high',options:{auto:true}});
