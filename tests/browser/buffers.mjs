// Exercise the real canvas, HDR, scaler and WebGL target lifecycle.
import {session} from './session.mjs';
import assert from 'node:assert/strict';
for(const quality of ['low','medium','high']){
  await session(async(page)=>{
    const sizes=await page.evaluate(async()=>{
      const g=__game,loop=g.loop.bind(g);
      (await import('./js/devtools.js')).setup();
      const records=[],r=g.renderer,p=g.pipe,gl=r.getContext();
      const check=ok=>{if(!ok)throw Error('buffer mismatch '+JSON.stringify(records.slice(-2)))};
      const measure=(w,h,k)=>{
        Object.defineProperties(window,{innerWidth:{value:w,configurable:true},innerHeight:{value:h,configurable:true}});
        const old=[...p.rts],area=p.w*p.h;let gone=0;
        old.forEach(t=>t.addEventListener('dispose',()=>gone++));
        g.res=k;window.dispatchEvent(new Event('resize'));
        const W=gl.drawingBufferWidth,H=gl.drawingBufferHeight;
        records.push([w,h,k,W,H,p.rts.length]);
        check(g.res===k&&p.w===W&&p.h===H&&p.sc.width===W&&p.sc.height===H);
        check(Math.abs(W*h-H*w)<Math.max(w,h));
        check(p.rts.length===4+Number(g.q.ao)+p.bl.length && p.bl.length<=6 && gone===(area===W*H?0:old.length));
        return W*H;
      };
      for(const [w,h] of [[1280,720],[1920,1080],[3840,2160],[390,844]]){
        const a=measure(w,h,1),b=measure(w,h,.75),c=measure(w,h,.5);
        check(a>b&&b>c);
      }
      measure(1280,720,1);
      const frame=g.frame;g.frame=()=>{};g.ft=16;g.fc=0;g.last=100;g.state='play';
      window.requestAnimationFrame=()=>0;
      const run=(n,ms)=>{for(let i=0;i<n;i++)loop(g.last+ms)};
      run(200,2100);check(g.res===1&&g.fc===0);
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      run(100,201);check(g.res===1&&g.fc===0);
      delete document.hidden;g.state='pause';run(100,201);check(g.res===1&&g.fc===0);
      g.state='play';run(18,201);check(g.res===.5);
      // Nothing here gets faster with fewer pixels, so the picture is handed back.
      run(400,201);check(g.res===1);run(900,15);check(g.res===1);
      g.frame=frame;
      return records;
    });
    assert.equal(sizes.length,13);console.log(quality,JSON.stringify(sizes.slice(0,12)));
  },{quality,setup:async page=>page.setViewportSize({width:854,height:480})});
}
