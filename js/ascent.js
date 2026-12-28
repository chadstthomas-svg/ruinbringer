import {pressure,clearPressure} from './pressure.js';
// Shared choreography. Metres, +Y up, +Z facing, XYZ local bone rotations in radians.
// M.t is the combat clock. Animation never owns damage, collision or the player root.
import * as T from 'three';
export const seconds=3.3;
export const smooth=(a,b,x)=>{let t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
const sin=Math.sin,pi=Math.PI;
const wave=(a,b,c,d,t)=>smooth(a,b,t)*(1-smooth(c,d,t));
export const growAt=t=>smooth(.55,.945,t);
export const sizeAt=(a,b,t)=>a+(b-a)*smooth(.50,.66,t);
export const quiet=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(globalThis.location?.search).get('motion')==='quiet';
export function direct(body,s){
 const B=body.t,K=body.key,tm=s.time,M=s.morph;
 const pair=f=>{f(1,'L');f(-1,'R')};
 const free=!s.dead&&!s.charging&&!s.firing&&!s.melee&&!s.stag&&!s.stomp&&!s.grab&&!s.rush&&!s.bomb&&!s.wind&&!s.power&&!s.roar;
 // Wingbeat and mantle motion also run in ordinary locomotion. Yield to combat contacts.
 if(free&&K==='vespera')pair((k,d)=>{
  const phase=tm*(s.air?3.55:1.68),lift=s.air?.49+.33*sin(phase):.22+.045*sin(phase);
  B['arm'+d]=[.03+.09*s.move*sin(body.phase)*k,k*(.12+.11*sin(phase-.6)),k*lift];
  B['fore'+d][0]=-.85+.17*sin(phase-.42);
  B['hand'+d][2]=k*.13*sin(phase-.65);
 });
 if(free&&K==='nhalos')pair((k,d)=>{
   B['arm'+d][2]=k*(.46+.12*sin(tm*1.44+k*.52));
   B['fore'+d][0]=-.54+.19*sin(tm*1.44-1.05+k*.52); B['hand'+d][0]=-.26+.14*sin(tm*1.44-1.6+k*.52);
   B.jaw[0]=.07+.05*sin(tm*2);
 });
 if(free&&K==='hrimnar'){B.spine[0]+=.095;B.head[0]-=.06;B.neck[1]+=.065*sin(tm*1.08)}
 const cos=Math.cos;
 if(free&&K==='kest'){
   const step=sin(body.phase)*s.move;B.spine[0]+=.09+.08*s.move;
   B.head[2]+=.054*sin(tm*1.65);B.neck[1]+=.091*cos(tm*1.36);
   for(let j=0;j<7;j++){B['t'+j][1]=.109*sin(tm*3-j*.31)+.037*step;B['t'+j][0]=.054*cos(tm*2.5-j*.52)}
 }
 if(free&&K==='orren'){
   B.spine[0]+=.075;B.head[0]+=.035*sin(tm*1.7);
   pair((k,d)=>{B['arm'+d][2]+=k*.22;B['fore'+d][0]-=.31+.058*cos(tm*1.7)})
 }
 if(free&&K==='lyra'){
   B.head[2]+=.088*sin(tm*1.63);
   pair((k,d)=>{B['arm'+d][2]=k*(.46+.15*sin(tm*2.25));B['fore'+d][0]=-.41+.14*cos(tm*2.25-k*.62)});
   for(let j=0;j<7;j++){B['t'+j][1]=.085*sin(tm*2-j*.36);B['t'+j][0]=-.023+.083*cos(tm*2.5-j*.47)}
 }

 if(body.u?.wing)body.u.wing.value.set(M&&!s.dead?M.t:0,M?.n||0);
 pressure(body,s.dead?null:M,quiet);if(!M||s.dead)return;
 const t=M.t,n=M.n,dir=n===2?-1:1,amp=.68+.11*n;
 const weight=wave(0,.14,.83,1,t),load=wave(.016,.36,.462,.588,t),release=wave(.448,.617,.675,.96,t),
 hit=wave(.485,.555,.57,.68,t),after=wave(.622,.759,.79,.95,t),roll=sin(pi*t*2);
 const twist=amp*dir*wave(.02,.3,.32,.52,t),breath=sin(pi*t)*.06;
 const put=(name,x=0,y=0,z=0)=>{const q=B[name];q[0]+=(x-q[0])*weight;q[1]+=(y-q[1])*weight;q[2]+=(z-q[2])*weight};
 const g=K==='titan',m=K==='hrimnar'||K==='orren',b=K==='vespera'||K==='lyra',v=K==='astral'||K==='kest',e=K==='nhalos';
 const crouch=(m?.57:g?.47:b?.38:v?.33:.24)*load;
 // Fold the knees in opposition. Body.animate plants the lower foot after easing the pose.
 pair((k,d)=>{
   if(!s.air){
    const seat=crouch*(1+k*dir*.14);
    put('leg'+d,-seat-.084*k,.025*k,.085*k);put('shin'+d,1.96*seat+.12);
    put('foot'+d,-.96*seat-.12+.084*k,-.025*k,-.06*k);
   }else{
    put('leg'+d,.11-load*(k>0?.83:.38)+release*.22);put('shin'+d,.42+load*.57);
    put('foot'+d,.38-.24*load);
   }
 });
 if(K==='orren'){
   // Left glove braces the dial. The clapper pulls away, strikes, then rebounds.
   const pull=amp*wave(.065,.33,.4,.554,t),ring=amp*wave(.42,.553,.575,.68,t);
   put('spine',.32*load-.18*release,.57*pull-.24*ring,.09*pull);
   put('chest',.1*load-.23*hit,.32*pull-.34*ring);
   put('neck',.17*load-.32*ring,-.41*pull);put('head',.12*load-.17*release,-.21*pull);
   const brace=wave(.02,.21,.588,.82,t);
   put('armL',-.41-.52*brace,-.5*brace,.26-.45*brace+.72*release);
   put('foreL',-.72-1.21*brace,-.43*brace,-.36*brace);
   put('handL',-.1+.39*ring,.33*brace);
   put('armR',-.34+.78*pull-.86*ring,-.23*pull+.62*ring,-.32-1.09*pull+.55*ring-1.2*after*amp);
   put('foreR',-.92-.42*pull-.78*ring+.61*after,.44*ring,.41*ring);
   put('handR',-.14+.5*ring,-.41*after);
 }else if(K==='kest'){
   // Sink into a sprint start and drive one knee past the opposite elbow.
   const drive=amp*wave(.399,.575,.682,.921,t);
   put('spine',.56*load-.28*drive,dir*(.37*load-.5*drive),.16*dir*drive);
   put('chest',.21*load-.29*drive,-dir*.22*drive);put('neck',-.21*load-.27*drive,.21*dir*drive);
   put('head',-.17*load-.07*drive,.17*dir*drive);
   pair((k,d)=>{
     const lead=k===dir,seat=.73*amp*load;
     if(!s.air||lead){
       put('leg'+d,-seat+(lead?-1.42:.21)*drive,.03*k,k*.14);
       put('shin'+d,.1+1.97*seat+(lead?1.37:.04)*drive);put('foot'+d,-seat-.1+(lead?.62:-.23)*drive);
     }
     put('arm'+d,-.27+(lead?-1:.93)*load+(lead?1.24:-1.53)*drive,k*.18*drive,k*(.23+.33*after));
     put('fore'+d,-.65-(lead?.71:.2)*load-(lead?-.32:.93)*drive);
     put('hand'+d,-.23+.35*drive);
   });
 }else if(K==='lyra'){
   // Turn edge-on behind one silk panel, then unfurl each side in succession.
   const veil=amp*wave(.04,.311,.47,.703,t);
   put('spine',.19*load-.18*release,.81*dir*veil,.21*veil*dir);
   put('chest',-.16*release,.46*dir*veil-.52*dir*after);
   put('neck',-.23*release,-.54*dir*veil);put('head',.09*load,-.39*dir*veil,.14*release);
   pair((k,d)=>{
     const near=k===dir,open=amp*wave(.456,.61,.783,.963,t-(near?.053:0));
     put('arm'+d,-.2-(near?1.34:.4)*veil+.22*open,-k*.58*veil,k*(.38-(near?1.16:.28)*veil+1.37*open));
     put('fore'+d,-.67-.75*veil+.54*open,k*.34*after,-k*.32*veil);
     put('hand'+d,.25*veil-.42*open,k*.4*open);
   });
 }else if(g||m){
  // Gorrath coils from the tail. Hrimnar ploughs forward, then drives its rack upward.
  const dig=load*(m?.48:.29);
  put('spine',.12+dig-.25*release,(m?.22:.43)*twist,.058*roll);
  put('chest',.13*load-.15*release,-.12*twist,-.12*twist);
  put('neck',.16*load-(m?.36:.47)*release+.19*after,-.27*twist,.125*twist);
  put('head',.16*load-.22*release+.12*after,dir*(m?.23:.11)*sin(3*pi*t),.09*twist);
  put('jaw',.06+(m?.32:.62)*release+.085*hit);
  pair((k,d)=>{
   const fling=release*(.48+.12*n);
   put('arm'+d,-.26+(m?.2:-.64)*load+(m?-.46:.69)*release+k*.2*twist,k*.15*load,k*(.24-.16*load+fling+.11*hit));
   put('fore'+d,-.5-(m?.18:.58)*load+.34*release);put('hand'+d,-.13+.38*hit);
  });
 }else if(b){
  // A folded mantle makes a sharp V. The second downstroke travels into the wrist.
  put('spine',.07+.31*load-.2*release,.22*twist);put('chest',.15*load-.2*release,-.15*twist);
  put('neck',.32*load-.3*release,-.19*twist);put('head',-.18*release+.13*after,.19*roll);put('jaw',.39*release);
  pair((k,d)=>{
   const wing=t+.018*k*dir,stroke=wave(.42,.585,.635,.775,wing),beat=wave(.727,.822,.855,.974,wing);
   put('arm'+d,.05+.24*load-.1*stroke,k*(.12-.46*load+.14*beat),k*(.225-.50*load+.80*amp*stroke+(.14+n*.069)*beat));
   put('fore'+d,-.85-.55*load+.67*release,k*.14*roll,k*.22*stroke);
   put('hand'+d,-.28+.36*after,0,k*.21*roll);
  });
 }else if(v){
  // Draw the hands to a single focus, spiral out, then open the palm.
  put('spine',.21*load-.23*release,-.46*twist);put('chest',.13*load-.1*release,-.23*twist);
  put('neck',.27*load-.28*release,.42*twist);put('head',.08*load-.18*release,.22*twist);
  pair((k,d)=>{
   const q=wave(.408+.045*k*dir,.6+.042*k*dir,.66,.895,t);
   put('arm'+d,-.35-.63*load-.66*q,-k*.32*load,k*(.29-.58*load+q*(.7+.21*n)+.35*k*dir*q));
   put('fore'+d,-1-.55*load+.84*q,-k*.4*load,k*.12*release);
   put('hand'+d,.18*load-.26*q,k*.45*release);
  });
 }else if(e){
  put('spine',.38*load-.25*release+.1*after,.14*twist,.11*roll);
  put('chest',.25*load-.24*release,.16*roll);put('neck',.26*load-.24*release,-.09*twist);
  put('head',-.1*release,-.12*roll,.1*after);put('jaw',.06+.078*sin(6*pi*t));
  pair((k,d)=>{
    const pulse=wave(.413+.035*k,.62+.035*k,.66,.94,t);
    put('arm'+d,-.72*load+.31*pulse,k*.15*roll,k*(.46-.6*load+(.39+.21*n)*pulse));
    put('fore'+d,-.48-.89*load+.31*after,k*.32*after,k*.4*release);put('hand'+d,-.3+.4*after,.36*roll);
  });
 }else{
  // Ixion closes a carapace over the reactor, then wrenches it open.
  put('spine',.27*load-.29*release,.35*twist);put('chest',.19*load-.22*release,-.5*twist);
  put('neck',.26*load-.36*release,.14*twist);put('head',.08*load-.19*release,.13*roll);put('jaw',.43*release);
  pair((k,d)=>{
    put('arm'+d,-.21-.69*load+.74*release+k*.29*twist,k*.18*load,k*(.4-.68*load+(.52+.13*n)*release+.2*hit));
    put('fore'+d,-.55-.59*load+.48*release,-k*.65*load);put('hand'+d,-.26+.5*hit,k*.2*after);
  });
 }
 for(let j=0;j<7;j++){
   if(K==='kest'){
     const snap=amp*wave(.528,.684,.71,.851,t-j*.019);
     put('t'+j,.12*load-.25*snap,dir*(.25*snap-.1*load),.09*roll);continue;
   }
   let f=6.28*t-j*.57;
   put('t'+j,g||m?.048*load+.025*sin(f):e?.18*sin(1.52*f)+.13*load:.05+.085*sin(f),
    g||m?.135*dir*sin(f+.53):v||b?0:.12*sin(f-.75),e?.1*sin(f):breath*sin(f));
 }

}
export const clearAscent=clearPressure;
