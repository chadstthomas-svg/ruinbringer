// Real menu and HUD with the game renderer, an emulated pad and isolated saves.
import {session} from './session.mjs';
import assert from 'node:assert/strict';
const sizes=[[1920,1080],[1440,900],[1366,768],[1280,720],[1024,768],[900,540],[800,600],[640,480],[390,844]];
const issues=[],shots=process.env.RUIN_SCREENSHOTS;
await session(async(p,ready)=>{
  const size=async(width,height)=>{
    await p.setViewportSize({width,height});
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>r())));
  };
  const shot=async name=>{if(shots)await p.screenshot({path:shots+'/'+name+'.jpg',quality:90})};
  const onscreen=selector=>p.locator(selector).evaluate(el=>{
    const r=el.getBoundingClientRect();
    return r.width>0 && r.height>0 && r.top>=0 && r.bottom<=innerHeight+.01 && r.left>=0 && r.right<=innerWidth+.01;
  });
  for (const [w,h] of sizes) {
    await size(w,h);
    if(!await onscreen('#go') || !await onscreen('#helpb')) issues.push([w,'Start or settings off screen']);
    if (![1920,1280,800].includes(w)) continue;
    await p.locator('#helpb').focus();
    await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.panel),'graphics');
    await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(()=>document.activeElement.id),'quality');
    for (const panel of ['graphics','sound','bindings','keyboard']) {
      const b=p.locator('[data-panel='+panel+']');
      await b.click();
      assert.equal(await b.getAttribute('aria-pressed'),'true');
      assert(await onscreen('#helpx'));
      if(panel==='graphics')assert(await onscreen('#quality'));
      await p.evaluate(()=>document.querySelector('.settings-body').scrollTop=4000);
      assert(await onscreen('#helpx'));
      assert(await onscreen('[data-panel=graphics]'));
      if(w===800 && panel==='graphics')await shot('settings-'+w);
    }
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(()=>document.activeElement.id),'helpb');
  }
  await size(800,600);
  await p.locator('#helpb').click();
  await p.locator('#quality').selectOption('medium');
  await p.waitForFunction(()=>document.querySelector('#quality')?.value==='medium' && window.__game?.player && !__game.loading);
  await ready();
  assert(await onscreen('#quality'));
  assert.equal(await p.evaluate(()=>document.activeElement.id),'quality');
  await p.locator('#helpx').click();
  assert(await p.locator('[data-m=c1m1]').getAttribute('aria-pressed')==='true');
  assert.equal(await p.locator('[data-b=lyra]').getAttribute('aria-pressed'),'true');
  await p.evaluate(async()=>{
    (await import('./js/devtools.js')).setup();
    const nav=document.getElementById('help');
    document.getElementById('helpb').click();
    const pad=window.__pad;
    pad.b=[true,false];pad.o=[];pad.step='';
    pad.nav(nav);
    if(document.activeElement.id!=='quality')throw Error('Pad selection did not focus quality');
    pad.b=[false,true];
    if(pad.nav(nav)!=='back')throw Error('Pad could not back out');
    document.getElementById('helpx').click();
  });
  console.log('PASS settings and launch controls, all nine sizes, keyboard, virtual pad and quality reload');

  const roster = await p.evaluate(async()=>{
    const {PLANS}=await import('./js/creature.js');
    const keys=Object.keys(PLANS);
    const result=[];
    for (const key of keys) {
      document.querySelector('[data-b='+key+']').click();
      const plan=PLANS[key];
      if(document.querySelector('[data-b='+key+']').getAttribute('aria-pressed')!=='true') throw Error(key);
      for(const stat of ['run','hp','melee','air']){
        const el=document.querySelector('[data-stat='+stat+']');
        if(stat==='air' && !plan.fly) {
          if(el)throw Error('Flying stat on '+key);
          continue;
        }
        const value=parseFloat(el.querySelector('b').textContent);
        const pct=parseFloat(el.querySelector('i').style.getPropertyValue('--v'));
        const top=Math.max(...keys.map(k=>PLANS[k][stat]||0));
        if(value!==plan[stat] || pct<=0 || pct>100 || Math.abs(pct-value/top*100)>.001)throw Error(key+' '+stat+' '+value+' '+pct);
        result.push([key,stat,value,pct]);
      }
    }
    return result;
  });
  assert.equal(new Set(roster.map(x=>x[0])).size,9);
  console.log('PASS',roster.length,'numeric stats and 9 movement labels');
  await p.evaluate(async()=>{
    const g=__game, P=g.player, {BOOK}=await import('./js/techniques.js');
    document.getElementById('menu').hidden=true;
    document.getElementById('hud').hidden=false;
    document.body.dataset.s='play';
    g.sc.goal={type:'rival'};g.sc.time=300;
    g.rival={title:'The Hollow King',machine:true,parts:[],hp:80,maxHp:100,what:'weapons',left:3,
      center(q){return q.copy(window.target).setY(target.y-34);}};
    g.prac=true;g.chain.reset();g.chain.add(30);g.callN='Continental Rift';g.callT=g.time+30;
    g.levelTime=20;P.hits=6;P.hitsT=1;P.hitDmg=100;P.energy=4;P.form=3;
    P.tech={attackCd:3,specialCd:0};
    for (const id of ['toast','combo','keys','rush']) document.getElementById(id).classList.add('on');
    let style=document.createElement('style');
    style.textContent='*{transition:none!important;animation:none!important}';
    document.head.append(style);
    window.readHud=(pad,key,combo)=>{
      P.key=key;
      P.form=3;
      g.chain.reset();g.chain.add(combo ? 180 : 0);
      g.callT=combo ? g.time+30 : 0;
      P.hitsT=combo ? 1 : 0;
      document.body.classList.toggle('pad',pad);
      window.__pad.active=pad;
      g.toast('Free Rampage','Destroy the city, fight a rival and practice your techniques.');
      window.target=P.pos.clone().set(0,1-300/innerHeight,.995).unproject(g.camera);
      g.hud();
      const q=s=>document.querySelector(s), rect=s=>q(s).getBoundingClientRect();
      const layers=['.goal','#rivalbar','#toast','#ring','#clock','.me','#tech','#combo','#rush','#keys','#padkeys','#marks i span'];
      const visible=layers.filter(s=>rect(s).width>0 && +getComputedStyle(q(s)).opacity>0);
      const fail=[];
      for(const [i,s] of visible.entries()){
        const a=rect(s);
        if(a.x<-.5||a.y<-.5||a.right>innerWidth+.5||a.bottom>innerHeight+.5)fail.push('outside '+s);
        for(const t of visible.slice(i+1)){
          const b=rect(t);
          const dx=Math.min(a.right,b.right)-Math.max(a.left,b.left);
          const dy=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
          if(dx>.5&&dy>.5)fail.push(s+' overlaps '+t+' '+Math.round(dx)+'x'+Math.round(dy));
        }
      }
      if (!visible.includes('#marks i span'))fail.push('missing distance');
      const m=rect('#marks i');
      if(Math.abs(m.x+m.width/2-innerWidth/2)>.6 || Math.abs(m.y+m.height/2-150)>.6)fail.push('aim shifted');
      for(const [id,status] of [['#tattack','3 s'],['#tspecial','Low energy']]){
        const s=q(id+' small'), b=q(id+' b');
        if(!s.offsetWidth||s.textContent!==status||b.scrollWidth>b.clientWidth+1)fail.push('unreadable '+id);
      }
      return fail;
    };
    window.keys=Object.keys(BOOK);
  });
  let cases=0;
  for(const [w,h] of sizes) {
    await size(w,h);
    const result=await p.evaluate(()=>{
      const fail=[];
      for(const pad of [true,false])for(const combo of [false,true])for(const key of window.keys) {
        const errors=readHud(pad,key,combo);
        if(errors.length)fail.push([pad,key,combo,...errors]);
      }
      return {fail,n:window.keys.length*4};
    });
    cases+=result.n;
    if(result.fail.length)issues.push([w,result.fail.length,result.fail.slice(0,2)]);
    if([390,800,1280].includes(w))await shot('combat-'+w);
  }
  console.log('HUD layouts',cases,JSON.stringify(issues));
  assert.equal(issues.length,0);
  assert.equal(cases,324);

  // A previous release may have saved unknown character or city IDs, a
  // difficulty stored as text, corrupt scores, or an incomplete object.
  const restore=async(opt,best)=>{
    await p.evaluate(([o,b])=>{
      localStorage.setItem('ruin.opt',JSON.stringify(o));
      localStorage.setItem('ruin.best',JSON.stringify(b));
    },[opt,best]);
    await p.reload();
    await ready();
    return p.evaluate(()=>({
      opt:JSON.parse(localStorage.getItem('ruin.opt')),
      key:__game.player.key,scene:__game.sc.id,diff:__game.diff,armor:__game.armor,
      bad:!!document.querySelector('#scenes #not-a-score'),
      scores:[...document.querySelectorAll('#scenes [data-s] small')].map(el=>el.parentElement.dataset.s)
    }));
  };
  await size(800,600);
  const damaged=await restore({
    body:'retired',quality:'low',mode:'free',scene:'free',place:null,diff:7,
    vol:-1,mus:'broken',sens:6,seed:0,army:false,prac:'false',inv:true
  },{free:'<i id="not-a-score"></i>',clash:-50,downfall:4100,sands:{}});
  assert.deepEqual([damaged.key,damaged.scene,damaged.diff,damaged.armor],['titan','free',1,1]);
  assert.equal(damaged.bad,false);
  assert.deepEqual(damaged.scores,['downfall']);
  for(const [k,v] of Object.entries({place:'city',diff:1,vol:0,mus:.7,sens:2.5,seed:0,army:false,prac:false,inv:true})) {
    assert.equal(damaged.opt[k],v,k);
  }
  const valid={body:'kest',quality:'low',mode:'free',scene:'free',place:'city:Berlin',diff:2,seed:169,
    vol:.35,mus:0,sens:1.7,clean:true,dim:true,army:false,riv:false,inv:true,god:true,prac:true};
  const legacy=await restore({...valid,diff:'2'},'unknown');
  for(const [k,v] of Object.entries(valid))assert.equal(legacy.opt[k],v,k);
  assert.deepEqual([legacy.key,legacy.scene,legacy.diff,legacy.armor],['kest','free',1.35,1.45]);
  assert.deepEqual(legacy.scores,[]);
  const old=await restore({body:'constructor',quality:'toString',seed:19,scene:'c4m4',mode:'free',diff:0},[]);
  assert.equal(old.key,'titan');
  assert.equal(old.scene,'random');
  assert.equal(old.opt.quality,'medium');
  assert.equal(old.opt.diff,0);
  assert.equal(old.diff,.7);
  console.log('PASS stale options, all difficulty presets and damaged high scores');
},{mode:'camp',options:{body:'lyra',mission:'c1m1'}});
