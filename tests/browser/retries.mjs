// Exercise ownership in real WebGL. Nothing in the renderer, FX or disposal
// path is stubbed. Reuse the retry scene loader directly to keep the world fixed.
import {session} from './session.mjs';
import assert from 'node:assert/strict';

await session(async page=>{
  await page.evaluate(async()=>{
    (await import('./js/devtools.js')).setup();
    const {dropOrb}=await import('./js/rays.js');
    const g=__game,fx=g.fx,make=fx.orb.bind(fx),counter=g.renderer.info;
    const check=(v,msg)=>{if(!v)throw Error(msg)};
    const owners=new Map(), totals={made:0,dropped:0,rendered:0,noiseDisposed:0};
    const noise=g.player.orb.material.uniforms.tNoise.value;
    noise.addEventListener('dispose',()=>totals.noiseDisposed++);
    function watch(o){
      const c={geometry:0,material:0,draws:0};
      check(!owners.has(o),'orb reused');
      check(o.material.uniforms.tNoise.value===noise,'unexpected noise map');
      owners.set(o,c);
      totals.made++;
      o.geometry.addEventListener('dispose',()=>c.geometry++);
      o.material.addEventListener('dispose',()=>c.material++);
      const render=o.onAfterRender;
      o.onAfterRender=function(...args){
        check(!c.geometry&&!c.material,'disposed orb submitted');
        ++c.draws;
        ++totals.rendered;
        return render.apply(this,args);
      };
      return o;
    }
    function released(o){
      const c=owners.get(o);
      check(o.parent===null && c.geometry===1 && c.material===1,'not released once '+JSON.stringify(c));
      dropOrb(o); // A second owner cleanup must be harmless.
      check(c.geometry===1 && c.material===1,'duplicate release');
      check(totals.noiseDisposed===0,'shared map released');
      owners.delete(o);
      totals.dropped++;
    }
    const draw=(...orbs)=>{
      const before=orbs.map(o=>owners.get(o).draws);
      g.pipe.render(g.scene,g.camera,fx);
      orbs.forEach((o,i)=>{
        const c=owners.get(o);
        check(o.parent===fx.scene && o.visible && c.draws>before[i],'effect missing after retry '+JSON.stringify(c));
      });
    };
    for(const f of g.fighters)watch(f.orb);
    fx.orb=color=>watch(make(color));
    window.retry=async(id,stage)=>{
      const old=[...owners.keys()];
      g.state='menu';
      await g.load(id,false);
      g.state='play';
      for(const o of old)released(o);
      const p=g.player,b=g.rival;
      check(owners.size===(b?2:1),'unexpected owners');
      const baseline=[counter.memory.geometries,counter.memory.textures,counter.programs.length];
      if(!stage)return baseline;
      const aim=p.pos.clone();
      aim.y+=470;aim.z+=60;
      const tick=(n,action={})=>{
        const input={mx:0,mz:0,aim,...action};
        for(let i=0;i<n;i++)p.update(1/30,input);
      };
      tick(22,{fire:true});
      check(p.charge>.06 && p.orb.visible,'no charge');
      if(b){
        check(b.machine,'expected machine');
        b.windup(b.pos,.75,6);
      }
      draw(p.orb,...(b?[b.orb]:[]));
      if(stage==='charge')return baseline;
      tick(1);
      check(p.beam && !p.orb.visible,'beam not released');
      for(let i=0;i<180 && p.beam;i++)tick(1);
      check(!p.beam,'beam never ended');
      tick(32,{bomb:true});
      check(p.bomb>.18 && p.orb.visible,'no held bomb');
      draw(p.orb);
      if(stage==='held')return baseline;
      tick(1);
      const s=g.shots.find(s=>s.kind==='bomb');
      check(s && s.orb!==p.orb && owners.has(s.orb),'no private bomb orb');
      g.stepCombat(1/60);
      check(g.shots.includes(s),'bomb lost on release');
      draw(s.orb);
      if(stage==='flight')return baseline;
      s.life=s.t; // Deterministic timeout still runs the real impact path.
      g.stepCombat(1/60);
      check(g.shots.length===0 && g.domes.some(d=>d.o===s.orb),'dome did not take over');
      g.stepCombat(1/60);
      draw(s.orb);
      if(stage==='expired'){
        for(let i=0;i<92;i++)g.stepCombat(1/60);
        check(!g.domes.length,'dome did not expire');
        released(s.orb);
      }
      return baseline;
    };
    window.endTest=()=>{
      g.clear();
      for(const o of owners.keys())released(o);
      return totals;
    };
  });
  const load=(id,stage)=>page.evaluate(([scene,state])=>retry(scene,state),[id,stage]);
  const check=rows=>{
    const steady=rows.slice(1);
    for(const r of steady)assert.deepEqual(r,steady[0],'no plateau '+JSON.stringify(rows));
    return steady[0];
  };
  const warm=[];
  for(let i=0;i<5;i++)warm.push(await load('c1m1'));
  console.log('Stock reloads',JSON.stringify(warm));
  check(warm);
  for(const scene of ['c1m1','c2m4']){
    const rows=[];
    for(const stage of ['charge','held','flight','dome','expired'])rows.push(await load(scene,stage));
    console.log('Warmup',scene,JSON.stringify(rows));
    const measured=[];
    for(let i=0;i<10;i++)measured.push(await load(scene,['flight','dome','expired'][i%3]));
    measured.push(await load(scene,'charge'));
    console.log('Retry baselines',scene,JSON.stringify(measured));
    check(measured);
  }
  const totals=await page.evaluate(()=>endTest());
  assert.equal(totals.made,totals.dropped);
  assert.equal(totals.noiseDisposed,0);
  assert(totals.rendered>0);
  console.log('PASS 20 retries, fighter and boss, with active shots and domes',totals);
},{mode:'camp',options:{mission:'c1m1'},setup:page=>page.setViewportSize({width:640,height:480})});
