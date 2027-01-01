// A paused fight can reach the settings and come back, by mouse, keyboard and pad,
// and a world can be played again exactly as it was.
import {session} from './session.mjs';
import assert from 'node:assert/strict';
const state=p=>p.evaluate(()=>({state:__game.state,open:['menu','help','pause','end'].filter(s=>!document.getElementById(s).hidden),focus:document.activeElement.id,seed:__game.seed,hp:__game.player.hp}));
await session(async(p,ready)=>{
  const play=()=>p.waitForFunction(()=>__game.state==='play'&&!__game.loading);
  await p.evaluate(()=>document.getElementById('go').click());await play();
  const first=await state(p);

  await p.evaluate(()=>{__game.freeLook=true;__game.player.hp=777;});
  await p.keyboard.press('KeyP');
  assert.deepEqual((await state(p)).open,['pause']);
  await p.locator('#psettings').click();
  assert.deepEqual((await state(p)).open,['help']);
  assert.equal(await p.locator('#replay').isVisible(),false,'the opening could be started over a paused fight');
  await p.keyboard.press('KeyP');
  assert.deepEqual([(await state(p)).state,(await state(p)).open],['pause',['help']],'P resumed the fight behind the settings');
  // Refusing the reload leaves the setting and the fight as they were.
  let asked='';p.once('dialog',d=>{asked=d.message();d.dismiss()});
  const was=await p.locator('#quality').inputValue();
  await p.locator('#quality').selectOption('high');
  assert.match(asked,/ends this fight/);assert.equal(await p.locator('#quality').inputValue(),was);
  await p.keyboard.press('Escape');
  const back=await state(p);
  assert.deepEqual([back.state,back.open,back.focus],['pause',['pause'],'psettings']);
  const reach=await p.evaluate(()=>{const pad=__game.constructor&&window.__pad;return pad?pad.controls(document.getElementById('pause')).map(e=>e.id):null});
  if(reach)for(const id of ['resume','psettings','again','restart','quit'])assert(reach.includes(id),'pad cannot reach '+id);
  await p.locator('#resume').click();
  const on=await state(p);assert.equal(on.state,'play');assert(on.hp>=770&&on.seed===first.seed,'the fight did not survive the settings');

  // The same world from pause, the same again from the end screen, then a new one.
  await p.evaluate(()=>{__game.freeLook=true});await p.keyboard.press('KeyP');
  await p.locator('#again').click();await play();
  assert.equal((await state(p)).seed,first.seed,'same world from pause');
  await p.evaluate(()=>{__game.player.hp=1;__game.god=false;__game.finish(false)});
  await p.waitForFunction(()=>!document.getElementById('end').hidden);
  await p.locator('#same').click();await play();
  assert.equal((await state(p)).seed,first.seed,'same world from the end screen');
  await p.evaluate(()=>{__game.freeLook=true});await p.keyboard.press('KeyP');
  await p.locator('#restart').click();await play();
  assert.notEqual((await state(p)).seed,first.seed,'a new world repeated the old one');

  // One large transform prompt a fight; the button carries the rest.
  const cues=await p.evaluate(()=>{
    const g=__game,P=g.player,cue=()=>{g.levelTime+=.01;g.hud();return [document.getElementById('cue').textContent,document.getElementById('morph').textContent]};
    g.state='pause';cue();P.xp=P.at[1];const a=cue();P.form=1;const quiet=cue();P.xp=P.at[2];const b=cue();P.form=0;P.xp=0;return {a,quiet,b};
  });
  assert.match(cues.a[0],/transform/);assert.match(cues.a[1],/become/);
  assert.equal(cues.quiet[1],'');assert.equal(cues.b[0],'','the large prompt came back');assert.match(cues.b[1],/become/);

  // Tips come one at a time, go when followed, and stop after three.
  const tips=await p.evaluate(()=>{
    const g=__game,P=g.player,out=[];g.levelTime=30;g.raw=50;P.energy=100;P.beam=null;P.meleeT=0;
    for(let i=0;i<20*60;i++){g.hud();const e=document.getElementById('keys'),t=e.classList.contains('on')?e.textContent:'';if(t!==out.at(-1))out.push(t);}
    return {out,lines:document.querySelectorAll('#keys p').length};
  });
  assert.equal(tips.lines,1);assert(tips.out.filter(Boolean).length<=3&&tips.out.at(-1)==='',JSON.stringify(tips));
  console.log('PASS pause settings, same and new worlds, one transform prompt and short tips',JSON.stringify(tips.out));
},{options:{scene:'downfall'}});
