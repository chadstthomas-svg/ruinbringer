// Attack targets in local joint radians. The combat clock also drives the effects,
// so slow motion, pauses and hit stops cannot separate a hand from its contact.
const ease=(lo,hi,t)=>{const x=Math.max(0,Math.min(1,(t-lo)/(hi-lo)));return x*x*(3-2*x)};
const arc=(t,a,b,c,d)=>ease(a,b,t)*(1-ease(c,d,t));
const {sin,cos,PI}=Math;
const pair=fn=>{fn(1,'L');fn(-1,'R')};
export function gesture(body,s){
  const m=s.tech,key=body.key;
  if(!m||s.dead||s.morph)return;
  const {t,wind:w,duration:end,form:n}=m,T=body.t;
  const special=m.kind==='special',after=t-w,strength=n/3,lead=n===1||n===3?-1:1;
  const weight=ease(0,Math.min(.09,w*.36),t)*(1-ease(end-.19,end,t));
  if(weight<=0)return;
  const aim=Math.max(-.8,Math.min(.8,s.aimPitch||0)),yaw=Math.max(-1,Math.min(1,s.aimYaw||0));
  const put=(bone,x=0,y=0,z=0,k=1)=>{
    const v=T[bone],q=weight*k;
    v[0]+=(x-v[0])*q;v[1]+=(y-v[1])*q;v[2]+=(z-v[2])*q;
  };
  // Opposing thigh, shin and ankle rotations keep the soles level. The existing
  // ground solver lowers the hips. Airborne poses tuck the trailing leg instead.
  function brace(depth,offset,spread,fold=0){
    pair((k,d)=>{
      const lean=k*lead;
      if(s.air){
        const front=lean>0,tilt=front?-.48:.24;
        put('leg'+d,tilt*(.45+fold)-depth*.36,k*.08,k*spread);
        put('shin'+d,(front?.49:.77)+.44*fold);
        put('foot'+d,.44-.54*fold);
      }else{
        const bend=depth*(1+lean*.07);
        put('leg'+d,-bend-offset*lean,.04*k,k*spread);
        put('shin'+d,bend*1.91+.12);
        put('foot'+d,-bend*.91-.12+offset*lean,-.04*k,-k*spread*.73);
      }
    })
  }
  const strike=arc(after,-.155,-.029,.056,.38);
if(!['hrimnar','vespera','nhalos'].includes(key)){
    const prep=arc(t,0,w*.65,w*.7,w+.035),hold=arc(t,w-.108,w+.025,end-.33,end-.12);
    const freq={titan:5,astral:14,harbinger:14,orren:18,kest:15,lyra:6}[key];
    const rhythm=sin(Math.max(0,after)*freq)*hold,back=arc(t,end-.54,end-.34,end-.23,end);
    let twist=.15*lead,tilt=0,lean=.1,depth=.24,jaw=.16,tail=.12;
    function arm(d,x,y,z,elbow=-.44,wrist=0,crank=0){
      const k=d==='L'?1:-1;
      put('arm'+d,x,k*y,k*z);put('fore'+d,elbow,k*crank,k*z*.25);put('hand'+d,wrist,k*crank*.3,k*wrist*.24);
    }
    if(key==='titan'){
      if(!special){
        lean=.19-.55*prep+.52*strike+.16*hold;twist=.21*(prep-hold);
        jaw=.13+.27*prep+.81*strike+.21*hold;
        pair((k,d)=>arm(d,-.51-.61*prep+.84*strike,.34*hold,.1+.48*strike+.29*hold,-.65+.21*hold,.25*prep));
      }else{
        const sweep=arc(after,-.11,.18,.29,.97);
        twist=lead*(-1.13*prep+1.42*sweep-.51*back);tilt=.23*twist;lean=.27+.29*sweep;
        depth=.26+.27*prep+.24*back;tail=1; jaw=.18+.5*sweep;
        pair((k,d)=>arm(d,-.44-.39*k*twist,-.21*twist,.42+.84*sweep,-.84+.68*sweep));
      }
    }else if(key==='astral'){
      lean=.12+.25*prep-(special?.46:.18)*hold+.06*rhythm;
      twist=lead*(.46*prep-.23*hold);depth=.12+.39*prep;
      pair((k,d)=>{
       const out=k===lead?1:.26;
       if(special)arm(d,-.61-1.82*hold+.41*back,.34-.12*hold,.24+.7*hold,-1.21+.93*hold,.16-.42*back);
       else arm(d,-.37-.42*prep-1.14*out*hold+.14*rhythm,.24-.42*hold*out,.29+.57*(1-out)*hold,-1.27+.99*out*hold,.31*prep,.21*hold);
      });
    }else if(key==='harbinger'){
      twist=.31*prep-.46*hold+.35*rhythm;depth=.14;lean=.12+.22*prep-.19*hold;
      pair((k,d)=>{
        const slice=hold*(.55+.45*k*rhythm);
        if(special)arm(d,-.55-.68*prep+.1*rhythm,.34-.5*prep,.24+1.21*hold,-.63+.38*hold-.71*back,-.28*k*rhythm);
        else arm(d,-.48-.4*prep-.96*slice,k*.36*rhythm,.22+.89*prep+.87*hold-.94*slice,-.71+.52*slice,.27*k*rhythm,-.33*slice);
      });
    }else if(key==='orren'){
      const bell=arc(after,1.1,1.31,1.4,1.83);
      depth=.32+.21*prep+(special?.18*hold:.13*strike);lean=.15+.29*prep+.24*strike-.44*bell;
      twist=special?0:lead*(-.56*prep+.55*strike+.39*rhythm);
      pair((k,d)=>{
        const fist=Math.min(1,(k===lead?strike:0)+(.52+.48*k*rhythm)*hold);
        if(special)arm(d,-.24-.23*hold-.9*bell,-.49*hold+.51*bell,.38-.39*hold+1.13*bell,-1.76+.11*hold+1.33*bell,0,-.35*hold);
        else arm(d,-.32-1.2*fist+.19*k*prep,.13-.33*fist,.39-.29*fist,-1.54+1.31*fist,.21*prep);
      });
    }else if(key==='kest'){
      const dash=hold*(special?1:.49);
      depth=.27+.51*prep+.24*dash;twist=.57*prep-.55*strike+.44*rhythm;tilt=-.24*twist;
      lean=.27+.27*prep+.49*dash+.17*strike;tail=.69;
      pair((k,d)=>{
        const swing=special?rhythm:lead*hold;
        arm(d,-.32+.35*dash-1.1*k*swing,.18*k*rhythm,.34+.27*prep+.38*dash,-.83+.42*k*swing,.23*k*swing);
      });
    }else{
      const open=arc(after,-.14,.046,.45,.83),catching=arc(after,.53,.82,.9,1.26);
      twist=.63*prep-.49*open+.48*catching;tilt=.22*twist;depth=.17+.12*open;tail=.4;
      lean=.19*prep-.15*open+.26*catching;
      pair((k,d)=>{
        if(!special)arm(d,-.39-.66*prep-.81*catching+k*open*.46,-.42*prep+.23*open,.32-.34*prep+1.04*open+.28*catching,-.65+.44*open-.53*catching,-.58*open);
        else arm(d,-.51-1.11*hold+.13*rhythm,.18*prep-.49*back,.24+.78*prep+.52*hold-.75*back,-.8+.62*hold-.82*back,.52*k*rhythm,-.45*back);
      });
    }
    brace(depth,.096+.09*strength,.15+.045*strength,prep+.36*hold);
    put('spine',lean*.68,twist*.58,tilt);put('chest',lean*.32-.08*strength*hold,twist*.43,-tilt*.21);
    put('neck',-.38*lean-.32*aim,-.46*twist+.23*yaw,-.31*tilt);put('head',-.34*lean-.44*aim,-.35*twist+.41*yaw,-.23*tilt);
    put('jaw',jaw+.09*strike+.079*hold);
    for(let j=0;j<7;j++){
      const wave=t*freq*.87-j*.5;
      put('t'+j,-tail*.09+sin(wave)*.08*tail,tail*(sin(wave)*.25-twist*.32),.079*tail*rhythm)
    }
    return;
  }

  if(key==='hrimnar'){
    if(!special){
      // Overhead hammer. The arms clear the antlers, then drive down past the
      // muzzle. Leave the weight over the paws while the fault travels.
      const lift=arc(t,0,.22,w-.152,w-.037),sink=arc(after,-.175,-.026,.14,.87);
      const kick=arc(after,.075,.15,.2,.34)*(.63+.37*strength);
      const follow=arc(after,.14,.37,.49,.94),side=lead*(lift*.19-.14*sink+.08*follow);
      brace(.13+(.595+.015*strength)*sink-.19*kick,.085,.15+.07*sink,.35*lift);
      put('spine',.12-.39*lift+.80*sink-.12*kick,side);
      put('chest',-.16*lift+.34*sink-.09*kick,.75*side,-.31*side);
      put('neck',.04+.09*lift-.55*sink-.12*follow,-.88*side,.31*side);
      put('head',.12*lift-.33*sink+.12*strike,-.68*side);
      put('jaw',.07+.39*lift+.28*strike+.19*follow);
      pair((k,d)=>{
        const lag=lead*k;
        put('arm'+d,-.24-2.04*lift-.88*sink-.24*kick+lag*(.16*lift-.09*sink),k*(.13*lift-.08*sink),k*(.24+(.43+.12*strength)*lift-.14*sink));
        put('fore'+d,-.54-.44*lift+.49*sink-.34*kick,-k*.12*sink);
        put('hand'+d,-.16+.41*lift+.32*sink-.15*kick,k*.15*lift);
      });
      for(let i=0;i<7;i++)put('t'+i,.115*arc(after-i*.032,-.2,-.012,.22,.64)-.07*lift,-side*.36);
    }else{
      // Fold the wrists and set the shoulders like a pair of angled shields.
      const close=arc(t,0,w-.025,w+.15,end-.19),push=arc(after,-.084,.018,.065,.4);
      brace(.12+close*(.45+.11*strength)+.17*push,.1,.17);
      put('spine',.18+.29*close-.11*push,.13*lead*close);
      put('chest',.12*close-.19*push,-.23*lead*close);
      put('neck',-.18*close-.19*push,.09*lead*close);
      put('head',.26*close-.34*push,-.12*lead*close);
      put('jaw',.04+.42*push);
      pair((k,d)=>{
        put('arm'+d,-.33-.44*close-.39*push+k*lead*.14*close,-k*.24*close,k*(.31-.34*close+.36*push));
        put('fore'+d,-.67-.96*close+.66*push,-k*.44*close,-k*.54*close);
        put('hand'+d,-.19-.14*close,k*.23*push,k*.28*close);
      });
    }
    return;
  }
  if(key==='vespera'){
    if(!special){
      // Flight feathers fan out before a paired downstroke. Pyrewing and
      // Eternal Sun reverse the leading wing for the second volley.
      const load=arc(t,0,w-.125,w-.11,w-.035),second=n>=2?arc(t,.484,.574,.65,.84):0;
      const fire=arc(after,-.118,-.032,.052,.255),stroke=fire+second;
      const reset=n>=2?arc(t,.373,.477,.494,.568):0;
      const pull=load+reset,twist=lead*(.19*load-.32*fire+.31*second);
      const glide=arc(t,n>=2?.67:.39,n>=2?.87:.73,.95,1.23);
      brace(.14+.24*pull+.17*stroke,.19,.1,.51*pull+.13*stroke);
      put('spine',.06-.2*pull+.19*stroke,twist,.17*twist);
      put('chest',-.14*pull+.12*stroke,.28*yaw+.67*twist,-.29*twist);
      put('neck',.09*pull-.18*stroke-.21*aim,.29*yaw-.95*twist);
      put('head',-.4*aim-.12*stroke,.3*yaw-.61*twist);
      put('jaw',.08+.43*stroke);
      pair((k,d)=>{
        const wave=.075*k*lead*(fire-second);
        put('arm'+d,.09+.32*pull-(.79+.13*strength)*stroke-.15*glide-.43*stroke*aim+wave,k*(.13+.17*pull-.31*stroke),k*(.28+(.65+.14*strength)*pull+.11*stroke+.42*glide)+wave);
        put('fore'+d,-.8-.43*pull+.46*stroke,-k*.18*stroke,k*.14*pull);
        put('hand'+d,-.22+.55*stroke-.14*pull,0,k*.11*glide);
      });
      for(let i=0;i<7;i++)put('t'+i,.08+.11*stroke-.06*pull,-twist*.18,.07*sin(t*9-i*.61));
    }else{
      // A protective fold gives way to a back-arched solar crest and a slower
      // second wingbeat. The final form hangs in the high pose a little longer.
      const fold=arc(t,.01,w*.55,w-.147,w-.028),rise=arc(after,-.16,-.02,.18+.09*strength,.62);
      const flare=arc(after,.32,.58,.66,.97),sail=arc(after,.61,.86,.92,1.16);
      brace(.14+.51*fold-.09*rise+.23*flare,.12,.12+.10*rise,.88*fold+.16*rise);
      put('spine',.09+.38*fold-.33*rise+.14*flare,.07*lead*fold);
      put('chest',.21*fold-.22*rise+.09*flare);
      put('neck',.16*fold-.17*rise-.11*flare);
      put('head',.13*fold-.14*rise+.08*flare,.13*lead*flare);
      put('jaw',.05+.56*rise+.13*flare);
      pair((k,d)=>{
        const lag=.041*lead*k*flare;
        put('arm'+d,-.44*fold+.12*rise-.19*flare,k*(.12-.52*fold+.08*rise),k*(.24-.58*fold+(.77+.19*strength)*rise-.15*flare+.31*sail)+lag);
        put('fore'+d,-.85-.72*fold+.64*rise-.09*flare,0,k*(.23*rise-.34*fold));
        put('hand'+d,-.42*fold+.29*rise,k*.18*rise);
      });
      for(let i=0;i<7;i++)put('t'+i,.09+.12*rise-.085*fold,.07*sin(i*.69-t*5));
    }
    return;
  }
  // Nhalos stays afloat. The pulse travels back from the fingers to the chest,
  // while a delayed counterwave travels from the pelvis to the tail tip.
  const swell=arc(t,.005,w*.55,w-.14,w-.03);
  const hold=arc(after,-.133,-.027,special?1.50:.773,special?1.76:.96);
  const clamp=special?arc(t,1.97,2.172,2.238,2.59):0;
  const beat=special?sin(after*5.34):sin(after*PI/.12);
  const draw=hold*(.5+.5*beat),turn=.14*lead*(swell-.72*hold)+.052*draw;
  brace(.21+.19*swell+.21*clamp,.11,.16,swell*.51+.32*draw);
  put('spine',.16+.19*swell-.28*hold+.08*draw+.33*clamp,turn,.08*draw);
  put('chest',.13*swell-.17*hold+.13*draw+.14*clamp-.14*aim,.27*yaw-.47*turn);
  put('neck',-.11*swell+.19*hold-.11*draw-.31*clamp-.19*aim,.26*yaw-.27*turn);
  put('head',.09*swell-.12*draw-.18*clamp-.25*aim,.27*yaw-.15*turn);
  put('jaw',.12+.23*hold+.13*draw+.37*clamp);
  pair((k,d)=>{
    const curl=sin(after*(special?4.2:10.5)+k*1.21)*hold;
    const lift=hold*(special?.86:1.04)+curl*.11;
    put('arm'+d,-.22+.25*swell-lift+.2*draw-1.07*clamp-.36*hold*aim,k*(.21*swell-.22*clamp+.12*curl),k*(.42+.24*swell+(.23+.17*strength)*hold-.67*clamp+.12*curl));
    put('fore'+d,-.51-.44*swell+.22*hold-(special?.59:.33)*draw+.18*clamp,k*(.24*curl-.26*clamp),k*(.29*hold-.43*clamp));
    put('hand'+d,.19*swell-.21*draw+.25*clamp,k*(.41*curl-.44*clamp),k*(.14+.26*curl));
  });
  for(let i=0;i<7;i++){
    const q=t*(special?5.24:7.58)-i*.59;
    put('t'+i,.065+.11*sin(q)+.12*clamp,.11*cos(q)*(.82+strength*.29),.055*sin(q*1.2));
  }
}

