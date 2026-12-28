// Vespera • solar firebird. Meter-scale coordinates in Ruinbringer bind space.
// Each remex has a cambered vane, a raised rachis and a band of fire near the tip.
// The forward and reverse surfaces share a closed rim. The wearer can be seen from either side.
import {Vector3,Color} from 'three';
const V=p=>new Vector3(...p), pi=Math.PI, mix=(x,y,t)=>x+(y-x)*t;
const step=(x,a,b)=>Math.min(1,Math.max(0,(x-a)/(b-a)));
const rgb=n=>new Color(n).toArray(), tint=(a,b,t)=>[0,1,2].map(i=>mix(a[i],b[i],t));
const sides=f=>{for(const s of [1,-1])f(s,s>0?'L':'R')};
const amber=0xffbb45, gold=0xe5963a, pale=0xffefb6, bronze=0x813820;
const black=0x1e1028, rust=0x7e1731, red=0xc22131, jewel=0x163951;
const palettes=[
 [0x250e29,0x95162d,0xf84120,0xffad37],    // claret → copper
 [0x180e2a,0x4d1242,0xea2540,0xfe5d21],    // the purple of the last night sky
 [0x5d1029,0xd42b1c,0xff9429,0xffed98],    // flame
 [0x6a1b31,0xe68536,0xffda82,0xfff6d6],    // ivory
 [0x120d28,0x242247,0x1b566e,0x49b2c2],    // kingfisher blue
 [0x52112d,0xcf183b,0xff643a,0xffe9cf]
].map(row=>row.map(rgb));
const gilding=rgb(amber),char=rgb(black);
function sculpt(a){
  // Sweep a closed section through a quadratic spine. Reference is the local broad-side normal.
  function sweep(bone,start,middle,end,ref,N,R,sample,root=start){
    const A=V(start),B=V(middle),C=V(end),F=V(ref).normalize(),P=[],I=[],G=[],K=[];
    for(let i=0;i<=N;i++){
      const t=i/N,m=1-t, p=A.clone().multiplyScalar(m*m).addScaledVector(B,2*m*t).addScaledVector(C,t*t);
      const D=B.clone().sub(A).multiplyScalar(m).addScaledVector(C.clone().sub(B),t).normalize();
      const W=F.clone().cross(D).normalize(),H=D.clone().cross(W);
      for(let j=0;j<R;j++){
        const theta=j/R*2*pi,c=Math.cos(theta),s=Math.sin(theta);
        const [x,y,z,col,glow,mat,edge,ao]=sample(t,c,s,i,j);
        const v=p.clone().addScaledVector(W,x).addScaledVector(H,y).addScaledVector(D,z);
        P.push(v.x,v.y,v.z); K.push([ao,edge,t,mat,col]); G.push(glow);
        if(i<N){const u=i*R+j,v=i*R+(j+1)%R;I.push(u,v,u+R,v,v+R,u+R)}
      }
    }
    for(let j=1;j<R-1;j++){const e=N*R;I.push(0,j+1,j,e,e+j,e+j+1)}
    a.castPart(bone,P,I,G,K,root)
  }
  function cord(b,p,q,r,w,col,lum=0,mat=2,flat=1,ref=[0,0,1],st=16){
    const base=rgb(col);
    sweep(b,p,q,r,ref,st,10,(t,c,s)=>{
      const k=typeof w==='function'?w(t):w*(.82+.18*Math.sin(pi*t));
      return [c*k,s*k*flat,0,base,lum,mat,.5+.32*s,.7+.3*Math.sin(pi*t)];
    })
  }
  function plume(b,p,q,r,w,scheme=0,heat=.5,ref=[0,0,1],roll=0,st=16){
    const pal=palettes[scheme],wide=st>20,R=wide?20:12,seed=(Math.abs(p[0])+p[1]*3.73+Math.abs(r[2]))*4;
    sweep(b,p,q,r,ref,st,R,(t,c,s,i)=>{
      const u=Math.abs(c),d=Math.sin(pi*t),tip=step(t,.67,1);
      const notch=(i>3&&i<st-2&&Math.sin(seed+i*2.4+Math.sign(c)*1.23)>.77)?(.18+.1*Math.sin(i))*(u**10):0;
      const width=w*(.21+.82*Math.sin(pi*(.045+.955*t))**.68)*(1-.91*tip**2)*(1-notch);
      const x=width*c*(1+.12*c),y=w*(.034+.095*(1-t)+.068*d)*s*(.36+.69*(1-u)+.68*(1-u)**12)-w*.12*u*u*d;
      const z=(u*.42+notch*.25)*w*d;
      const a=roll*(t-.18),c0=Math.cos(a),s0=Math.sin(a),v=t-.11*u*d;
      const base=tint(pal[0],pal[1],step(v,0,.5));
      let color=tint(tint(base,pal[2],step(v,.34,.76)),pal[3],step(v,.78,.99));
      const shaft=(1-u)**9, filigree=u**14,band=step(v,.59,.66)*step(v,.76,.705),shadow=step(v,.51,.57)*step(v,.68,.59);
      color=tint(color,char,shadow*.6);
      color=tint(color,gilding,.115*shaft+.046*filigree+.084*band);
      const shade=(.69+.12*Math.cos(i*pi+.28*u))*(1+.12*s);
      const glow=heat*(.02+.55*tip+.085*filigree+.26*band+.21*shaft);
      return [x*c0-y*s0,x*s0+y*c0,z,color.map(ch=>ch*shade),glow,4,.21+.26*shaft+.22*filigree,.52+.43*step(t,.03,.48)];
    })
  }
  return {cord,plume,sweep};
}

function wings(a,stage){
  const {plume,cord}=sculpt(a);
  sides((s,side)=>{
    const b='arm'+side,pt=(x,y,z)=>[s*x,y,z];
    // The long feathers overlap at the wrist. The forward row covers the joints.
    if(!stage){
      const root=pt(10,51,-1),joint=pt(23,54,-8),wrist=pt(30,47,-10);
      cord(b,root,pt(16,58,-6),joint,t=>2.8-.75*t,rust,.06,4,.89);
      cord(b,joint,pt(28,53,-9),wrist,t=>2.05-1.2*t,bronze,.16,1,.78);
      cord(b,pt(10,53,-.5),pt(17,59,-4),pt(24,54.4,-6.85),t=>.69-.4*t,gold,.29,2,.72);
      // Primaries. At rest the longest fingers sweep below horizontal, clear of the feet.
      for(let i=0;i<12;i++){
        const f=i/11,k=Math.pow(f,.85),x=27-14*f,y=50+3*Math.sin(f*pi)-1.6*f;
        const tipX=46-30*k+4*Math.sin(f*pi),tipY=44-25*k-6*Math.sin(f*pi);
        plume(b,pt(x,y,-9+4*f),pt(x+9-6*f,y-12-13*f,-11-3*f),pt(tipX,tipY,-18+7*f),2.45-.38*f,i%4===3?1:0,.62,[0,0,1],s*(.27-.22*f),28);
      }
      for(let row=0;row<2;row++)for(let i=0;i<10;i++){
        const f=i/9,x=25-14*f,y=54-2*f,z=-6+3.7*f;
        const X=40-26*f+3*Math.sin(f*pi)-row*(5-2*f),Y=50-18*f-8*Math.sin(f*pi)+row*7;
        const w=2.27-.5*f;
        plume(b,pt(x,y,z+row),pt(x+6-2*f,y-6-3*f+row,-8+4*f+row),pt(X,Y,-12+6*f+row*2.25),w,row===0?1:2,.42,[0,0,1],s*.21,20);
      }
      // Smaller coverts wrap the leading edge and the back of the wing.
      for(let i=0;i<10;i++){
        const f=i/9,x=11+13*f,y=53+2.9*Math.sin(f*pi),z=-1-5*f;
        plume(b,pt(x,y,z),pt(x+1,y+2,z-2),pt(x+3+6*f,y-7+7*f,z-3),1.6,i%3?0:2,.42);
        plume(b,pt(x,y,z-1),pt(x+2,y-2,z-5),pt(x+5+4*f,y-13+7*f,z-7),2.26,i%3?1:0,.47,[0,0,-1],.24*s);
      }
      for(let i=0;i<4;i++)plume(b,pt(12+i*3.7,53,-2-i),pt(16+i*3.7,59,-4-i),pt(19+i*3.75,59-i*.68,-6-i*1.4),1.36,i%2?2:3,.53);
    }else{
      // Distinct roots keep the additional feathers growing out of the shoulder and remiges.
      const n=[0,10,12,13][stage];
      for(let i=0;i<n;i++){
        const f=i/(n-1),d=f*pi,sp=Math.sin(d),k=f**.84;
        const x=26-12*f,y=51-2*f,z=-9+4*f;
        let X,Y,Z,Q;
        if(stage===1){
          X=50-30*k+6*sp;Y=50-29*k-9*sp; Z=-21+6*f; Q=1;
        }else if(stage===2){
          X=55-34*k+6*sp;Y=54-30*k-14*sp; Z=-24+7*f; Q=0;
        }else{
          X=62-39*k+6*sp;Y=59-36*k-17*sp; Z=-27+10*f; Q=2;
        }
        const scale=1+.12*stage;
        plume(b,pt(x,y,z),pt(x+(X-x)*.76+3,y-12*f-10,-12-stage*3+2*f),pt(X,Y,Z),scale*(2.8-.43*f),i%4===1?Q+1:Q,.55+.21*stage,[0,0,1],s*(.39-.27*f),32);
      }
      // Horn-shaped feathers trace the leading edge in a second silhouette.
      for(let i=0;i<4;i++){
        const x=12.8+i*3.3,y=53.7+Math.sin(i*.9);
        plume(b,pt(x,y,-3-i),pt(x+4,y+4+3.2*stage,-6-i*2),pt(x+6+i*1.4+2.8*stage,y+5+3*stage-i,-9-i*2-2*stage),1.35+.12*stage,stage===1?0:stage===2?2:3,.75+.2*stage,[0,0,1],s*.45,24);
      }
    }
  });
}
function face(a){
  const {sweep,cord,plume}=sculpt(a);
  const h='head';
  // The hooked upper bill and the lower mandible ride separate bones.
  const root=rgb(0xb24a1e), sun=rgb(0xffc153),tip=rgb(0x281328);
  sweep(h,[0,60.9,2.6],[0,61.4,9.3],[0,57.24,8.1],[1,0,0],40,32,(t,c,s)=>{
    const w=(1-t**1.45)*1.84+.045,height=(1-t**1.5)*1.26+.035;
    const v=tint(tint(root,sun,step(t,.02,.37)),tip,step(t,.5,.94));
    return [height*(c>0?c**.65:.4*c),w*s,0,v,.04,3,.3+.33*c,.63+.36*Math.sin(t*2.3)];
  });
  sweep('jaw',[0,58.6,2],[0,58.7,6.8],[0,59.9,7.55],[1,0,0],24,24,(t,c,s)=>{
    const k=1.64*(1-t**1.55)+.06;
    return [k*c*.55,k*s,0,tint(root,tip,t),.01,3,.34,.84];
  });
  cord(h,[0,59.7,3],[0,59.25,6.2],[0,59.8,7],t=>1.42-1.1*t,0x25091a,0,4,.3,[0,1,0]);
  sides((s,q)=>{
    const p=(x,y,z)=>[s*x,y,z];
    // Deep sockets, bright irises and a sharp raised brow.
    cord(h,p(.6,60.9,4.45),p(2.8,61.3,4.2),p(3.45,61.81,1.8),t=>.27+.73*Math.sin(pi*t),black,0,4,.65,[0,0,1]);
    a.eye(h,p(2.27,61.14,4.42),.94,[s*.48,.07,.89],1,[1.21,.89,.73,s*.25]);
    cord(h,p(.35,61.52,4.21),p(2.4,61.6,5),p(4.15,63.4,1.46),t=>.16+.56*Math.sin(pi*t),bronze,.09,1,.94);
    cord(h,p(.46,61.93,4.33),p(2.48,62.1,4.93),p(4.13,63.56,1.48),t=>.06+.26*Math.sin(pi*t),amber,.34);
    cord(h,p(.95,60.15,4.38),p(2.66,59.87,4.75),p(3.53,61.32,2.31),t=>.07+.17*Math.sin(pi*t),gold,.15);
    cord(h,p(1.62,60.83,4.83),p(1.68,61.16,5.37),p(1.47,60.96,5.95),t=>.045+.137*Math.sin(pi*t),black,0,4,1,[0,1,0]);
    // Swept cheek vanes flow into the gorget.
    for(let i=0;i<6;i++){
      const y=61.3-.77*i;
      plume(h,p(2.3,y,2.8),p(4.3+i*.23,y+.3,2.05),p(7.4-.58*i,y+1.5-i*.87,-3.6),1.08,i<3?3:2,.4,[s*.42,0,.84],s*.45);
      plume(h,p(2.05,y,-.32),p(4.5,y+1,-2.56),p(6.3-.42*i,y+3-i*.52,-7.65),1.45,i%2?0:1,.42);
    }
    for(let i=0;i<4;i++){
      plume(h,p(.58+i*.62,62.85,2-i*.58),p(1.4+i*1.25,67.1-i*.37,-.3-i*.61),p(2.6+i*1.58,69.7-i*1.3,-9.3+.5*i),1.22,i%2?0:2,.55,[0,0,1],s*.22,21);
    }
    for(let i=0;i<4;i++){
      const x=.36+i*.8;
      plume(h,p(x,62.4+i*.28,2.86-i*.4),p(x+.68,64.61-i*.27,4.63-i*.64),p(x*1.51,67.6-i*.86,.49-i*1.37),.98,i%2?0:2,.56);
      plume(h,p(x,63.8,-1.68),p(x*1.61,60.18,-7.6+i*.42),p(x*1.62,54.65-1.52*i,-5.84),1.44,i%2?2:0,.32,[0,0,-1]);
    }
  });
  plume(h,[0,62.5,2],[0,69.6,0],[0,72,-8],1.62,0,.78,[0,0,1],0,26);
  plume(h,[0,61.35,4.22],[0,63.8,4.1],[0,67.33,1.6],1.12,3,.64);
  cord(h,[0,61.34,4.34],[0,63.31,4.75],[0,65.55,2.98],t=>.035+.43*Math.sin(pi*t),jewel,.46,1,.82);
}
function mantle(a){
  const {plume,cord}=sculpt(a);
  sides((s,q)=>{
    const p=(x,y,z)=>[s*x,y,z];
    for(let i=0;i<6;i++){
      const x=.62+i*1.48,z=-4.05+i*.21;
      plume('chest',p(x,54.3,z),p(x+1.6,51.6,-9.61+i*.3),p(x*1.12,43.25+i*1.21,-7.65),1.82,i%2?1:0,.46,[0,0,-1]);
      plume('chest',p(x,54.92,z),p(x+.81,54.6,-7.52),p(x*1.37,49.81+i*.53,-7.97),1.48,i%2?2:0,.46,[0,0,-1]);
    }
    for(let i=0;i<5;i++){
      const x=.5+i*1.11;
      plume('spine',p(x,44.3,-3.25),p(x*1.51,40,-8.33),p(x*1.24,33.41+i*1.29,-6.32),1.63,i%2?1:0,.4,[0,0,-1]);
      plume('neck',p(x*.38,57.3,2.11),p(x*.84,55.21,4.33),p(x*.84,50.63+i*.54,7.8-i*.52),1.24,i%2?1:0,.4);
    }
    for(let i=0;i<7;i++){
      const x=9.73+i*1.82,y=53.4+Math.sin((i+.3)*.36)*2.79,z=-1.9-i*.9;
      plume('arm'+q,p(x,y+.1,z),p(x+1,y+1,z-5.4),p(x+4.4,y-7.27,z-5.49),2.03,i%2?2:0,.43,[0,0,-1]);
      plume('arm'+q,p(x,y-.8,z),p(x+1,y+1.8,z+4.61),p(x+4.6,y-5.4,z+2.56),2.3,i%2?0:1,.35);
    }
    for(let i=0;i<4;i++){
      const x=8+.55*i;
      plume('arm'+q,p(x,52.92,-.81),p(x+1.11,57.48-i*.84,2.66),p(x+4.42,54.26-i*1.74,3.09),1.48,i%2?0:2,.45);
      plume('arm'+q,p(x+1.67,52.69-i*.76,-1.42),p(x+3.64,49.5-i*.85,-3.48),p(x+3.6,46.67-i*1.25,-3.64),1.56,i%2?0:1,.32,[0,0,-1]);
      plume('leg'+q,p(5.8,31.21-i*1.46,-2.83),p(5.8+i*.43,28.3-i*1.49,-5.88),p(5.56+i*.69,24.36-i*1.93,-4.47),2.26,i%2?0:1,.4,[0,0,-1]);
    }
    cord('foot'+q,p(6.2,3.14,-2.4),p(6.3,2.45,-5.51),p(6.4,.55,-5.95),t=>1.21*(1-t)+.03,black,.09,3,1,[1,0,0]);
  });
  plume('neck',[0,57,2.6],[0,54.34,5.31],[0,50.4,8.7],1.81,3,.67);
  plume('spine',[0,43.35,5.9],[0,40.72,6.67],[0,33.88,5.78],1.61,2,.37);
  plume('hips',[0,36.21,4.2],[0,32.44,6.84],[0,24.1,6.64],2.52,1,.29);
  plume('hips',[0,35.96,4.88],[0,33.49,7.01],[0,29.86,6.93],1.16,3,.39);
}
function raiment(a){
  const {plume,cord}=sculpt(a);
  sides((s,q)=>{
    const p=(x,y,z)=>[s*x,y,z];
    // Pectoral and shoulder fans create a continuous V from the neck to the solar heart.
    for(let i=0;i<5;i++){
      const x=2+i*1.34,y=52.62+.36*i,z=4.3-.47*i;
      plume('chest',p(x,y,z),p(x+1.2,y-4,z+4.65),p(x-.86,y-9.45+i*.7,z+2.37),1.76,i%2?0:2,.34,[s*.13,0,1],s*.19);
      plume('chest',p(x,54.6,.12),p(x+.86,52,-6.49),p(x-.06,42.54+.75*i,-6.62),1.85,1,.43);
      plume('chest',p(1+i*.89,54.55,2.2),p(2.24+i*1.17,54.78,4.32),p(1.94+i*1.52,50.36+i*.58,7-i*.62),1.28,i%2?2:3,.28);
    }
    for(let i=0;i<3;i++){
      a.plate('spine',p(2.32,43.49-i*2.67,4.81),p(.33,0,1),[0,1,0],2.42,1.56,{box:.7,tip:.5,keel:.56,t:.39,trim:1,col:i%2?0x661a33:0x4f1630});
      plume('spine',p(5.6,45.1-2.5*i,1.46),p(7.8,43-2.5*i,2.2),p(5.8,40-2.75*i,3.43),1.45,0,.4,[s*.78,0,1]);
    }
    // Shield the forearm and elbow while leaving fingers visible for the two-handed beam.
    a.plate('arm'+q,p(11.43,50,2.65),p(.3,.12,1),[0,1,0],2.57,3.23,{tip:.45,keel:.8,t:.55,col:rust,trim:1});
    a.plate('fore'+q,p(14.5,37.7,2.71),p(.33,0,1),p(-.15,1,-.18),2.17,4.14,{tip:.43,keel:.69,t:.4,col:0x56142c,trim:1});
    for(let i=0;i<4;i++){
      plume('fore'+q,p(15.8,34.4+i*1.1,1.59),p(18.03+i*.8,36+i*1.2,1.8),p(18.35+i*1.47,39+i*1.8,-1.55),1.16,i===0?3:0,.51);
      cord('hand'+q,p(15.28,27.9,.46+i*1.18),p(14.2,26.18,.46+i*1.18),p(13.33,27.56,.46+i*1.18),t=>.05+.43*(1-t),gold,.02,3);
    }
    for(let i=0;i<6;i++){
      const t=i/5,x=1.25+5.55*t,z=4.41-4.8*t*t;
      plume('hips',p(x,35.8,z),p(x+2.72,31.44,z+2.62),p(x+2.34,25.27+t*1.8,z+2.37),1.75,i%2?1:0,.4,[s*.3,0,1]);
    }
    a.plate('leg'+q,p(5.75,24.72,4.57),p(.22,0,1),[0,1,0],2.56,4.15,{keel:.52,trim:1,col:0x461533,tip:.55});
    a.plate('shin'+q,p(5.88,17.85,3.78),p(.13,0,1),[0,1,0],2.44,2.5,{keel:.92,trim:1,col:rust,tip:.5});
    a.plate('shin'+q,p(6.15,11.2,2),p(.12,0,1),[0,1,0],1.94,4.67,{keel:.55,trim:1,col:bronze,tip:.5});
    for(let i=0;i<4;i++){
      plume('leg'+q,p(8.27,29-i*1.34,1.53),p(10.34,27-i*1.34,.65),p(11.32-i*.57,22-i*1.36,-3.1),1.36,i%2?0:2,.41,[s*.6,0,.8]);
      plume('shin'+q,p(7.14,6.66+i*1.3,-.7),p(9.33+i*.31,7.4+i*1.47,-2),p(10.63+i*.31,7.3+i*2.37,-4.45),1.01,i===3?2:0,.34);
    }
    for(let i=-1;i<=1;i++){
      const x=6.4+i*1.48;
      cord('foot'+q,p(6.41+i*.5,2.12,3.34),p(x,2.4,6.57),p(x+.54*i,1.22,7.48-.56*Math.abs(i)),t=>.97-.41*t,bronze,.03,1,1,[0,1,0]);
      cord('foot'+q,p(x+.48*i,1.41,7.12-.52*Math.abs(i)),p(x+.88*i,1.17,8.84),p(x+i*1.16,.17,9.08-.77*Math.abs(i)),t=>.03+.59*(1-t),black,.13,3,1,[1,0,0]);
    }
  });
  // Solar medallion. Thin engraved crescents nest over the breast feathers.
  for(let j=0;j<2;j++)for(let i=0;i<4;i++){
    const c=i*pi/2,r=1.67+.49*j,f=x=>[r*Math.sin(x),47.98+r*Math.cos(x),8.25-.27*j];
    cord('chest',f(c),f(c+pi/4).map((v,k)=>k===2?v:k===1?47.98+(v-47.98)*1.31:v*1.31),f(c+pi/2),j?.15:.24,j?gold:pale,.49);
  }
  for(let i=0;i<12;i++){
    const x=Math.sin(i*pi/6),y=Math.cos(i*pi/6),r=i%2?3.02:4.1;
    plume('chest',[1.72*x,47.98+1.72*y,7.97],[2.55*x,47.98+2.55*y,8.16],[r*x,47.98+r*y,7.54],.56,3,.81);
  }
  a.eye('chest',[0,47.98,7.49],1.63,[0,0,1],0,[1,1,.91]);
}
function train(a,stage){
  const {plume}=sculpt(a);
  sides(s=>{
    for(let i=0;i<(stage?3:5);i++){
      const f=i/(stage?2:4),X=3.4+12*f+stage*(2.32+1.84*f),Y=6+11*f+stage*1.28;
      const j=i%2, y=34.5-j*4,z=-4.6-j;
      plume('t'+j,[s*(.81+2.62*f),y,z],[s*(4.5+7*f),y-13,-13-3*stage],[s*X,Y,-20-9*stage-3*f],2.65+stage*.48,stage?stage:1,.62+.15*stage,[0,0,-1],s*.45,26);
    }
  });
}
function evolve(a,n){
  wings(a,n);train(a,n);
  const {plume,cord}=sculpt(a);
  sides((s,q)=>{
    for(let i=0;i<3;i++){
      const x=1.14+i*.84;
      plume('head',[s*x,63,1-i],[s*(x+1.6*n),68.45+2.35*n,-2-i],[s*(x+2*n+i),70.43+2.19*n-1.9*i,-9.77-3.46*n],1.17,n===3?3:n-1,.78+.19*n,[0,0,1],s*.32,24);
    }
    if(n===1){
      for(let i=0;i<3;i++)plume('neck',[s*1.63,56.8-i*.71,1.1],[s*4.75,57.8-i*.18,2.2],[s*(7+1.34*i),60.32-i*.75,-.25-i],1.17,2,.81);
    }else if(n===2){
      for(let i=0;i<3;i++)plume('fore'+q,[s*16,35+i*2,1],[s*(20+i*1.5),38+i*1.3,2],[s*(23+1.4*i),44+i*2,-4],1.28,2,.85);
      for(let i=0;i<3;i++)plume('hips',[s*(2+1.7*i),34,3.2],[s*(4+i*1.72),28,6.64],[s*(6+i*3.3),22+i,.21],1.76,i%2?2:0,.8);
    }else{
      // Two open prominences rise from the back. The poles stay clear of the crest.
      for(let i=0;i<3;i++){
        let r=16+i*2.12, z=-13.33-i*1.5;
        const P=t=>[s*r*Math.sin(t),58.55+r*Math.cos(t),z];
        for(const [l,h]of [[.34,1.22],[1.22,2.2],[2.2,3.12]]){
          const c=(l+h)*.5,m=1/Math.cos((h-l)*.5);
          cord('chest',P(l),[s*r*m*Math.sin(c),58.55+r*m*Math.cos(c),z],P(h),i===1?.48:.19,i===1?gold:pale,i===1?.62:1.34,i===1?2:5,1,[0,0,1],21);
        }
        for(let j=0;j<5;j++){
          const angle=.37+j*.22,f=k=>[s*(r+k)*Math.sin(angle),58.55+(r+k)*Math.cos(angle),z];
          plume('chest',f(0),f(2.6),f(6.41-1.3*(j%2)),.79,3,1.32,[0,0,1],0,14);
        }
      }
    }
  });
}
export function install(PLANS,FORMS){
  const p=PLANS.astral,j=Object.fromEntries(Object.entries(p.j).map(([k,v])=>[k,[...v]]));
  for(const b of ['arm','fore','hand','leg','shin','foot']){const [x,y,z]=j[b+'L'];j[b+'R']=[-x,y,z]}
  PLANS.vespera={
    ...p,j,name:'Vespera',role:'Solar firebird',
    blurb:'A phoenix in crimson and gold. Spreads its wings over the city and focuses sunlight between its talons.',
    h:66,rad:8.8,fly:true,speed:35,run:69,air:84,hp:1040,melee:1.08,emit:['hands',0,0,0],
    col:0xff9332,rage:0x8eefff,shell:rust,trim:gold,horn:bronze,shellM:.37,metal:.14,rough:.52,crack:.39,
    h1:.27,h2:.104,skinTex:'hide',skinScale:.12,skinC:.43,skinN:.52,mask:undefined,
    hd:[['head',0,61.3,-.65,0,61.2,1.32,3.89,3.26],['head',0,59.7,.3,0,59.46,2.56,2.64,1.97],['head',1.1,61.61,3.23,2.44,62.16,2.1,1.04,.85,1],['neck',0,54.35,-.5,0,58.79,.33,2.97,2.74]],
    cv:[[1.41,60.94,4.4,2.86,61.48,3.65,.87,.89,1]],
    skin(x,y,z){
      const k=.83+.12*Math.cos(x*4-y*2+z)+.08*Math.sin(y*8+z*.5);
      return (y>56.5?[.15,.031,.014]:y<7?[.21,.053,.018]:[.078,.016,.037]).map(c=>c*k)
    },
    extra(a){wings(a,0);face(a);raiment(a);train(a,0);mantle(a)}
  };
  FORMS.vespera=[
    {name:'Vespera',sc:1,mul:1,col:0xff9332,skin:[1,1,1],ck:0},
    {name:'Vespera, Dawncrest',sc:1.12,mul:1.35,hp:1.25,col:0xff6655,skin:[1.16,.83,1.03],ck:.68,add:a=>evolve(a,1)},
    {name:'Vespera, Pyrewing',sc:1.27,mul:1.8,hp:1.55,col:0xffab24,skin:[1.22,.84,.67],ck:1.36,add:a=>evolve(a,2)},
    {name:'Vespera, Eternal Sun',sc:1.43,mul:2.4,hp:2,col:0xffdf8d,skin:[1.42,1.26,1.05],ck:2.7,add:a=>evolve(a,3)}
  ];
}

