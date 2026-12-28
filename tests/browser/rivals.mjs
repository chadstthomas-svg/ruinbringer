// Roster-wide role cue check, including crosses in front of the HUD and
// behind the camera. Set RUIN_SCREENSHOTS to keep grayscale sample images.
import {session} from './session.mjs';
import assert from 'node:assert/strict';
const shots=process.env.RUIN_SCREENSHOTS;
await session(async page=>{
  await page.evaluate(async()=>{
    (await import('./js/devtools.js')).setup();
    const {Fighter}=await import('./js/combat.js');
    const {FORMS,PLANS}=await import('./js/creature.js');
    const {loadCast}=await import('./js/cast.js');
    const {markers}=await import('./js/markers.js');
    const g=__game,cam=g.camera,keys=Object.keys(PLANS);
    document.documentElement.style.filter='grayscale(1)';
    document.querySelector('#menu').hidden=true;
    document.querySelector('#hud').hidden=false;
    document.body.dataset.s='play';
    for (const key of keys)await loadCast(key,'low');
    window.loadSet=async id=>{
      g.state='menu';
      await g.load(id,true);
      for (const f of g.fighters) f.body.group.visible=false;
      const actors=keys.map(key=>new Fighter(g,key,{ai:true}));
      g.fighters.push(...actors);
      for(const f of actors)f.body.group.visible=false;
      g.sc.goal={type:'rival'};
      g.state='play';
      const spawn=g.world.spawn;
      const origin=spawn.clone().setY(g.world.height(spawn.x,spawn.z));
      const eye=origin.clone().setY(origin.y+55);
      cam.clearViewOffset();
      cam.position.copy(eye);
      cam.position.z-=180;
      cam.lookAt(eye);
      cam.updateMatrixWorld();
      const capture=(p,r,t)=>{
        for(const f of actors)f.body.group.visible=false;
        const [P,R]=[actors[p],actors[r]];
        g.player=P; g.rival=R;
        for (const f of [P,R]) {
          f.body.group.visible=true;
          f.spawn(origin,f===P?0:Math.PI);
          f.pos.x+=t*(f===P?-1:1)*65;
          f.pos.z+=f===P?-50:t===3?-260:25;
          f.sync(0);
        }
        g.hud();
        return [P,R];
      };
      window.checkSet=form=>{
        for (const f of actors){
          f.form=form;
          f.size(FORMS[f.key][form].sc);
          f.body.setForm(form);
          f.body.glowUp(2,1);
        }
        let views=0,off=0,covered=0;
        const errors=[];
        for(let p=0;p<9;p++) for(let r=0;r<9;r++) if(p!==r) {
          for(const t of [-1,0,1,3]){
            const [P,R]=capture(p,r,t);
            const e=document.querySelector('#marks .rival:not([hidden])');
            if(!e){errors.push([p,r,t,'missing']);continue;}
            const tag=e.firstElementChild;
            const label=tag.getBoundingClientRect(),anchor=e.getBoundingClientRect();
            const fallback=e.classList.contains('covered'), edge=e.classList.contains('off');
            if(edge)off++;
            if(fallback)covered++;
            const symbol=getComputedStyle(fallback?tag:e,'::before');
            if(symbol.display==='none'||symbol.backgroundImage==='none'||symbol.opacity!=='1')errors.push([p,r,t,'symbol']);
            if(label.left<0||label.top<(fallback?17:0)||label.right>innerWidth||label.bottom>innerHeight||tag.hidden)errors.push([p,r,t,'distance']);
            const cx=fallback?label.x+28:anchor.x+9, cy=fallback?label.y-8:anchor.y+9;
            for(const f of [P,R]){
              const head=f.body.b.head.getWorldPosition(f.pos.clone()).project(cam);
              if(head.z>1||head.z< -1)continue;
              const x=(head.x+1)*innerWidth/2,y=(1-head.y)*innerHeight/2;
              if(Math.hypot(cx-x,cy-y)<18)errors.push([p,r,t,'chevron on face']);
              if(x>=label.left && x<=label.right && y>=label.top && y<=label.bottom)errors.push([p,r,t,'distance on face']);
            }
            if(t===3&&!edge)errors.push([p,r,t,'behind']);
            views++;
          }
        }
        g.rival.boss=true;
        markers(g);
        if(document.querySelector('#marks .rival:not([hidden])'))errors.push('king');
        g.rival.boss=false;
        g.rival.dead=true;
        markers(g);
        if(document.querySelector('#marks i:not([hidden])'))errors.push('dead');
        g.rival.dead=false;
        return {id,form,views,off,covered,failures:errors.length,errors:errors.slice(0,5)};
      };
      window.rivalShot=()=>{
        const [p,r]=capture(0,keys.indexOf('lyra'),.63);
        r.pos.y+=38;
        r.pos.z-=80;
        r.sync(0);
        g.hud();
        g.world.cull(cam,p,g.renderer,[p,r]);
        g.pipe.render(g.scene,cam,g.fx);
      };
    };
  });
  for(const id of ['c2m2','c3m2']){
    await page.evaluate(id=>loadSet(id),id);
    for(const form of [0,3]){
      const result=await page.evaluate(n=>checkSet(n),form);
      console.log(JSON.stringify(result));
      assert.equal(result.views,288);
      assert(result.covered>0 && result.off>=72);
      assert.equal(result.failures,0);
      if(shots){
        await page.evaluate(()=>rivalShot());
        await page.screenshot({path:shots+'/rival-'+id+'-'+form+'.jpg',quality:88});
      }
    }
  }
});
