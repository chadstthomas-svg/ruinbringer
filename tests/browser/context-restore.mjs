// Lose and restore the GPU context at a frozen camera and require the picture
// back: a fresh environment map, a shadow refresh, rebuilt surface arrays and
// the pre-loss luminance of the same frame.
import {session} from './session.mjs';
import assert from 'node:assert/strict';

await session(async page=>{
  // One frame from the frozen camera: the bottom strip and the centre pixel.
  const sample=label=>page.evaluate(label=>{
    const G=window.__game,r=G.renderer,gl=r.getContext();
    r.setRenderTarget(null);
    G.pipe.render(G.scene,G.camera,G.fx);
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,strip=new Uint8Array(64*8*4);
    gl.readPixels(0,0,64,8,gl.RGBA,gl.UNSIGNED_BYTE,strip);
    let sum=0;for(let i=0;i<strip.length;i+=4)sum+=strip[i]+strip[i+1]+strip[i+2];
    const px=new Uint8Array(4);
    gl.readPixels(w>>1,h>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
    return {label,lost:gl.isContextLost(),bottomMean:+(sum/(strip.length/4)/3).toFixed(1),center:[...px]};
  },label);

  await page.click('#go');
  await page.waitForFunction(()=>window.__game?.state==='play'&&!window.__game.loading);
  await page.waitForTimeout(1500);
  await page.evaluate(()=>{window.__game.state='pause';}); // freeze the camera
  await page.waitForTimeout(600);
  const base=await sample('baseline');
  assert(!base.lost&&base.bottomMean>1,'no picture to lose: '+JSON.stringify(base));
  const mark=await page.evaluate(async()=>{
    const {U}=await import('./js/util.js');
    window.__tC0=U.tC.value;
    window.__env0=window.__game.scene.environment;
    window.__game.renderer.shadowMap.needsUpdate=false;
    return {tex:!!window.__tC0,env:!!window.__env0};
  });
  assert(mark.tex&&mark.env,'nothing to recover');

  // three cancels webglcontextlost in its own handler, so the context can come
  // back; this listener is added last, after the game's own restore handlers.
  // getExtension answers null while the context is lost, so keep the handle.
  await page.evaluate(()=>new Promise(res=>{
    const gl=window.__game.renderer.getContext();
    window.__lose=gl.getExtension('WEBGL_lose_context');
    gl.canvas.addEventListener('webglcontextlost',()=>res(),{once:true});
    window.__lose.loseContext();
  }));
  await page.evaluate(()=>new Promise(res=>{
    const gl=window.__game.renderer.getContext();
    gl.canvas.addEventListener('webglcontextrestored',()=>res(),{once:true});
    window.__lose.restoreContext();
  }));
  const after=await page.evaluate(()=>({
    lost:window.__game.renderer.getContext().isContextLost(),
    freshEnv:!!window.__game.scene.environment&&window.__game.scene.environment!==window.__env0,
    shadows:window.__game.renderer.shadowMap.needsUpdate,
  }));
  assert(!after.lost,'the context did not come back');
  assert(after.freshEnv,'scene.environment was not regenerated');
  assert.equal(after.shadows,true,'shadowMap.needsUpdate was not set by the restore path');

  // The surface rebuild fetches every layer before swapping in fresh textures.
  const deadline=Date.now()+90000;
  let rebuilt=false;
  while(!rebuilt&&Date.now()<deadline){
    rebuilt=await page.evaluate(async()=>{
      const {U}=await import('./js/util.js');
      return U.tC.value!==window.__tC0;
    });
    if(!rebuilt)await page.waitForTimeout(250);
  }
  assert(rebuilt,'the surface arrays were not rebuilt after the restore');
  const back=await sample('restored');
  const released=await page.evaluate(async()=>{
    const {U}=await import('./js/util.js');
    return !U.tC.value.image.data&&!U.tD.value.image.data;
  });
  assert(released,'the rebuilt arrays kept no GPU upload');
  const band=Math.max(2,base.bottomMean*.1);
  assert(Math.abs(back.bottomMean-base.bottomMean)<=band,
    `bottom luminance ${back.bottomMean} is not the baseline ${base.bottomMean}`);
  for(let i=0;i<3;i++)
    assert(Math.abs(back.center[i]-base.center[i])<=Math.max(12,base.center[i]*.15),
      `centre ${back.center} is not the baseline ${base.center}`);
  console.log(JSON.stringify({base,after,back,rebuilt,released}));
});
