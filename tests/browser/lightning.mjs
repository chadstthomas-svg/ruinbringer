// Force the same storm on matched simulation ticks. Interrupt a live clash
// with a transformation so the trailing shock overlaps the next effect.
import {session} from './session.mjs';
import assert from 'node:assert/strict';
for(const quality of ['low','high']){
  await session(async page=>{
    const result=await page.evaluate(async()=>{
      await (await import('./js/devtools.js')).ready();
      const {rng}=await import('./js/util.js'), {Vector3}=await import('three'),g=__game;
      const render=g.pipe.render;
      const records=[];
      for(const dim of [false,true]){
        const b=document.getElementById('dim');
        b.checked=dim;b.dispatchEvent(new Event('change'));
        Math.random=rng(457);
        history.replaceState({},'','?duel=harbinger&range=110&seed=78');
        g.state='menu';await g.load('free',false);g.state='play';g.menu=false;
        const p=g.player,r=g.rival;
        const center=f=>f.emit(new Vector3());
        const pilot=f=>({mx:0,mz:0,aim:center(f)});
        g.input=()=>pilot(r);
        g.duel=null;r.brain={think:()=>pilot(p)};
        p.ai=false;
        const sample=[];
        g.pipe.render=()=>{};
        for(let i=0;i<18;i++)g.frame(1/30);
        p.aim=center(r);r.aim=center(p);
        p.fire(.96);r.fire(.96);
        let clash=false,shift=-1;
        for(let i=0;i<200;i++){
          if(g.clashS&&!clash){clash=true;shift=i+9}
          if(i===shift)p.transform(1);
          const capture=(clash&&i<=shift+5)||(p.morph&&Math.abs(p.morph.t-.55)<.043);
          g.pipe.render=capture?render:()=>{};
          if(capture){g.bolt=.75;g.flash=.8}
          g.frame(1/30);
          const u=g.pipe.fin.uniforms;
          if(capture)sample.push([i,!!g.clashS,!!p.morph,p.hp,r.hp,g.sky.u.uBolt.value,u.uFlash.value,u.uWhite.value]);
          if(p.form===1&&!p.morph)break;
        }
        g.pipe.render=render;
        records.push({dim,clash,shift,sample,hp:p.hp,energy:p.energy,form:p.form});
      }
      return {records,errs};
    });
    assert.deepEqual(result.errs,[]);
    const [a,b]=result.records;
    assert.ok(a.clash&&b.clash,JSON.stringify(a).slice(0,150));assert.equal(a.form,1);assert.equal(b.form,1);
    assert.ok(b.sample.some(r=>r[1]) && b.sample.some(r=>r[2]&&r[7]>0));
    assert.deepEqual(a.sample.map(r=>r.slice(0,5)),b.sample.map(r=>r.slice(0,5)));
    assert.ok(b.sample.every(r=>r[5]<=.04&&r[6]<=.07&&r[7]<=.035));
    assert.equal(a.hp,b.hp);assert.equal(a.energy,b.energy);
    console.log(quality,a.sample.length,'matched clash and growth frames, shift tick',a.shift,'ending HP',a.hp);
  },{quality,options:{body:'titan',place:'desert'},setup:p=>p.setViewportSize({width:800,height:450})});
}
