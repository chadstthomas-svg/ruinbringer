// Orren, a living carillon. Authored in the game's full-height bind space,
// in metres, facing +Z. The fighter root sets his smaller playable size.
import {Vector3,Color,CatmullRomCurve3} from 'three';

const {sin,cos,abs,PI,sqrt,max,pow}=Math,TAU=2*PI;
const clay=0x79482c, bronze=0xb47036, brass=0xe1a34d, leaf=0xffda82;
const jade=0x267673, patina=0x194645, sea=0x4daca0, iron=0x292329;
const soot=0x100f17, blood=0x921f1f, red=0xd54027, silk=0xe7d5a7;
const sun=0xffc454, lotus=0xffe6ac;
const X=[1,0,0],Y=[0,1,0],Z=[0,0,1];
const V=p=>new Vector3(...p);
const both=f=>{f(1,'L');f(-1,'R')};
const side=(s,p)=>p.map(([x,y,z])=>[s*x,y,z]);

export function install(PLANS,FORMS){
  const j={hips:[0,24.2,0],spine:[0,31,.15],chest:[0,39,0],neck:[0,46.6,.8],head:[0,51.4,1.3],jaw:[0,48.2,4.6],
    armL:[11.84,42.67,0],foreL:[17.33,34,1],handL:[19.73,24.4,5.1],
    legL:[5.8,23.17,0],shinL:[7.28,13.81,2.05],footL:[7.61,4.22,-.47]};
  for(let i=0;i<7;i++)j['t'+i]=[0,27-2.48*i,-8.3-.56*i];
  for(const [k,[x,y,z]]of Object.entries(j))if(k.endsWith('L'))j[k.slice(0,-1)+'R']=[-x,y,z];
  PLANS.orren={...PLANS.titan,j,name:'Orren',role:'Bell keeper',
    blurb:'A walking bronze bell bound by a single red cord. His gauntlets hammer out the rhythm, and his chest answers with a ringing peal.',
    h:64,rad:11.5,hp:1300,speed:29,run:56,melee:1.35,fly:false,emit:['chest',0,-1,13.55],knee:.83,stride:.59,
    col:sun,rage:0xff5935,shell:bronze,trim:brass,horn:jade,shellM:.56,scutes:0,bump:.08,amp:.026,metal:.31,rough:.42,
    skinTex:'hide',skinScale:.15,skinN:.32,skinC:.43,relief:.033,crack:.14,h1:.59,h2:.29,k:.38,
    // Small dark bearing surfaces remain visible between the moving castings.
    p:[['hips',0,23.74,0,0,29.23,0,7.46,7.89],['spine',0,28,0,0,36.86,0,7.69,9.71],
       ['chest',0,36.1,0,0,42.24,0,10.01,8.13],['neck',0,42.3,.5,0,49.61,1,4.64,4.29],
       ['armL',10.11,42.6,0,15.17,38.31,.67,4.75,4.03],['armL',15.17,38.31,.67,17.33,33.79,1,4.03,3.78],
       ['foreL',17.33,34,1,19.73,24.4,5.1,3.92,3.23],['handL',19.73,24.4,5.1,20.11,21.38,6.51,3.46,3.15],
       ['legL',5.92,23.21,0,7.28,13.81,2.05,4.58,3.19],['shinL',7.28,13.81,2.05,7.61,4.22,-.47,3.24,2.93],
       ['footL',7.6,3.68,-.94,7.59,3.35,4.67,3.56,3.06]],
    hd:[['head',0,49.42,2.13,0,54.26,1.25,5.17,6.18],['neck',0,46.61,1.09,0,51.04,1,3.96,4.04]],
    cv:null,jw:null,hn:[['handL',19.77,23.31,5.57,20.03,21.66,6.3,2.67,2.42]],
    skin(x,y,z){const d=.83+.08*cos(y*2.7+sin(x+z));return [.038*d,.032*d,.039*d]},
    extra:a=>cast(a,0)};
  FORMS.orren=[
    {name:'Orren',sc:1,mul:1,col:sun,skin:[1,1,1],ck:0},
    {name:'Orren, First Peal',sc:1.10,mul:1.35,hp:1.25,col:0xff8439,skin:[1.11,.97,.91],ck:.36,add:a=>cast(a,1)},
    {name:'Orren, Ninefold Vow',sc:1.20,mul:1.8,hp:1.55,col:0x5fffe6,skin:[.92,1.09,1.13],ck:1.02,add:a=>cast(a,2)},
    {name:'Orren, The Last Toll',sc:1.32,mul:2.4,hp:2,col:0xffeb99,skin:[1.17,1.1,.92],ck:1.86,add:a=>cast(a,3)}
  ];
}

// A lathe profile can double back across its axis to form a recessed interior.
// Marks from the mould and the green patina sit in object space, stable in motion.
function tools(a){
  function surface(b,root){
    const P=[],I=[],K=[],G=[];
    function point(q,C,shade,edge,dist,mat,glow,verd=0){
      const h=shade*(.962+.038*sin(1.73*q.x+q.y*.39+sin(q.z*2.93)));
      const d=verd*pow(max(0,.33+.32*sin(.83*q.z+q.x*.63+.92*q.y)+.25*sin(2.11*q.x-1.57*q.y+.99*q.z)+.1*cos(3.4*q.y)),2);
      P.push(...q);G.push(glow);K.push([.92,edge,dist,mat,[(C.r*(1-d)+.022*d)*h,(C.g*(1-d)+.226*d)*h,(C.b*(1-d)+.19*d)*h]]);
    }
    function stitch(n,m,cap=true,closed=false) {
      for(let i=0;i<n;i++)for(let j=0;j<m;j++){
        const u=i*m+j,v=i*m+(j+1)%m,k=closed&&i===n-1?-i*m:m;
        I.push(u,v,u+k,v,v+k,u+k);
      }
      if(cap)for(let j=1;j<m-1;j++){const e=n*m;I.push(0,j+1,j,e,e+j,e+j+1)}
      a.castPart(b,P,I,G,K,root);
    }
    return {point,stitch};
  }
  function turn(b,c,profile,color,o={}){
    const N=V(o.axis||Y).normalize(),U=V(o.side||(abs(N.x)>.89?Z:X));
    U.addScaledVector(N,-N.dot(U)).normalize();
    const W=new Vector3().crossVectors(N,U),m=o.m||32,n=profile.length-1;
    const {point,stitch}=surface(b,o.root||c);
    for(let i=0;i<=n;i++){
      const [h,r,col=color,e=.32,gl=o.gl||0,mat=o.mat||1]=profile[i],C=new Color(col);
      for(let j=0;j<m;j++){
        const f=TAU*j/m+(o.spin||0),z=cos(f),w=sin(f);
        const lobes=1+(o.rib||0)*pow(max(0,cos((o.lobes||12)*f)),3);
        const k=r*lobes;
        const q=V(c).addScaledVector(N,h).addScaledVector(U,z*k).addScaledVector(W,w*k*(o.flat||1));
        point(q,C,.93+.084*e,e,i/n,mat,gl,o.verd??(col===bronze||col===clay?.67:0));
      }
    }
    stitch(n,m);
  }
  function bead(b,c,r,col,gl=0,o={}){
    const [x,y,z]=typeof r==='number'?[r,r,r]:r;
    const n=o.n||7,profile=[];
    for(let i=0;i<=n;i++){
      const f=PI*i/n; profile.push([-y*cos(f),max(.005,x*sin(f)),col,.16+.24*sin(f),gl]);
    }
    turn(b,c,profile,col,{m:10,flat:z/x,...o});
  }
  function rope(b,path,width,color,o={}){
    const n=o.n||18,m=o.m||8,closed=o.closed||false,curve=new CatmullRomCurve3(path.map(V),closed);
    const {point,stitch}=surface(b,o.root||path[0]),U=V(o.axis||Z);
    const main=new Color(color),hi=new Color(o.hi||color);
    for(let i=0;i<=(closed?n-1:n);i++) {
      const t=i/n,N=curve.getTangent(t),P=curve.getPoint(t);
      if(abs(U.dot(N))>.99)U.set(...(abs(N.y)>.88?X:Y));
      U.addScaledVector(N,-N.dot(U)).normalize();
      const W=new Vector3().crossVectors(N,U),R=typeof width==='function'?width(t):width;
      for(let j=0;j<m;j++){
        const f=TAU*j/m,twist=o.braid?.5+.5*cos(3*f+TAU*t*o.braid):0;
        const w=R*(1+.13*twist),q=P.clone().addScaledVector(U,w*cos(f)*(o.flat||1)).addScaledVector(W,w*sin(f));
        const C=main.clone().lerp(hi,twist);
        point(q,C,.91+.11*cos(f)+.11*twist,.18+.32*twist,t,o.mat||1,o.gl||0);
      }
    }
    stitch(n,m,!closed,closed);
  }
  function hoop(b,c,r,w,col,gl=0,o={}){
    const count=o.n||32,path=[],N=V(o.axis||Z).normalize(),U=V(abs(N.x)>.92?Y:X);
    U.addScaledVector(N,-N.dot(U)).normalize();
    const W=new Vector3().crossVectors(N,U);
    for(let i=0;i<count;i++){
      const f=TAU*i/count;
      path.push(V(c).addScaledVector(U,r*cos(f)).addScaledVector(W,r*sin(f)*(o.flat||1)).toArray());
    }
    rope(b,path,w,col,{axis:N.toArray(),n:count,m:o.m||7,gl,mat:o.mat||1,closed:true,root:o.root||c});
  }
  function cord(b,path,w,o={}){rope(b,path,w,blood,{n:47,m:10,braid:12,mat:4,hi:red,...o})}
  function tassel(b,p,h,k=1,root=p){
    const [x,y,z]=p;
    bead(b,p,.8*k,blood,0,{root});
    turn(b,p,[[-1.7*k,.48*k],[-1.56*k,.66*k],[-.75*k,.59*k],[-.54*k,.39*k]],brass,{root,m:12,mat:2});
    for(let i=-2;i<=2;i++){
      const q=i*.39*k;
      rope(b,[[x+q*.36,y-k*1.48,z],[x+q*.66,y-h*.55,z+.31*k],[x+q*1.23+.69*k,y-h+.61*abs(q),z+.48*k]],
        t=>k*(.25+.17*t),i%2?blood:red,{root,n:7,m:5,mat:4});
    }
  }
  function bell(b,p,r,root=p,detail=false){
    const [x,y,z]=p;
    turn(b,p,[[-.81*r,.82*r,iron],[-.92*r,.89*r,clay],[-.89*r,r,brass,.71],[-.73*r,r,brass],[-.61*r,.85*r,bronze],[-.54*r,.81*r,jade],[-.09*r,.68*r],[.46*r,.61*r],[.7*r,.38*r],[.77*r,.09*r]],bronze,{root,m:detail?26:13,rib:.03,lobes:6});
    bead(b,[x,y-.98*r,z],.32*r,leaf,.38,{root,n:5,m:8});
    hoop(b,[x,y+.9*r,z],.31*r,.099*r,brass,.06,{root,n:12,m:5});
    if(detail){
      hoop(b,[x,y-.58*r,z],.83*r,.064*r,leaf,.16,{axis:Y,root,n:22,m:6});
      hoop(b,[x,y+.15*r,z],.66*r,.062*r,patina,0,{axis:Y,root,n:22,m:6});
      bead(b,[x,y-.21*r,z+.74*r],.19*r,leaf,.92,{root,n:5,m:8});
    }
  }
  return {turn,bead,rope,hoop,cord,tassel,bell};
}

function cast(a,stage){
  const {turn,bead,rope,hoop,cord,tassel,bell}=tools(a);
  if(stage===0){
    // Bell casing. The dark opening and its eyes are set back under the turned lip.
    const crown=[0,56.1,1.34];
    turn('head',crown,[
      [.02,.16,soot],[.06,5.4,iron],[.11,8.76,clay],[-.56,10.79,patina],[-.55,11.87,brass,.72],[-.13,12.09,leaf,.8],
      [.34,11.93,brass,.54],[.56,11.04,bronze],[.86,10.61,clay],[1.06,10.32,jade],[1.43,9.83,brass,.63],
      [1.68,9.44,bronze],[2.34,8.86,bronze],[3.52,8.06,bronze],[4.76,7.41,bronze],[5.53,6.48,clay],
      [5.82,5.83,brass],[6.09,5.41,brass],[6.21,4.91,patina],[6.41,3.16,bronze],[6.68,1.94,brass],[6.82,.52,brass]
    ],bronze,{m:72,rib:.013,lobes:12});
    hoop('head',[0,64.42,1.33],2.03,.73,brass,.04,{n:28,m:10});
    hoop('head',[0,64.42,1.33],1.24,.19,clay,0,{n:24,m:6});
    bead('head',[0,51.14,3.06],[7.34,5.81,6.35],soot,0,{m:38,n:20,mat:4});
    // The cheeks are enamel discs in stepped metal sockets.
    both((s,q)=>{
      const arm='arm'+q, F=(path)=>side(s,path);
      const temple=[s*6.94,51.44,2.93];
      turn('head',temple,[[-.74,2.65],[0,3.03],[.69,2.89,brass],[.91,2.33,clay],[1.08,1.76,jade],[1.33,.97,brass]],bronze,{m:24,axis:[s,0,0]});
      hoop('head',[s*7.89,49.28,3.1],1.61,.36,brass,.05,{n:20,m:6});
      bead('head',[s*7.92,47.62,3.19],.62,s===1?jade:leaf,.25);
      // Tall teardrop eyes and a strongly ascending brow.
      a.eye('head',[s*2.64,51.98,9.012],1.35,[s*.25,.09,1],0,[.83,1.34,.46,s*.164]);
      rope('head',F([[.87,53.31,9.53],[2,53.91,9.46],[3.77,54.52,8.64],[5.58,54.52,7.23]]),t=>.12+.34*sin(PI*t),brass,{n:16,m:7});
      for(let i=0;i<3;i++)bead('head',[s*(4.02+i*.58),50.11+.33*i,8.27-i*.47],.166,sea,.58,{n:4,m:6});
      for(let j=0;j<6;j++){
        const f=(j+.5)*PI/6,x=sin(f),z=cos(f);
        bead('head',[s*10.89*x,56.69,1.34+10.89*z],.35,leaf,.1,{m:7,n:4});
        rope('head',[[s*9.36*x,57.86,1.34+9.36*z],[s*8.21*x,59.61,1.34+8.21*z],[s*6.58*x,61.53,1.34+6.58*z]],.128,brass,{n:8,m:6});
      }
      // Offset cord around the shadow of the hood.
      rope('head',F([[5.26,54.95,7.02],[6.78,53.11,5.91],[7.53,51.08,4.19],[6.32,48.64,4.48]]),.42,jade,{n:15,m:8});
    });
    rope('head',[[-1.87,49.92,8.99],[-.81,49.52,9.19],[.34,49.47,9.22],[1.28,49.75,9.12],[1.92,50.27,9.03]],t=>.08+.13*sin(t*PI),brass,{n:18,m:7,gl:.8});
    turn('head',[0,57.41,12.09],[[-.52,1.65],[-.18,1.91],[.36,1.55,jade],[.63,.96,patina],[1.03,.43,sun,.54,.91]],brass,{axis:Z,m:24});
    // A loose braid through the casting loop on the left, secured by two brass crimps.
    cord('head',[[0,64.8,.52],[.37,65.63,2.39],[2.51,65.62,3.67],[5.47,63.91,3.57],[7.5,60.39,4.3],[10.24,57.07,7.29],[11.13,54.42,7.24]],.62,{braid:17,n:72});
    tassel('head',[11.13,54.51,7.23],7.36,1.13);

    // Hinged breast casting and recessed resonator. The centre coincides with emit.
    turn('chest',[0,38,0],[[-6.52,10.08,iron],[-6.25,11.14,clay],[-5.63,11.71,brass],[-5.09,12.04,bronze],[-3.78,12.72],[-1.94,13.14],[.76,13.36],[3.31,12.85],[5.24,11.73],[6.57,10.11,clay],[7.79,8.12,jade],[8.04,5.07,iron]],bronze,{m:50,flat:.823});
    const centre=[0,38,9.76];
    turn('chest',centre,[[-.91,6.39,clay],[-.34,7.68,patina],[.38,7.96,patina],[.76,7.76,brass],[1.11,7.41,leaf,.86],[1.19,7.07,brass],
      [.91,6.69,clay],[.82,5.99,iron],[1.45,5.72,bronze],[1.64,4.91,bronze],[1.77,4.45,brass,.79],[1.81,4.05,patina],
      [1.86,3.79,jade],[2.21,3.18,clay],[2.61,2.88,bronze],[3.18,2.12,brass],[3.56,1.46,leaf],[3.69,.67,sun,.67,.8]],bronze,{m:56,axis:Z});
    hoop('chest',[0,38,11.66],3.98,.152,leaf,.88,{n:45});
    for(let j=0;j<16;j++){
      const f=TAU*j/16,x=cos(f),y=sin(f);
      bead('chest',[6.26*x,38+6.26*y,10.71],j%4===0?.42:.23,j%4===0?sea:brass,j%4===0?.51:.06,{n:4,m:7});
    }
    for(let i=0;i<4;i++){
      const z=31.18-i*1.56;
      turn('spine',[0,z,0],[[-.83,9.12],[-.48,10.54],[.23,10.87],[.7,10.12,iron]],i%2?clay:patina,{m:36,flat:.88});
    }
    turn('hips',[0,24.5,0],[[-5.31,8.46,iron],[-4.86,11.69,brass],[-4.37,12.1,brass],[-3.26,11.71,jade],[-1.08,11.3,patina],[1.16,10.79,clay],[1.57,10.22,brass],[1.84,8.97,bronze]],jade,{m:42,flat:.86,rib:.018,lobes:10});
    // Sash and off-centre double knot. Two tails hang from the flexible tail chain.
    for(let i=0;i<2;i++){
      const path=[];
      for(let j=0;j<30;j++){const f=j*TAU/30;path.push([11.47*sin(f),25.72-1.13*i-.86*sin(f)+.22*cos(f),9.98*cos(f)])}
      cord('hips',path,.72,{n:95,braid:25,closed:true});
    }
    const knot=[-6.1,26.14,8.94];
    cord('hips',[knot,[-9.55,29.04,8.03],[-10.48,27.7,7.43],[-8.71,26,8.85],[-5.16,26.52,10.14],[-3.45,28.56,11.37],[-2.25,27.17,11.44],[-3.82,25.64,10.71],knot],.57,{n:58});
    bead('hips',[-6.16,26.07,9.91],1.08,brass,.09);
    tassel('hips',[-6.62,25.09,10.1],8.24,1.32);
    for(const s of [1,-1]){
      for(let i=0;i<7;i++){
        const y=27.04-i*2.48,z=-8.94-i*.55;
        rope('t'+i,[[s*1.26,y+.51,z],[s*1.61,y-1.44,z-.78],[s*1.81,y-2.92,z-1.02]],1.37,i===6?brass:blood,{mat:4,n:6,m:8,flat:.29});
      }
    }
    // Prayer beads run diagonally around a single shoulder. Each is an individual casting.
    const thread=[[1.41,46.15,6.99],[-3.24,45.71,8.62],[-8.12,42.81,9.68],[-11.54,38.13,7.78],[-13.43,37.54,2.51],[-11.26,42.96,-3.98],[-7.11,46.57,-5.36],[-2.36,48.09,-3.77],[2.74,47.71,-3.81],[7.84,45.63,1.67],[4.57,46.03,5.48]];
    cord('chest',thread,.48,{n:74,closed:true});
    const curve=new CatmullRomCurve3(thread.map(V),true);
    for(let i=0;i<22;i++){
      const pos=curve.getPointAt(i/22).toArray();
      bead('chest',pos,1.38,i%6===2?brass:i%2?jade:0x294142,.07,{n:8,m:12});
    }
    rope('chest',[[-11.58,37.85,7.87],[-11.44,36.9,8.15],[-11.42,36.36,8.02]],.31,brass,{m:8,n:5});
    bell('chest',[-11.42,34.43,8.02],2.07,[-11.42,37.29,8.02],true);

    both((s,q)=>{
      const arm='arm'+q,fore='fore'+q,hand='hand'+q,leg='leg'+q,shin='shin'+q,foot='foot'+q;
      const p=(x,y,z)=>[s*x,y,z],down=p(.24,-.96,.41);
      // Exposed shoulder bearing seated behind a lacquer and bronze cap.
      bead(arm,p(13.74,41.88,.06),[5.21,5.52,5.34],iron,0,{m:21,n:13});
      turn(arm,p(13.29,42.14,0),[[-2.89,4.71,clay],[-2.62,6.22,brass],[-2.05,6.51,brass],[-1.45,6.22,jade],[1.29,5.94,patina],[3.56,4.92,jade],[4.32,3.87,brass],[4.59,1.83,clay]],jade,{axis:p(.31,.99,0),m:32});
      turn(arm,p(14.9,42.01,5.42),[[-.67,2.64],[.39,2.88,brass],[.61,2.34,iron],[.78,1.94,bronze],[1.13,.72,leaf]],bronze,{axis:Z,m:21});
      turn(arm,p(16.29,36.78,.61),[[-2.07,4.07],[-1.61,4.62,brass],[1.75,4.16],[2.3,3.79,clay]],bronze,{axis:p(.45,-1,.11),m:21});
      // The flared bronze guard and the dark rounded striker move on separate bones.
      turn(fore,p(17.33,34,1),[[-1.32,3.78,patina],[-.61,4.63,brass],[.22,4.81,clay],[1.3,5.41,bronze],[2.92,5.85,bronze],[4.64,6.27,bronze],
        [5.25,6.68,clay],[5.75,6.84,brass],[6.11,6.93,jade],[7.57,7.54,patina],[8.02,7.88,bronze],[8.48,8.11,brass,.79],[9.16,8.18,brass,.71],
        [9.47,7.99,clay],[9.32,6.99,iron],[8.12,6.16,iron],[7.77,4.73,clay]],bronze,{axis:down,m:42,rib:.017,lobes:7});
      turn(fore,p(18.95,31.96,6.88),[[-1.21,2.62,clay],[.48,2.67,brass],[.75,2.17,jade],[1.09,1.63,patina],[1.56,.72,leaf,.56,.43]],brass,{axis:Z,m:21});
      bead(hand,p(20.37,21.52,6.62),[5.99,5.72,5.81],iron,0,{m:24,n:14});
      for(let i=0;i<4;i++){
        const u=i-1.5;
        bead(hand,p(20.38+2.42*u,20.53+.23*abs(u),11.68-.66*abs(u)),[1.49,3.18,1.98],i%2?clay:bronze,0,{n:9,m:10});
        bead(hand,p(20.38+2.42*u,21.65+.23*abs(u),13.41-.66*abs(u)),.42,brass,.16,{n:5,m:7});
      }
      bead(hand,p(15.93,21.43,7.83),[2.24,2.67,2.38],clay,.03,{n:9,m:12});
      // Two-piece greaves, flared upturned toes and wide weighted soles.
      turn(leg,p(6.48,18.12,1.28),[[-3.88,3.73],[-3.07,4.51,bronze],[.46,5.02,jade],[2.77,5.57,patina],[3.57,5.54,brass]],patina,{m:26});
      turn(shin,p(7.49,9.18,.65),[[-4.31,3.21],[-3.74,4.18,brass],[-2.89,4.06,patina],[1.43,4.74,jade],[2.07,5.02,clay],[2.47,5.11,bronze],[3.08,4.82,brass]],jade,{m:26,axis:[0,1,.22]});
      turn(shin,p(7.42,13.23,5.11),[[-1.31,3.31,clay],[.43,3.68,brass],[.84,3.08,jade],[1.07,2.07,patina],[1.46,1,brass]],bronze,{axis:Z,m:23});
      turn(foot,p(7.61,3.1,2.94),[[-3.03,4.63,iron],[-2.55,5.22,iron],[-1.56,5.38,clay],[-1.04,5.39,brass],[.09,5.27,bronze],[1.72,4.61,clay],[2.74,3.41,patina],[3.17,2.14,iron]],bronze,{flat:1.65,m:36});
      for(let i=0;i<3;i++)bead(foot,p(7.61+2.87*(i-1),3.11,9.1-.86*abs(i-1)),[1.87,1.47,2.91],bronze,0,{n:7,m:11});
    });
    return;
  }


  // Hammered lotus petals with a raised spine on one face and a rolled rim.
  // Profiles are closed on the ends so they also read from behind.
  function petal(b,p,q,w,color,root=p,tip=brass,gl=.11,depth=.32,bend=1){
    const N=14,M=12,O=V(p),D=V(q).sub(O),B=V(Z),L=D.clone().normalize();
    if(abs(B.dot(L))>.96)B.set(1,0,0);
    B.addScaledVector(L,-L.dot(B)).normalize();
    const R=new Vector3().crossVectors(L,B),P=[],I=[],K=[],G=[];
    const C=new Color(color),H=new Color(tip);
    for(let i=0;i<=N;i++){
      const t=i/N,r=w*max(.009,pow(sin(PI*t),.68)*(1.3-.68*t)),c=O.clone().addScaledVector(D,t).addScaledVector(B,bend*sin(t*PI));
      for(let j=0;j<M;j++){
        const f=j*TAU/M,u=cos(f),v=sin(f),rim=j%6===3,spine=j===0;
        const z=r*depth*u*(spine?1.39:1),k=i*M+j,l=i*M+(j+1)%M;
        P.push(...c.clone().addScaledVector(B,z).addScaledVector(R,v*r));
        K.push([.84+.12*u,rim||spine?.8:.13,t,1,(rim||spine?H:C).clone().multiplyScalar(.79+.17*u+.12*t).toArray()]);
        G.push(spine?gl:rim?gl*.3:.03);
        if(i<N)I.push(k,l,k+M,l,l+M,k+M);
      }
    }
    for(let j=1;j<M-1;j++){const e=N*M;I.push(0,j+1,j,e,e+j,e+j+1)}
    a.castPart(b,P,I,G,K,root);
  }
  if(stage===1){
    // First Peal. A chain of overlapping votive leaves closes over each forearm.
    both((s,q)=>{
      const p=(x,y,z)=>[s*x,y,z],arm='arm'+q,fore='fore'+q;
      const base=p(13.39,44.62,.16);
      for(let i=0;i<3;i++){
        const root=p(13.76,44.62-1.67*i,1.5);
        petal(arm,root,p(20.38+i*1.39,53.24-3.74*i,-1.3),3.63-i*.21,i%2?bronze:patina,root,leaf,.21,.65,1.24);
        rope(arm,[p(13.77,44.71-1.61*i,2.67),p(17.52+.61*i,48.78-2.46*i,2.88),p(20.38+i*1.39,53.24-3.74*i,-1.3)],
          t=>.38-.21*t,brass,{root,n:14,m:7,gl:.27});
      }
      turn(arm,p(15.2,42.07,6.57),[[-.26,2.31],[0,2.7,brass],[.33,2.31,clay],[.54,1.63,patina],[.84,.86,brass,.41,.48]],jade,{m:22,axis:Z,root:base});
      for(let i=0;i<4;i++){
        const z=7.52+i*.3,h=31.83-i*.83;
        petal(fore,p(18.86,28.51,8.31),p(15.88+i*2.83,36.55-i*.61,z),1.69,i%2?patina:jade,p(18.86,28.51,8.31),brass,.12,.41,1.39);
      }
      const d=p(.24,-.96,.41),centre=p(17.33,34,1);
      turn(fore,centre,[[8.16,7.65,iron],[8.42,8.5,clay],[8.73,8.73,brass],[9.47,8.89,brass],[9.66,8.68,leaf],[9.77,8.21,clay],[9.42,7.22,patina]],brass,{m:50,axis:d,root:p(18.61,28.83,4.4)});
      const N=V(d).normalize(),R=new Vector3().crossVectors(N,V(X)).normalize(),U=new Vector3().crossVectors(R,N);
      for(let i=0;i<12;i++){
        const f=i*TAU/12,c=V(centre).addScaledVector(N,9.07).addScaledVector(U,8.74*cos(f)).addScaledVector(R,8.74*sin(f));
        bead(fore,c.toArray(),i%3?.24:.44,i%3?clay:leaf,i%3?.03:.91,{n:5,m:7,root:centre});
      }
      // Three hanging armour lames frame each knee, leaving the toes free.
      petal('shin'+q,p(7.63,6.14,3.73),p(7.24,14.28,5.87),3.11,patina,p(7.63,9.67,3.73),brass,.18,.53,1.12);
      for(let i=0;i<3;i++){
        const f=.24+.44*i,x=10.37*sin(f),z=8.88*cos(f);
        const root=p(x,24.46,z);
        petal('hips',root,p(x*1.39,16.27+i*1.44,z*1.25),2.93, i===1?jade:patina,root,brass,.08,.44,.64);
      }
      // Stepped crown castings taper upward, one on each side of the hood.
      petal('head',p(5.45,59.7,3.51),p(10.07,66.19,1.61),2.18,patina,p(5.45,59.7,3.51),leaf,.18,.64,.28);
    });
    // Inlaid radiating lozenges and the first luminous ring on the chest.
    hoop('chest',[0,38,11.14],7.24,.27,brass,.47,{n:58,root:[0,38,9]});
    for(let i=0;i<12;i++){
      const f=i*TAU/12,x=sin(f),y=cos(f);
      petal('chest',[x*5.53,38+y*5.53,11.03],[x*6.89,38+y*6.89,11.18],.48,jade,[0,38,9.86],leaf,.52,.5,.19);
    }
    return;
  }
  const root=[0,42.18,-7.86],y0=46.61,z0=-10.74;
  if(stage===2){
    // Ninefold Vow. The arch doubles as a bronze carrying yoke. Nine free clappers
    // hang from the hammered inner edge. Everything moves with the rib cage.
    const bow=(r,z,w,col,gl=0)=>{
      const points=[];
      for(let i=0;i<=43;i++){
        const u=-1.91+3.82*i/43;
        points.push([r*sin(u),y0+r*cos(u),z]);
      }
      rope('chest',points,w,col,{root,n:94,m:10,gl});
    };
    bow(32.42,z0,1.41,patina); bow(33.76,z0,.39,brass,.24);
    bow(31.12,z0,.45,brass,.23);bow(32.44,z0+.98,.59,jade,.51);
    for(let i=-4;i<=4;i++){
      const f=i*.347, x=31.24*sin(f),y=y0+31.24*cos(f);
      const r=i===0?3.96:i%2?2.71:3.21;
      const p=[x,y,z0];
      bead('chest',p,1.31,brass,.08,{root});
      hoop('chest',[x,y-.84,z0],1.12,.32,brass,.14,{n:18,m:6,root});
      cord('chest',[p,[x,y-1.61,z0+.06],[x,y-2.17,z0+.12]],.56,{root,n:10,m:7,braid:3});
      bell('chest',[x,y-1.67-r,z0+.24],r,root,true);
      const top=[(33.91)*sin(f),y0+33.91*cos(f),z0];
      petal('chest',top,[37.61*sin(f),y0+37.61*cos(f),z0],1.31,bronze,root,leaf,.19,.62,.27);
    }
    both((s,q)=>{
      const p=(x,y,z)=>[s*x,y,z],fore='fore'+q;
      const rung=[p(5.11,39.24,-6.76),p(14.79,42.41,-10.61),p(23.86,40.23,-10.16),p(30.76,36.11,z0)];
      rope('chest',rung,1.74,bronze,{n:22,m:12,root});
      rope('chest',rung.map(([x,y,z])=>[x,y+.49,z+1.49]),.29,leaf,{n:22,m:7,gl:.22,root});
      rope('chest',[p(4.67,35.49,-7.58),p(16.86,33.24,-11.12),p(24.27,33.47,z0),p(30.76,36.11,z0)],.7,jade,{n:23,m:8,root});
      turn('chest',p(30.78,36.5,z0),[[-1.2,2.01],[.57,2.73],[1.46,2.27,brass],[1.81,1.78,patina],[2.31,.91,leaf,.56,.7]],clay,{root,axis:Z,m:24});
      tassel('chest',p(30.76,34.43,z0),10.6,1.73,root);
      const knuckle=p(20.45,22.46,7.62);
      turn('hand'+q,p(20.39,20.39,6.41),[[-3.74,4.87],[-3.31,5.41,leaf],[-2.74,5.72,brass],[-1.98,5.84,patina],[-1.65,5.67,clay]],jade,{root:knuckle,m:28});
      // Outer strikers and a braided lead on the back of each forearm.
      for(let k=0;k<3;k++){
        petal(fore,p(21.86,27.82,3.58),p(28.76+k*.64,37.26-k*3.55,-1.71),2.39,k===1?bronze:patina,p(21.86,27.82,3.58),brass,.35,.82,.29);
      }
      cord(fore,[p(13.67,32.77,2.1),p(13.77,31.67,5.98),p(16.69,31.2,9.33),p(21.34,30.33,9.82),p(24.55,30.29,5.89),p(23.52,30.61,.44)],.48,{root:p(17,30,3)});
      for(let i=0;i<4;i++){
        const y=36.84+i*2.31;
        petal('chest',p(6.12,y,-6.24),p(16.02+i*1.19,y+2.29,-9.96),2.14,i%2?jade:patina,root,brass,.44,.66,.71);
      }
    });
    turn('chest',[0,40.29,-9.14],[[-2.47,.85,leaf,.71,.35],[-2.18,2.77,brass],[-1.53,4.06,patina],[-1.1,5.12,bronze],[-.86,6.31,brass],[.17,6.33,patina],[2.62,5.72,clay]],jade,{axis:Z,root,m:32});
    return;
  }
  // The Last Toll. An open sun wheel, nine illuminated ribs and seven hammered
  // leaves fanning out on each flank form a vast acoustic reflector.
  hoop('chest',[0,y0,z0-2.53],36.92,1.17,bronze,.08,{n:122,m:11,root});
  hoop('chest',[0,y0,z0-2.34],38.16,.34,leaf,1.01,{n:132,m:7,root});
  hoop('chest',[0,y0,z0-2.27],35.73,.39,leaf,.64,{n:132,m:7,root});
  for(let i=0;i<36;i++){
    const f=TAU*i/36,x=sin(f),y=cos(f),z=z0-2.48;
    const h=(i%9===0?11.39:i%3===0?7.84:i%2?3.6:5.3)*(y<-.67?.32:1);
    petal('chest',[x*36.1,y0+y*36.1,z],[x*(37.28+h),y0+y*(37.28+h),z],i%3?1.49:2.53,
      i%3?bronze:jade,root,leaf,i%3?.44:1.24,.48,.82);
    bead('chest',[36.91*x,y0+36.91*y,z+1.18],i%3?.42:.79,i%3?jade:leaf,i%3?.19:1.22,{root,m:7,n:5});
  }
  both((s,q)=>{
    const p=(x,y,z)=>[s*x,y,z];
    for(let i=0;i<7;i++){
      const f=.58+i*.348,top=[s*.99*35.83*sin(f),y0+35.81*cos(f),z0-2.81];
      const inner=p(6.71,43.76-i*1.33,-9.89);
      petal('chest',inner,top,4.46,i%2?patina:0x316664,root,brass,.32,.4,-1.94);
      const inner2=p(7.34,43.79-i*1.27,-10.52);
      rope('chest',[inner2,[(inner2[0]+top[0])*.5,(inner2[1]+top[1])*.5,z0-3.91],top],
        t=>.21+.18*sin(PI*t),brass,{n:18,m:7,root,gl:.42});
    }
    const guard=p(13.89,44.67,1.33);
    for(let i=0;i<3;i++){
      const a=i*2.16;
      petal('arm'+q,guard,p(21.21+a*.95,58.23-a*1.26,-.53),2.17,i%2?clay:bronze,guard,leaf,.75,.59,.42);
    }
    // The twin rising ends of the diadem echo the two loops of the sash.
    const temple=p(3.96,59.76,6.87);
    const tiara=[temple,p(7.93,62.56,5.72),p(13.94,64.44,2.15),p(15.14,69.24,-.67),p(12.57,71.62,-1.63),p(10.26,69.31,.47)];
    rope('head',tiara,t=>.11+1.24*(1-t)**.69,brass,{n:38,m:12,root:temple,gl:.3});
    rope('head',tiara.map(([x,y,z])=>[x,y-.32,z+.71]),t=>.06+.32*(1-t),leaf,{n:38,m:7,root:temple,gl:.72});
    petal('head',p(1.01,58.07,10.3),p(5.73,67.21,4.8),1.46,jade,temple,leaf,.63,.61,1.44);
    // Split ceremonial skirt, carried on the hip to keep the stance unobstructed.
    for(let i=0;i<3;i++){
      const start=p(7.36,24.11,1.6-i*2.53);
      petal('hips',start,p(15.33+i*2.14,12.06+i*.78,-4.34-i*2.37),3.61,i%2?blood:patina,start,brass,.41,.41,2.67);
    }
    const F='fore'+q,down=p(.24,-.96,.41),N=V(down).normalize(),U=new Vector3().crossVectors(V(Y),N).normalize(),R=new Vector3().crossVectors(N,U);
    for(let j=0;j<8;j++){
      const f=j*TAU/8;
      const point=(d,r)=>V(p(17.33,34,1)).addScaledVector(N,d).addScaledVector(U,r*cos(f)).addScaledVector(R,r*sin(f)).toArray();
      petal(F,point(8.61,8.12),point(-.87,6.86),1.67,j%2?bronze:jade,point(8.31,7.61),leaf,.73,.88,.4);
      bead(F,point(6.86,8.59),.66,leaf,.97,{root:point(7.31,7.22)});
    }
  });
  const head=[0,57.49,11.76];
  petal('head',head,[0,69.56,3.19],2.35,bronze,head,leaf,1.14,.74,1.81);
  bead('head',[0,59.49,12.67],[1.22,1.61,.58],jade,1.16,{n:10,m:14,root:head});
  hoop('chest',[0,38,12.34],3.02,.22,leaf,1.21,{n:35,m:8,root:[0,38,10.4]});
}

