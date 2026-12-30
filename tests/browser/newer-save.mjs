// A save from a newer build is kept untouched, and the player is told so on the
// title screen at boot — not only inside the Upgrades sheet, which is closed
// when the game starts. The negative half is what makes this a real check: with
// a normal v:2 save nothing at all is shown. Both halves boot the real game
// twice, once per save, and read the DOM the player would see.
// node newer-save.mjs <checkout>
import {session} from './session.mjs';
import assert from 'node:assert/strict';

const NEWER = {v:3,run:0,rev:0,t:0,earn:0,pts:0,up:{},done:{},future:{kept:true}};
const NORMAL = {v:2,run:0,rev:0,t:0,earn:0,pts:0,up:{},done:{},base:0,income:{},premium:{},plan:[0,0,'']};

// An element is visible only if it is not the hidden attribute, is laid out, and
// sits inside the window. Checking text alone would pass vacuously.
const look = (page,sel)=>page.evaluate(sel=>{
  const e=document.querySelector(sel);
  if(!e)return {missing:true};
  const r=e.getBoundingClientRect(),cs=getComputedStyle(e);
  return {text:e.textContent.trim(),hidden:e.hidden,display:cs.display,visibility:cs.visibility,
    w:r.width,h:r.height,
    onScreen:r.width>0&&r.height>0&&r.top>=-.01&&r.bottom<=innerHeight+.01&&r.left>=-.01&&r.right<=innerWidth+.01};
},sel);
const visible = r=>!r.missing && r.hidden===false && r.display!=='none' && r.visibility!=='hidden' && r.onScreen===true;
const absent  = r=>!r.missing && r.hidden===true && r.display==='none' && r.text==='';

// Boot once with one seeded campaign save, on the title screen.
async function boot(raw) {
  const seen={};
  await session(async(page,ready)=>{
    await ready();
    await page.waitForFunction(()=>window.__game?.player && !__game.loading && document.getElementById('load').hidden);
    seen.screen=await page.evaluate(()=>({s:document.body.dataset.s,titleHidden:document.getElementById('title').hidden,menuHidden:document.getElementById('menu').hidden}));
    seen.title=await look(page,'#title .saveissue');
    seen.menu=await look(page,'#menu .saveissue');
    seen.upsheet=await look(page,'#saveinfo');
    seen.camp=await page.evaluate(()=>({issue:window.__camp.issue,s:JSON.stringify(window.__camp.s),stored:localStorage.getItem('ruin.camp')}));
    // The Upgrades sheet still says the same thing — the placement change must
    // not have taken the original message away.
    for(let i=0;i<40 && await page.evaluate(()=>document.body.dataset.s)!=='menu';i++){
      await page.keyboard.press('Escape');
      await page.waitForTimeout(120);
    }
    assert.equal(await page.evaluate(()=>document.body.dataset.s),'menu','reached the main menu from the title screen');
    await page.evaluate(()=>document.getElementById('upb').click());
    await page.waitForFunction(()=>!document.getElementById('ups').hidden);
    seen.sheet=await look(page,'#saveinfo');
    seen.sheetOpen=await page.evaluate(()=>document.getElementById('ups').hidden===false);
  },{quality:'low',mode:'camp',direct:false,
     setup:async page=>{await page.addInitScript(v=>localStorage.setItem('ruin.camp',JSON.stringify(v)),raw);}});
  return seen;
}

const NEWER_NOTE=/newer version of the game/i;

// --- a save from a newer version: said on the title screen, at boot ---
const newer=await boot(NEWER);
assert.equal(newer.screen.s,'title','boot is on the title screen');
assert.equal(newer.screen.titleHidden,false,'the title screen is the one showing');
assert.equal(newer.screen.menuHidden,true,'the main menu is not showing at boot');
assert.match(newer.camp.issue,NEWER_NOTE,'the campaign itself reports the newer save');
assert(visible(newer.title),`the title screen notice is visible: ${JSON.stringify(newer.title)}`);
assert.match(newer.title.text,NEWER_NOTE,'the notice names the newer version');
assert.equal(newer.title.w>200,true,`the notice has real width, got ${newer.title.w}`);
assert(!visible(newer.menu),'the hidden main menu shows nothing of its own');
assert.equal(newer.camp.stored,JSON.stringify(NEWER),'the newer save is kept byte for byte');
assert.deepEqual(JSON.parse(newer.camp.s),NORMAL,'the game still plays a fresh campaign, it does not adopt the newer save');
assert(newer.sheetOpen,'the Upgrades sheet still opens');
assert(visible(newer.sheet),'the Upgrades sheet still carries the message');
assert.match(newer.sheet.text,NEWER_NOTE,'the Upgrades message is unchanged');

// --- a normal v:2 save: nothing is shown anywhere ---
const normal=await boot(NORMAL);
assert.equal(normal.screen.s,'title','the normal save also boots to the title screen');
assert.equal(normal.screen.titleHidden,false,'the title screen is the one showing');
assert.equal(normal.camp.issue,'','a readable save raises no issue');
assert(absent(normal.title),`nothing is shown on the title screen: ${JSON.stringify(normal.title)}`);
assert(absent(normal.menu),'nothing is shown on the main menu');
assert(absent(normal.upsheet),'nothing is shown in the Upgrades sheet at boot');
assert.equal(normal.camp.stored,JSON.stringify(NORMAL),'the normal save is untouched');
assert(normal.sheetOpen,'the Upgrades sheet still opens');
assert(absent(normal.sheet),'the Upgrades sheet is empty when there is no issue');

console.log('PASS a newer save is announced on the title screen at boot and a normal one is not',JSON.stringify({title:newer.title.text.slice(0,32)+'…',normal:normal.title.text}));
