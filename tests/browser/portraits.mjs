// Visibility sweeps use live skeletons, culling lists and structural cells.
// Set RUIN_SCREENSHOTS to an output directory to keep sample views.
import {session} from './session.mjs';
import assert from 'node:assert/strict';
const shots=process.env.RUIN_SCREENSHOTS, quiet=process.argv.includes('--quiet');
const errors=[];
await session(async(page)=>{
  await page.evaluate(async()=>{
    (await import('./js/devtools.js')).setup();
    const {Vector3,Ray,Box3,Matrix4}=await import('three'), {wallSweep}=await import('./js/clearance.js');
    const {framePortrait}=await import('./js/preview.js'),{U}=await import('./js/util.js');
    const {PLANS}=await import('./js/creature.js');
    const g=__game, cam=g.camera, v=new Vector3(), b=new Box3(), m=new Matrix4(), ray=new Ray();
    window.roster=Object.keys(PLANS);
    window.inspectView=(time,reveal=false)=>{
      const w=g.world, p=g.player, checks=[];
      g.time=time;
      if(reveal){p.morph={n:1,t:time,from:1,to:1.1};g.state='play';}
      else {p.morph=null; g.state='menu';}
      g.cam(0);
      const targets=['head','chest','armL','armR'].map(k=>p.body.b[k].getWorldPosition(new Vector3()));
      const eye=cam.position;
      const rect=s=>document.querySelector(s).getBoundingClientRect();
      const panel=rect('.pick'), bottom=rect('.stage').top;
      for(const [i,t] of targets.entries()) {
        v.copy(t).project(cam);
        const x=(v.x+1)*innerWidth/2,y=(1-v.y)*innerHeight/2;
        if(!reveal && (x<8 || y<6 || x>innerWidth-8 || y>bottom-6 ||
          (x>=panel.left && x<=panel.right && y>=panel.top && y<=panel.bottom))) {
          checks.push('bone '+i+' outside at '+Math.round(x)+'/'+Math.round(y));
        }
        if(reveal && i<2 && (Math.abs(v.x)>1 || Math.abs(v.y)>1)) checks.push('cropped reveal '+i);
      }
      if(!reveal) {
        const selected=document.querySelector('#bodies [aria-pressed=true]');
        if(selected.dataset.b!==p.key || selected.scrollWidth>selected.clientWidth+1) checks.push('roster mismatch');
      }
      const flags=w.props.map(q=>q.mesh.M[q.i*16+15]);
      let omitted=0;
      const cull=w.cull;
      w.cull=function(...args){
        for(let i=0;i<w.props.length;i++) {
          const q=w.props[i], a=q.mesh.M, o=q.i*16;
          if(!a[o+15]) { if(flags[i]) omitted++;continue; }
          const range=eye.distanceTo(p.pos)+p.plan.h+q.mesh.rad*q.s;
          if(Math.abs(a[o+12]-p.pos.x)>range || Math.abs(a[o+14]-p.pos.z)>range)continue;
          if(!q.mesh.geo.boundingBox)q.mesh.geo.computeBoundingBox();
          b.copy(q.mesh.geo.boundingBox).applyMatrix4(m.fromArray(a,o));
          for(const t of targets){
            ray.origin.copy(eye);
            ray.direction.subVectors(t,eye).normalize();
            if(ray.intersectBox(b,v) && v.distanceTo(eye)<t.distanceTo(eye))checks.push('prop '+q.name);
          }
        }
        return cull.apply(this,args);
      };
      U.uIn.value.z=-1;U.uCut.value.w=0;
      try {framePortrait(g,!reveal,U.uCut.value,U.uIn.value);} finally {w.cull=cull;}
      if (w.props.some((q,i)=>q.mesh.M[q.i*16+15]!==flags[i]))checks.push('instance left hidden');
      for(const t of targets.slice(0,2)){
        const hit={};
        if(wallSweep(w,eye,t,0,hit)<1 && U.uIn.value.z<0)checks.push('unmasked building');
      }
      return {checks,omitted,eye:eye.toArray()};
    };
    window.testPalm=()=>{
      const w=g.world,p=g.player;
      const prop=w.props.find(q=>/^tree|palm/.test(q.name)&&q.mesh.M[q.i*16+15]);
      if(!prop)return null;
      const a=prop.mesh.M,off=prop.i*16,copy=a.slice(off,off+16);
      const head=p.body.b.head.getWorldPosition(new Vector3());
      const cut=inspectView(.77,true);
      const middle=head.clone().lerp(cam.position,.5);
      prop.mesh.geo.boundingBox.getCenter(v).applyMatrix4(m.fromArray(a,off));
      a[off+12]+=middle.x-v.x;a[off+13]+=middle.y-v.y;a[off+14]+=middle.z-v.z;
      const through=inspectView(.77,true);
      a.set(copy,off);prop.mesh.dirty=true;
      p.morph=null;g.state='menu';
      return {before:cut.omitted,after:through.omitted,errors:through.checks};
    };
  });
  let samples=0,reveals=0,masked=0,palms=0;
  const roster=await page.evaluate(()=>window.roster);
  for(const scene of ['c1m1','c2m1']){
    if(scene==='c2m1')await page.evaluate(async()=>{__game.state='menu';await __game.load('c2m1',true);});
    for(const key of roster){
      await page.evaluate(key=>document.querySelector('[data-b='+key+']').click(),key);
      await page.waitForFunction(key=>__game.player.key===key,key);
      for(const [width,height] of [[1280,720],[800,600],[390,844]]){
        await page.setViewportSize({width,height});
        const result=await page.evaluate(()=>{
          const g=__game;
          g.resize();g.state='menu';g.player.morph=null;
          const menu=[2,8,13,26,40,52].map(t=>[t,inspectView(t)]);
          // Settle the normal chase for this spawn, as it would have done
          // before earning a transform. The last test may be in another city.
          g.state='play';
          for(let i=0;i<120;i++)g.cam(1/60);
          const film=[.15,.42,.53,.57,.77,.94].map(t=>[t,inspectView(t,true)]);
          const palm=innerWidth===1280 && ['lyra','titan'].includes(g.player.key) ? testPalm() : null;
          g.player.morph=null;g.state='menu';
          return {menu,film,palm};
        });
        samples+=result.menu.length;
        reveals+=result.film.length;
        for(const [t,view] of [...result.menu,...result.film]){
          masked+=view.omitted;
          if(view.checks.length)errors.push([scene,key,width,t,view.checks]);
        }
        if(quiet && result.film.some(([,v])=>!v.eye.every((x,i)=>Math.abs(x-result.film[0][1].eye[i])<.001)))errors.push([scene,key,width,'quiet movement']);
        if(result.palm){
          palms++;
          if(result.palm.after<1 || result.palm.errors.length)errors.push([scene,key,width,result.palm]);
        }
        if(shots && (key==='lyra'||key==='titan') && width!==800){
          await page.evaluate(()=>{__game.time=13;__game.frame(.033);});
          await page.screenshot({path:shots+'/'+scene+'-'+key+'-'+width+'.jpg',quality:88});
        }
      }
    }
  }
  console.log(JSON.stringify({samples,reveals,masked,palms,failures:errors.length,errors:errors.slice(0,14)}));
  assert.equal(samples,324);
  assert.equal(reveals,324);
  assert(palms>=1);
  assert.equal(errors.length,0);
},{mode:'camp',options:{body:'lyra',mission:'c1m1'},setup:p=>p.emulateMedia({reducedMotion:quiet?'reduce':'no-preference'})});
