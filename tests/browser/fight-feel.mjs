// Power arrives in stages, a hidden rival shows an outline, lock-on holds it, and
// the camera keeps its distance from walls.
import {session} from './session.mjs';
import assert from 'node:assert/strict';
await session(async p=>{
  await p.evaluate(()=>document.getElementById('go').click());await p.waitForFunction(()=>__game.state==='play'&&!__game.loading);
  const r=await p.evaluate(()=>{
    const g=__game,P=g.player,R=g.rival,W=g.world,out={};g.loop=()=>{};g.freeLook=true;g.mx=innerWidth/2;g.my=innerHeight/2;g.god=true;
    R.brain.update=()=>({mx:0,mz:0,aim:P.pos.clone()});
    const run=(n,f)=>{for(let i=0;i<n;i++){P.hp=P.maxHp;R.hp=R.maxHp;f?.();g.frame(1/30)}};
    // one enormous collapse
    out.at=[...P.at];P.bank(P.at[1]*4);run(30*8);out.early=P.ripe;run(30*9);out.ripe=P.ripe;out.xp=P.xp;
    P.space(1);out.gap=[P.at[2]-P.xp,P.at[2]-P.at[1]];
    // rival hidden behind a building: count pixels the outline changes
    const b=W.buildings.filter(b=>b.left&&b.top>90&&b.x1-b.x0<70&&b.z1-b.z0<70).sort((a,b)=>Math.hypot(a.x0,a.z0)-Math.hypot(b.x0,b.z0))[0],x=(b.x0+b.x1)/2;
    const put=(f,x,z)=>{f.pos.set(x,W.height(x,z),z);f.vel.set(0,0,0);f.fling=null};
    const gl=g.renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
    const pixels=()=>{g.pipe.render(g.scene,g.camera,g.fx);const a=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a);return a};
    const diff=()=>{const m=g.ghost.mesh;m.visible=true;const a=pixels();m.visible=false;const c=pixels();m.visible=true;let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-c[i])>40)n++;return n/(w*h)};
    put(P,x-20,b.z0-90);put(R,x,b.z1+30);g.ct=null;g.yaw=Math.atan2(R.pos.x-P.pos.x,R.pos.z-P.pos.z);g.pitch=.1;run(20);out.hidden=diff();
    // lock-on turns to a rival that is behind, holds it, and lets go
    g.yaw+=2.6;g.edge.Tab=true;run(60);const want=()=>Math.abs(Math.atan2(Math.sin(g.yaw-Math.atan2(R.pos.x-P.pos.x,R.pos.z-P.pos.z)),Math.cos(g.yaw-Math.atan2(R.pos.x-P.pos.x,R.pos.z-P.pos.z))));
    out.held=[g.track,want(),!!document.querySelector('#marks .held')];g.edge.Tab=true;run(2);out.free=g.track;
    g.edge.Tab=true;run(2);R.dead=true;run(2);out.down=g.track;R.dead=false;
    // back against a wall
    const c=W.buildings.filter(b=>b.left&&b.top>110&&b!==W.near).sort((a,b)=>Math.hypot(a.x0,a.z0)-Math.hypot(b.x0,b.z0))[1];
    put(P,(c.x0+c.x1)/2,c.z1+16);g.yaw=0;g.pitch=.1;g.ct=null;let near=1e9;run(40,()=>{near=Math.min(near,g.camera.position.distanceTo(P.pos))});out.near=near/P.plan.h;
    return out;
  });
  assert.equal(r.early,false,'one collapse paid for a form at once');assert.equal(r.ripe,true);
  assert(r.at[1]>=1500&&r.at[2]>r.at[1]*1.8&&r.at[3]>r.at[2]*1.6,JSON.stringify(r.at));assert(r.gap[0]>=r.gap[1]*.55,'the next form follows at once');
  assert(r.hidden>.0008,'no outline for a hidden rival '+r.hidden);
  assert(r.held[0]&&r.held[1]<.12&&r.held[2],'lock-on did not hold '+r.held);assert.equal(r.free,false);assert.equal(r.down,false);
  assert(r.near>.7,'the camera closes in on the fighter '+r.near);
  console.log('PASS staged power, rival outline, lock-on and camera room',JSON.stringify(r));
},{view:[960,540],options:{scene:'clash',body:'titan'}});
