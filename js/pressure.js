// Transformation pressure. Parent space follows the fighter; one coordinate unit
// here equals the fighter's standing height. All motion is a pure function of the
// local 3.3 second morph clock, including rewinds, pausing and dropped frames.
import * as T from 'three';
import {height as stature} from './lineage.js';
const {sin,cos,PI,pow,abs,max,min}=Math,TAU=2*PI;
const sat=x=>max(0,min(1,x));
const ease=(a,b,x)=>{x=sat((x-a)/(b-a));return x*x*(3-2*x)};
const pulse=(a,b,c,d,x)=>ease(a,b,x)*(1-ease(c,d,x));
const frac=x=>x-Math.floor(x),hash=x=>frac(sin(x*79.75+47.57)*27011.39);
const out=x=>1-(1-x)**2;
const stash=new WeakMap();
const hues={titan:0xff702a,astral:0xffeb99,harbinger:0xb35bff,hrimnar:0xb1fbff,vespera:0xff8229,nhalos:0x28ffcb};
const dyn=(a,n)=>new T.BufferAttribute(a,n).setUsage(T.DynamicDrawUsage);
function mount(node,parent,order,name) {
  node.name=name;node.frustumCulled=false;node.renderOrder=order;
  node.castShadow=node.receiveShadow=false;parent.add(node);return node;
}

// One dynamic strip batch. Centreline fibres use a projected tangent so the
// painted edge keeps its taper at every camera azimuth. Width remains metric.
function brushes(parent,U){
  const pairs=5700, g=new T.BufferGeometry();
  const state={position:dyn(new Float32Array(pairs*6),3),axis:dyn(new Float32Array(pairs*6),3),
    pen:dyn(new Float32Array(pairs*8),4)};
  for(const [k,attr] of Object.entries(state))g.setAttribute(k,attr);
  const idx=new Uint16Array(6*pairs);
  for(let k=0;k<pairs-1;k++){
    const j=2*k;idx.set([j,j+1,j+2,j+1,j+3,j+2],6*k);
  }
  g.setIndex(new T.BufferAttribute(idx,1));
  const material=new T.ShaderMaterial({
    uniforms:U,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      attribute vec3 axis;attribute vec4 pen;
      varying vec4 v;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        vec3 q=mat3(modelViewMatrix)*axis;
        float unit=length(modelViewMatrix[0].xyz);
        vec2 d=q.xy-q.z*p.xy/min(-.001,p.z);
        vec2 ortho=vec2(-d.y,d.x)*inversesqrt(max(.000001,dot(d,d)));
        p.xy+=ortho*pen.x*unit;
        v=vec4(sign(pen.x),pen.y*smoothstep(.12,.48,-p.z/unit),pen.zw);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec4 v;uniform vec3 colorA,colorB;
      void main(){
        float x=abs(v.x);
        float core=1.-smoothstep(.04,.28,x);
        float ink=1.-smoothstep(.19,.95,x);
        vec3 c=mix(colorA,colorB,v.z);
        vec3 radiance=c*(.46*ink+.14*(1.-x)) + mix(c,vec3(1.),v.w)*core*1.45;
        gl_FragColor=vec4(radiance,v.y);
      }`
  });
  material.forceSinglePass=true;
  const mesh=mount(new T.Mesh(g,material),parent,6,'Pulse · ink and sparks');
  const P=state.position.array,A=state.axis.array,F=state.pen.array;
  let count=0,first=0;
  function pt(x,y,z,w,gain,blend=0,white=.65){
    // Degenerate links between successive strokes have zero opacity at both ends.
    if(count>=pairs)return;
    const j=count*6,h=count*8;
    P[j]=P[j+3]=x;P[j+1]=P[j+4]=y;P[j+2]=P[j+5]=z;
    F[h]=-(F[h+4]=max(.000001,w));F[h+1]=F[h+5]=gain;
    F[h+2]=F[h+6]=blend;F[h+3]=F[h+7]=white;
    count++;
  }
  function begin(){first=count}
  function end(){
    if(first===count)return;
    for(let k=first;k<count;k++){
      const p=k*6,b=k===first?p:p-6,e=k===count-1?p:p+6;
      A[p]=A[p+3]=P[e]-P[b];A[p+1]=A[p+4]=P[e+1]-P[b+1];A[p+2]=A[p+5]=P[e+2]-P[b+2];
    }
    // Seal the strip before jumping to the next path.
    const tail=(count-1)*8;
    for(const h of [first*8,tail]){F[h]=-1e-6;F[h+4]=1e-6;F[h+1]=F[h+5]=0}
  }
  return {begin,end,pt,
    reset(){count=0},
    flush(){
      mesh.visible=count>1;
      g.setDrawRange(0,6*max(0,count-1));
      if(!mesh.visible)return;
      for(const a of Object.values(state)){
        a.clearUpdateRanges();a.addUpdateRange(0,2*count*a.itemSize);a.needsUpdate=true;
      }
    }
  };
}

// A thin expanding shell with no opaque centre. Its silhouette leaves a short
// secondary edge, the advancing shock and a lower-contrast wake.
function fronts(parent,U){
  const u={...U,strength:{value:0}};
  const shell=mount(new T.Mesh(new T.SphereGeometry(1,52,22),new T.ShaderMaterial({
    uniforms:u,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      varying vec3 N,V; varying float h;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.);V=-p.xyz;N=normalMatrix*normal;
        h=position.y; gl_Position=projectionMatrix*p;}`,
    fragmentShader:`
      varying vec3 N,V; varying float h;
      uniform vec3 colorA,colorB;uniform float strength;
      void main(){
        float d=abs(dot(normalize(N),normalize(V)));
        float a=pow(1.-d,3.)*.22 + pow(1.-d,16.)*1.62 + .23*(1.-smoothstep(.0,.028,abs(d-.31)));
        float edge=smoothstep(-.56,-.22,h)*(1.-smoothstep(.44,.98,h)*.78);
        gl_FragColor=vec4(mix(colorA,colorB,.31)+vec3(.20),a*edge*strength);
      }`
  })),parent,4,'Pulse · pressure front');
  return (f,amp)=>{
    shell.visible=f>0&&f<1;
    if(!shell.visible)return;
    const r=.23+out(f)*(1.19+.16*amp);
    shell.position.y=.29;
    shell.scale.set(r,r*.74,r);
    u.strength.value=amp*pulse(0,.065,.30,1,f)*.85;
  };
}

// Broken rock is instanced once per actor. Elemental fragments and ordinary
// stones use the same geometry but have different launch speeds and aspect.
function grit(parent,U,small){
  const N=112,geo=new T.OctahedronGeometry(1,0),p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    p.setXYZ(i,x*(1+.19*x)+.19*y,y*(1-.23*y)+.19*x,z*(1+.18*z)+.11*x);
  }
  geo.computeVertexNormals();
  const mesh=mount(new T.InstancedMesh(geo,new T.ShaderMaterial({
    uniforms:U,
    vertexShader:`
      varying vec3 norm,albedo;
      void main(){
        albedo=instanceColor;
        norm=normalize(normalMatrix*mat3(instanceMatrix)*normal);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 norm,albedo;
      void main(){
        float s=.46+.83*max(0.,dot(norm,vec3(.19,.83,.5)));
        gl_FragColor=vec4(albedo*s,1.);
      }`
  }),N),parent,1,'Pulse · fragments');
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const o=new T.Object3D(),c=new T.Color();
  return (t,n,ice,solar,water)=>{
    let count=0;
    const b=sat((t-.55)/.43),contract=ease(.16,.55,t);
    for(let i=0;i<N;i++){
      const k=hash(i),m=hash(i+34.3),d=hash(i+2.9),a=i*2.4+n*.51+contract*(.19+.4*k),
        element=i%3===1||i%7===0, scale=(.0031+.012*k*k)*(element?.81:1);
      const lifting=ease(.012+.31*d,.47+.04*d,t);
      const life=lifting*(1-ease(.69+.15*m,.96+.03*d,t));
      if(life<.01)continue;
      const y0=.011+lifting*(.042+d*d*(element?.64:.29))+.019*sin(i+26*t);
      const kick=.10+.60*m;
      const y=y0+4*kick*b*(1-b)-b*b*(.39+.57*d);
      if(y<-.01)continue;
      const r=(.39+.41*m)*(1-.59*contract)+b*(.58+1.79*k);
      const size=scale*life*ease(-.01,.05,y)*(small ? .58 : 1);
      const slender=element?(ice?3.2:solar?3.86:water?2.4:1.6):.88;
      o.position.set(sin(a)*r,y,cos(a)*r);
      o.rotation.set(i+t*1.8+b*(7+m*9),a+d*4,.42*sin(t*9+i)+b*11);
      if(element&&ice)o.rotation.set(.16*sin(i)+b*3,a,.31*cos(i)+b*7);
      o.scale.set(size,size*slender,size*.76);o.updateMatrix();
      mesh.setMatrixAt(count,o.matrix);
      if(element)c.copy(U.colorA.value).lerp(U.colorB.value,k).multiplyScalar(ice?1.32:2.3);
      else c.setRGB(.079+.064*d,.063+.047*d,.055+.052*d).lerp(U.colorA.value,.12*contract);
      mesh.setColorAt(count++,c);
    }
    mesh.count=count;mesh.visible=count>0;
    if(!count)return;
    mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;
  };
}

// Seeded, tileable noise. Two scrolling octaves break up the rolled dust edge.
function noiseTile(){
  const N=64,D=new Uint8Array(N*N);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    let z=0;
    for(const p of [4,8,16,32]){
      const u=x*p/N,v=y*p/N,i=u|0,j=v|0,s=ease(0,1,u-i),t=ease(0,1,v-j);
      const h=(a,b)=>hash(a%p+(b%p)*p+73);
      z+=((1-t)*((1-s)*h(i,j)+s*h(i+1,j))+t*((1-s)*h(i,j+1)+s*h(i+1,j+1)))*2/p;
    }
    D[y*N+x]=z*255;
  }
  const tex=new T.DataTexture(D,N,N,T.RedFormat);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=tex.minFilter=T.LinearFilter;
  tex.needsUpdate=true;return tex;
}
function clouds(parent,U){
  const geo=new T.InstancedBufferGeometry(),plane=new T.PlaneGeometry(1,1);
  geo.setIndex(plane.index);geo.setAttribute('position',plane.attributes.position);geo.setAttribute('uv',plane.attributes.uv);
  const N=100,packed=new T.InstancedBufferAttribute(new Float32Array(N*4),4).setUsage(T.DynamicDrawUsage),
    shape=new T.InstancedBufferAttribute(new Float32Array(N*4),4).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('puff',packed);geo.setAttribute('shape',shape);
  const u={...U,mist:{value:noiseTile()},clock:{value:0},tone:{value:new T.Color()}};
  const mesh=mount(new T.Mesh(geo,new T.ShaderMaterial({
    uniforms:u,transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec4 puff,shape;
      varying vec2 st; varying vec4 v;
      void main(){
        vec4 p=modelViewMatrix*vec4(puff.xyz,1.);
        float unit=length(modelViewMatrix[0].xyz);
        st=uv-.5;
        p.xy+=st*vec2(puff.w,shape.x)*unit;
        v=vec4(shape.y*smoothstep(.18,.78,-p.z/unit),shape.zw,p.y);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform sampler2D mist;uniform float clock;uniform vec3 tone,colorA;
      varying vec2 st;varying vec4 v;
      void main(){
        vec2 q=st+vec2(v.y*8.,-clock*.68+v.y);
        float h=texture2D(mist,q*.75).r*.8+texture2D(mist,q*2.5+clock*.37).r*.37;
        float gap=.45-.98*length(st)+.54*(h-.55);
        float op=smoothstep(.012,.24,gap)*v.x*(.48+.76*h);
        vec3 dust=tone*(.55+.61*h+.72*st.y);
        dust+=mix(colorA,vec3(1.),.33)*v.z*(.1+.66*smoothstep(.04,.46,st.y));
        gl_FragColor=vec4(dust,op);
      }`
  })),parent,3,'Pulse · condensation');
  mesh.userData.mist=u.mist.value;
  return(t,n,ice,water)=>{
    let count=0;u.clock.value=t;
    u.tone.value.set(ice?0x7d9cac:water?0x376778:0x6f6254);
    for(let i=0;i<N;i++){
      const second=i>=68,k=hash(i+3.3),l=hash(i+7.62),j=hash(i+21.12);
      const f=(t-(second?.78:.55)-j*.037)/(second?.205:.434);
      if(f<=0||f>=1)continue;
      const a=i*2.4+n*.55+.18*f*k;
      const r=.19+out(f)*(second?.59+.31*k:1.1+.78*k);
      const width=(.21+.31*l)*(.27+.94*out(f))*(second?.71:1),height=width*(.43+.47*j);
      const y=(.011+.23*height)+f*(.02+.097*k);
      const op=pulse(0,.12,.41,1,f)*(.33+.31*l)*(second?.71:1);
      packed.setXYZW(count,sin(a)*r,y,cos(a)*r,width);
      shape.setXYZW(count++,height,op,k,(1-f)*.67);
    }
    geo.instanceCount=count;mesh.visible=count>0;
    if(count){shape.needsUpdate=true;packed.needsUpdate=true}
  };
}


// Ink, release and recovery. Shared clocks keep the primary shell, stones,
// ring fronts and visible speed streaks together in both game and theatre.
function drawStrokes(batch,key,t,n,arcScale,ice,solar,water){
  const {pt,begin,end}=batch;
  const wind=ease(.03,.54,t),wave=sat((t-.55)/.32),kick=out(wave),amp=.68+n*.14;
  const hold=pulse(.006,.29,.484,.567,t),recoil=pulse(.519,.565,.615,.845,t);
  const echo=pulse(.742,.791,.806,.946,t),loaded=hold+.77*recoil+.37*echo;
  const vael=key==='astral',voidborn=key==='harbinger';
  const G=(i,x=0)=>hash(i+17*n+x);
  batch.reset();
  function arc(a,len,r,y,w,brightness,tint,seed,ripple=1,tilt=0){
    const steps=Math.max(7,Math.ceil(abs(len)*17));
    begin();
    for(let j=0;j<=steps;j++){
      const q=j/steps,p=a+q*len;
      const bite=(.36+G(j+seed,.114)*.92),smear=pow(sin(q*PI),.56);
      const rough=(G(j+seed,.577)-.5)*.036*ripple;
      const radius=r*(1+rough)+.008*ripple*sin(p*17+seed);
      const height=y+tilt*sin(p+.61)+.009*ripple*sin(7*p+seed)+rough*.41;
      pt(sin(p)*radius,height,cos(p)*radius,w*smear*bite,brightness*smear,tint,.81);
    }
    end();
  }
  if(hold>.003){
    // Converging broken loops wind down to a small radius just before impact.
    for(let i=0;i<8;i++){
      const f=frac(t*2.37+i*.125),r=.198+(.81-.39*wind)*(1-f);
      arc(i*2.41+wind*2.36,.63+1.79*G(i),r,.012+.12*(1-f),.004+.009*wind,
        sin(f*PI)*hold*(.45+wind*.74),.25+i%2*.34,i*18,.48,.014);
    }
    for(let i=0;i<38;i++){
      const f=frac(G(i)+t*(1.58+G(i,3.39))),a=TAU*G(i,3.81)+wind*.57,
        radius=.19+(.71+.39*G(i,.3))*(1-f)**2;
      const y=.04+G(i,8.35)*.54;
      begin();
      for(let h=0;h<=5;h++){
        const k=h/5,u=radius+k*(.11+.28*wind),p=a-k*.18;
        pt(sin(p)*u,y*(.47+.53*k),cos(p)*u,.006*(1-k)**.48,
          .84*sin(PI*f)*hold*(1-k),.17,.78);
      }
      end();
    }
  }
  if(loaded>.001){
    // A ragged silhouette of drawn, split crests. The forward clear zone is
    // lower than the shoulders; full-height streaks frame the sides and back.
    const count=16+3*n;
    for(let i=0;i<count;i++){
      const d=G(i,5.177),u=G(i,1.71),b=G(i,3.8),dir=i%2?1:-1;
      const angle=TAU*i/count+t*(water?2.63:.68)+n*1.62;
      const rear=1-ease(.25,.87,cos(angle));
      const floor=.187+.33*d-.058*wind;
      const flex=sin(26*t+TAU*b);
      const H=(.27+.7*u*u+.21*recoil+.047*flex)*(.45+.56*rear)*(.43+.7*loaded);
      const f=frac(t*(water?1.77:2.78)+b);
      const sides=water?24:ice?11:18;
      for(let k=0;k<(i%3?2:3);k++){
        begin();
        for(let j=0;j<=sides;j++){
          const s=j/sides,tip=sin(s*PI);
          const twitch=sin(3*s+TAU*b-14*t)+.53*sin(12*s+TAU*d-19*t);
          const jagged=ice?(.015*G(i+19*j,.09)):0;
          const split=k===2?-.031*s:.007*k;
          const radius=floor+.067*recoil+(.045+recoil*.13)*s*s
            +(water?.123*twitch:solar?.061*sin(s*5+7*t):ice?jagged:.028*twitch)+split;
          const side=water?.71*s+.19*sin(8*s+t*7):ice?dir*.076*s:
            solar?dir*(.38*s+.15*sin(s*7+21*t)):dir*.15*s+.11*sin(7*s-15*t);
          const x=sin(angle+side)*radius,z=cos(angle+side)*radius;
          const h=.021+H*s*(solar?1.09:1)-.051*pow(s,4)*twitch;
          const tex=ice?(.72+.35*G(i+j,.073)):.72+.21*sin(11*s-21*t+b*13)+.14*cos(39*s-t*37);
          const brush=pow(tip,.65)*(1-s*.67)*tex;
          const width=k===0?.081+.041*d:k===1?.014+.013*u:.007;
          const flow=.34+.66*max(0,1-abs((s-.05)-f)*2.56);
          const gain=(k===0?.40:k===1?.76:.73)*(.38+.8*rear)*loaded*flow*amp;
          pt(x,h,z,brush*width,gain,(i%4===0||solar&&k===0)?.81:.13,k===1?.64:.064);
        }
        end();
      }
    }
  }
  if(solar&&loaded>.03){
    // Vespera casts two arcing loops like solar prominences.
    for(const side of [-1,1])for(let i=0;i<3;i++){
      begin();
      for(let j=0;j<=28;j++){
        const f=j/28,a=f*PI,w=sin(a),r=.29+.084*i+.06*recoil;
        const x=side*(.26+r*w+.071*sin(8*f+16*t));
        pt(x,.19+.81*f+.085*i*w,-.18+.28*cos(a+3*t),(.052-.014*i)*w,
          .66*loaded*w,i===1?.9:.39,.19);
      }
      end();
    }
  }
  if(water&&loaded>.01){
    // Nhalos folds a sheet of foamy water around each flank.
    for(const side of [-1,1])for(let j=0;j<5;j++){
      begin();
      for(let i=0;i<=28;i++){
        const x=i/28,q=(x*.94+t*.85)*TAU+.14*j,r=sin(x*PI);
        pt(side*(.39+.16*cos(q)+.023*j),.012+x*(.95+.16*recoil)-.017*j,.3*sin(q),
          r*(j===2?.047:.012),loaded*(j===2?.52:.88)*r,.56,.29);
      }
      end();
    }
  }
  // Two distinct compression shocks. The trailing line arrives 60 ms late.
  for(let pass=0;pass<2;pass++){
    const f=(t-(pass?.78:.55))/(pass?.199:.343);
    if(f<=0||f>=1)continue;
    const E=out(f),strength=pulse(0,.043,.33,1,f)*(pass?.76:1)*amp;
    const radius=.17+E*(pass?1.06:1.95)*arcScale;
    for(let j=0;j<3;j++){
      const p=j*TAU/3-.58*f;
      arc(p,2.42,radius,.033+.06*f,.039+.022*(1-f),1.7*strength,.06,7+j,1.84,.021);
      arc(p+.17,2.14,radius*.94,.061+.1*f,.011,.94*strength,.46,63+j,1.26,.038);
      if(f>.048)arc(p-.16,2.31,.77*radius,.148+.12*f,.024,1.11*strength,.28,111+j,.82,.069);
    }
    for(let i=0;i<(pass?31:57);i++){
      const a=i*2.4+n*.74,v=G(i,.94),j=G(i,1.42),d=G(i,2.33);
      const r0=radius*(.69+.43*v),travel=(.16+.5*j)*(.44+.73*E)*(pass?.68:1);
      const h=.014+E*(.094+.53*d*d);
      begin();
      for(let l=0;l<=6;l++){
        const q=l/6,r=r0+travel*q,p=a+.036*q;
        pt(sin(p)*r,h*(.51+.74*q),cos(p)*r,
          (.009+.024*d)*(1-q)**.64,strength*(.36+v)*(1-q*.66),i%4===1?.83:.13,.85);
      }
      end();
    }
  }
  // Long fibre speed lines rise with the shock; sparse embers fall back late.
  const air=pulse(.053,.41,.694,.974,t);
  if(air>.001)for(let i=0;i<79;i++){
    const f=frac(G(i,.607)+t*(.71+G(i,12.5)*1.92)),a=i*2.4+t*1.8,
      r=.29+.29*G(i,77)+.58*kick*G(i,9),side=.71-.37*cos(a);
    const height=(.55+.73*G(i,79))*side,reach=(ice?.103:.182)+recoil*.41;
    begin();
    for(let j=0;j<=4;j++){
      const k=j/4,q=a+.076*k*(water?2.4:.7),u=r+.06*k*recoil;
      const y=.012+height*f+k*reach*(.18+.91*G(i,.7));
      pt(sin(q)*u,y,cos(q)*u,(ice?.011:.006)*(.37+.86*k),air*(.64+recoil)*sin(f*PI)*side,
        i%5===0?.81:.05,.63);
    }
    end();
  }
  // Coherent forks, one fixed topology per event, with an unlit gap between strikes.
  for(let i=0;i<6;i++){
    const t0=[.255,.403,.529,.561,.638,.778][i],f=(t-t0)/(.049+.02*G(i));
    if(f<=0||f>=1)continue;
    const gain=pulse(0,.09,.29,1,f)*amp*(voidborn?1.5:water?.73:1);
    const sign=i%2?1:-1, x0=sign*(.23+.18*G(i,.66));
    const x1=sign*(.52+G(i,.81)*.42),y0=.42+.42*G(i,.98),y1=i%3?.02:1.14;
    const depth=.21*cos(i*1.75),seed=i*501+31;
    const bolt=(q,j,p)=>p*q+(.64+G(j+seed)*.36)*sin(q*PI)*(.11*sin(q*19+seed)+.09*(G(seed+j)-.5));
    let bx=0,by=0,bz=0;
    for(let k=0;k<2;k++){
      begin();
      for(let j=0;j<=16;j++){
        const q=j/16,x=x0+bolt(q,j,x1-x0),y=y0+q*(y1-y0)+.071*(G(seed+j,.59)-.5),z=depth+q*.13;
        pt(x,y,z,(k?.008:.033)*(1-q*.59),gain*(k?2.35:.38),.19,k?.95:.17);
        if(j===6){bx=x;by=y;bz=z}
      }
      end();
    }
    begin();
    for(let j=0;j<=7;j++){
      const f=j/7;pt(bx+sign*f*.24,by+f*(y1-y0)*.49+.058*sin(j*5.7),bz-.18*f,.006*(1-f),gain*1.31,.11,.91);
    }
    end();
  }
  if(vael&&loaded>.05){
    for(let i=0;i<12;i++)arc(i*PI/6+t,.28,.42+.27*recoil,.38,.009,.92*loaded,.7,i+77,.07,.17);
  }
  batch.flush();
}
function make(body){
  const root=new T.Group();root.name='Transformation pressure';body.group.add(root);
  root.scale.setScalar(body.plan.h);
  const key=body.key,ice=key==='hrimnar',water=key==='nhalos',solar=key==='vespera';
  const U={colorA:body.u.uCol,colorB:{value:new T.Color(hues[key]??0xb9e5ff)}};
  const B=brushes(root,U),D=clouds(root,U),R=grit(root,U,!!stature[key]),S=fronts(root,U);
  return {root,paint(t,n){
    root.visible=true;
    const pass=t>=.78;
    S((t-(pass?.78:.55))/(pass?.136:.222),(pass?.61:.84)*(.7+.11*n));
    D(t,n,ice,water);R(t,n,ice,solar,water);
    drawStrokes(B,key,t,n,.82+.07*n,ice,solar,water);
  }};
}
export function pressure(body,M,quiet=false){
  let fx=stash.get(body);
  if(quiet||!M||!(M.t>0&&M.t<1)){if(fx)fx.root.visible=false;return}
  if(!fx){fx=make(body);stash.set(body,fx)}
  fx.paint(M.t,M.n);
}
export function clearPressure(body){
  const fx=stash.get(body);if(!fx)return;
  fx.root.removeFromParent();
  for(const m of fx.root.children){
    m.userData.mist?.dispose();if(m.isInstancedMesh)m.dispose();
    m.geometry.dispose();m.material.dispose();
  }
  stash.delete(body);
}
