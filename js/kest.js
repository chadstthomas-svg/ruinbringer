// Kest, lightning courier. Authored in the engine's bind coordinates, with +Z forward.
import {Vector3,Color,CatmullRomCurve3} from 'three';
const {sin,cos,PI,abs}=Math,vec=a=>new Vector3(...a);
const navy=0x101832,black=0x080c1c,steel=0x334e70,blue=0x2064ca,azure=0x46d9ff,
 snow=0xe3ffff,gold=0xffb20b,brass=0xdd7d13,fur=0xf3741a,honey=0xff9b27,cream=0xffecd2,
 scarlet=0xec1731,wine=0x900f2e,rose=0xfe4250;
const pair=fn=>{for(const s of [1,-1])fn(s,s>0?'L':'R',(x,y,z)=>[s*x,y,z],points=>points.map(([x,y,z])=>[s*x,y,z]))};
const fin=t=>.015+(1-t)**.73*(.6+sin(t*PI)*.94);
const oval=t=>Math.sqrt(.00005+4*t*(1-t));

// A parallel-transport sweep. Armored trim, cloth, fur and glass use separate bake channels.
// Growth anchors are shared by the pieces of each assembly, including pinstripes and fasteners.
function tools(a){
 function sweep(b,path,size,col,glow=0,o={}){
  const N=o.n||14,M=o.m||10,direct=new CatmullRomCurve3(path.map(vec)),P=[],I=[],G=[],K=[];
  const A=vec(o.axis||[0,0,1]),cache=new Map();
  for(let i=0;i<=N;i++){
   const t=i/N,p=direct.getPoint(t),D=direct.getTangent(t);
   if(abs(D.dot(A))>.999)A.set(1,0,0);
   if(abs(D.dot(A))>.999)A.set(0,1,0);
   A.addScaledVector(D,-A.dot(D)).normalize();
   const B=new Vector3().crossVectors(D,A);
   const r=typeof size==='function'?size(t):size;
   for(let j=0;j<M;j++){
    const theta=j*PI*2/M+(o.turn||0)*t,x=cos(theta),y=sin(theta);
    const h=(o.ridges||0)*cos(theta*5+2*t)+1;
    const q=p.clone().addScaledVector(A,h*r*x*(o.flat||1)).addScaledVector(B,h*r*y);
    const shade=typeof col==='function'?col(t,x,y):col;
    if(!cache.has(shade))cache.set(shade,new Color(shade));
    const c=cache.get(shade),k=.92+.11*x+.04*sin(theta*3)+.05*t;
    P.push(q.x,q.y,q.z);
    G.push(typeof glow==='function'?glow(t,x,y):glow);
    K.push([.91,.12+(o.metal||0),o.mat===1?.75:t,o.mat||4,[c.r*k,c.g*k,c.b*k]]);
    if(i<N){const c=i*M+j,d=i*M+(j+1)%M;I.push(c,d,c+M,d,d+M,c+M)}
   }
  }
  for(let j=1;j<M-1;j++){const i=N*M;I.push(0,j+1,j,i,i+j,i+j+1)}
  a.castPart(b,P,I,G,K,o.root||path[0]);
 }
 function orb(b,c,r,col,g=0,o={}){
  const [x,y,z]=c,[w,h,d]=r;
  sweep(b,[[x,y-h,z],[x,y+h,z]],t=>w*oval(t),col,g,{n:12,m:16,flat:d/w,root:c,...o});
 }
 function ring(b,c,r,thick,col,g=0,o={}){
  const [x,y,z]=c,[w,h]=r;
  const path=Array.from({length:33},(_,i)=>{
   const k=i*PI/16;
   return [x+w*cos(k),y+h*sin(k),z+(o.skew||0)*cos(k)];
  });
  sweep(b,path,thick,col,g,{n:32,m:9,root:c,...o});
 }
 function lock(b,path,r,c,g=0,o={}){sweep(b,path,t=>r*fin(t),c,g,{ridges:.05,...o})}
 return {sweep,orb,ring,lock};
}

function portrait(a){
 const {sweep:S,orb:O,ring:R,lock:L}=tools(a),H='head';
 // Upright cupped ears with a dark rim, salmon lining and a pale inner brush.
 pair((s,side,p,f)=>{
  const top=s>0?68.8:67.3,tip=s>0?8.3:9.6;
  const path=f([[3.8,55.7,.3],[5.4,59.8,-.43],[tip-.5,top-3,-1.6],[tip,top,-1.8]]);
  S(H,path,t=>3.7*(.01+(1-t)**.73)*(1+.36*sin(PI*t)),(t,x,y)=>t>.75-.1*cos(y*5)?navy:x>.66&&t>.12?wine:x>.42?black:fur,0,{n:28,m:30,flat:.49});
  L(H,f([[5,58.7,1.05],[6.25,61,.82],[tip-.47,top-1.65,-1.5]]),1.56,0xff8e67,.04,{flat:.3});
  for(let i=0;i<3;i++)L(H,f([[4.2+i*.85,57,1.6],[4.6+i*.94,58.85,1.56],[5+i*1.06,60.6+sin(i*3)*.53,1.38]]),.73,cream,0,{flat:.56,n:9,m:8});
  // The ruff fans up at the corners, leaving a sharp line under the lenses.
  O(H,p(3.6,51.29,4.41),[2.98,1.98,1.68],cream);
  for(let i=0;i<4;i++){
   const h=53.5-i*1.1;
   L(H,f([[4.14,h,3.13],[6.62,h-.35,2.65],[10.2-i*.94,h+1.13-i*.66,.31]]),1.75-i*.14,i===0?fur:cream,0,{flat:.82});
  }
  for(let i=0;i<3;i++)L(H,f([[4.18,55-i*1.8,-.16],[5.64,54.6-i*1.9,-1.63],[7.24,54-i*2,-4.4]]),1.66,fur);
  // Copper goggles. One lens has slipped up to expose a sharply arched eye.
  const down=s>0,x=3.11*s,y=down?54.57:57.83,z=down?6.57:4.95,r=down?2.79:2.29;
  S(H,[p(4.8,y,4.65),p(6.01,y-.36,.95),p(4.48,54.9,-2.54),[0,54.9,-4.17]],.98,navy,0,{flat:.67,n:23});
  R(H,[x,y,z-.42],[r,r*.91],.64,navy,0,{skew:-.47*s});
  O(H,[x,y,z-.13],[r*.99,r*.92,1.14],(t,a)=>a>.2&&t>.57?0x10296b:0x0866a8,(t,a)=>.19+.44*(1-t)**2,{n:24,m:32,metal:.38});
  R(H,[x,y,z+.21],[r,r*.91],.38,gold,0,{skew:-.42*s,mat:1});
  R(H,[x,y,z+.36],[r*.87,r*.79],.12,azure,.92,{skew:-.3*s});
  S(H,[[x-1.76,y+.6,z+.87],[x-1.06,y+1.33,z+.85],[x+.14,y+1.66,z+.66]],t=>.16*oval(t),snow,1.18);
  O(H,[x-.74,y+.5,z+1.02],[.29,.25,.14],snow,1.37);
  O(H,p(6.22,y-.42,4.07),[.7,.82,.52],brass,0,{mat:2});
  O(H,p(6.22,y-.42,4.47),[.37,.4,.27],azure,.8);
  // Broad cheek patch and smile.
  S(H,f([[.28,51.08,7.27],[2,51.17,6.88],[4.29,51.04,5.59],[6.1,52.34,4.47]]),t=>1.28*(.065+oval(t)),cream,0,{m:16});
  S(H,f([[0,50.01,8.28],[1.36,49.94,7.94],[2.46,50.22,7.02],[3.19,50.94,6.46]]),t=>.14*oval(t),black);
  for(let i=0;i<3;i++)O(H,p(2.13+i*.42,51.19+.28*sin(i*2),8.06-i*.26),[.11,.11,.1],brass,0,{n:5,m:7});
 });
 S(H,[[1.02,55.4,7.21],[-.54,56.12,7.24],[-1.19,57.41,6.11]],.4,navy);
 S(H,[[1.04,55.42,7.6],[-.54,56.2,7.61],[-1.21,57.55,6.51]],.19,brass);
 O(H,[-3.1,54,6.31],[2.27,1.66,.74],black);
 O(H,[-3.08,53.88,6.47],[1.99,1.42,.79],cream);
 O(H,[-2.64,53.79,7.07],[1.02,1.3,.44],0x0c3646);
 O(H,[-2.64,53.68,7.26],[.85,1.08,.38],0x19d3bf,.36);
 O(H,[-2.59,53.97,7.55],[.51,.98,.22],black);
 O(H,[-2.88,54.36,7.74],[.29,.3,.12],snow,1.15);
 S(H,[[-5.86,55.77,5.38],[-4.91,55.36,6.96],[-3.11,55.01,7.44],[-1.04,54.36,7.26]],t=>.36*oval(t)+.045,black);
 // Smirk, whisker pads and nose.
 O('jaw',[0,49.79,6.14],[2.57,1.11,2.38],cream);
 O(H,[0,50.06,6.85],[2.47,.61,1.74],black);
 O(H,[0,51.32,7.2],[2.81,1.45,2.18],cream);
 S(H,[[-3.34,51.31,7.23],[-2.75,50.56,7.85],[-1.48,50.18,8.7],[0,50.08,8.74],[1.77,50.19,8.5],[2.77,50.68,7.77]],t=>.04+.14*oval(t),black,0,{n:24});
 L(H,[[-1.81,50.28,8.58],[-1.6,50.02,8.74],[-1.53,49.74,8.77]],.23,snow);
 O(H,[0,52.07,9.14],[1.43,.93,.91],black);
 O(H,[-.42,52.51,9.87],[.5,.16,.12],steel);
 for(let i=0;i<4;i++)L(H,[[1.3-i*.82,58.65,2.64],[.6-i,60.7-i*.17,.84],[-3.6-i*1.2,61.24-i*.24,-2.77]],1.53,i%2?honey:fur);
}
function courier(a){
 portrait(a);
 const {sweep:S,orb:O,ring:R,lock:L}=tools(a),C='chest',H='hips';
 // Rolled scarf and two streamers cut on the bias. Copper tracer sewn down one edge.
 for(let i=0;i<3;i++){
  const loop=Array.from({length:33},(_,j)=>{const t=j*PI/16;return [5.94*cos(t),45.93+i*.93+.51*cos(t+i*2)-.78*sin(t),.51+4.85*sin(t)]});
  S('neck',loop,1.26-i*.09,i===0?wine:scarlet,0,{n:40,m:12,axis:[0,1,0]});
 }
 O('neck',[5.32,47.13,-2.91],[2.59,2.33,2.85],scarlet);
 for(let i=0;i<2;i++){
  const wind=[[5.4,47.15,-3.28],[10.4,49.5,-6],[18.32,50-i*2.33,-9.6],[25.8,48-i*4.41,-12],[33,53-i*6.3,-14.8],[40-i*5,55-i*10,-20.4]];
  S('neck',wind,t=>(i?1.62:2.72)*(.6+.35*oval(t)+.17*sin(PI*t*3)**2),(t,x,y)=>t>.886+.068*y&&t<.93+.068*y?cream:y>.85?gold:y<-.79?wine:x>.47?rose:scarlet,0,{n:47,m:20,flat:.19});
 }
 // Messenger harness, bright bolero and a courier seal.
 O(C,[0,40.97,.1],[7.54,5.02,4.84],gold,0,{n:19,m:28,mat:1});
 pair((s,q,p,f)=>{
  const F='fore'+q,B='foot'+q,U='arm'+q,D='hand'+q,T='shin'+q;
  S(C,f([[6.9,43.65,2.35],[5.42,41.45,3.49],[3.33,39.28,4.43],[0,38.1,4.18]]),1.06,navy,0,{flat:.61});
  S(C,f([[6.94,43.65,2.91],[5.42,41.45,4.21],[3.33,39.28,5.08],[0,38.1,4.83]]),.21,azure,1.19);
  O(U,p(8.01,42.61,.14),[3.44,3.51,3.26],gold,0,{mat:1});
  S(U,f([[8.11,45.66,1.11],[10.21,44.88,1.67],[11.14,43.04,1.74]]),.43,cream);
  S(U,f([[8.31,45.34,-.44],[10.87,44.45,.17],[11.29,42.69,.68]]),.39,navy);
  // Flared race gloves and knuckle guards.
  S(F,f([[10.81,34.91,.34],[11.58,31.53,1.22],[12.54,27.69,2.4]]),t=>1.97+oval(t)*1.11,(t,x,y)=>t<.11||t>.85?navy:x<-.33?steel:gold,0,{n:22,m:18,mat:1});
  S(F,f([[11.38,32.21,1.13],[11.65,31.53,1.21],[11.86,30.97,1.44]]),3.12,navy,0,{n:5,m:18});
  S(F,f([[11.58,31.76,1.17],[11.71,31.4,1.27]]),3.16,azure,1.2,{n:4,m:18});
  O(D,p(12.69,26.16,2.84),[2.43,2.49,2.31],navy);
  for(let i=0;i<3;i++){
   const x=11.25+1.44*i;
   S(D,f([[x,26.52,3.62],[x+.15,25.26,4.22],[x-.23,23.82,3.36],[x-.54,23.94,2.34]]),t=>.91-.34*t,steel,0,{n:12,m:9});
   O(D,p(x+.06,25.63,4.81),[.65,.68,.3],i===0?cream:gold,0,{n:7,m:8});
  }
  O(D,p(10.59,26.19,4.12),[.97,1.61,1.04],navy);
  // Racer stripe and armored knee.
  S('leg'+q,f([[6.27,27,.64],[7.49,23,.74],[7.17,19.24,1.29],[6.9,16.26,1.44]]),t=>.69*oval(t),gold,0,{flat:1.34});
  O(T,p(5.11,15.94,3.22),[2.61,2.57,1.69],steel,0,{mat:1});
  S(T,f([[5.22,14.64,1.35],[5.51,10.11,.2],[5.69,5.11,-.75]]),t=>2.22+1.19*oval(t),(t,x,y)=>t>.77||x<-.4?navy:x>.33?gold:brass,0,{n:20,m:17,mat:1});
  S(T,f([[3.47,13.73,3.83],[4.91,12.71,4.16],[7.94,11.71,2.97]]),.32,navy);
  S(T,f([[3.44,12.61,3.55],[4.9,11.59,3.88],[7.89,10.64,2.76]]),.21,snow,1.21);
  // Wide spring soles, high insteps and asymmetric lacing.
  O(B,p(5.84,3.15,2.38),[3.55,2.75,6.89],navy);
  O(B,p(5.84,1.15,2.38),[3.92,1.13,7.38],black,0,{m:24});
  O(B,p(5.84,1.77,2.47),[3.85,.62,7.32],cream,0,{m:24});
  O(B,p(5.84,2.71,6.54),[3.42,1.71,3.26],scarlet,0,{m:22});
  for(let i=0;i<3;i++){
   S(B,f([[3.13,4.4,1.24+i*1.17],[5.84,5.98-.24*i,1.84+i*1.17],[8.46,4.54,2.56+i*1.17]]),.3,i===2?gold:cream);
  }
  S(B,f([[9.36,2.02,6.08],[9.26,3.21,2.05],[8.72,4.78,-1.9]]),.39,azure,1.16);
  S(B,f([[2.46,2.11,-.54],[4.53,2.83,-4.17],[6.36,2.92,-4.5],[9.09,2.37,-1.6]]),.43,scarlet);
  S(T,f([[4.54,12.21,-2.52],[5.3,10.81,-3.31],[6.56,8.42,-3.49]]),.45,gold);
  S(T,f([[4.84,11.2,-3.09],[5.77,9.71,-3.54],[6.17,7.48,-3.31]]),.17,snow,1.09);
  S('leg'+q,f([[4,25.6,3.24],[5.56,23.77,2.88],[6.53,20.26,2.48],[6.31,18.11,2.53]]),t=>.29*oval(t),cream,0,{flat:.67});
  S('leg'+q,f([[4.38,23.63,3.43],[5.63,21.37,3.37],[5.87,19.44,2.91]]),t=>.17*oval(t),azure,1.16);
  S('spine',f([[3.7,38.1,2.79],[3.18,36.67,2.96],[2.63,32.11,3.32]]),.46,steel);
  S('spine',f([[3.54,38.01,3.28],[2.95,36.64,3.42],[2.46,32.21,3.68]]),.13,azure,1.12);
 });
 S(C,[[-6.75,45,1.82],[-3.34,42,4.54],[1.11,38.4,4.94],[3.32,35.71,2.97],[4.02,34.14,.21]],1.07,black,0,{flat:.49,n:23});
 O(H,[5.32,31.39,2.41],[2.06,2.15,1.36],brass);
 O(H,[5.32,32.13,2.57],[2.14,1.28,1.49],gold);
 R(H,[5.35,31.58,3.99],[.83,.76],.19,navy);
 O(H,[5.35,31.58,4.01],[.57,.49,.23],steel);
 O(C,[.22,40,5.25],[2.25,2.29,.77],navy);
 R(C,[.22,40,5.86],[1.89,1.91],.22,brass);
 S(C,[[1.23,41.71,6.17],[-.66,40.06,6.18],[.84,40.09,6.22],[-.72,38.46,6.12]],t=>.46*oval(t),snow,1.3,{n:14,m:7,flat:.39});
 O(H,[0,30.85,0],[6.88,1.59,4.78],black);
 O(H,[0,30.85,4.68],[1.92,1.25,.53],brass);
 O(H,[0,30.85,5.08],[1.39,.79,.29],navy);
 O(H,[0,30.85,5.32],[.91,.22,.24],azure,1.17);
 // Airmail capsule on the back, with a chevron flap and wax seal.
 S(C,[[0,34.35,-4.17],[0,38.12,-4.19],[0,42.57,-4.21]],t=>4.28+.76*oval(t),navy,0,{flat:.56,n:14,m:18});
 S(C,[[0,38.21,-4.72],[0,40.62,-4.62],[0,42.81,-4.55]],t=>4.42+.71*oval(t),brass,0,{flat:.61,n:14,m:18});
 S(C,[[-4.39,41.36,-6.31],[-2.64,40.34,-7.49],[0,38.28,-7.72],[2.64,40.34,-7.49],[4.39,41.36,-6.31]],.42,cream);
 O(C,[0,38.53,-7.76],[1.47,1.42,.52],scarlet);
 O(C,[0,38.53,-8.19],[.76,.76,.15],wine);
 S(C,[[-.51,38.63,-8.39],[0,38.11,-8.42],[.61,39.17,-8.39]],.13,gold);
 // Brush follows seven live bones. Individual feathered tips break the silhouette.
 for(let i=1;i<7;i++){
  const [x,y,z]=tail[i],r=radii[i],t=tail[i+1];
  for(let k=0;k<9;k++){
   const a=k*PI*2/9+i*.66,c=cos(a),d=sin(a);
   L('t'+i,[[x+c*r*.43,y+d*r*.48,z],[x-1+c*r*.61,y+1.1+d*r*.93,z-c*r*.44],[t[0]-1+c*r,t[1]+2.5+d*r*1.33,t[2]-c*r]],r*.36,i>=5?cream:k%2?fur:honey,0,{n:10,m:8});
  }
  // Individually anchored charges travel down both faces of the brush.
  if(i>=3)for(const side of [1,-1]){
   const r1=radii[i+1],dir=i%2?1:-1;
   const lead=[x+dir,y+.28*r,z+side*(r-.47)];
   const elbow=[x-2.23,y+r*.33+dir*1.52,z+side*(r+.63)];
   const kink=[x-1.63,y+r*.11-dir*.74,z+side*(r+.52)];
   const end=[t[0]-2,t[1]+2.11,t[2]+side*(r1+1.08)];
   S('t'+i,[lead,elbow,kink,end],u=>.07+.76*oval(u),i===6?gold:blue,.31,{n:17,m:9});
   S('t'+i,[lead,elbow,kink,end].map(([x,y,z])=>[x,y,z+side*.53]),u=>.059+.27*oval(u),snow,1.48,{n:18,m:8});
  }
 }
}
const tail=[[0,26,-3],[-1,23,-9],[-4,20,-14],[-9,18,-18],[-15,18,-20],[-20,21,-21],[-24,26,-20],[-27,32,-17]];
const radii=[2.51,3.65,4.98,6.27,6.56,5.47,3.71,.5];

export function install(PLANS,FORMS){
 const j={hips:[0,28,0],spine:[0,33,0],chest:[0,39,.2],neck:[0,46,.5],head:[0,51,1.5],jaw:[0,50,4],
 armL:[7.73,42.56,.16],foreL:[10.81,34.91,.34],handL:[12.61,27.53,2.41],legL:[3.47,27,0],shinL:[5.11,15.94,1.61],footL:[5.69,4.02,-.75]};
 for(let i=0;i<7;i++)j['t'+i]=tail[i].slice();
 for(const [b,[x,y,z]] of Object.entries(j))if(b.endsWith('L'))j[b.slice(0,-1)+'R']=[-x,y,z];
 PLANS.kest={j,name:'Kest',role:'Lightning courier',blurb:'A racing fox who delivers every message, even in a lightning storm. Electric relays in both gloves launch the beam.',
 col:azure,rage:0xff6234,h:63,rad:8,k:.42,fly:true,speed:43,run:88,air:94,hp:1000,melee:1.12,emit:['hands',0,0,0],stride:.89,knee:1.12,
 shell:gold,horn:navy,trim:brass,shellM:.18,bump:.11,amp:.032,rough:.61,metal:.04,crack:.08,skinTex:'hide',skinScale:.14,skinN:.34,skinC:.19,h1:.424,h2:.214,relief:.027,
 skin(x,y,z){
  if(z<-7||y>48){
   if(z<-7&&x< -20.2+sin(2*y+z))return [1,.85,.62];
   const k=.94+.08*sin(x*4+y+sin(z*3));
   return [.95*k,.206*k,.012];
  }
  return [.009,.024,.069];
 },
 p:[['hips',-2.6,27,0,2.6,27,0,4.19,4.19],['spine',0,29,0,0,37,.13,4.18,4.24],['chest',0,37,.1,0,42,.15,4.21,4.46],
 ['chest',2.79,40,.07,6.4,42.59,.14,3.59,2.97,1],['neck',0,44,.2,0,51,1.54,2.9,2.63],
 ['armL',7.96,42.59,.14,10.81,35,.34,2.92,1.82],['foreL',10.81,35,.34,12.6,27.41,2.41,2.12,1.68],
 ['legL',3.58,27,0,5.12,16,1.64,3.72,2.33],['legL',4.71,24,-.52,5.28,18,.02,2.91,2.12],['shinL',5.1,16,1.61,5.69,4.15,-.75,2.55,1.93],
 ['footL',5.69,4.04,-.7,5.84,2.36,5.61,2.2,1.95],...tail.slice(1).map((p,i)=>['t'+i,...tail[i],...p,radii[i],radii[i+1]])],
 hd:[['head',0,53.72,.61,0,54.32,1.57,5.12,5.47],['head',2.84,53.52,1.69,3.12,52.97,3.35,3.67,2.75,1],['head',0,53,3.19,0,51.82,6.34,3.61,1.98]],
 hn:[['handL',12.58,27.53,2.41,12.69,25.61,3.02,1.62,1.74]],jw:null,cv:null,extra:courier};
 FORMS.kest=['Kest','Kest, Quickwire','Kest, Thunderstep','Kest, Skybreaker'].map((name,i)=>({name,sc:[1,1.1,1.2,1.32][i],mul:[1,1.35,1.8,2.4][i],hp:[1,1.25,1.55,2][i],col:[azure,0x438aff,0x41efff,0x98faff][i],skin:[1,1,1],ck:[0,.16,.33,.56][i],add:a=>upgrade(a,i)}));
}

function upgrade(a,n){
 const {sweep:S,orb:O,ring:R,lock:L}=tools(a);
 function jet(b,c,r,sgn){
  const [x,y,z]=c,root=c;
  for(const [dr,dz,color,g] of [[1,0,navy,0],[.89,.32,gold,0],[.79,.61,steel,.22],[.67,.81,blue,.56],[.45,1,azure,1.27]]){
   R(b,[x,y,z+dz*r],[r*dr,r*dr],r*.14,color,g,{root,mat:1,n:26,m:8});
  }
  O(b,[x,y,z+.42*r],[r,r,r*.66],navy,0,{root});
  O(b,[x,y,z+1.11*r],[.38*r,.38*r,.17*r],snow,1.41,{root});
  for(let i=0;i<8;i++){
   const k=i*PI/4;
   const path=Array.from({length:5},(_,j)=>{
    const t=j/4,q=k+sgn*t*.58,rad=r*(.48+.35*t);
    return [x+rad*cos(q),y+rad*sin(q),z+r*(1.09-t*.31)];
   });
   S(b,path,t=>.028+.139*r*oval(t),cream,.42,{root,n:7,m:7,flat:.6});
  }
 }
 function flash(b,path,w,c,anchor=path[0]){
  // A thin, angular inner bolt, nested in a faceted outer shell.
  const pts=path.map(vec),r=Array.from({length:pts.length-1},(_,i)=>[pts[i],pts[i].clone().lerp(pts[i+1],.09),pts[i].clone().lerp(pts[i+1],.91)]).flat();
  const path2=[...r,pts.at(-1)].map(p=>p.toArray());
  S(b,path2,t=>w*(.015+.83*(1-t)**.54+.24*sin(t*PI*3)**2),c,t=>.13+t*.54,{root:anchor,n:36,m:10,flat:.48,mat:1});
  S(b,path2.map(([x,y,z],i)=>[x,y,z+w*.47*(1-i/(path2.length-1))**.56]),t=>w*(.042+.19*(1-t)**.44),snow,1.33,{root:anchor,n:34,m:8,flat:.75});
 }
 pair((s,q,p,f)=>{
  const F='fore'+q,T='shin'+q,H='head',C='chest';
  if(n===1){
   // Capacitor cuffs, sprint vanes and ear receivers.
   jet(F,p(12.41,31.16,3.35),2.16,s);
   jet(T,p(5.21,15.48,4.05),1.64,s);
   for(let i=0;i<3;i++){
    const x=i*1.69;
    L(F,f([[12,31.54-i,1.4],[15.29,34-i,.14],[19.64-x,39.65-2*i,-3.53]]),1.18,i===1?steel:gold,i===1?.4:0,{flat:.4,n:18});
    L(T,f([[6.62,10-i,.25],[9,11-i,-2.8],[11.44-x,14.16-2*i,-8.46]]),1.14,i===0?gold:navy,.21,{flat:.51});
   }
   flash(F,f([[12,32.11,3.34],[16.81,35.31,.7],[16.44,34.04,.46],[20.34,40.49,-3.3]]),.73,blue);
   flash(T,f([[6.77,10.86,.33],[9.56,11.88,-3.32],[9.36,10.34,-3.54],[12.14,14.81,-9.07]]),.66,blue);
   O(H,p(6.38,56.48,.69),[1.68,1.92,2.21],navy,0,{mat:1});
   jet(H,p(6.87,56.52,2.34),1.21,s);
   flash(H,f([[7.51,56.24,.81],[10.27,58.48,-1.54],[9.97,56.96,-1.91],[13.63,61.16,-3.11]]),.81,gold);
  }else if(n===2){
   // A pair of electric brushes fan out from the hips. Each has a hollow center.
   const start=p(1.83,28.1,-3),b='hips',l=s>0?1:.83;
   const point=(t,a,r)=>{
    const wave=t*PI;
    const x=1.83+l*(33*t+1.43*sin(wave*2)),y=28.1+(s>0?-7:5)*sin(wave*.87)+(s>0?7:14)*t*t*t,z=-3-16*sin(wave*.64);
    const d=r*(.2+sin(wave)**.8)*(.92+.14*sin(wave*3));
    return p(x,y+d*cos(a+4*t),z+d*sin(a+4*t));
   };
   for(let i=0;i<10;i++){
    const phi=2*PI*i/10;
    const pts=Array.from({length:15},(_,j)=>point(j/14,phi,i%3===0?5.64:4.26));
    S(b,pts,t=>(.07+.87*oval(t))*(i%3===0?.42:1.25),(t,x,y)=>i%3===0?snow:t>.75-.04*y?azure:i%2?blue:navy,t=>i%3===0?1.38:.12+.79*t*t,{n:34,m:10,root:start,flat:.72});
    for(let j=0;j<3;j++){
     const t=.38+j*.17;
     const a=point(t,phi,3.74),e=point(t+.14,phi,5.79),u=point(t+.24,phi,7.18);
     L(b,[a,e,u],1.16,j===2?snow:i%3===0?gold:blue,j===2?1.04:.39,{root:start,n:11,m:8,flat:.6});
    }
   }
   // Enlarged gold shoulder fairings and segmented thigh rails.
   const U='arm'+q,D='leg'+q;
   S(U,f([[7.89,43.12,1.1],[10.55,44.42,.47],[14.41,46.01,-1.26]]),t=>3.9*fin(t),navy,0,{n:19,m:18,mat:1});
   S(U,f([[8.74,45.54,1.72],[11.49,46.11,1.76],[15.01,46.18,-1.56]]),t=>1.43*fin(t),gold,0,{mat:1});
   S(U,f([[8.71,44,3.8],[10.6,44.43,3.63],[14.69,46.06,-.92]]),.32,azure,1.22);
   for(let k=0;k<3;k++){
    const y=25.76-k*2.32;
    S(D,f([[3.67,y,3.28],[5.18,y+.46,3.33],[7.33,y+1,1.24]]),t=>.8*oval(t),k===0?gold:steel,0,{mat:1});
   }
   flash(H,f([[2.89,58.95,-1.28],[4.8,61.68,-4.21],[4.5,60.43,-4.11],[7.68,65.17,-8.71]]),1.17,blue);
  }else{
   // Five swept lightning forks on each shoulder. The inner negative spaces
   // separate the cyan leading edges from the gold runners behind them.
   const start=p(5.4,42.42,-3.91);
   jet(C,p(7.87,44.61,-6.04),3.07,s);
   for(let i=0;i<5;i++){
    const h=30.77-7.74*i,w=34.36+sin(i*.86)*9.04,z=-14-1.43*i;
    const edge=f([[5.4,42.42,-3.91],[16.62,42+h*.39,-9.82],[w*.74,42+h*.66+2,z],[w*.62,42+h*.57-3,z-.66],[w,42+h,z-1.59]]);
    flash(C,edge,2.49-i*.17,i%2?blue:navy,start);
    const blade=edge.map(([x,y,z],j)=>[x*.99,y+(j>0?1.47:.52),z-.42]);
    S(C,blade,t=>(1.23-.14*i)*fin(t),i%2?cream:gold,.2,{root:start,n:26,m:10,flat:.36});
    for(let j=0;j<3;j++){
      const bias=j*.68;
      const [x,y,z2]=edge[2];
      L(C,[[x-s*4,y-1-bias,z2],[x+s*bias,y+.7-bias,z2-.18],[x+s*(4+1.44*j),y+2+h*.15-bias,z2-.54]],.67,j===1?gold:azure,j===1?.08:1.1,{root:start,n:14,m:8});
    }
   }
   // Forked head crest with illuminated edge. Kept behind the ears.
   flash(H,f([[3.2,56.88,-1.8],[8.5,61.44,-4.69],[8.43,60.26,-6.18],[16.57,69.01,-9.45]]),1.53,gold);
   flash(H,f([[4,57,-2.1],[7.22,63.44,-4.76],[7.46,62,-5.32],[11.91,72.99,-7.81]]),1.52,blue);
   L('neck',f([[5.12,46.28,-.1],[9.94,48.72,-1.58],[15.71,53.92,-4.95]]),1.63,scarlet);
   flash(F,f([[11.44,31.81,.39],[15.12,34.91,-3.2],[14.82,32.6,-3.82],[20.92,35.77,-8.16]]),2.17,gold);
  }
 });
 if(n===3){
   const c=[0,56.21,-11.3];
   for(let k=0;k<9;k++){
    const a0=2*PI*k/9;
    for(let i=0;i<2;i++){
     const path=Array.from({length:11},(_,j)=>{
      const t=a0+j*.062,r=21.93-i*.92-j*.104;
      return [r*cos(t),c[1]+r*sin(t),c[2]];
     });
     S('chest',path,t=>(i?.16:.53)*(.21+oval(t)),i?snow:gold,i?1.35:.11,{root:[0,39,-4],mat:1,n:16,m:10});
    }
    L('chest',[[20.8*cos(a0),c[1]+20.8*sin(a0),-11.3],[22.6*cos(a0),c[1]+22.6*sin(a0),-11.3],[25*cos(a0-.05),c[1]+25*sin(a0-.05),-11.3]],.58,azure,1.5,{root:[0,39,-4]});
   }
 }
}

