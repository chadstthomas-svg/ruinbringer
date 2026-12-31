// Every shader a fight needs is linked while the world loads. One built during
// play stops the picture for as long as the driver takes: about 200 ms here.
import {session} from './session.mjs';
import assert from 'node:assert/strict';

await session(async page=>{
  const late=await page.evaluate(async()=>{
    const G=window.__game;document.getElementById('go').click();
    while(G.state!=='play'||G.loading)await new Promise(r=>setTimeout(r,50));
    // The forms are linked in idle time, shortly after play starts.
    const {warmHeld}=await import('./js/creature.js');for(let n=0;!warmHeld.length&&n<100;n++)await new Promise(r=>setTimeout(r,100));
    const raf=window.requestAnimationFrame;window.requestAnimationFrame=()=>0;
    const keys=()=>new Set(G.renderer.info.programs.map(p=>p.cacheKey)), had=keys(), out=[];
    let s=12345;const random=Math.random;Math.random=()=>{s=s*16807%2147483647;return s/2147483647;};
    for(let i=0;i<240;i++){
      const p=G.player;p.hp=p.maxHp;p.en=100;G.yaw+=.012;G.mouse[0]=i%120<80;if(i%120===0)G.edge.m0=true;
      if(i%40===20){const near=b=>Math.hypot((b.x0+b.x1)/2-p.pos.x,(b.z0+b.z1)/2-p.pos.z),b=G.world.buildings.filter(b=>!b.down).sort((a,b)=>near(a)-near(b))[1];
        if(b){const c=p.pos.clone().set((b.x0+b.x1)/2,0,(b.z0+b.z1)/2);c.y=G.world.height(c.x,c.z);G.earthbreak(c,.8,p);}}
      G.frame(1/60);
      for(const k of keys())if(!had.has(k)){had.add(k);out.push([i,k.slice(0,60)]);}
      if(i%30===29)await new Promise(r=>setTimeout(r,0));
    }
    Math.random=random;window.requestAnimationFrame=raf;
    return {out,stumps:G.world.bases.slots.length};
  });
  console.log(JSON.stringify(late));
  assert(late.stumps>0,'nothing in the street broke, so this proved nothing');
  assert.deepEqual(late.out,[],'shaders were built in the middle of the fight');
  console.log('PASS no shader is built during a fight');
},{quality:'low',options:{scene:'downfall',army:true,god:true}});
