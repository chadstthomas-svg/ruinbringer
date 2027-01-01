import {even} from './melee.js';
import {lineage,pacing,score,perform,intercept,evading,hostileShot,homingTarget} from './lineage.js';
// Techniques share the native damage, projectiles, targets and cooldown clock. Rivals cast them too (rival.js).
import { Vector3 } from 'three';
import { newHit } from './strike.js';
const RAY = newHit(); // cover: the same exact ray the beams use, so what looks solid is solid
export const reachOf = (W, o, d, max) => W.trace(o, d, max, 3, RAY);

const row=(attack,special,attackText,specialText)=>({
  attack,special,attackText,specialText,attackCost:18,specialCost:32,attackCd:5,specialCd:14
});
export const BOOK={...lineage(row),
  hrimnar:[
    row('Ice Fault','Rime Mantle','Split the ground in five rising strikes.','Block 160 damage for 4s. Blocked hits scatter ice around you.'),
    row('Frostbite','Hoarfrost','Six eruptions slow rivals and delay army fire.','Block 235 damage for 5s. Counters chill nearby enemies.'),
    row('Split Shelf','Avalanche Guard','Seven eruptions branch to both sides and chill enemies.','Blast nearby foes on cast, then counter behind 315 armor for 6s.'),
    row('Continental Rift','Winter Reckoning','Eight forked ruptures launch grounded rivals.','Counter behind 420 armor for 7s. The shell explodes when it breaks or expires.')
  ],
  vespera:[
    row('Ember Fan','Sunflash','Fire three burning feathers in a fan.','Release a solar burst around your body.'),
    row('Sunseekers','Rekindle','Five feathers seek enemies near your aim.','Release a larger burst and restore 10% health.'),
    row('Twin Sunrise','Corona','Seven seeking feathers strike in two waves.','Heal 13% and release three pulses as you move.'),
    row('Nine Suns','Rebirth','Nine feathers in two waves. The last explodes in a broad flare.','Heal 16% and pulse three times. Survive one lethal hit within 7s with 30% health.')
  ],
  nhalos:[
    row('Blood Tide','Undertow','Drain health through one tendril. Aim at a unit or rival.','Pull nearby units into a crushing well at your aim.'),
    row('Cold Current','Maelstrom','Two tendrils drain health and slow their targets.','Pull enemies in, slow rival movement and delay army fire.'),
    row('Dredge','Eventide','Three tendrils drag prey closer as they feed.','Drag enemies together and bend hostile rounds into the well.'),
    row('Blackwater','Hadal Collapse','Drain health. Wounded rivals transfer up to 3 energy per pulse.','Bend hostile rounds inward. An aftershock throws rivals away from the core.')
  ]
};

const v=()=>new Vector3(), vec=(a,b)=>v().subVectors(b,a), up=new Vector3(0,1,0);
const center=f=>f.center(v()), alive=u=>u.hp>0&&!u.dead;
const chill=(u,delay)=>{
  if(u.machine)return;
  if(u.p)u.cd=Math.max(u.cd,delay);
  else u.slow=Math.min(u.slow,u.ai?.19:.42); // the player keeps enough speed to walk out
};
const crowd=f=>f.ai?[]:f.G.army?.units||[]; // the army fights the player, so a rival has no quarrel with it
const foes=f=>f.G.fighters.filter(u=>u!==f&&alive(u));
const heal=(f,n)=>{if(alive(f))f.hp=Math.min(f.maxHp,f.hp+n)};
const energy=(f,n)=>{f.energy=Math.min(100,f.energy+n)};
const costKey=kind=>kind+'Cost', clockKey=kind=>kind+'Cd';
const notify=(A,p)=>{A.contactTime??=A.t;A.fired=true;A.impact.copy(p);A.pulse++};
export const rivalWindRate=.6;

// Pick visible targets in a forward cone. A boss contributes only its best weak point.
function seek(f,A,reach){
  const best=[];
  for(const u of [...foes(f),...crowd(f)]){
    if(!alive(u))continue;
    let pick;
    const marks=u.machine?u.marks():[u.p||center(u)];
    for(const p of marks){
      const ray=vec(A.origin,p),len=ray.length(),dot=ray.normalize().dot(A.dir);
      if(len>reach||dot<.81)continue;
      const score=len*.07+(1-dot)*400+p.distanceTo(A.target)*.12;
      if(pick&&pick.score<=score)continue;
      if(reachOf(f.G.world,A.origin,ray,len)<len-5)continue;
      pick={u,p:p.clone(),score};
    }
    if(pick)best.push(pick);
  }
  return best.sort((a,b)=>a.score-b.score);
}

function prepare(f,I,kind){
  const n=f.form,isA=kind==='attack',ice=f.key==='hrimnar',fire=f.key==='vespera';
  const origin=isA?f.emit(v()):center(f),dir=vec(origin,I.aim).normalize();
  if(!dir.lengthSq())dir.set(Math.sin(f.yaw),0,Math.cos(f.yaw));
  const reach=fire?540:ice?280:260+n*28;
  const target=origin.clone().addScaledVector(dir,Math.min(reach,I.aim.distanceTo(origin)));
  const [wind,duration,radius]=ice?(isA?[.42,1.55,22+n*2]:[.24,.9,64+n*8]):
      fire?(isA?[.31,1.3,10+n]:[.47,1.65,72+n*12]):(isA?[.32,1.44,13+2*n]:[.46,2.65,67+n*14]);
  const A={kind,form:n,t:0,duration,wind,origin,dir,target,radius,points:[],impact:origin.clone(),pulse:0,fired:false,hit:new Set()};
  if(pacing[f.key])return score(f,A,{center,seek,reachOf});
  if(!isA){
    if(ice||fire)target.copy(origin);
    else target.y=Math.max(target.y,f.G.world.height(target.x,target.z)+12);
    A.points.push(target);
  }else if(ice){
    dir.y=0;
    if(dir.lengthSq()<.0001)dir.set(Math.sin(f.yaw),0,Math.cos(f.yaw));
    dir.normalize();
    for(let i=0;i<5+n;i++){
      const p=f.pos.clone().addScaledVector(dir,15+(i+1)*(.95*radius+5));
      p.y=f.G.world.height(p.x,p.z)+5;
      A.points.push(p);
    }
    target.copy(A.points.at(-1));
  }else{
    A.locks=(fire&&!n)?[]:seek(f,A,reach);
    const count=fire?3+n*2:1+n;
    for(let i=0;i<count;i++){
      const lock=A.locks[fire?i%A.locks.length:i];
      const angle=(i%2?-1:1)*Math.ceil(i/2)*(fire?.079:.12);
      const end=origin.clone().addScaledVector(dir.clone().applyAxisAngle(up,angle),target.distanceTo(origin));
      A.points.push(lock?lock.p.clone():end);
    }
  }
  return A;
}

// The player takes the same share of a rival's blow as from its other attacks. The final boss reaches
// its last form, where these moves are at their strongest, so there the share is smaller.
const toll=(u,f)=>u.ai||u.machine?1:f.boss?.36-.06*f.form:.6;
// Damage is resolved at the point sampled on the hull, so strikes can detach weapons.
function impact(f,p,r,dmg,opts={}){
  const {G}=f, power=f.mul()*f.k.blast;
  const push=opts.dir?.clone().multiplyScalar(42)||null;
  G.world.damage(p,r,dmg*power*1.3,push);
  G.army?.area(p,r,dmg*power,f,opts.hit);
  if(opts.chill)for(const u of crowd(f))if(alive(u)&&u.p.distanceTo(p)<r+10)chill(u,1.4);
  for(const u of foes(f)){
    if(evading(u)||opts.hit?.has(u)||u.near(p)-u.plan.rad>r)continue;
    opts.hit?.add(u);
    const d=opts.dir||vec(p,u.pos).setY(0);
    if(!opts.dir){
      if(opts.outward&&d.lengthSq()<1e-6)d.copy(opts.outward);
      d.normalize();
    }
    u.hurt(dmg*power*toll(u,f)*even(f,u),d.clone(),false);
    if(!alive(u)||u.machine||u.morph)continue;
    if(opts.chill)chill(u,1.4);
    if(opts.groundOnly&&(!u.grounded||u.pos.y-G.world.height(u.pos.x,u.pos.z)>.5))continue;
    if(opts.launch&&(u.ai||!u.fling))u.launch(d,opts.launch,73,f.boss?null:f,0); // the boss gets no free chase out of it
  }
}

function fault(f,A){
  const n=A.form;
  while(A.pulse<A.points.length&&A.t>=A.wind+.10*A.pulse){
    const p=A.points[A.pulse];
    const hit={hit:A.hit,dir:A.dir,chill:n>=1,launch:n===3?92:0,groundOnly:true};
    impact(f,p,A.radius,106+10*n,hit);
    f.G.world.phys?.kick(p,A.radius*1.25,25,new Vector3(0,24,0));
    if(n>=2)for(const s of [-1,1]){
      const side=p.clone().addScaledVector(v().crossVectors(up,A.dir),s*A.radius*1.22);
      side.y=f.G.world.height(side.x,side.z)+5;
      impact(f,side,A.radius*.73,80,hit);
      f.G.fx.ring(side,6,8,25,4);
    }
    notify(A,p);
  }
}

function feathers(f,A){
  const n=A.form,count=A.points.length,first=n<2?count:Math.ceil(count/2);
  const limit=A.t>=.60?count:first;
  while(A.pulse<limit){
    const i=A.pulse, lock=A.locks[i%A.locks.length],large=n===3&&i===count-1;
    const p=f.emit(v()),lead=A.points[i],d=vec(p,lead).normalize();
    if(!d.lengthSq())d.copy(A.dir);
    // Keep both fans. Only the final locked flare takes the centre lane.
    if(lock&&alive(lock.u)&&!large){
      d.applyAxisAngle(up,(i%2?-1:1)*Math.ceil(i/2)*.041);
      if(i>=first)d.y+=.13;
    }
    const home=lock&&!lock.u.machine?homingTarget(lock.u):null;
    const size=large?3.4:1.65;
    f.G.shots.push({kind:'bolt',skillFeather:true,p:p.addScaledVector(d,5),v:d.setLength(i<first?213:263),
      own:f,home,size,r:large?26:A.radius,dmg:(large?105:54)*f.mul()*f.k.beam,t:0,life:3.3,col:f.col.clone()});
    notify(A,lead);
  }
}

function drag(u,c,d){
  if(u.machine||u.morph||u.dead)return;
  const p=u.p||u.pos,dir=vec(p,c);
  if(u.p){
    if(u.kind==='tank')dir.y=0;
    p.addScaledVector(dir,Math.min(.35,d));
  }else{
    dir.y=0;
    u.vel.addScaledVector(dir.normalize(),Math.min(60,d*165));
  }
}

function siphon(f,A){
  const n=A.form;
  A.origin.copy(f.emit(v()));
  for(let i=0;i<A.points.length;i++){
    const u=A.locks[i]?.u;
    if(u&&alive(u)&&!u.machine)A.points[i].copy(u.p||center(u));
  }
  while(A.pulse<4&&A.t>=A.wind+A.pulse*.24){
    let drained=0,transfer=0;
    const taken=new Set();
    for(const end of A.points){
      const dir=vec(A.origin,end),len=Math.min(260+n*28,dir.length());
      if(len<.01)continue;
      dir.normalize();
      const stop=reachOf(f.G.world,A.origin,dir,len);
      const p=A.origin.clone().addScaledVector(dir,stop);
      end.copy(p);
      f.G.world.damage(p,A.radius,56*f.mul()*f.k.beam,dir.clone().multiplyScalar(-33));
      for(const u of [...foes(f),...crowd(f)]){
        if(taken.has(u)||!alive(u)||u.morph||evading(u))continue;
        const dist=u.p?u.p.distanceTo(p)-4:u.near(p)-u.plan.rad;
        if(dist>A.radius)continue;
        taken.add(u);
        const before=u.hp,dmg=(23+3*n)*f.mul()*f.k.beam;
        if(u.p){u.hp-=dmg;if(u.hp<=0)f.G.army.kill(u,f)}
        else u.hurt(dmg*toll(u,f)*even(f,u),dir,false);
        const lost=Math.max(0,before-Math.max(0,u.hp));
        drained+=lost;
        // Only unshielded HP loss permits a transfer. One shared allowance
        // per pulse, bounded by both meters even when several tendrils land.
        if(n===3&&lost>0&&!u.p&&!u.machine&&u.energy>0){
          const amount=Math.min(u.energy,3-transfer,Math.max(0,100-f.energy-transfer));
          u.energy-=amount;
          transfer+=amount;
        }
        if(!alive(u))continue;
        if(n>0)chill(u,1.05);
        if(n>1)drag(u,f.pos,.29);
      }
    }
    heal(f,Math.min(.016*f.maxHp,drained*.32));
    if(transfer>0)energy(f,transfer);
    notify(A,A.points[0]);
  }
}

function armor(f,q,A){
  if(A.fired)return;
  const n=A.form,p=center(f);
  q.guard=4+n;q.shield=[160,235,315,420][n];q.guardForm=n;
  if(n>=2)impact(f,p,A.radius,64,{chill:true});
  A.target.copy(p);notify(A,p);
}

function solar(f,q,A){
  const n=A.form,p=center(f);
  A.target.copy(p);
  while(A.pulse<(n<2?1:3)&&A.t>=A.wind+.36*A.pulse){
    if(!A.pulse){
      if(n)heal(f,f.maxHp*(.07+.03*n));
      if(n===3)q.rebirth=7;
    }
    impact(f,p,A.radius,A.pulse?46:102);
    notify(A,p);
  }
}

function well(f,A,dt){
  const {G}=f,n=A.form,r=A.radius,p=A.target;
  if(A.t<2.20){
    for(const u of [...foes(f),...crowd(f)]){
      if(u.machine||!alive(u))continue;
      const d=u.p?u.p.distanceTo(p):u.near(p)-u.plan.rad;
      if(d>r)continue;
      drag(u,p,dt*(1.16+n*.25));
      if(n>=1)chill(u,.84);
    }
    if(n>=2)for(const s of G.shots)if(hostileShot(f,s)&&s.p.distanceTo(p)<r){
      s.home=null;
      const speed=s.v.length();
      s.v.lerp(vec(s.p,p).setLength(speed),Math.min(1,dt*7)).setLength(speed);
    }
    while(A.pulse<5&&A.t>=A.wind+.33*A.pulse){
      impact(f,p,r*.62,12);
      notify(A,p);
    }
  }else if(!A.collapsed){
    A.collapsed=true;
    impact(f,p,r*.80,112+n*12);
    notify(A,p);
  }else if(n===3&&!A.echo&&A.t>=2.43){
    A.echo=true;
    const outward=A.dir.clone().setY(0);
    if(outward.lengthSq()<1e-6)outward.set(Math.sin(f.yaw),0,Math.cos(f.yaw));
    impact(f,p,r,58,{launch:148,outward});
    notify(A,p);
  }
}

// Queue armor reactions. Resolving a counter inside hurt() could recurse or overwrite
// the shared temporary vectors used by beam and projectile collision code.
export function absorbTech(f,damage){
  const q=f.tech;
  if(!q||damage<=0||!alive(f))return damage;
  damage=intercept(f,damage);
  if(q.guard>0&&q.shield>0){
    const stop=Math.min(damage,q.shield);
    q.shield-=stop;damage-=stop;
    if(q.counterCd<=0){q.retaliate=true;q.counterCd=.64}
    if(q.shield<=0){q.guard=0;q.broken=q.guardForm===3}
  }
  if(q.rebirth>0&&damage>=f.hp){
    q.rebirth=0;f.hp=f.maxHp*.3;q.reborn=true;return 0;
  }
  return damage;
}

const reset=()=>({active:null,attackCd:0,specialCd:0,guard:0,shield:0,counter:0,counterCd:0,rebirth:0});
export function stepTech(f,dt,I){
  if(!BOOK[f.key])return I;
  const q=f.tech??=reset(),G=f.G;
  const update=()=>{
    if(f.dead||G.over||G.state!=='play'){
      Object.assign(q,reset(),{retaliate:false,reborn:false,broken:false});
      return I;
    }
    for(const k of ['attackCd','specialCd','rebirth','counterCd'])q[k]=Math.max(0,q[k]-dt);
    q.counter=Math.max(0,q.counter-dt*2.8);
    if(q.guard>0&&(q.guard=Math.max(0,q.guard-dt))===0){q.shield=0;q.broken=q.guardForm===3}
    if(q.retaliate||q.broken||q.reborn){
      const big=q.broken||q.reborn,p=center(f);
      impact(f,p,big?104:64+8*q.guardForm,big?96:38,{chill:!q.reborn&&q.guardForm>0});
      G.fx.shock(p,big?240:134,1,.55);
      q.counter=1;q.retaliate=q.broken=q.reborn=false;
    }
    const blocked=f.morph||f.fling||f.dash||f.seized||f.grab||f.rush||G.clashS||f.stag>=.5;
    if(blocked){q.active=null;return I}
    const kind=I.special?'special':I.signature?'attack':null;
    if(kind&&!q.active&&!I.change&&!f.held&&!f.beam&&!f.charge&&!f.bomb&&!f.deep&&!f.wind&&!f.meleeT&&!f.stompT){
      const row=BOOK[f.key][f.form],cd=clockKey(kind),cost=row[costKey(kind)];
      if(q[cd]>0||f.energy<cost){if(!f.ai)G.audio.deny();return I}
      q.active=prepare(f,I,kind);
      f.energy-=cost;q[cd]=row[cd];f.wantHit=0;f.gripT=0;
      G.audio.whoosh(kind==='attack'?1:2);
    }
    const A=q.active;
    if(!A)return I;
    A.t+=f.ai&&A.t<A.wind?dt*rivalWindRate:dt; // a rival winds up slower, so its move can be read and dodged
    if(A.t>=A.wind){
      if(!A.released){A.released=true;G.audio.boom(.68)}
      if(pacing[f.key])perform(f,A,dt,{foes,crowd,alive,chill,drag,center,impact,notify,heal,energy});
      else if(A.kind==='attack'){
        if(f.key==='hrimnar')fault(f,A);
        else if(f.key==='vespera')feathers(f,A);
        else siphon(f,A);
      }else if(f.key==='hrimnar')armor(f,q,A);
      else if(f.key==='vespera')solar(f,q,A);
      else well(f,A,dt);
    }
    if(A.t>=A.duration){q.active=null;return I}
    return {...I,mx:I.mx*.34,mz:I.mz*.34,fire:false,power:false,bomb:false,deep:false,
      melee:false,meleeHold:false,nova:false,rage:false,run:false,change:false,up:false,down:false};
  };
  return update();
}

export function disposeTech(f){f.tech=null}
