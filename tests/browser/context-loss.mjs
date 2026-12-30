// Losing the GPU context mid-mission used to leave a black frame while the
// mission clock ran on. The game must cancel the event so the context can come
// back, pause on the load screen with a way out, hold every frame while the
// picture is gone, and hand the pause back only when it was the one who took it.
import {session} from './session.mjs';
import assert from 'node:assert/strict';

await session(async page=>{
  await page.click('#go');
  await page.waitForFunction(()=>window.__game?.state==='play'&&!window.__game.loading);
  await page.waitForTimeout(800);

  // The driver drops the context the way a GPU reset does; the game's own
  // listener must answer it before three's restore path can run.
  const lose=()=>page.evaluate(()=>new Promise(res=>{
    const gl=window.__game.renderer.getContext();
    window.__lose=gl.getExtension('WEBGL_lose_context');
    gl.canvas.addEventListener('webglcontextlost',()=>res(),{once:true});
    window.__lose.loseContext();
  }));
  const restore=()=>page.evaluate(()=>new Promise(res=>{
    const gl=window.__game.renderer.getContext();
    gl.canvas.addEventListener('webglcontextrestored',()=>res(),{once:true});
    window.__lose.restoreContext();
  }));
  const snap=()=>page.evaluate(()=>{
    const G=window.__game, load=document.getElementById('load');
    return {state:G.state,lost:G.lost,pausedByLoss:G.pausedByLoss,loadHidden:load.hidden,
      reload:!!load.querySelector('button[data-loss]'),busy:document.body.classList.contains('busy'),
      clock:G.levelTime,time:+G.time.toFixed(3),stillLost:G.renderer.getContext().isContextLost()};
  });

  await lose();
  const lost=await snap();
  assert.equal(lost.state,'pause','the game did not pause on the context loss: '+JSON.stringify(lost));
  assert.equal(lost.lost,true,'the loop does not know the context is gone');
  assert.equal(lost.loadHidden,false,'the load screen did not come up: '+JSON.stringify(lost));
  assert(lost.reload,'no Reload button on the load screen');
  assert.equal(lost.busy,true,'the page does not look busy while the picture is gone');
  assert.equal(lost.stillLost,true,'the context did not stay lost for the duration');

  // Nothing may advance while the picture is gone.
  await page.waitForTimeout(1200);
  const held=await snap();
  assert.equal(held.state,'pause','the pause did not hold: '+JSON.stringify(held));
  assert.equal(held.clock,lost.clock,'the mission clock advanced '+((held.clock-lost.clock).toFixed(2))+' s during the loss');
  assert.equal(held.time,lost.time,'game time advanced during the loss');

  await restore();
  await page.waitForFunction(()=>!window.__game.renderer.getContext().isContextLost());
  await page.waitForTimeout(400);
  const back=await snap();
  assert.equal(back.state,'play','the pause we took was not given back: '+JSON.stringify(back));
  assert.equal(back.lost,false,'the loop still thinks the context is lost');
  assert.equal(back.loadHidden,true,'the load screen stayed up after the restore');
  assert.equal(back.reload,false,'the Reload button stayed on a healthy load screen');
  assert.equal(back.busy,false,'the page stayed busy after the restore');
  await page.waitForTimeout(600);
  const running=await snap();
  assert(running.clock>back.clock,'the mission clock did not start again: '+JSON.stringify({back,running}));

  // A pause the player chose stays theirs: the loss still gets a way out, but
  // restoring must not put the player back into the mission.
  await page.evaluate(()=>{window.__game.state='pause';});
  await lose();
  const playerPause=await snap();
  assert.equal(playerPause.state,'pause','the loss disturbed a pause the player had taken');
  assert.equal(playerPause.pausedByLoss,false,'the game claimed a pause it did not take');
  assert.equal(playerPause.loadHidden,false,'the loss did not offer a way out of a player pause');
  await restore();
  await page.waitForFunction(()=>!window.__game.renderer.getContext().isContextLost());
  await page.waitForTimeout(300);
  const stayed=await snap();
  assert.equal(stayed.state,'pause','the restore stole the player pause: '+JSON.stringify(stayed));
  assert.equal(stayed.loadHidden,true,'the load screen stayed up over the pause menu');
  console.log('context loss', JSON.stringify({lost,held,back,playerPause,stayed}));
  console.log('PASS a lost context pauses, freezes the clock and hands the pause back');
});
