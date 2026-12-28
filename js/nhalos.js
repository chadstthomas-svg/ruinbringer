// Nhalos • The pelagic bell. All coordinates are rest-space metres. +Z is forward.
import {Vector3, Color, CatmullRomCurve3} from 'three';

const V = p => new Vector3(...p), TAU = Math.PI * 2, {sin,cos,pow,abs} = Math;
const ink=0x102138, shell=0x174553, lapis=0x164c68, moss=0x157374, jade=0x35ac9b,
      pearl=0xb7e9ce, rust=0xcf684e, coral=0xffac6a, teal=0x49ffd0;
const mirror = f => { f(1,'L'); f(-1,'R'); };
const reflect = (s,pts) => pts.map(([x,y,z])=>[s*x,y,z]);
const tint=(c,k)=>[c.r*k,c.g*k,c.b*k];

// Each swept part carries a single sprouting point. Child photophores inherit it,
// so the animal can inflate a fin or uncoil a feeding arm without losing its lights.
function organs(a) {
  function tube(b,path,r,col,glow=0,opt={}) {
    const N=opt.n||25,M=opt.m||12, curve=new CatmullRomCurve3(path.map(V));
    const P=[],I=[],G=[],K=[],A=V(opt.axis||[0,0,1]),C=new Color(col),L=new Color(opt.lining||col);
    const rings=[];
    for(let i=0;i<=N;i++) {
      const t=i/N,p=curve.getPoint(t),d=curve.getTangent(t);
      if(abs(d.dot(A))>.999) A.set(1,0,0);
      if(abs(d.dot(A))>.999) A.set(0,1,0);
      A.addScaledVector(d,-d.dot(A)).normalize();
      const B=new Vector3().crossVectors(d,A);
      const R=typeof r==='function'?r(t):r;
      rings.push({p,A:A.clone(),B,R,d});
      for(let j=0;j<M;j++){
        const f=TAU*j/M, x=cos(f), y=sin(f), stripe=pow(Math.max(0,cos(f*3+.75*sin(t*9))),13);
        const width=R*(1+(opt.ridge||0)*stripe+.018*cos(17*t+4*f));
        const q=p.clone().addScaledVector(A,width*x*(opt.flat||1)).addScaledVector(B,width*y);
        P.push(q.x,q.y,q.z);
        const tone=C.clone().lerp(L,Math.max(0,x)*.93);
        const gl=typeof glow==='function'?glow(t,x,y):glow;
        G.push(gl+stripe*(opt.thread||0));
        K.push([.78+.19*x,.27+.46*stripe,t,opt.mat??1,tint(tone,.78+.2*x+.14*stripe+.1*sin(t*24+2*f))]);
        if(i!==N) {const k=i*M+j,l=i*M+(j+1)%M;I.push(k,l,k+M,l,l+M,k+M);}
      }
    }
    for(let j=1;j<M-1;j++){const last=N*M; I.push(0,j+1,j,last,last+j,last+j+1);}
    a.castPart(b,P,I,G,K,opt.root||path[0]);
    return rings;
  }
  function bulb(b,c,xyz,col,gl,root=c,n=10,m=10) {
    const [rx,ry,rz]=xyz;
    tube(b,[[c[0],c[1]-ry,c[2]],[c[0],c[1]+ry,c[2]]],t=>rx*Math.sqrt(.0001+4*t*(1-t)),col,gl,
      {root,n,m,flat:rz/rx,mat:1});
  }
  // A two-lipped sucker in the local tangent plane, dark at the bottom of its cup.
  function sucker(b,c,d,t,r,root,col=pearl){
    const x=new Vector3().crossVectors(t,d), P=[],I=[],G=[],K=[],C=new Color(col),M=12;
    const lip=[[.95,-.4,.38,.04],[1,.21,.74,.26],[.81,.48,1,.95],[.55,.42,.81,.68],[.39,.13,.13,0],[.03,.07,.05,0]];
    for(let i=0;i<lip.length;i++)for(let j=0;j<M;j++){
      const [w,h,k,g]=lip[i],f=TAU*j/M;
      const p=c.clone().addScaledVector(d,h*r).addScaledVector(t,r*w*cos(f)).addScaledVector(x,r*w*sin(f));
      P.push(...p.toArray());G.push(g);K.push([.78,.6,i/6,1,tint(C,k)]);
      if(i<lip.length-1){const a=i*M+j,l=i*M+(j+1)%M;I.push(a,a+M,l,l,a+M,l+M);}
    }
    for(let j=1;j<M-1;j++){const e=(lip.length-1)*M;I.push(e,e+j+1,e+j);}
    a.castPart(b,P,I,G,K,root);
  }
  function arm(b,path,r,count,mode=0) {
    const root=path[0], N=mode===2?84:42;
    const pieces=tube(b,path,t=>r*(.027+pow(1-t,.78)*(1+.038*sin(44*t))+
      (mode===2?.25*Math.exp(-(((t-.84)*14)**2)):0)),mode===2?ink:shell,
      (t,x,y)=>.06+.24*t*t+.35*pow(abs(y),12),{n:N,m:mode===2?26:18,lining:mode===1?rust:jade,ridge:.045,thread:.25});
    for(let j=0;j<count;j++){
      const {p,A,B,d,R}=pieces[Math.round((.14+.7*(j+.5)/count)*N)];
      const dir=A.clone().multiplyScalar(.95).addScaledVector(B,(j%2?1:-1)*.31).normalize();
      sucker(b,p.clone().addScaledVector(dir,.94*R),dir,d,.39*R,root,j%4===1?coral:pearl);
    }
    if(mode===2){
      for(let i=0;i<7;i++){
        const {p,A,R}=pieces[43+i*2];
        const coord=p.clone().addScaledVector(A,-R*.92).toArray();
        bulb(b,coord,[R*.4,R*.38,R*.36],teal,1.63,root,5,8);
      }
    }
  }
  // Pleated fin with a scalloped perimeter, raised veins and a continuous luminous margin.
  function fin(b,root,edge,rays,thick=.25,bright=.9) {
    const curve=new CatmullRomCurve3(edge.map(V)),O=V(root),N=rays*10,M=15,W=N+1;
    const I=[],K=[],P=[],G=[],a0=new Color(lapis),a1=new Color(jade),border=[];
    const axis=new Vector3().crossVectors(V(edge[0]).sub(O),V(edge.at(-1)).sub(O)).normalize();
    const point=(t,u)=>{
      const k=TAU*rays*t, v=u*(1-.11*(1-cos(k))*u**2);
      return O.clone().lerp(curve.getPoint(t),v).addScaledVector(axis,thick*(sin(k+.44)*1.7*u+sin(4*t)*5*u*(1-u)));
    };
    for(let side=0;side<2;side++){
      for(let i=0;i<=M;i++)for(let j=0;j<=N;j++){
        const t=j/N,u=.025+.975*i/M,v=cos(TAU*rays*t),rim=Math.max(0,v)**5;
        const p=point(t,u).addScaledVector(axis,(side?-1:1)*thick*(1.1-.95*u));
        P.push(...p.toArray());G.push(.08+bright*(.15*u+.6*rim+.48*u**8));
        const co=a0.clone().lerp(a1,.5*u+.38*rim);
        K.push([.62+.38*u,.18+.54*rim,u,1,tint(co,.6+.28*sin(u*21+t*5)+.46*u)]);
        if(i===M&&!side)border.push(p.toArray());
        if(i<M&&j<N){const k=side*W*(M+1)+i*W+j;
          if(!side)I.push(k,k+W,k+1,k+1,k+W,k+W+1);
          else I.push(k,k+1,k+W,k+1,k+W+1,k+W);
        }
      }
    }
    const h=W*(M+1);
    function hem(i,k){I.push(i,k,i+h,k,k+h,i+h)}
    for(let j=0;j<N;j++){hem(j,j+1);hem(M*W+j+1,M*W+j);}
    for(let i=0;i<M;i++){hem((i+1)*W,i*W);hem(i*W+N,(i+1)*W+N);}
    a.castPart(b,P,I,G,K,root);
    tube(b,border,thick*.53,jade,bright,{n:N,m:8,root});
    for(let j=0;j<=rays;j++){
      const E=Array.from({length:6},(_,n)=>point(j/rays,n*.215).toArray());
      tube(b,E,t=>thick*(.05+1.6*(1-t)),j%3?shell:moss,t=>.25+.67*t,{root,n:14,m:8,ridge:.11});
      if(!(j%2)){const r=thick*1.19;bulb(b,E[5],[r,r,r],pearl,1.47,root,5,8);}
    }
  }
  return {tube,bulb,arm,fin};
}

function mantle(a) {
  const {tube,bulb,arm,fin}=organs(a);
  // A dark outer lip surrounds the beam organ. Its eight leaves open toward the lens.
  bulb('chest',[0,50.6,6.84],[3.48,3.62,1.52],ink,.03,undefined,24,32);
  a.eye('chest',[0,50.6,8.06],1.8,[0,0,1],1,[.94,1.22,.51]);
  for(let i=0;i<8;i++){
    const p=i*TAU/8;
    tube('chest',[[3.55,5.83,0],[3.19,7.38,.32],[2.4,8.05,.59],[1.69,8.66,.8]].map(([r,z,offset])=>
      [r*cos(p+offset),50.6+r*sin(p+offset)*1.15,z]),t=>.062+.66*(1-t)**.66,coral,.15,{mat:3,n:20});
  }
  // Folds running over the bell, each ending in a lantern on the rear of the head.
  for(let i=-4;i<=4;i++){
    const t=i/4,w=abs(t),x=4.47*t;
    const path=[[x*.72,65.86,6.5-1.72*w],[x,69.6-1.3*w,4.83-w],
      [x*1.16,72.62-2.44*w,1.55],[x,73.58-1.88*w,-1.63],[x*.86,72.46-1.97*w,-5.06],[x*.61,70.13-w,-7.73]];
    tube('head',path,t=>.12+.39*sin(t*Math.PI),i%2?ink:moss,i%2?.13:.45,{flat:.88,n:36,thread:.38});
    bulb('head',path.at(-1),[.28,.43,.38],teal,1.43);
  }
  mirror((s,q)=>{
    const f=pts=>reflect(s,pts),p=(x,y,z)=>[x*s,y,z];
    bulb('head',p(3.13,64.22,5.54),[2.18,1.76,1.81],ink,.04,undefined,18,28);
    a.eye('head',p(3.58,64.2,6.68),1.26,[.42*s,.09,1],1,[1.2,.79,.74,.19*s]);
    tube('head',f([[.12,64.35,7.51],[1.48,65.2,7.51],[3.8,66,6.7],[5.4,65.7,5],[5.48,65.4,2.7]]),
      t=>.16+.45*sin(t*Math.PI),moss,.19,{lining:jade,thread:.63});
    tube('head',f([[.7,63.91,7.2],[2.56,62.82,7.05],[4.09,62.66,6.49],[5.21,63.37,4.78]]),.24,rust,.28);
    fin('head',p(3.8,66,2.44),f([[5.42,71,-2],[8.6,70.1,-3.5],[10.2,67.25,-3.6],[9.23,63.48,-2.94],[6.47,61.4,.02]]),5,.24,.74);
    // Two outer feeding arms sweep around two shorter palps on each side.
    arm('jaw',f([[3.52,62.5,5.7],[4.91,61.65,7.52],[7.36,58.6,8.43],[8.11,54.8,8.54],
      [10.22,52.68,9.9],[11.93,54.39,11.17],[10.43,55.3,11.42]]),1.38,11);
    arm('jaw',f([[2.04,62.4,6.12],[3.3,60.8,8.84],[4.17,57.68,9.66],
      [5.8,54.48,10.63],[5.28,51.28+s*.54,11.1],[4.43,51.98+s*.54,11.5]]),1.2,10,1);
    arm('jaw',f([[1.28,62.6,6.2],[1.68,61,8.82],[1.76,58.7,10.49],[2.41,56.8,11.17],[3.2,57.16,11.77]]),1.12,6);
    arm('jaw',f([[.4,62.5,6.81],[.61,61.49,9.35],[.68,59.6,11.25],[.45,58.13,12.5],[1.04,57.15,12.98]]),.65,5,1);
    // Armoured clavicles, ventral gill rakes, strings of eggs along the flanks.
    for(let i=0;i<5;i++){
      const y=55.65-i*2.71,w=1-Math.abs(i-2)*.075;
      tube(i<4?'chest':'spine',f([[2.39*w,y-1.35,4],[4.97*w,y-.41,5.17],[6.73*w,y+.44,2.6],[6.51*w,y+.92,-1.08],[4.13*w,y+.51,-3.22]]),
        t=>.12+.68*sin(t*Math.PI),i%2?moss:shell,.08,{ridge:.26,thread:.73,n:25,flat:1.24});
      bulb(i<4?'chest':'spine',p(4.97*w,y-.28,5.32),[.47,.75,.51],i%2?rust:coral,i%2?.42:1.36);
    }
    for(let i=0;i<3;i++){
      const y=56.85-1.68*i;
      tube('arm'+q,f([[6.8,y-1,1.2],[8.79,y+.66,2.85],[11.32,y-.96,.23],[10.46,y-1.78,-2.26],[8.66,y-2,-2.4]]),
        t=>.13+.74*sin(t*Math.PI),lapis,.06,{thread:.81,ridge:.25});
    }
    for(let i=0;i<4;i++){
      const x=13.6+(i-1.5)*1.06;
      arm('hand'+q,f([[14,31.1,4.56],[x,28.64,5.32],[x+(i-1.5)*1.07,26.7,6.75],[x+(i-1.5)*1.4,24-i*.49,8.4],[x+(i-1.5)*.94,23.12-i*.49,10.33]]),.77,5,i%2);
    }
    for(const [bone,path] of [
      ['fore',[[11.9,43.6,-1.6],[13.3,41,1.83],[14.3,37.5,3.88],[14,31,5.52]]],
      ['leg',[[2.76,35.65,2.86],[4.5,32.6,4.21],[5.48,28.3,5.5],[5,21.4,6.4]]],
      ['shin',[[5.1,21.4,6.2],[5.68,17.68,4.33],[5.36,12.5,1.24],[4.68,6.8,-1.41]]]]){
      tube(bone+q,f(path),t=>.18+.47*sin(t*Math.PI),jade,.35,{thread:.74,ridge:.16,n:22});
    }
    // Two ventral flukes replace feet while retaining each original contact bone.
    for(let i=0;i<2;i++){
      const d=i?1:-1;
      arm('foot'+q,f([[4.6,6,-3],[4.76+d*.61,2.85,-1.55],[4.94+d*1.18,1.66,2.5],
        [4.9+d*1.65,1.17,6.48],[4.91+d*2.26,1.61,8.37],[4.85+d*2.43,2.69,8.7]]),1.31,6);
    }
    for(let i=0;i<7;i++){
      const x=2.47-.28*i,y=[34.2,29.96,24.74,20.43,16.38,13.49,11.58][i],z=-6-i*7;
      bulb('t'+i,p(x,y,z),[x*.33,x*.33,x*.58],pearl,1.12);
    }
    arm('t6',f([[0,11.58,-50],[1.38,11.09,-53.54],[2.28,10.94,-58.9],[2.37,12.32,-63.4],[.78,14.43,-65.8]]),.86,6);
  });
}

function expand(a,stage){
  const {arm,fin,tube,bulb}=organs(a);
  mirror((s,q)=>{
    const f=pts=>reflect(s,pts),p=(x,y,z)=>[x*s,y,z];
    if(stage===1){
      // The paired fishing lures hang clear of the eyes even in a deep bow.
      const stem=f([[1.57,70.06,1.39],[2.29,75.43,2.18],[4.31,78.23,5.93],
        [6.68,77,9.35],[7.08,72.54,11.56],[6.59,69.94,11.97]]);
      tube('head',stem,t=>.11+1.04*(1-t)**1.6,lapis,.27,{thread:.89,n:44,m:16});
      bulb('head',stem.at(-1),[1.03,1.53,1.09],pearl,1.58,stem[0],16,18);
      fin('chest',p(5.92,54.69,-1.85),f([[7.84,63.28,-5.07],[13.31,66.8,-8.19],
        [18,65.01,-9.67],[20,60.3,-10.59],[21.8,54.99,-11.9],[17,50.32,-10]]),7,.41,.93);
      fin('fore'+q,p(13,39,.05),f([[15.48,44.52,-1.69],[18,48.27,-4.1],[21.7,46.33,-4.83],[21.4,41.55,-3],[18.65,36.18,-1]]),5,.26);
      fin('shin'+q,p(5.17,16,1.6),f([[8.07,22.15,1.1],[12.52,21,-4.48],[11.83,16,-6.78],[7.8,9.27,-4.49]]),5,.29,.72);
    }else if(stage===2){
      arm('spine',f([[3.13,43,-1.79],[9.32,44.78,-8.39],[18.24,49.36,-12.85],[25.6,47.4,-12.11],
        [30.5,40.4,-6.93],[29,31.05,-3.16],[24.57,28.43,-1.41],[22.4,32,-1],[25.2,34.28,.44]]),2.79,27,2);
      arm('hips',f([[3.16,35.51,-.72],[8.43,31.42,-4.18],[11.73,22.96,-8.71],
        [15.44,16,-8.22],[20,12,-5.81],[21.24,14.89,-2.94],[18.4,16.4,-2.43]]),2.1,19,2);
      fin('head',p(1.68,71.41,-2.41),f([[1.36,77.65,-4.41],[5.23,83.8,-8.34],[9.44,83.51,-9.81],
        [13.44,77.33,-8.57],[10.55,72,-8.28]]),7,.36,1.04);
      fin('t6',p(.46,11.74,-49),f([[5.06,14.41,-51],[9.43,14.57,-56.73],[11.61,11.52,-62.47],
        [8.37,9.64,-67],[4.01,10,-64.52]]),6,.3,.8);
    }else{
      // The sea fan and poleward arms leave a circular opening above each shoulder.
      arm('chest',f([[4.2,52.34,-3.58],[10.37,55.84,-10.84],[22.2,57.51,-12.61],[30.91,63,-11.21],
        [34.06,71.44,-9.1],[31.62,78.62,-6],[25.09,80.89,-4.19],[20.05,77.88,-2.77],
        [20.96,73.15,-1.21],[24.1,73.31,-1],[23.93,75.42,-.6]]),3.01,32,2);
      fin('chest',p(5.41,50.98,-3.67),f([[23.27,54.6,-13.2],[34.35,61.75,-17.73],
        [43.49,62.88,-16.68],[46.25,54.58,-13.17],[41.69,45.41,-11.41],
        [38.19,34.12,-10.92],[33.92,29.55,-13.87],[27.91,38.76,-17.14]]),11,.6,1.01);
      arm('hips',f([[4.38,34.17,-1.3],[10.87,29,-8.37],[18.67,24.99,-9.01],[28,23.07,-6.11],
        [37.71,19.28,-3.23],[39.7,15.72,.04],[37.26,11.57,4.22],[32.84,11.24,5.96],[32,13.88,6.81],[34.1,14.76,7.7]]),1.87,27,2);
      for(let i=0;i<3;i++){
        const j=i*.86,start=p(6.13+i*.77,53.75-i,-2.91);
        const path=[start,...f([[15.84,52-i*1.13,-11.06],[31.77,52.1-i*3.42,-10.46],
          [45.14-j*1.09,46.58-i*5.58,-7.41],[48.65-j*1.86,36.71-i*6.09,-3.22],
          [48.57-j*2.2,28.47-i*6.6,2.21]])];
        tube('chest',path,t=>.086+.66*(1-t)**2,teal,.93,{n:43,thread:.4});
        bulb('chest',path.at(-1),[.59,1.4,.6],pearl,1.46,start);
      }
      fin('head',p(.91,72,-1.46),f([[.31,79,-5.2],[1.95,89.18,-9.43],[5.4,91.23,-12.17],[8.87,85,-13.67]]),5,.41,1.1);
    }
  });
}

export function install(PLANS,FORMS){
  const origin=PLANS.harbinger;
  const j=Object.fromEntries(Object.entries(origin.j).map(([bone,p])=>[bone,p.slice()]));
  for(const [bone,[x,y,z]] of Object.entries(j))if(bone.endsWith('L'))j[bone.slice(0,-1)+'R']=[-x,y,z];
  PLANS.nhalos={
    ...origin,j,name:'Nhalos',role:'Abyssal leviathan',
    blurb:'A living bell from the ocean floor. It hovers on a pulse of water and fires through the eye beneath its ribs.',
    h:74,rad:10,hover:9,speed:32,run:61,air:74,hp:1230,melee:1.17,emit:['chest',0,1.6,8.8],
    col:teal,rage:0xff7840,shell,trim:coral,horn:pearl,shellM:.28,rough:.31,metal:.09,crack:.29,
    iris:0,skinTex:'chitin',skinScale:.103,skinN:.68,skinC:.59,amp:.046,h1:.255,h2:.102,
    skin(x,y,z){
      const w=sin(2.3*x+y*.45+sin(z*1.6))*.5+.5,k=.86+.19*cos(3.4*y+sin(x*1.41)+z)+.28*w**6;
      const f=Math.max(0,Math.min(1,.43+.08*z+.15*cos(x*.88+y*.37)));
      return [(.008+.034*f)*k,(.062+.23*f)*k,(.088+.15*f)*k];
    },
    p:[...origin.p.filter(v=>v[0]!=='footL').map(v=>{
      const d=v.slice(); const k=/^(chest|spine|neck|hips)/.test(v[0])?1.23:/^t/.test(v[0])?1.13:1.06;
      d[7]*=k;d[8]*=k;return d;
    }),['footL',4.6,6,-3,4.61,3.42,-1.16,1.44,1.11],
      ['neck',0,55,-1.47,0,64.41,-3.1,3.7,3.84],['chest',3.08,55.41,-1.35,6.5,51,-1.12,3.34,2.31,1]],
    hn:[['handL',14,31.38,4,14.11,29.34,5.13,1.61,1.77],['handL',12.62,29.5,4.71,15.32,29.5,4.75,1.06,1.06]],
    hd:[['head',0,63.74,3.8,0,68.5,-1.5,4.12,5.31],['head',0,68.5,-1.51,0,68,-6.2,5.18,2.71],
      ['head',2.12,64.63,4.33,3.41,65.11,2.66,2.29,2.27,1],['head',1.91,63,4.01,2.43,61.92,5.28,1.7,1.42,1],
      ['head',0,65.6,4.46,0,70.5,1.52,2.77,2.05],['neck',0,59.48,1.32,0,64.15,2.1,2.99,3.27]],
    cv:null,jw:null,extra:mantle
  };
  FORMS.nhalos=[
    {name:'Nhalos',sc:1,mul:1,col:teal,skin:[1,1,1],ck:0},
    {name:'Nhalos, Lurekeeper',sc:1.12,mul:1.35,hp:1.25,col:0x3fffc9,skin:[.9,1.12,1],ck:.45,add:a=>expand(a,1)},
    {name:'Nhalos, Riptide',sc:1.26,mul:1.8,hp:1.55,col:0x60ceff,skin:[.76,.82,1.14],ck:1.28,add:a=>expand(a,2)},
    {name:'Nhalos, Sea of Stars',sc:1.43,mul:2.4,hp:2,col:0x92ffe6,skin:[.64,.75,.98],ck:2.62,add:a=>expand(a,3)}
  ];
}

