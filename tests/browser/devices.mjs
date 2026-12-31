// A short fight on each kind of device the game has to run on. Frame times here
// come from emulation, so this checks that the game starts, picks a sensible
// preset, fits the screen, draws a picture and keeps running without errors.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {session} from './session.mjs';

const out=process.env.RUIN_SCREENSHOTS;
if(out)mkdirSync(out,{recursive:true});
const only=process.argv[3];
const DEVICES=[
  {name:'slow phone, portrait', view:[390,844], mobile:true, scale:3, slow:4, max:'medium'},
  {name:'slow phone, landscape', view:[844,390], mobile:true, scale:3, slow:4, max:'medium'},
  {name:'tablet', view:[1024,768], mobile:true, scale:2, slow:2, max:'medium'},
  {name:'no graphics chip', view:[1024,640], args:['--use-angle=swiftshader'], tier:'low', frames:8},
  {name:'4K desktop, high', view:[1920,1080], scale:2, quality:'high', tier:'high'},
];
for(const d of DEVICES.filter(d=>!only||d.name.includes(only))) {
  await session(async page=>{
    if(d.slow) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate',{rate:d.slow});
    const r=await page.evaluate(async frames=>{
      const G=window.__game, wait=ms=>new Promise(r=>setTimeout(r,ms));
      document.getElementById('go').click();
      while(G.state!=='play'||G.loading) await wait(50);
      window.requestAnimationFrame=()=>0; await wait(50);
      const time=G.time, times=[];
      for(let i=0;i<frames;i++) {
        G.player.hp=G.player.maxHp;
        if(i===2) { const p=G.player.pos; G.earthbreak(p.clone().set(p.x+40,G.world.height(p.x+40,p.z),p.z),1,G.player); }
        const at=performance.now(); G.frame(1/30); times.push(performance.now()-at);
        if(i%10===9) await wait(0);
      }
      const c=G.renderer.domElement, s=document.createElement('canvas'); s.width=s.height=32;
      const x=s.getContext('2d',{willReadFrequently:true}); G.frame(1/60); x.drawImage(c,0,0,32,32);
      const px=x.getImageData(0,0,32,32).data, lum=[]; for(let i=0;i<px.length;i+=4) lum.push(px[i]+px[i+1]+px[i+2]);
      const mean=lum.reduce((a,b)=>a+b)/lum.length;
      const box=c.getBoundingClientRect(), caps=(await import('./js/caps.js')).detectSync();
      return {tier:(await import('./js/caps.js')).gpuTier(caps),renderer:caps.renderer.slice(0,60),quality:G.qname??document.getElementById('quality').value,
        width:box.width,height:box.height,W:innerWidth,H:innerHeight,wide:document.scrollingElement.scrollWidth,pixels:c.width*c.height,
        moved:G.time>time||G.state==='play',touch:!!G.phone,mean,spread:Math.sqrt(lum.reduce((a,b)=>a+(b-mean)**2,0)/lum.length),ms:Math.round(times.sort((a,b)=>a-b)[times.length>>1])};
    },d.frames||60);
    if(out) await page.screenshot({path:`${out}/device-${d.name.replace(/\W+/g,'-')}.jpg`,quality:85});
    if(d.tier&&!d.quality) assert.equal(r.tier,d.tier,`${d.name}: starting preset for ${r.renderer}`);
    if(d.max) assert.notEqual(r.tier,'high',`${d.name}: starts on high`);
    assert.ok(Math.abs(r.width-r.W)<1&&Math.abs(r.height-r.H)<1,`${d.name}: picture ${r.width}x${r.height} in ${r.W}x${r.H}`);
    assert.ok(r.wide<=r.W,`${d.name}: page wider than the screen`);
    assert.ok(r.mean>15&&r.spread>8,`${d.name}: blank picture, mean ${r.mean} spread ${r.spread}`);
    assert.equal(r.touch,!!d.mobile,`${d.name}: touch controls ${r.touch?'shown':'missing'}`);
    console.log(`PASS ${d.name}: ${r.tier} preset suggested, ${(r.pixels/1e6).toFixed(1)} MP, ${r.ms} ms of game code a frame`);
  },{quality:d.quality||'low',mobile:!!d.mobile,view:d.view,scale:d.scale,args:d.args,options:{scene:'downfall',place:'city',army:true}});
}
