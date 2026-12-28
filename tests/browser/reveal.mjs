// In Playwright Edge, exercise the actual chase camera, animated skeletons and WebGL depth passes.
import {session} from './session.mjs';
import {writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
for(const quiet of [true,false]){
  await session(async(page)=>{
    const out=await page.evaluate(async quiet=>{
      await (await import('./js/devtools.js')).ready();
      const T=await import('three'),{Fighter}=await import('./js/combat.js'),{FORMS}=await import('./js/creature.js'),
        {loadCast}=await import('./js/cast.js'),{growAt}=await import('./js/ascent.js');
      const g=__game, c=g.camera, w=g.world,r=g.renderer, ray=w.ray.bind(w);
      g.player.dispose();g.state='play';g.fighters=[];g.rival=null;
      const aim=new T.Vector3(), snapshots={}, sizes=[],v=new T.Vector3(),unit=new T.Vector3(0,1,0);
      let start=0,finish=0,delta=0,roll=0,calls=0,casts=0,changes=0,disposals=0;
      const ortho=new T.OrthographicCamera(-140,140,140,-140,1,900),rt=new T.WebGLRenderTarget(256,256);
      const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
      const pixels=(e,mat)=>{
        e.material=mat; mat.side=T.DoubleSide;
        r.setRenderTarget(rt);r.setClearColor(0,0);r.clear();
        r.render(e,ortho);
        const px=new Uint8Array(256*256*4);
        r.readRenderTargetPixels(rt,0,0,256,256,px);r.setRenderTarget(null);
        return px;
      };
      for(const k in FORMS){
        await loadCast(k,'low');
        for(const wall of [false,true]){
          const f=g.player=new Fighter(g,k,{});g.fighters=[f];f.spawn(w.spawn,0);
          const h=f.plan.h,dt=1/60,body=f.body;
          g.yaw=.31;g.pitch=.14;g.ct=null;g.camD=h*1.6;
          w.ray=(o,d,l)=>wall?Math.min(26,l):l;
          const angle=()=>c.getWorldDirection(v).clone();
          const dist=(a,b)=>a.angleTo(b)*180/Math.PI;
          for(let n=1;n<=3;n++){
            const m={n,from:f.sc,to:FORMS[k][n].sc,t:0};
            f.morph=null;g.shakeA=0;
            for(let i=0;i<45;i++)g.cam(dt);
            let prev=angle();
            f.morph=m;
            for(let i=1;i<198;i++){
              m.t=i/198;
              if(wall && i>55 && i<120)g.yaw+=.007;
              if(i===110){body.setForm(n);f.form=n}
              const t=Math.min(1,Math.max(0,(m.t-.5)/.16));
              f.size(m.from+(m.to-m.from)*t*t*(3-2*t));
              body.animate(dt,{morph:m,time:g.time,move:0,run:0,air:f.air,fwd:0,turn:0,aimYaw:0,aimPitch:0,
                charging:0,firing:0,melee:0,wind:0,grab:0,rush:0,stag:0,stomp:0,bomb:0,power:0,roar:0,dead:false,hit:0});
              body.group.updateMatrixWorld(true);
              if(i>=110)body.extras[n-1].material.userData.grow.value=growAt(m.t);
              g.time+=dt;g.shakeA=.5;g.cam(dt);
              const dir=angle(),jump=dist(dir,prev);
              if(i===1)start=Math.max(start,jump);
              delta=Math.max(delta,jump);
              roll=Math.max(roll,Math.abs(unit.clone().applyQuaternion(c.quaternion).dot(v.set(Math.cos(g.yaw),0,-Math.sin(g.yaw)))));
              if(!Number.isFinite(dir.x+dir.y+dir.z+g.aim.length()))throw Error(k+' invalid camera');
              if(!wall && !quiet && ['kest','orren','lyra','astral','vespera','hrimnar'].includes(k) && n===3 && [67,119,159].includes(i)){
                const {framePortrait}=await import('./js/preview.js'),{U}=await import('./js/util.js');
                U.uCut.value.set(f.pos.x,f.pos.y+f.plan.h*.5,f.pos.z,40*f.sc);
                U.uIn.value.z=-1; framePortrait(g,false,U.uCut.value,U.uIn.value);r.shadowMap.needsUpdate=true;
                g.pipe.render(g.scene,c,g.fx);snapshots[k+'-'+i]=r.domElement.toDataURL('image/jpeg',.88).split(',')[1];
              }
              prev=dir;
            }
            f.morph=null;g.cam(dt);finish=Math.max(finish,dist(angle(),prev));calls++;
            const e=body.extras[n-1],mat=e.material,d=e.customDepthMaterial;
            d.addEventListener('dispose',()=>disposals++);
            if(!wall && quiet){
              body.shade(true);
              const pos=f.pos.clone();pos.y+=f.plan.h*.55;
              ortho.position.copy(pos).add(v.set(142,355,220));ortho.lookAt(pos);ortho.zoom=104/f.plan.h;ortho.updateProjectionMatrix();
              body.u.wing.value.set(0,0);
              const reference=pixels(e,depth);
              for(const t of [.56,.75,.945]){
                mat.userData.grow.value=growAt(t);
                const actual=pixels(e,d);let diff=0,filled=0;
                for(let i=0;i<reference.length;i+=4){
                  const a=actual[i+3]!==0,b=reference[i+3]!==0;
                  if(a)filled++;if(a!==b)diff++;
                }
                if(t===.945&&diff>2)throw Error(k+n+' full mismatch '+diff);
                if(t===.56&&diff>2)changes++;
                sizes.push([k,n,t,filled,diff]);casts++;
              }
              e.material=mat;body.shade(false);
            }
          }
          f.dispose();
        }
      }
      depth.dispose();rt.dispose();w.ray=ray;
      return {quiet,start,finish,delta,roll,calls,casts,changes,disposals,sizes,snapshots,errs:window.errs};
    },quiet);
    const {sizes,snapshots,...summary}=out;
    console.log(JSON.stringify(summary));
    const dest=process.env.RUIN_SCREENSHOTS;
    if(dest){
      mkdirSync(dest,{recursive:true});
      if(sizes.length)writeFileSync(dest+'/casts.json',JSON.stringify(sizes));
      for(const [name,image]of Object.entries(snapshots))writeFileSync(dest+'/'+name+'.jpg',Buffer.from(image,'base64'));
    }
    assert.equal(out.calls,54);assert.equal(out.disposals,54);
    assert.ok(out.start<5&&out.finish<5);assert.deepEqual(out.errs,[]);
    if(quiet){assert.ok(out.roll<.0001&&out.delta<.5);assert.equal(out.casts,81);assert.equal(out.changes,27)}
  },{setup:async page=>{await page.setViewportSize({width:900,height:506});await page.emulateMedia({reducedMotion:quiet?'reduce':'no-preference'})}});
}
