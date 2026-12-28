// Scripted replay of Ice Fault at the reported range. The viewport includes the HUD.
// Optional RUIN_SCREENSHOTS keeps the continuous captures. Use --quick for a short smoke.
import {session} from './session.mjs';
import {writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const dest=process.env.RUIN_SCREENSHOTS, quick=process.argv.includes('--quick');
const cases=quick?[['low',false,false]]:[['low',false,false],['low',true,true],['high',true,false],['high',false,true]];
for(const [quality,quiet,wall] of cases){
  const tag=[quality,quiet?'calm':'full',wall?'wall':'lane'].join('-');
  const dir=dest&&dest+'/'+tag;
  if(dir)mkdirSync(dir,{recursive:true});
  await session(async(page)=>{
    await page.evaluate(async wall=>{
      const g=__game;
      await (await import('./js/devtools.js')).ready();
      history.replaceState(null,'','?duel=hrimnar&range=43.532&seed=478');
      g.state='menu';await g.load('free',false);
      g.state='play';g.menu=false;g.duel=null;
      const p=g.player,r=g.rival,W=g.world;
      p.ai=false;
      const {Vector3}=await import('three'),{rng}=await import('./js/util.js');
      Math.random=rng(477);
      const face=f=>f.center(new Vector3());
      const look=()=>{const d=r.pos.clone().sub(p.pos);
        g.yaw=Math.atan2(d.x,d.z)+Math.asin(.32*p.plan.h/Math.max(10,d.length()));
        g.pitch=Math.atan2(p.pos.y+p.plan.h*1.21-r.pos.y-r.plan.h*.54,Math.max(10,d.length()))};
      const vis=id=>document.getElementById(id);
      for(const id of ['menu','title','help','end','pause'])vis(id).hidden=true;
      vis('hud').hidden=false;document.body.dataset.s='play';
      const ray=W.ray.bind(W);
      if(wall)W.ray=(o,d,l,...args)=>Math.min(18,ray(o,d,l,...args)); // controlled rear obstruction
      look();for(let i=0;i<60;i++)g.cam(1/30);
      g.levelTime=12;g.time=12;
      window.i=0;
      const command=()=>({mx:0,mz:0,aim:face(p),signature:i===0});
      r.brain={think:command};
      g.input=()=>({mx:i>35?1:0,mz:0,aim:face(r),run:i>35});
      const copy=document.createElement('canvas');copy.width=128;copy.height=72;
      const ctx=copy.getContext('2d',{willReadFrequently:true});
      const read=()=>{
        ctx.drawImage(g.renderer.domElement,0,0,128,72);
        const image=ctx.getImageData(0,0,128,72).data;
        let bright=0,sum=0;
        for(let n=0;n<image.length;n+=4){
          const l=.21*image[n]+.72*image[n+1]+.07*image[n+2];
          if(l>=244)bright++;sum+=l;
        }
        const u=g.pipe.fin.uniforms;
        return {t:g.levelTime,hp:p.hp,r:r.hp,bright:bright/9216,luma:sum/9216,range:p.pos.distanceTo(r.pos),
          camera:g.camD,exposure:g.pipe.exposure,flash:u.uFlash.value,white:u.uWhite.value,particles:g.fx.n,
          pulse:r.tech?.active?.pulse,lights:g.fx.lights.map(x=>x.l.intensity),shake:g.shakeA};
      };
      window.stepIce=()=>{look();g.frame(1/30);i++;return read()};
      window.checkFlash=(dim,idx)=>{
        for(const id of ['dim','clean']){
          const b=vis(id);b.checked=dim;b.dispatchEvent(new Event('change'));
        }
        // A fighter cannot transform mid-clash. Composite the actual shock, storm and
        // whiteout uniforms over one frozen battle pose, without changing damage.
        const phase=idx/12, intensity=1-phase;
        g.bolt=.55*intensity;g.white=.95*intensity;g.flash=1.3*intensity;
        g.imp={x:.4,y:.53,k:intensity,s:1};g.rush=intensity;g.rushC.copy(r.col);
        const hp=p.hp,previous=p.hitT;p.hitT=1;
        g.frame(0,true);
        const u=g.pipe.fin.uniforms,result={...read(),bolt:g.sky.u.uBolt.value,hurt:u.uHurt.value,edge:u.uFringe.value,hpStable:p.hp===hp};
        p.hitT=previous;return result;
      };
    },wall);
    const rows=[],times=[];
    for(let i=0;i<49;i++){
      const start=Date.now();
      const row=await page.evaluate(()=>stepIce());
      times.push(Date.now()-start);rows.push(row);
      if(dir)await page.screenshot({path:dir+'/'+String(i).padStart(4,'0')+'.jpg',quality:90});
    }
    const exposure=[];
    for(const dim of [false,true])for(let i=0;i<12;i++){
      exposure.push(await page.evaluate(([d,n])=>checkFlash(d,n),[dim,i]));
      if(dir)await page.screenshot({path:dir+'/'+(dim?'dim':'normal')+i+'.jpg',quality:88});
    }
    if(dir)writeFileSync(dir+'/frames.json',JSON.stringify({rows,exposure,times}));
    const peak=Math.max(...rows.map(r=>r.bright)), pulse=Math.max(...rows.map(r=>r.pulse??0));
    const summary={tag,peak,pulse,luma:Math.max(...rows.map(r=>r.luma)),range:rows[0].range,damage:rows[0].hp-rows.at(-1).hp,
      normal:exposure[0].luma,reduced:exposure[12].luma,frameMs:times.slice(10).reduce((a,b)=>a+b)/39};
    console.log(JSON.stringify(summary));
    assert.ok(pulse>=5&&summary.damage>0);assert.ok(peak<.6);
    for(const [i,row] of exposure.entries()){
      assert.ok(row.hpStable&&row.hurt>0);assert.equal(row.edge,i<12?1:0);
      if(i>=12)assert.ok(row.bolt<=.04&&row.white<=.035&&row.flash<=.07);
    }
    assert.deepEqual(await page.evaluate(()=>window.errs),[]);
  },{quality,options:{place:'desert',body:'orren',seed:478},setup:async page=>{
    await page.setViewportSize({width:960,height:540});
    await page.emulateMedia({reducedMotion:quiet?'reduce':'no-preference'});
  }});
}
