// Developer duel rules should affect Free Play only, even with campaign
// options, cheats, practice, and the army turned on in the stored settings.
import assert from 'node:assert/strict';
import {session} from './session.mjs';
await session(async page=>{
  const saves=()=>page.evaluate(()=>[localStorage.getItem('ruin.best'),localStorage.getItem('ruin.camp')]);
  const before=await saves();
  await page.evaluate(()=>history.replaceState({},'', '?duel=harbinger&form=3&controller=pressure&xp=12345&range=120&seed=19'));
  await page.locator('#go').click();
  await page.waitForFunction(()=>__game.state==='play'&&__game.duel&&__game.levelTime>.1);
  const result=await page.evaluate(()=>{
    const G=__game;
    const state={fighters:G.fighters.map(f=>[f.key,f.form,f.xp,f.ai,f.power,f.hp0]), range:G.duel.actualRange,
      off:!G.army&&!G.god&&!G.prac&&!G.sc.camp, type:G.sc.goal.type, controller:G.duel.controller};
    G.score=1000000;G.lockResult(true,0);G.settle();
    return state;
  });
  assert.equal(result.off,true);assert.equal(result.type,'rival');assert.equal(result.controller,'pressure');
  assert.deepEqual(result.fighters.map(s=>s.slice(0,5)),[['kest',3,12345,true,1],['harbinger',3,12345,true,1]]);
  assert.equal(result.fighters[0][5],1000);
  assert.ok(Math.abs(result.range-120)<.01);
  assert.deepEqual(await saves(),before);
  console.log(result);
},{options:{body:'kest',army:true,god:true,prac:true,diff:2}});
