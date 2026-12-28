// One timed score drives contacts, telegraphs, gestures, the training stage and glTF.
import {Vector3} from 'three';
const v=(...a)=>new Vector3(...a), up=v(0,1,0);
export const height={orren:19,kest:16,lyra:18};
export const pacing=Object.fromEntries(Object.entries({
 titan:[.37,1.86,.48,1.62],astral:[.42,1.48,.43,2.08],harbinger:[.33,1.55,.25,2.32],
 orren:[.29,1.62,.22,2.26],kest:[.21,1.37,.17,1.82],lyra:[.31,1.79,.41,2.17]
}).map(([k,[a,b,c,d]])=>[k,{attack:{wind:a,duration:b},special:{wind:c,duration:d}}]));
export function lineage(row){
 return {
 titan:[
 row('Cinderjaw','Tailbreaker','Spit a molten boulder that bursts on impact.','Whip the tail through a circle and knock enemies away.'),
 row('Kiln Shot','Furnace Spin','The impact leaves two burning pulses.','Sweep away incoming rounds and release a second wave.'),
 row('Fault Maw','Crater Wheel','Lava vents open on both sides of the impact.','A wider sweep destroys rounds and flings rivals skyward.'),
 row('Caldera Break','Worldfall','The three vents finish in a volcanic launch.','Smash a crater, clear hostile fire and send out a third shockwave.')],
 astral:[
 row('North Star','Skyfall','Pierce a line of enemies with a stellar lance.','Call down two stars on visible targets.'),
 row('Twin Ray','Star Shower','A second lance follows, slows rivals and delays army fire.','Three stars strike. The last restores 6 energy on a hit.'),
 row('Zenith','Constellation','Three lances pierce the line and finish in a flare.','Four stars seek different targets, then linked light burns the spaces between them.'),
 row('Daybreak','Last Light','Four lances finish with a solar detonation.','Five stars converge. A sixth impact launches enemies at the focus.')],
 harbinger:[
 row('Razor Gate','Mirror Array','Sweep a vertical plasma edge across the target.','An orbiting screen erases incoming shots before it discharges.'),
 row('Crosscut','Return Signal','Two blades cut a cross and slow enemies.','Reflect incoming fire and pulse at the end.'),
 row('Eclipse Grid','Dark Relay','Three intersecting blades close across a wider area.','Reflected bolts seek their sender and each return restores energy.'),
 row('Null Divide','Event Mirror','Four blades close, then a fifth cut tears the centre open.','Amplify returned fire and add captured power to the final pulse.')],
 orren:[
 row('Knuckle Bell','Quiet Vow','Strike the air and drive a sonic ring through a line.','Store 55% of incoming damage during the vow. Ring it back at close range.'),
 row('Twin Peal','Copper Vow','Two punches send overlapping rings that slow foes.','Store 65% of incoming damage and heal from the stored force.'),
 row('Belfry','Bronze Vow','Three resonant blows stagger a wide line and launch rivals.','Store 75%, heal, and release a second toll.'),
 row('Heaven Knocks','Silence Breaks','Four rings break across the lane, then a giant bell strikes the far end.','Store 90%, heal, and launch enemies with a second, wider toll.')],
 kest:[
 row('Sparkskip','False Start','A spark jumps between two targets, or hits one twice.','Dodge strikes and launches as two lightning doubles attack.'),
 row('Live Wire','Slipstream','Three jumps slow rival movement and delay army fire.','Three doubles strike from alternating sides. Hits recharge energy.'),
 row('Chain Run','Relay Rush','Four jumps reach farther. The last bursts on contact.','Four doubles close from the flanks. The final one launches its target.'),
 row('Circuit Break','Thousand Miles','Five jumps close the circuit with a thunderclap.','Five doubles surround the target before a final lightning strike.')],
 lyra:[
 row('Sickle Moon','Silk Snare','Throw a crescent that cuts again on its way back.','Thread a silk trap that slows, then cuts twice.'),
 row('Twin Moons','Rose Knot','A mirrored blade widens both cuts and slows targets.','A third pulse draws prey to the knot.'),
 row('Harvest Arc','Night Loom','Three blades shear the lane. The return heals on contact.','Four pulses pull prey and consume incoming shots.'),
 row('Moon Requiem','Midnight Unravels','Four crescents return through the target and release a healing flare.','Five pulses weave a cocoon. The silk snaps and launches its captives.')]
 }
}
// Skill positions are in world metres. Resolve cover once, then leave a readable
// marker behind even if the caster turns or the victim dodges during the windup.
export function score(f,A,api){
 const {seek,center,reachOf}=api,n=A.form,k=f.key,z=A.kind==='attack',p=center(f);
 Object.assign(A,pacing[k][A.kind]);
 const reach=k==='astral'?450:k==='kest'?305+32*n:310;
 const locks=seek(f,A,reach);
 const aim=locks[0]?.p.clone()||A.origin.clone().addScaledVector(A.dir,Math.max(26,Math.min(reach,A.origin.distanceTo(A.target))));
 const shot=aim.clone().sub(A.origin),length=shot.length();
 if(length>1&&!locks.length){
  const d=shot.clone().normalize();
  const len=reachOf(f.G.world,A.origin,d,length);
  aim.copy(A.origin).addScaledVector(d,Math.min(length,len));
 }
 aim.y=Math.max(aim.y,f.G.world.height(aim.x,aim.z)+3);
 const self=!z&&['titan','harbinger','orren'].includes(k);
 A.target.copy(self?p:aim);A.focus=aim;A.locks=locks;A.self=self;
 const F=A.forward=aim.clone().sub(A.origin).normalize();
 if(F.lengthSq()<.1)F.copy(A.dir);
 A.side=v().crossVectors(up,F).normalize();if(A.side.lengthSq()<.1)A.side.set(1,0,0);
 const list=A.events=[],at=(dt,point,r,d,tag,opts={})=>{
   const e={time:A.wind+dt,p:point.clone(),r,d,tag,...opts};list.push(e);return e
 };
 const end=(hit=aim)=>hit.clone().addScaledVector(F,-1);
 const mark=i=>locks.length?locks[i%locks.length].p:aim.clone().addScaledVector(A.side,(i%2?1:-1)*Math.ceil(i/2)*9);
 const lane=(t,r,d,tag,opts={})=>at(t,end(),r,d,tag,{line:true,...opts});
 if(k==='titan'){
  if(z){
    at(.35,aim,32+n*3,136+n*9,'magma');
    if(n)for(let j=1;j<=2;j++)at(.35+.24*j,aim,36,30,'burn');
    if(n>=2)for(let j of [-1,1])at(.69+j*.08,aim.clone().addScaledVector(A.side,j*42),28,62,'vent');
    if(n===3)at(1.1,aim,65,82,'eruption',{launch:114});
  }else{
    at(0,p,84+n*9,169,'sweep',{launch:n>=2?110:60});
    if(n)at(.33,p,104,74,'sweep');
    if(n===3)at(.69,p,138,97,'stomp',{launch:148});
  }
 }else if(k==='astral'){
   if(z){
     for(let i=0;i<=n;i++)lane(i*.157,15+n*3,i===0?125:42,'lance',{chill:n>0});
     if(n>=2)at(.686,aim,n===3?53:34,n===3?83:52,'flare',{launch:n===3?85:0})
   }else{
     for(let i=0;i<2+n;i++){
       const e=at(i*.219,mark(i),39+n*2,92,'star',{charge:n&&i===1+n?6:0});
       if(i&&n>=2)e.link=list[i-1].p;
     }
     if(n===3)at(1.27,aim,83,124,'supernova',{launch:125})
   }
 }else if(k==='harbinger'){
   if(z){
    for(let i=0;i<=n;i++)at(i*.181,aim,39+n*6,i?53:126,'slice',{angle:i*Math.PI/(n+1),chill:n>0});
    if(n===3)at(.87,aim,67,82,'cleave',{launch:105})
   }else at(1.62,p,108+10*n,180+n*19,'mirror',{launch:n===3?115:0});
 }else if(k==='orren'){
   if(z){
     for(let i=0;i<=n;i++)lane(.19+i*.17,23+n*3,i?47:140,'punch',{chill:n>0,launch:i===n&&n>=2?94:0});
     if(n===3)at(1.03,aim,61,82,'gong');
   }else{
     at(1.29,p,98+n*9,195,'vow');
     if(n>=2)at(1.68,p,140,99,'gong',{launch:n===3?123:0});
   }
 }else if(k==='kest'){
   if(z){
     for(let i=0;i<2+n;i++)at(i*.124,mark(i),n>=2&&i===n+1?53:24,74,'arc',{chill:n>0});
     if(n===3)at(.814,aim,62,63,'clap');
   }else{
     for(let i=0;i<2+n;i++)at(.14+i*.2,aim,43+3*n,96-i*5,'double',{angle:i*2.4,charge:n?2:0,launch:n===2&&i===3?88:0});
     if(n===3)at(1.23,aim,74,93,'thunder',{launch:120});
   }
 }else if(k==='lyra'){
   if(z){
    lane(.384,19+6*n,81+n*19,'out',{chill:n>0});
    lane(.82,19+6*n,83+n*19,'back',{mend:n>=2?.04:0});
    if(n===3)at(1.122,aim,52,65,'petal',{mend:.02});
   }else{
     for(let i=0;i<2+n;i++)at(.21+i*.231,aim,64+n*5,91-7*i,'silk',{chill:true});
     if(n===3)at(1.42,aim,95,131,'snap',{launch:122});
   }
 }
 // The effect renderer and damage loop must consume the same timeline.
 list.sort((a,b)=>a.time-b.time);
 A.points=list.map(e=>e.p);A.bank=0;A.caught=0;return A
}
export function evading(f){
 const a=f.tech?.active;
 return f.key==='kest'&&a?.kind==='special'&&a.t>=a.wind&&a.t<a.wind+.38+.12*a.form;
}
export function hostileShot(f,s){
 return s.own!==f&&(!s.army||!f.ai||!!f.G.armyHitsRival);
}
// Adapt an army unit's live position to the same lock interface as a fighter.
// Projectiles coast on their last heading once the lock dies.
export function homingTarget(u){
 if(!u||u.dead||u.destroyed||u.hp<=0)return null;
 if(u.p)return {get dead(){return u.dead||u.destroyed||u.hp<=0},center:o=>o.copy(u.p)};
 return typeof u.center==='function'?u:null;
}
export function guardRadius(f){
 return f.key==='lyra'?81:67+9*f.form;
}
export function intercept(f,d){
 const a=f.tech?.active;if(!a||a.kind!=='special'||a.t<a.wind)return d;
 const t=a.t-a.wind;
 if(evading(f))return 0;
 if(f.key==='orren'&&t<1.29){
   const absorbed=Math.min(d*[.55,.65,.75,.9][a.form],Math.max(0,440-a.bank));
   a.bank+=absorbed;return d-absorbed
 }
 return d
}
export function perform(f,A,dt,api){
 const {foes,crowd,alive,chill,drag,center,impact,notify,heal,energy}=api,G=f.G,n=A.form,k=f.key,
  own=center(f),special=A.kind==='special',a=A.t-A.wind;
 if(special){
   if(A.self)A.target.copy(own);
   if(k==='lyra'&&a<1.32){
     for(const u of [...foes(f),...crowd(f)]){
       if(!alive(u)||u.machine)continue;
       if((u.p?u.p.distanceTo(A.target):u.near(A.target)-u.plan.rad)>68+n*6)continue;
       chill(u,.8);if(n)drag(u,A.target,dt*(1.2+n*.72));
     }
   }
   const block=(k==='harbinger'&&a<=1.62)||(k==='titan'&&n>=1&&a<.67)||(k==='lyra'&&n>=2&&a<=1.32);
   if(block)for(let i=G.shots.length-1;i>=0;i--){
     const s=G.shots[i];
      if(!hostileShot(f,s)||s.kind==='bomb'||s.orb||s.p.distanceTo(A.target)>guardRadius(f))continue;
     if(k==='harbinger'&&n){
        const sender=homingTarget(s.own);
        const d=sender?center(sender).sub(s.p):v();
        if(d.lengthSq()<1e-6)d.copy(s.v).negate();
        s.v.copy(d.setLength(Math.max(180,s.v.length())));
       s.own=f;s.home=n>=2?sender:null;s.army=false;s.fm=.85;s.fd=0;s.dmg=(s.dmg||48)*(n===3?1.65:1);
       if(n>=2)energy(f,4)
     }else G.shots.splice(i,1);
     A.caught++;
   }
 }
 while(A.pulse<A.events.length&&A.events[A.pulse].time<=A.t+1e-6){
   const e=A.events[A.pulse],p=A.self?own:e.p;
   if(A.self)e.p.copy(p);
   const hit=new Set(),opts={hit,chill:e.chill,launch:e.launch};
   const line=(x,y,r,d)=>{
     const n=Math.max(1,Math.ceil(x.distanceTo(y)/(r*1.28)));
     for(let j=n;j>=0;j--)impact(f,x.clone().lerp(y,j/n),r,d,{...opts,dir:A.forward});
   };
   if(e.line)line(A.origin,p,e.r,e.d);
   else{
    const bonus=e.tag==='vow'?Math.min(235,A.bank*.85):e.tag==='mirror'&&n===3?Math.min(180,A.caught*36):0;
    impact(f,p,e.r,e.d+bonus,opts);
    if(e.link)line(e.link,p,14,42);
    if(e.tag==='vow'&&n)heal(f,A.bank*.44);
    if(e.tag==='stomp')G.world.crater?.(p.x,p.z,45,10);
    if(e.launch||e.tag==='magma'||e.tag==='gong')G.world.phys?.kick(p,e.r*1.1,36,null);
   }
   const landed=hit.size>0;
   if(landed&&e.charge)energy(f,e.charge);
   if(landed&&e.mend)heal(f,e.mend*f.maxHp);
   if(e.tag==='vow'||e.tag==='gong')G.audio.toll?.(e.tag==='gong');
   else if(e.tag==='back'||e.tag==='slice')G.audio.whoosh(.6);
   else if(e.tag==='eruption'||e.tag==='magma'||e.tag==='supernova')G.audio.thud?.(.85);
   notify(A,p);
 }
}
