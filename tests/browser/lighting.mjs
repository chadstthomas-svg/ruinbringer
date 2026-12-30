// Compare the real beauty pass with only the small-fighter fill suppressed.
// RUIN_SCREENSHOTS holds optional inline proof sheets (left off, right on).
import {session} from './session.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const out=process.env.RUIN_SCREENSHOTS;
if (out)fs.mkdirSync(out,{recursive:true});
const report=[];
// js/lighting.js patches Three's shader chunks by exact string match and only
// console.warns when a patch stops matching, so capture that warning and keep it.
const unpatched=[];
for(const quality of ['low','high'])await session(async page=>{
  await page.evaluate(async()=>{
    (await import('./js/devtools.js')).setup();
    const G=__game,{Fighter}=await import('./js/combat.js');
    const {FORMS}=await import('./js/creature.js');
    const {loadCast}=await import('./js/cast.js');
    const {Vector3}=await import('three');
    const sc=G.scenario;
    let seed=2718;
    Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
    const round=x=>Math.round(x*100)/100;
    const material=new WeakMap();
    function fill(f,on){
      for(const obj of [f.body.mesh,...f.body.extras]){
        const m=obj.material;
        if (!material.has(m))material.set(m,{compile:m.onBeforeCompile,key:m.customProgramCacheKey,on:true});
        const old=material.get(m);
        if(old.on===on)continue;
        m.onBeforeCompile=on?old.compile:function(sh,...args){
          old.compile.call(this,sh,...args);
          const original=sh.fragmentShader;
          sh.fragmentShader=original.replace('outgoingLight += gain*min(', 'outgoingLight += 0.*gain*min(');
          if(original===sh.fragmentShader)throw Error('Could not isolate fighter fill');
        };
        m.customProgramCacheKey=on?old.key:()=>old.key.call(m)+'-without-fill';
        m.needsUpdate=true;old.on=on;
      }
    }
    function render(f,on){
      fill(f,on);
      const cam=G.camera,r=G.renderer,cv=r.domElement;
      G.world.cull(cam,G.player,r);
      for(const unit of G.fighters)if(unit.body)unit.body.detail(cam.position.distanceTo(unit.pos));
      r.shadowMap.needsUpdate=true;
      G.pipe.render(G.scene,cam,G.fx);
      const canvas=document.createElement('canvas');
      canvas.width=cv.width;canvas.height=cv.height;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(cv,0,0);
      return {canvas,p:ctx.getImageData(0,0,cv.width,cv.height).data};
    }
    const luma=(p,i)=>(54*p[i]+183*p[i+1]+19*p[i+2])/256;
    function delta(a,b){
      const w=a.canvas.width,A=a.p,B=b.p,N=A.length/4;
      let count=0,before=0,after=0,sumA=0,sumB=0,max=0,negative=0,clipped=0,edge=0;
      for(let i=0;i<A.length;i+=4){
        const y=luma(A,i),z=luma(B,i),d=z-y;
        sumA+=y;sumB+=z;
        if(Math.abs(d)<=4)continue;
        count++;before+=y;after+=z;
        max=Math.max(max,Math.abs(d));
        if(d<0)negative++;
        if(y<245&&z>=245)clipped++;
        const x=(i/4%w)/w;
        if(x<.08||x>.92)edge++;
      }
      return {count,before:round(before/(count||1)),after:round(after/(count||1)),
        frame:[round(sumA/N),round(sumB/N)],max:round(max),negative,clipped,edge};
    }
    window.testScene=async(id,city,images)=>{
      seed=2718;
      G.scenario=function(k){const s=sc.call(this,k);return city?{...s,city,seed:22}:s};
      Object.assign(G,{state:'menu',time:0,mx:innerWidth/2,my:innerHeight/2,keys:{},edge:{},
        mouse:[false,false,false],ct:null,over1:.32,camD:100,boltN:0});
      await G.load(id,false);
      G.state='play';G.freeLook=false;
      const P=G.player;
      P.roarT=1.2;
      const draw=G.pipe.render;
      try{G.pipe.render=()=>{};for(let i=0;i<30;i++)G.frame(1/30)}finally{G.pipe.render=draw}
      const cv=G.renderer.domElement;
      const views=[],sheet=document.createElement('canvas'),ctx=sheet.getContext('2d');
      const finals=id==='c3m2';
      sheet.width=900;sheet.height=(finals?6:3)*400;
      const compare=(f,yaw,name)=>{
        f.yaw=yaw;f.sync(0);f.body.group.updateMatrixWorld(true);
        const native=render(f,true);
        const control=!views.length?delta(native,render(f,true)):null;
        const disabled=render(f,false);
        fill(f,true);
        if(images){
          const p=f.center(new Vector3()).project(G.camera);
          const h=cv.height*.95,w=h*450/374;
          const x=Math.min(cv.width-w,Math.max(0,(p.x*.5+.5)*cv.width-w/2));
          const y=Math.min(cv.height-h,Math.max(0,(.5-p.y*.5)*cv.height-h/2));
          for(const [i,t] of [disabled,native].entries()){
            const top=views.length*400;
            ctx.fillStyle='#141925';ctx.fillRect(i*450,top,450,26);
            ctx.fillStyle='#fff';ctx.font='15px sans-serif';
            ctx.fillText(name+'  ·  '+(i?'Native':'Fill off'),i*450+10,top+18);
            ctx.drawImage(t.canvas,x,y,w,h,i*450,top+26,450,374);
          }
        }
        views.push({name,key:f.key,ai:f.ai,form:f.form,yaw:round(yaw),control:control?.count,
          ...delta(disabled,native)});
      };
      compare(P,0,'Kest · back');
      compare(P,Math.PI*.5,'Kest · profile');
      compare(P,Math.PI,'Kest · front');
      if(finals){
        // Freeze the same camera and street. Place the opponent at the
        // player's mark so the same exposure and distance can be inspected.
        const final=f=>{
          f.form=3;f.size(FORMS[f.key][3].sc);f.body.setForm(3);
          f.col.set(FORMS[f.key][3].col);f.body.u.uCol.value.copy(f.col);
          f.body.glowUp(2,.34);
        };
        final(P);compare(P,Math.PI*.86,'Kest · final');
        P.body.group.visible=false;
        await loadCast('lyra',JSON.parse(localStorage.getItem('ruin.opt')).quality);
        const R=new Fighter(G,'lyra',{ai:true,tint:0xff4a1c});
        G.fighters.push(R);R.spawn(P.pos,Math.PI);final(R);
        R.body.u.uAura.value=.35;R.body.glowUp(1,.75);
        compare(R,Math.PI,'Lyra · rival · final · aura');
        R.body.u.uHit.value=.7;
        compare(R,Math.PI*.8,'Lyra · rival · hit flash');
      }
      return {id,city:G.sc.city||city,name:G.sc.name,width:cv.width,height:cv.height,
        views,errors:window.errs.slice(),sheet:images?sheet.toDataURL('image/jpeg',.95):null};
    };
  });
  for(const [id,city] of [['c3m2'],['free','Los_Angeles'],['free','Barcelona'],['c2m2']]){
    const {sheet,...data}=await page.evaluate(([id,city,pics])=>testScene(id,city,pics),[id,city,!!out]);
    report.push({quality,...data});
    console.log(JSON.stringify(report.at(-1)));
    if(sheet)fs.writeFileSync(path.join(out,quality+'-'+(city||id)+'.jpg'),Buffer.from(sheet.split(',')[1],'base64'));
  }
},{quality,options:{body:'kest'},setup:async page=>{
  await page.setViewportSize({width:1280,height:720});
  page.on('console',m=>{const t=m.text();if(t.includes('Lighting shortcut not applied'))unpatched.push(quality+': '+t)});
}});
assert.equal(report.length,8);
for(const {views,id,errors,width,height} of report){
  assert.deepEqual(errors,[]);
  // The post-AA pass can move a few edge samples even on a repeat.
  // Use the entire frame as denominator so a sunlit, nearly unchanged
  // fighter doesn't turn a few filtered pixels into a large percentage.
  const pixels=width*height;
  assert(views[0].control<=pixels*.00001,'repeated render drifted');
  for(const v of views){
    assert.equal(v.edge,0,'street edge changed');
    assert.equal(v.clipped,0,'introduced new highlights');
    assert(v.negative<=pixels*.002&&v.after>=v.before,'significant darkening');
    if(id==='c3m2'&&v.form===0)assert(v.count>100&&v.after>v.before+4,'night readability');
  }
}
// The shortcut is a silent no-op if Three rewords a chunk, so fail loudly instead.
assert.deepEqual(unpatched,[],'lighting.js shader chunk patches did not apply');
