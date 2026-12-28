// Lyra • Rose window moth. Bind coordinates in metres, +Z forward.
// Every silk panel is two-sided with a stitched rim. The pattern lives in 
// radial coordinates, so the reverse side retains its markings in flight.
import {Color,Vector3,CatmullRomCurve3} from 'three';
const {PI,sin,cos,abs,pow,max,min}=Math, tau=2*PI;
const V=p=>new Vector3(...p);
const both=fn=>{fn(1,'L');fn(-1,'R')};
const plum=0x451845,ink=0x191128,dusk=0x31183c,rose=0xc53870,blush=0xff849f,
      milk=0xffedd4,metal=0xf7bd72,pearl=0xfff7ec,jade=0x79fcdc,lilac=0xbc92ed;
const pink=0xff6baf;
const rgb=c=>new Color(c).toArray();
const lerp=(a,b,t)=>a+(b-a)*t;
const mix=(a,b,t)=>a.map((x,i)=>lerp(x,b[i],t));
const fade=(a,b,t)=>min(1,max(0,(t-a)/(b-a)));
const petal=x=>.014+sin(PI*x)**.72;

// Sweep a convex, tapered section through a line of control points. A shallow
// lenticular section makes the edge catch sunlight independently of its face.
function ornaments(a){
 function sweep(b,path,width,c,gl=0,flat=.85,n=13,m=8,root=path[0],mat=4){
   const curve=new CatmullRomCurve3(path.map(V)),P=[],I=[],G=[],K=[],A=V([0,0,1]);
   const C=rgb(c),edge=rgb(metal),blade=mat===3;
   for(let i=0;i<=n;i++){
     const t=i/n,p=curve.getPoint(t),D=curve.getTangent(t);
     if(abs(A.dot(D))>.999)A.set(1,0,0);
     if(abs(A.dot(D))>.999)A.set(0,1,0);
     A.addScaledVector(D,-A.dot(D)).normalize();
     const B=new Vector3().crossVectors(D,A);
     const r=typeof width==='function'?width(t):width*petal(t);
     for(let j=0;j<m;j++){
       const theta=tau*j/m,x=cos(theta),y=sin(theta);
       const ridge=abs(y)**10,shaft=abs(x)**14;
       const v=p.clone().addScaledVector(A,r*x*flat*(blade?1-.4*abs(y):1)).addScaledVector(B,r*y);
       P.push(v.x,v.y,v.z);
       const k=(mat===2?.93:.78)+.17*shaft;
       const shade=blade?mix(C,edge,.38*shaft):C;
       G.push(gl*(blade?.4+1.39*ridge+.17*shaft:1));
       K.push([.9,.25+(blade?.32:.15)*ridge,.48+.48*t,mat,shade.map(q=>q*k)]);
       if(i<n){const k=i*m+j,l=i*m+(j+1)%m;I.push(k,l,k+m,l,l+m,k+m)}
     }
   }
   for(let j=1;j<m-1;j++){const e=m*n;I.push(0,j+1,j,e,e+j,e+j+1)}
   a.castPart(b,P,I,G,K,root)
 }
 function gem(b,p,w,h,d,c,g=0,r=p,n=8,m=10){
   const [x,y,z]=p;
   sweep(b,[[x,y-h,z],[x,y+h,z]],t=>w*Math.sqrt(.0004+4*t*(1-t)),c,g,d/w,n,m,r)
 }
 function thread(b,path,r,c=metal,gl=.22,root=path[0],n=14){
   sweep(b,path,t=>r*(.76+.24*sin(PI*t)),c,gl,1,n,6,root,2)
 }
 return {sweep,gem,thread}
}

// The four lobes open in different directions. Long tails, deep scallops and 
// little glints of watered silk are part of the surface, not transparent decals.
const panels=[
  [.63,-1.44,[13,26,31,29,26,24,25,32,34],9,.36,.67,.144,.156,0],
  [-.12,-1.37,[26,34,39,40,42,49,41,34],7,.50,.77,.16,.124,1],
  [1.02,-.4,[22,39,48,47,43,37,31],7,.42,.69,.15,.158,2],
  [.59,-.69,[47,58,61,58,53,50,56,44],8,.51,.78,.15,.133,3]
];
function cloak(a,n){
 const {sweep,gem,thread}=ornaments(a);
 const [high,low,lens,rays,spot,u0,rt,ru]=panels[n],N=rays*10,M=40;
 const [dark,mid,hot,light,bright,trim,black,night]=[dusk,plum,n===2?blush:rose,n===3?milk:blush,pearl,metal,ink,0x4f5283].map(rgb);
 const f=(t,i)=>lens[i]??lens[i<0?0:lens.length-1];
 function length(t){
   const u=t*(lens.length-1),i=Math.floor(u),r=u-i;
   const A=f(t,i-1),B=f(t,i),C=f(t,i+1),D=f(t,i+2);
   return B+.5*r*(C-A+r*(2*A-5*B+4*C-D+r*(-A+3*B-3*C+D)));
 }
 both(s=>{
   const root=[s*3.1,48,-3.14],B='chest';
   function pt(t,u,h=0){
     const a=lerp(high,low,t),k=cos(t*tau*rays);
     const r=length(t)*u*(1-(.026+n*.002)*(1-k)*u**4);
     const z=-3.14-(.205+.095*n)*r-1.3*sin(t*PI)*u+.51*k*u+.61*sin(PI*u*2)*u;
     return [s*(3.1+r*cos(a)),48+r*sin(a),z+h]
   }
   const P=[],I=[],G=[],K=[],W=N+1,R=W*(M+1);
   function quad(i,j,k,l,flip){if(flip)I.push(i,k,j,j,k,l);else I.push(i,j,k,j,l,k)}
   for(let side=0;side<2;side++){
     const sign=1-2*side;
     for(let i=0;i<=M;i++)for(let j=0;j<=N;j++){
       const t=j/N,u=.019+.981*i/M,w=t*rays,a=tau*w,vein=max(0,cos(a))**22;
       const r=.13+.21*(1-u)+.08*vein;
       P.push(...pt(t,u,sign*r));
       const v=u+.029*cos(a+.6)*sin(u*PI)+.017*sin(2*tau*t);
       let c=mix(dark,mid,fade(.07,.47,v));
       c=mix(c,hot,fade(.44,.84,v)); c=mix(c,light,fade(.68,.86,v)*.73);
       const band=fade(.77,.805,v)*fade(.87,.82,v),hem=fade(.853,.91,u);
       c=mix(c,dark,max(band*.91,hem));c=mix(c,black,.71*vein);
       const dot=max(0,-cos(a))**3*fade(.88,.928,u)*fade(.98,.92,u);
       const knot=fade(.972,.99,u); c=mix(c,bright,max(knot*.73,dot));
       let g=.045+.1*v+.66*dot+.45*knot;
       // Ocelli have an asymmetric gold iris and a pale inward crescent.
       const x=(t-spot)/rt,y=(u-u0+.8*u0*(length(t)/length(spot)-1))/ru,h=Math.hypot(x,y);
       if(h<1.54){
         c=mix(c,black,fade(1.54,1.24,h));c=mix(c,trim,fade(1.29,1.18,h));
       }
       const strength=.64+.19*(1-vein)+.13*sin(1.14*j+2.78*i)+.1*cos(2*a-3*u);
       G.push(g);K.push([.64+.35*fade(.08,.62,u),.21+.25*vein+.26*knot,u,4,c.map(v=>v*strength)]);
       const q=side*R+i*W+j;
       if(i<M&&j<N)quad(q,q+1,q+W,q+W+1,s*sign<0);
     }
   }
   for(let i=0;i<M;i++)for(let j of [0,N]){
     const k=i*W+j;quad(k,k+W,k+R,k+W+R,(j===0)===(s>0))
   }
   for(let j=0;j<N;j++)for(let i of [0,M]){
     const k=i*W+j;quad(k,k+1,k+R,k+R+1,(i===M)===(s>0))
   }
   a.castPart(B,P,I,G,K,root);
   // Raised appliqué on both faces. Reparameterise the radius around each eye
   // so the natural scallops of the silk don't distort the pupil.
   for(const face of [-1,1]){
     const at=(t,u,m=.26)=>pt(t,u,m*face);
     for(let j=0;j<=rays;j++){
       const t=j/rays,edge=!j||j===rays;
       const stop=Math.abs(t-spot)<rt*1.24?u0-ru*1.28:1;
       const path=Array.from({length:7},(_,k)=>at(t,lerp(.028,stop,k/6),.4-.18*k/6));
       thread(B,path,edge?.28:.115,edge?metal:0xc87665,edge?.44:.16,root,11);
       if(!edge){
         gem(B,at(t,.99),.37,.46,.32,milk,.9,root,5,6);
       }
     }
     function iris(q,radius,h) {
       const t=spot+rt*radius*cos(q);
       return at(t,u0+ru*radius*sin(q)-.8*u0*(length(t)/length(spot)-1),h);
     }
     const oval=(radius,from,to,m)=>Array.from({length:23},(_,k)=>{
       const q=lerp(from,to,k/22);
       return iris(q,radius,m)
     });
     const pos=[],tri=[],glow=[],bake=[],count=42;
     const rows=[[0,.84,black],[.45,.81,black],[.69,.77,night],[.77,.75,black],
        [.81,.75,light],[.92,.64,hot],[.96,.61,dark],[1.02,.59,black],
        [1.06,.57,trim],[1.16,.54,trim],[1.21,.44,black],[1.26,.11,black]];
     for(let i=0;i<rows.length;i++){
       const [r,d,c]=rows[i];
       for(let k=0;k<count;k++){
         const q=tau*k/count,w=sin(q*19)*.18;
         pos.push(...iris(q,r||.002,d));
         const ring=i===4||i===5;
         bake.push([.94,.44,.66,4,c.map(v=>v*(ring?.81+w:.81+.08*w))]);
         glow.push(ring?.4:.06);
         if(i>0){
           const v=(i-1)*count+k,u=(i-1)*count+(k+1)%count;
           if(face*s>0)tri.push(v,v+count,u,u,v+count,u+count);
           else tri.push(v,u,v+count,u,u+count,v+count)
         }
       }
     }
     a.castPart(B,pos,tri,glow,bake,root);
     thread(B,oval(1.17,0,tau,.58),.16,metal,.25,root,44);
     sweep(B,oval(.75,-.53,3.44,.97),.69+.12*n,milk,.41,.56,30,10,root);
     const eye=iris(3.97,.086,1.04);
     gem(B,eye,.96+n*.18,1.16+n*.19,.53,jade,.36,root,11,12);
     gem(B,iris(2.76,.42,1.03),.41,.45,.31,milk,1.39,root,7,8);
     for(let j=0;j<7;j++){
       const h=.13+.19*sin(PI*j/6);
       gem(B,iris(3.73+.33*j,1.36,.46),h,h*1.38,h,milk,.68,root,5,6)
     }
     // Ember-coloured darts between the gilt rays.
     for(let j=0;j<rays;j++){
       const t=(j+.5)/rays,u=abs(t-spot)<1.42*rt?.38:.66;
       sweep(B,[at(t,.13,.42),at(t,u-.13,.39),at(t,u,.34)],.46+.11*n,j%2?rose:metal,.21,.27,9,6,root);
       gem(B,at(t,u+.022,.34),.28,.34,.31,milk,.73,root,5,6)
     }
   }
   if(n===1||n===3){
     const q=(t,u,h)=>pt(t,u,h);
     const base=q(n===1?.71:.86,.92,0),x=base[0]*s,y=base[1],z=base[2];
     for(let i=0;i<2;i++){
       const p=(dx,dy,dz)=>[(x+dx)*s,y+dy*min(.84,(y-3.8)/21),z+dz];
       const path=[base,p(2,-8,-2),p(-1+i*4,-16,1),p(-5+i*8,-21+i*5,4),p(-8+i*10,-17+i*6,6)];
       sweep(B,path,t=>(.1+1.7*(1-t)**1.5)*(i?.67:1),i?milk:rose,.37,.36,26,8,root);
       gem(B,path[4],.66,1.16,.57,metal,.76,root)
     }
   }
 })
}

// A porcelain mask over a plum hood. The lower jaw is an enclosed point,
// with no open mouth. Fine combs grow from the inside of each antenna.
function mask(a){
 const {gem,sweep,thread}=ornaments(a),b='head';
 sweep(b,[[0,55.9,3.52],[0,58,3.11],[0,61,2.6],[0,64.03,1.8]],
   t=>.14+4.34*petal(t)*(.55+.84*t),milk,.04,.49,29,30);
 gem(b,[0,62.4,4.3],.58,.91,.31,metal,.23);
 gem(b,[0,62.39,4.58],.37,.68,.22,rose,.66);
 both(s=>{
   const p=(x,y,z)=>[s*x,y,z],path=(...l)=>l.map(p1=>p(...p1));
   // Tapered sockets and a glowing almond-shaped inlay beneath gold brows.
   const eye=path([.45,59.41,5.2],[1.43,59.63,5.18],[2.53,60.16,4.78],[3.76,61.27,3.68]);
   sweep(b,eye,t=>.045+.85*petal(t)*(1.31-.88*t),ink,0,.46,22,12);
   sweep(b,path([.84,59.58,5.49],[1.64,59.77,5.52],[2.82,60.47,4.94]),.44,blush,1.78,.55,16,10);
   gem(b,p(1.49,59.76,5.74),.145,.38,.1,milk,1.85);
   sweep(b,path([.42,60.23,5.2],[1.55,60.8,5.12],[3.71,61.79,3.56]),.21,metal,.26,.65,12,8,undefined,2);
   sweep(b,path([2.55,59.67,4.79],[2.1,58.97,4.96],[1.04,57.65,4.59]),.24,rose,.26,.5);
   thread(b,path([.03,56.15,3.74],[2.98,58.67,4.22],[4.17,61.36,3.01],[4.58,64.51,.95]),.19);
   sweep(b,path([2.91,59.37,3.42],[4.43,61.8,2.2],[4.35,64.83,1.05],[3.3,66.82,.08]),
     t=>.13+1.14*petal(t)*(1.53-1.14*t),milk,.18,.64,18,10);
   for(let i=0;i<3;i++){
     sweep(b,path([2,62-i,-.26],[4.65+i*.66,60.7-i*1.2,-1.57],[5.24+i*1.58,56-i*1.24,-3.5]),
       1.85, i===2?rose:plum,.11,.56)
   }
   const comb=path([1.9,62.5,1.16],[3.6,67,1.29],[7.15,70.5,.5],[11.89,70.87,-1.62],[14.87,69.16,-3.82]);
   const r=new CatmullRomCurve3(comb.map(V));
   sweep(b,comb,t=>.08+.55*(1-t),metal,.42,.84,28,9);
   for(let i=0;i<15;i++){
     const t=.17+.052*i,pt=r.getPoint(t),q=r.getTangent(t),dx=-q.y*s,dy=q.x*s;
     const w=sin(PI*(t-.09))**.73;
     for(const k of [-1,1]){
       const dot=(u,v)=>[pt.x+s*(q.x*s*u+v*dx*k),pt.y+q.y*u+v*dy*k,pt.z-.31*u-.08*v];
       const l=(k===1?3.35:1.72)*w;
       sweep(b,[pt.toArray(),dot(.51,l*.71),dot(1.71,l)],.34*(.58+.45*w),i>=11?milk:k===1?blush:rose,.24+.47*t,.76,7,6)
     }
   }
   gem(b,comb.at(-1),.54,.61,.63,milk,1.23);
   // Pearl-drop earrings.
   thread(b,path([3.87,59.56,2.71],[4.5,58.02,2.94],[4.6,56.23,3.2]),.12);
   gem(b,p(4.6,56,3.2),.47,.93,.53,jade,.36)
 })
}

function costume(a){
 const {sweep,gem,thread}=ornaments(a);
 mask(a);
 const B='chest',H='hips';
 // Folded damask, shoulder ruff and a heart-shaped clasp.
 gem(B,[0,48,4.26],2.1,3.27,1.19,metal,.22);
 gem(B,[0,48.35,5.08],1.46,2.49,.74,ink);
 gem(B,[0,48.35,5.76],.88,1.62,.59,blush,1.37);
 gem(B,[0,48,-5.1],2.57,4.22,1.2,milk,.23);
 gem(B,[0,48,-6.1],1.46,2.62,.65,rose,.82);
 both((s,d)=>{
   const p=(x,y,z)=>[s*x,y,z],path=(...l)=>l.map(h=>p(...h));
   const arm='arm'+d,fore='fore'+d,shin='shin'+d;
   for(let i=0;i<7;i++){
     const v=i/6,a=PI*(v-.41),c=cos(a),u=sin(a);
     const x=7.64*c,y=53.2+v*2,z=4.9*u;
     sweep(B,[p(.55,50.36,u*3.01),p(x*.76,53.12,z),p(x*1.28,y+1.08,z*1.34)],
       2.24,i%3?milk:blush,.14,.78,11,8)
   }
   sweep(B,path([.19,46.45,4.79],[4.54,49.36,4.06],[8.83,53.13,1.8]),1.88,rose,.21,.48);
   thread(B,path([.85,45.43,4.53],[4.57,47.31,4.31],[8.19,51.56,2.62]),.32);
   thread(B,path([.62,44.66,4.42],[4.73,45.83,3.88],[7.46,49.01,3.14]),.14);
   for(let i=0;i<3;i++){
     const y=36.29+2.48*i;
     thread('spine',path([0,y-.69,3.81],[2.23,y,3.38],[3.88,y+1.53,1.44],[4.09,y+2.63,-.6]),.19);
     gem('spine',p(.66,y-.38,3.91),.29,.33,.29,milk,.71)
   }
   sweep(arm,path([8.8,48.78,1.6],[10,52.4,.92],[12.89,55.49,.13]),2.61,plum,.12,.79);
   sweep(arm,path([8.26,48.75,1.83],[10.56,51.19,2.59],[13.34,53.71,.82]),1.06,milk,.21,.46);
   gem(arm,p(10.5,51.27,3.01),.73,.76,.47,metal,.64);
   sweep(fore,path([12,42,1.08],[13.03,37,1.69],[14.35,31.35,2.72]),2.15,plum,.17,.55);
   thread(fore,path([11.23,40.8,1.74],[12.87,37.13,2.91],[14.77,32,3.41]),.29);
   sweep(shin,path([5.1,21,1.96],[5,16.74,2.69],[5.6,4.1,.25]),1.85,milk,.08,.57,16,10);
   gem(shin,p(5.16,17.27,3.58),.68,1.58,.42,rose,.67);
   thread(shin,path([5.08,17.23,3.84],[5.55,11.04,3.36],[5.51,5.1,.88]),.22);
   sweep('foot'+d,path([5.33,3.36,-1],[5.78,2.08,3.4],[6.33,1.07,7.17]),1.35,metal,.22,.78);
   // A split overskirt with a separate binding at the hem. Leave the knees free.
   for(let i=0;i<5;i++){
     const a=-.93+.62*i,x=cos(a),z=sin(a),l=1-i/5;
     const A=p(3.37*x,37.52,2.6*z),M=p(7.59*x,31,4.61*z),tip=p(12.16*x,19+8*l,7.42*z-3.64);
     sweep(H,[A,M,tip],3.23-.22*i,i===1?rose:plum,.12,.47,16,10);
     thread(H,[A,[M[0]+s*.48*x,M[1],M[2]+1.42],[tip[0]+s*.5,tip[1],tip[2]]],.21,i===1?milk:metal)
   }
   gem(H,p(2.55,34.1,4.64),1.18,2.7,.71,metal,.28)
 })
 for(let i=0;i<7;i++){
   const y=34.5-i*4,z=-4.6-.8*i,r=3.6-.34*i;
   sweep('t'+i,[[0,y+1.41,z],[0,y-2.92,z-.93],[0,y-7.3,z-2.33]],r,rose,.21,.27);
   gem('t'+i,[0,y-2,z-1.7],r*.25,1.67,.27,milk,.36)
 }
}

// Nesting blades share their growth origin with the bracer rivet. The broad
// cutting plane leans forward so the curve reads in the raised guard pose.
function crescents(a,n){
 const {sweep,gem,thread}=ornaments(a);
 both((s,d)=>{
   const B='fore'+d,p=(x,y,z)=>[s*x,y,z],root=p(14.51,36.45,1.5);
   if(!n){
     gem(B,p(14.48,36.8,1.3),2.7,2.96,2.04,metal,.13);
     gem(B,p(15.16,36.8,2.86),1.46,1.77,1.06,rose,.68);
   }
   const r=7.1+n*3.4;
   const arc=Array.from({length:15},(_,i)=>{
     const q=lerp(-1.61,1.53,i/14);
     return p(14.1+r*.71*cos(q)-2.25*sin(q),36.06+r*.82*sin(q),2.29+r*(.17*cos(q)-.54*sin(q)));
   });
   sweep(B,arc,t=>(1.34+.22*n)*petal(t),[milk,rose,lilac,pearl][n],.6+.09*n,.37,34,12,root,3);
   thread(B,[root,arc[7]],.8,metal,.28,root);
   const ridge=arc.slice(2,13).map(([x,y,z])=>[x,y,z+.67]);
   sweep(B,ridge,.2,n%2?metal:rose,.42,.76,22,6,root);
   gem(B,ridge[5],.69,.91,.41,n%2?milk:jade,.68,root);
   if(n===1){
     for(let i=0;i<3;i++){
       const A=p(8.95+i*.28,51.54,0);
       sweep('arm'+d,[A,p(11+i,54-i,1.1),p(12.5+2*i,59-i*1.65,.5)],1.54,i===1?milk:rose,.36,.41,15,9,A)
     }
   }
   if(n===2){
     const A=p(2.3,61.51,-1.4);
     sweep('head',[A,p(6.4,65.1,-2.7),p(7.1,70.68,-3.38),p(4.33,75,-4)],
       t=>1.34*petal(t),milk,.58,.67,25,10,A,3);
     sweep('head',[A,p(4.01,66,-1.51),p(3.5,69,-1.08),p(1.2,71,-.64)],.71,rose,.29,.57,20,10,A)
   }
 });
 if(n===3){
   const root=[0,58,-3],B='head';
   const moon=(t,r=14.3)=>[r*sin(t),63.1+r*cos(t),-5.51];
   thread(B,Array.from({length:33},(_,i)=>moon(tau*i/32)),.37,metal,.68,root,80);
   for(let j=-5;j<=5;j++){
     const t=j*.241,w=j===0?1.25:.67;
     sweep(B,[moon(t,13),moon(t,15),moon(t,j===0?20.3:j%2?16:17.5)],w,j%2?metal:pearl,.75,.37,8,6,root);
     gem(B,moon(t,14.2),w*.84,w*.89,w,blush,1.04,root,6,7)
   }
 }
}

export function install(PLANS,FORMS){
 const origin=PLANS.astral;
 const j=Object.fromEntries(Object.entries(origin.j).map(([k,p])=>[k,p.slice()]));
 Object.assign(j,{armL:[8.46,51.4,0],foreL:[11.92,41.3,.1],handL:[14.11,32.5,1.83],
   legL:[3.73,32,0],shinL:[5.1,18,.8],footL:[5.45,4,-1]});
 for(const [b,[x,y,z]]of Object.entries(j))if(b.endsWith('L'))j[b.slice(0,-1)+'R']=[-x,y,z];
 PLANS.lyra={
   ...origin,j,name:'Lyra',role:'Lunar duelist',
   blurb:'A masked swordfighter with silk wings. Her twin crescents always find their way back to her hands.',
   h:64,rad:7.7,fly:true,speed:38,run:73,air:86,hp:1100,melee:1.12,emit:['hands',0,0,0],
   col:pink,rage:0xff3066,shell:plum,trim:metal,horn:milk,shellM:.23,rough:.39,metal:.07,crack:.1,
   iris:0,mask:0,skinTex:'chitin',skinScale:.13,skinN:.41,skinC:.35,amp:.031,h1:.377,h2:.21,
   skin(x,y,z){const k=.81+.12*cos(y*1.3+x)+.17*cos(z+x*2);return [.044*k,.012*k,.063*k]},
   p:[
     ['hips',-2.29,32.4,0,2.29,32.4,0,3.89,3.89],['spine',0,35,0,0,42,0,3.37,3.81],
     ['chest',0,44,0,0,50,0,4.38,4.69],['chest',2.61,46.32,0,4.67,50.2,0,3.97,3.83,1],
     ['chest',1.16,52.5,0,8.17,51.39,0,2.89,2.13,1],['neck',0,52.5,0,0,58,.42,2.25,1.97],
     ['armL',8.61,51.7,0,11.88,41.55,.15,2.31,1.55],['foreL',11.96,41.5,.1,13.04,37,.64,1.58,1.88],
     ['foreL',13.04,37,.64,14.09,32.61,1.84,1.89,1.11],['handL',14.12,32.43,1.86,14.29,31,2.26,1.2,1.28],
     ['legL',3.65,32,0,5.1,18,1.2,3.28,2.03],['shinL',5.1,18.4,.8,5.32,13,-.43,2.01,2.23],
     ['shinL',5.32,13,-.43,5.51,3.41,-1,2.23,1.25],['footL',5.47,3.62,-1,5.83,1.72,3.9,1.43,1.51],
     ['footL',5.83,1.71,3.9,6.34,1.04,6.14,1.49,.76]],
   hn:[['handL',14.13,32.32,1.86,14.28,30.41,2.41,1.32,1.45],
     ...[0,1,2,3].map(i=>['handL',14.45,30.53,.81+i*.93,13.8,26.79+abs(i-1)*.44,1.03+i*.91,.51,.32]),
     ['handL',13.65,31.14,3.06,12.44,28.91,3.78,.62,.41]],
   hd:[['head',0,59.71,-.67,0,61.63,-.49,3.71,3.41],['head',0,58,.89,0,59.46,1.28,2.38,2.62]],
   cv:null,jw:null,extra(a){costume(a);cloak(a,0);crescents(a,0)}
 };
 const grow=n=>a=>{cloak(a,n);crescents(a,n)};
 FORMS.lyra=[
   {name:'Lyra',sc:1,mul:1,col:pink,skin:[1,1,1],ck:0},
   {name:'Lyra, Roseveil',sc:1.10,mul:1.35,hp:1.25,col:0xff588f,skin:[1.08,.91,.96],ck:.45,add:grow(1)},
   {name:'Lyra, Moonweaver',sc:1.20,mul:1.8,hp:1.55,col:0xc9a7ff,skin:[.86,.93,1.16],ck:1.28,add:grow(2)},
   {name:'Lyra, Queen of Midnight',sc:1.32,mul:2.4,hp:2,col:0xffb8db,skin:[1.11,.96,1.06],ck:2.62,add:grow(3)}
 ];
}


