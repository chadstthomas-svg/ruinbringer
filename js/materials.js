// Surface shaders. One material draws every building style, intact or broken; another draws the ground.
import * as THREE from 'three';
import './lighting.js';
import { U, GLSL } from './util.js';
import { SURF_GLSL } from './surfaces.js';

export const STYLE = { GLASS: 0, STONE: 1, BRICK: 2, METAL: 3, SAND: 4, ALIEN: 5, RAW: 6, DECO: 7, REACTOR: 8, TRIM: 9, FIN: 10, AWNING: 11, ROCK: 12, LIGHT: 13, SIGN: 14, ROOF: 15, HUE: 16, RAIL: 17, IRON: 18 };
export const HALF = 640, GN = 320, PITCH = 96;

const share = (sh, keys) => { for (const k of [...keys, 'uAV', 'uCov']) sh.uniforms[k] = U[k]; };
const patch = (s, map) => { for (const [k, v] of Object.entries(map)) s = s.replace(`#include <${k}>`, v); return s; };
const BUMP = /* glsl */`
  { vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);
    vec3 g=sign(dt)*(dFdx(B_)*r1+dFdy(B_)*r2); normal=normalize(abs(dt)*normal-g); }`;

// Hive worlds bend every box into a ribbed, swelling column.
const ORG = /* glsl */`vec3 orgP(vec3 L,vec4 V,float sd){vec2 h=V.xz*.5,u=clamp(L.xz/h,-1.,1.);vec2 d=vec2(u.x*sqrt(1.-u.y*u.y*.5),u.y*sqrt(1.-u.x*u.x*.5));float y=L.y/V.y,a=atan(d.y,d.x+1e-5);
  float r=mix(1.34,.98,smoothstep(0.,1.,y))+.10*sin(L.y*.33+sd*20.)+.07*sin(a*7.+L.y*.05+sd*9.)*length(d);return vec3(d.x*h.x*r,L.y,d.y*h.y*r);}`;
const BEND = org => org === 'rock' ? 'int(aVol.w+.5)==12' : 'int(aVol.w+.5)!=6'; // which boxes get bent into columns
export function orgDepth(org) {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = sh => { sh.vertexShader = patch(sh.vertexShader, { common: '#include <common>\nattribute vec4 aOff,aVol;' + ORG, begin_vertex: 'mat3 iM=mat3(instanceMatrix);vec3 iS=vec3(length(iM[0]),length(iM[1]),length(iM[2]));vec3 transformed=!(' + BEND(org) + ')?position:(orgP(aOff.xyz+position*iS,aVol,fract(aOff.w))-aOff.xyz)/max(iS,vec3(1e-4));' }); };
  return m;
}
// Distance to the ragged lip of a hole. Each box knows which neighbours are gone; noise eats into the wall from there.
const TORN = /* glsl */`float torn(vec3 L,vec3 N,vec4 B,vec2 T){
  if(T.x+T.y<.5||abs(N.y)>.5)return 9.; int a=int(T.x+.5),b=int(T.y+.5),c; float e=9.,u=L.x-B.x,up=B.w+4.-L.y,dn=L.y-B.w; vec2 f;
  if(abs(N.z)>.5){f=L.xy+N.z*37.;if((a&262144)!=0)e=min(e,u);if((a&524288)!=0)e=min(e,B.y-L.x);c=int(clamp(u/5.,0.,8.));
    for(int i=max(c-1,0);i<=min(c+1,8);i++){float dx=max(0.,abs(u-float(i)*5.-2.5)-2.5);if((a&(1<<i))!=0)e=min(e,length(vec2(dx,up)));if((a&(512<<i))!=0)e=min(e,length(vec2(dx,dn)));}}
  else{f=L.zy+N.x*53.;bool r=N.x>0.;c=r?int(clamp((B.y-B.x)/5.-.5,0.,8.)):0;int s=r?b>>2:b;if((s&1)!=0)e=min(e,L.z-B.z);if((s&2)!=0)e=min(e,B.z+5.-L.z);if((a&(1<<c))!=0)e=min(e,up);if((a&(512<<c))!=0)e=min(e,dn);}
  if(e>4.)return e; float n=textureLod(tNoise,f*.031,0.).r,m=textureLod(tNoise,floor(f*vec2(2.2,3.6))*.137,0.).g;
  return e-(.08+1.75*smoothstep(.32,.68,n)+.55*m);}`;
// Draws only the depth of the buildings first, so the costly facade shading runs once per pixel.
export function buildingDepth(org) {
  const m = new THREE.MeshBasicMaterial({ colorWrite: false });
  m.onBeforeCompile = sh => {
    share(sh, ['uCut', 'uIn', 'tNoise']);
    sh.vertexShader = patch(sh.vertexShader, { common: '#include <common>\nattribute vec4 aOff,aVol;attribute vec2 aT;varying vec3 vWP,vL;flat varying vec3 vN0;flat varying vec4 vBx;flat varying vec2 vT;' + (org ? ORG : ''), begin_vertex: '#include <begin_vertex>\nmat3 iM=mat3(instanceMatrix);vec3 iS=vec3(length(iM[0]),length(iM[1]),length(iM[2]));vL=aOff.xyz+position*iS;vN0=normal;vT=aT;vBx=vec4(aOff.x-iS.x*.5,aOff.x+iS.x*.5,aOff.z-iS.z*.5,aOff.y-iS.y*.5);' + (org ? 'if(' + BEND(org) + ')transformed=(orgP(vL,aVol,fract(aOff.w))-aOff.xyz)/max(iS,vec3(1e-4));' : '') + 'vWP=(instanceMatrix*vec4(transformed,1.)).xyz;' });
    sh.fragmentShader = patch(sh.fragmentShader, { common: '#include <common>\nvarying vec3 vWP,vL;flat varying vec3 vN0;flat varying vec4 vBx;flat varying vec2 vT;uniform sampler2D tNoise;uniform vec4 uCut,uIn;' + TORN, color_fragment: 'if(torn(vL,vN0,vBx,vT)<0.)discard;if(uIn.z>0.&&abs(vWP.x-uIn.x)<uIn.z&&abs(vWP.z-uIn.y)<uIn.w)discard;if(uCut.w>0.){vec3 cd=uCut.xyz-cameraPosition,q=vWP-cameraPosition;float L=length(cd);cd/=L;float t=dot(q,cd);if(t<L-13.){vec3 o=q-cd*t;o.y*=.5;float e=length(o)/(uCut.w*(.35+.65*max(t,0.)/L));if(e<1.&&fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))>smoothstep(.965,1.,e))discard;}}' });
  };
  m.customProgramCacheKey = () => 'bldz' + org; m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = 1; return m;
}
export function leafDepth() { // shadows with the outline of the leaves, not of the cards
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = sh => { share(sh, ['tLeaf']); sh.vertexShader = patch(sh.vertexShader, { common: '#include <common>\nattribute vec2 aCard;varying vec2 vCard;', begin_vertex: '#include <begin_vertex>\nvCard=aCard;' }); sh.fragmentShader = patch(sh.fragmentShader, { common: '#include <common>\nvarying vec2 vCard;uniform sampler2D tLeaf;', map_fragment: 'if(vCard.x>=0.&&texture2D(tLeaf,vCard).a<.42)discard;' }); };
  return m;
}
// Sloped and curved pieces narrow towards the top; their shadows have to, too.
export function skinDepth() {
  const m = new THREE.MeshDepthMaterial(); m.onBeforeCompile = sh => { sh.vertexShader = patch(sh.vertexShader, { common: '#include <common>\nattribute vec2 aT;', begin_vertex: 'vec3 transformed=position;transformed.x*=1.-aT.x*(position.y+.5);' }); }; return m;
}
export function buildingMaterial(org = false, skin = false) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1, depthWrite: false }); if (skin) m.defines = { ...m.defines, SKIN: 1 };
  m.onBeforeCompile = sh => {
    share(sh, ['uPal', 'uHue', 'uWn', 'uSh', 'uCity', 'uTime', 'tNoise', 'uHeat', 'uHeatV', 'uHeatOn', 'uNight', 'uWet', 'uAmb', 'uCut', 'uIn', 'tC', 'tD', 'uMoss', 'uStone']);
    sh.vertexShader = patch(sh.vertexShader, {
      common: '#include <common>\nattribute vec4 aOff,aVol;attribute vec2 aT;flat varying vec4 vBx;flat varying vec2 vT;varying vec3 vL,vRD,vWP;flat varying vec3 vN0;flat varying vec4 vVol;flat varying float vSeed;' + (org ? ORG : ''),
      ...(skin ? { beginnormal_vertex: 'vec3 objectNormal=normal;if(abs(normal.x)>.5)objectNormal.y+=.5*aT.x;' } : {}), ...(org ? { beginnormal_vertex: 'vec3 objectNormal=normal;if(' + BEND(org) + '&&abs(normal.y)<.5){mat3 iN=mat3(instanceMatrix);vec3 s0=vec3(length(iN[0]),length(iN[1]),length(iN[2]));vec3 q=orgP(aOff.xyz+position*s0,aVol,fract(aOff.w));objectNormal=normalize(vec3(q.x/aVol.x,.12,q.z/aVol.z))*s0;}' } : {}),
      begin_vertex: `#include <begin_vertex>
        mat3 iM=mat3(instanceMatrix);vec3 iS=vec3(length(iM[0]),length(iM[1]),length(iM[2]));
        vL=aOff.xyz+position*iS;vN0=normal;vVol=aVol;vSeed=aOff.w;vT=aT;vBx=vec4(aOff.x-iS.x*.5,aOff.x+iS.x*.5,aOff.z-iS.z*.5,aOff.y-iS.y*.5);
        ${skin ? 'transformed.x*=1.-aT.x*(position.y+.5);vT=vec2(0.);' : ''}${org ? 'if(' + BEND(org) + ')transformed=(orgP(vL,aVol,fract(aOff.w))-aOff.xyz)/max(iS,vec3(1e-4));' : ''}vec4 wp0=instanceMatrix*vec4(transformed,1.);vWP=wp0.xyz;vec3 rd0=wp0.xyz-cameraPosition;
        vRD=vec3(dot(rd0,iM[0]),dot(rd0,iM[1]),dot(rd0,iM[2]))/iS;`,
    });
    sh.fragmentShader = patch(sh.fragmentShader, {
      common: `#include <common>
        varying vec3 vL,vRD,vWP;flat varying vec4 vBx;flat varying vec2 vT;flat varying vec3 vN0;flat varying vec4 vVol;flat varying float vSeed;uniform float uNight,uWet;uniform vec3 uAmb,uStone;uniform vec4 uCut,uCov,uIn;uniform float uMoss,uCity;uniform vec3 uPal[13],uHue[32];uniform vec4 uWn,uSh;
        ${GLSL.common}${GLSL.heat}${SURF_GLSL}${TORN}
        // A fake furnished room behind each window, traced along the view ray.
        vec3 room(vec2 uv,vec3 rd,vec3 D,float h,float lit){
          rd=sign(rd+1e-6)*max(abs(rd),1e-3);vec3 ro=vec3(uv*D.xy,0.),t3=(step(0.,rd)*D-ro)/rd;float t=min(t3.x,min(t3.y,t3.z));vec3 p=ro+rd*t,c;
          vec3 wall=mix(vec3(.62,.56,.48),vec3(.42,.48,.55),fract(h*7.3));float glow=0.;
          if(t==t3.y){c=rd.y>0.?vec3(.75):vec3(.26,.2,.15);if(rd.y>0.)glow=step(.35,fract(p.x/D.x*2.))*step(fract(p.x/D.x*2.),.65)*step(.2,fract(p.z*.4))*3.;}
          else if(t==t3.z){c=wall;float fx=floor(p.x*1.1);float fh=h11(fx+h*91.)*2.3;if(p.y<fh)c=mix(vec3(.12,.09,.07),vec3(.3,.26,.24),h11(fx*3.+h));}
          else c=wall*.75;
          vec3 warm=mix(vec3(1.,.68,.36),vec3(.78,.9,1.),step(.55,fract(h*3.7)));
          return c*(warm*lit*(1.1+glow)+uAmb*.35*exp(-p.z*.3));}
        vec3 stoneCol(float s){float k=fract(s*7.7);if(uCity>.5)return uPal[int(k*3.99)];return mix(vec3(.56,.52,.45),mix(vec3(.4,.4,.4),vec3(.62,.6,.57),fract(k*3.)),step(.4,k));}
        vec3 neon(float h){return .5+.5*cos(6.283*(h+vec3(0.,.33,.67)));}`,
      color_fragment: /* glsl */`
        float tr=torn(vL,vN0,vBx,vT);if(tr<0.)discard;if(uIn.z>0.&&abs(vWP.x-uIn.x)<uIn.z&&abs(vWP.z-uIn.y)<uIn.w)discard;if(uCut.w>0.){vec3 cd=uCut.xyz-cameraPosition,q=vWP-cameraPosition;float L=length(cd);cd/=L;float t=dot(q,cd);if(t<L-13.){vec3 o=q-cd*t;o.y*=.5;float e=length(o)/(uCut.w*(.35+.65*max(t,0.)/L));if(e<1.&&fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))>smoothstep(.965,1.,e))discard;}}
        vec3 C_=vec3(.4),E_=vec3(0.);float R_=.85,M_=0.,B_=0.;vec2 N_=vec2(0.),F_,S_;
        { vec3 A=abs(vN0),V=normalize(vRD);int st=int(vVol.w+.5);float seed=fract(vSeed);bool gnd=mod(floor(vSeed*.1),2.)>.5,top=A.y>.5,shp=vSeed>=20.,ltr=shp&&vSeed<40.;
          bool outer=top?(vN0.y>0.&&vL.y>vVol.y-.1):(A.x>.5?abs(vL.x)>vVol.x*.5-.1:abs(vL.z)>vVol.z*.5-.1);
          // shaped buildings: every face is a finished wall unless its neighbour was blown away
          if(shp&&!outer){int ta=int(vT.x+.5),c=int(clamp((vL.x-vBx.x)/5.,0.,8.));outer=top?(ta&((vN0.y>0.?1:512)<<c))==0:A.x>.5?(ta&(vN0.x>0.?524288:262144))==0:vT.y<.5;}
          #ifdef SKIN
            outer=true;shp=ltr=false;
          #endif
          int hu=st==16||st==18?int(seed*32.):0;bool olden=uCity>.5&&fract(seed*31.7)<uWn.w;
          vec2 f=top?vL.xz:vec2(A.x>.5?vL.z:vL.x,vL.y);vec3 rd=A.x>.5?vec3(V.z,V.y,abs(V.x)):vec3(V.x,V.y,abs(V.z));
          float side=dot(vN0,vec3(1.,0.,2.))+3.;vec4 n1=texture2D(tNoise,f*.017+seed*7.),n2=texture2D(tNoise,f*.13+seed*3.);
          float px=length(fwidth(f)),near=smoothstep(.5,.06,px);vec2 bq=vec2(A.x>.5?vL.z-vBx.z:vL.x-vBx.x,vL.y-vBx.w);
          // open ironwork: cross-braced bays, or the bars of a railing
          if(st==18){float W_=vBx.y-vBx.x;vec2 g=vec2(bq.x/W_*max(1.,floor(W_/5.+.5)),(top?f.y:bq.y)/5.),u=fract(g);float wd=max(.055,px*.13);vec2 e=min(u,1.-u);float bar_=min(min(e.x,e.y)-.02,min(abs(u.x-u.y),abs(u.x+u.y-1.))*.75);if(bar_>wd)discard;}
          if(st==17&&!top){float yy=bq.y;float wd=max(.16,px*2.6);if(abs(fract(f.x*4.5)-.5)>wd&&yy>.09&&yy<.86)discard;}
          // Pick one surface for this pixel, then read it once.
          float kt=fract(seed*7.7);if(olden)kt=min(kt,.6);float ly=S_CONCRETE,sc=.22;
          float cov=0.;if(st==6){ly=S_RUBBLE;sc=.14;}else if(st==9){ly=S_CONCRETE;sc=.2;}else if(st==15){ly=uCity<1.5?S_CONCRETE:S_PAINT;sc=.25;}else if(st==16){ly=hu==3||hu==4||hu==14||hu==22?S_LIMESTONE:hu==16||hu==2||hu==15||hu==13?S_CONCRETE:S_PAINT;sc=.18;}else if(st==17||st==18){ly=S_PAINT;sc=.25;}else if(st==10||st==11||st>12){ly=S_PAINT;sc=.25;}else if(st==12){ly=S_ROCK;sc=.06;}else if(st==7){ly=seed>.5?S_RUST:S_PAINT;sc=.2;}
          else if(st==4){ly=S_SANDSTONE;sc=.125;}else if(st==5){ly=S_CHITIN;sc=.0625;}
          else if(!outer){ly=top?S_RUBBLE:S_CONCRETE;sc=top?.1:.25;}
          else if(top){ly=S_ROOF;sc=.2;}
          else if(st==0){ly=S_PAINT;}else if(st==1){ly=kt<.45?S_LIMESTONE:kt<.74?S_CONCRETE:S_PANEL;sc=kt<.45?.1667:.2;}
          else if(st==2){ly=S_BRICK;sc=.2778;}else if(st==3){ly=S_RUST;sc=.17;}
          if(uCov.w>0.&&top&&vN0.y>0.&&st!=6&&n1.g*.5+n2.r*.35+uCov.w>.92){ly=S_NAT;sc=.12;cov=1.;}
          F_=f;Surf T=surfAt(ly,f*sc+floor(seed*7.)*.37);vec3 tn=tone(T,ly);S_=T.n;R_=T.r;
          vec3 raw=vec3(.33,.32,.30)*tn*(.72+.5*n1.g);
          if(st==6){C_=raw*(.7+.5*seed);R_=.95;B_=n2.g*.2*near;}
          else if(st==7){C_=mix(vec3(.45,.46,.46),vec3(.26,.265,.27),step(.5,seed))*tn*(.75+.35*n2.r);R_=clamp(T.r,.3,.9);M_=.35;B_=.05*bar(f.y*1.2,.3)*near;}
          else if(st==9){C_=stoneCol(seed)*(.74+.4*n1.r)*tn;C_*=1.-.3*smoothstep(.45,.75,n2.g);R_=.85;}
          else if(st==15){ // tiles, standing-seam zinc, or slate
            C_=uPal[seed<.5?10:11]*tn*(.72+.5*n1.r)*(1.-.25*smoothstep(.5,.75,n2.g));R_=.85;
            if(uCity<1.5){float cx=abs(fract(f.x/.55)-.5),rw=fract(f.y/.8);C_*=1.-.38*(1.-smoothstep(.0,.22,.5-cx))*near;C_*=1.-.3*smoothstep(.82,1.,rw)*near;C_*=.85+.3*h12(floor(vec2(f.x/.55,f.y/.8)));B_=(cx*-.35-rw*.12)*near;}
            else if(uCity<2.5){float sm=bar(f.x/1.3,.05);C_*=1.-.35*sm*near;B_=sm*.12*near;R_=.42;M_=.45;}
            else{vec2 sg=vec2(f.x/.7+.5*mod(floor(f.y/.6),2.),f.y/.6);C_*=.78+.4*h12(floor(sg));C_*=1.-.35*smoothstep(.85,1.,fract(sg.y))*near;R_=.6;}}
          else if(st==17){C_=vec3(.022,.024,.026);R_=.5;M_=.6;}
          else if(st==16||st==18){C_=uHue[hu]*tn*(.78+.4*n1.r);R_=.8;
            if(hu==0||hu==1||hu==5||hu==19){R_=.55;M_=.25;C_*=1.-.25*smoothstep(.5,.75,n2.g);}else if(hu==6){M_=.9;R_=.28;}else if(hu==12){M_=.75;R_=.3;}else if(hu==11){M_=.35;R_=.25;C_*=.8+.3*step(.5,h12(floor(f/2.)));}
            else if(hu==3||hu==4||hu==14||hu==22){float rw=floor(f.y/1.6);float j=max(bar(f.x/2.6+.5*mod(rw,2.),.025),bar(f.y/1.6,.04));C_*=(1.-.4*j*near)*(.86+.24*h12(vec2(floor(f.x/2.6+.5*mod(rw,2.)),rw)));C_*=1.-.3*smoothstep(.45,.75,nz(vec2(f.x*.09,f.y*.006)+seed,px*.05).g);B_=-.12*j*near;}
            if(hu==10&&!top){vec2 q=bq/max(vBx.y-vBx.x,.1)-.5;float r=length(q),w=px*.09+.004;C_=vec3(.02);float in_=1.-smoothstep(.46-w,.46+w,r);float a=atan(q.x,q.y)/6.2832*12.;float tk=step(abs(fract(a+.5)-.5),.09)*step(.33,r)*step(r,.42);
              vec2 h1=vec2(sin(2.2),cos(2.2)),h2=vec2(sin(-.9),cos(-.9));float hd=step(abs(dot(q,vec2(h1.y,-h1.x))),.014)*step(0.,dot(q,h1))*step(dot(q,h1),.38)+step(abs(dot(q,vec2(h2.y,-h2.x))),.02)*step(0.,dot(q,h2))*step(dot(q,h2),.25);float rg=step(.42,r)*step(r,.46);
              C_=mix(uHue[7],uHue[10]*(1.-.95*clamp(tk+hd,0.,1.)),in_);C_=mix(C_,uHue[6],rg*in_);E_=C_*in_*(1.-rg)*(.12+uNight*1.6);R_=.5;}
            if(hu==18&&!top){float sz=vBx.y-vBx.x;vec2 e=vec2(A.z>.5?min(bq.x,sz-bq.x):1.,bq.y);float fr=max(step(e.x,.16),step(e.y,.16));fr=max(fr,step(abs(bq.x-sz*.5),.05)*step(.5,A.z)*near);C_=mix(vec3(.05,.065,.08),uPal[3]*.8,fr);M_=mix(.7,0.,fr);R_=mix(.08,.7,fr);E_=vec3(1.,.72,.4)*(1.-fr)*uNight*.5*step(.5,h12(floor(vL.xz*.2)+floor(vL.y*.25)));}
            if(hu==21){float b=step(.3,fract(f.y/4.));C_=mix(uHue[21],vec3(.05,.065,.08),b);M_=.7*b;R_=mix(.6,.08,b);E_=vec3(1.,.75,.45)*b*uNight*.5*step(.45,h12(floor(vec2(f.x/3.,f.y/4.))+seed));}
            if(hu==22&&!top){float wd=vBx.y-vBx.x;float ux=abs(bq.x-wd*.5),uy=bq.y,hw=wd*.31,sp=6.2;float ar=uy<sp?ux-hw:length(vec2(ux,uy-sp))-hw;float in_=smoothstep(.12,-.12,ar)*step(.6,uy);C_=mix(C_,C_*mix(.05,.22,smoothstep(0.,9.,uy)),in_);C_=mix(C_,C_*1.25,smoothstep(.75,.6,ar)*(1.-in_));C_*=1.-.4*step(uy,.5);}
            if(hu>=24&&!top){vec2 q=vec2(bq.x,bq.y)/1.25;vec2 id=floor(q),u=fract(q)-.5;float k=h12(id+seed*9.);float m=step(abs(u.x),.32)*step(abs(u.y),.34)*step(.5,h12(floor((u+.5)*5.)+id*7.+seed*31.));vec3 bg=uHue[hu];vec3 ink=dot(bg,vec3(.33))>.3?vec3(.45,.02,.02):vec3(.85,.83,.78);C_=mix(bg,ink,m*near+m*(1.-near)*.5);E_=C_*(.05+uNight*2.4);R_=.5;}
            }
          else if(st==10){C_=mix(vec3(.035,.037,.04),vec3(.34,.35,.36),step(.6,seed))*tn*(.8+.3*n2.r);R_=.42;M_=.65;}
          else if(st==11){C_=mix(vec3(.36,.045,.035),mix(vec3(.04,.17,.12),vec3(.05,.10,.26),step(.5,fract(seed*9.))),step(.35,fract(seed*3.1)));C_=mix(C_,vec3(.55,.52,.46),step(.5,fract(f.x*.85))*step(.45,fract(seed*17.)))*(.7+.4*n2.r);R_=.8;}
          else if(st==14){vec2 q=vec2(A.x>.5?vL.z-vBx.z:vL.x-vBx.x,vL.y-vBx.w)/vec2(13.,6.);float k=fract(seed*5.7),k2=fract(seed*13.1);vec3 c1=mix(vec3(.62,.07,.04),mix(vec3(.03,.13,.30),vec3(.75,.50,.08),step(.66,k)),step(.33,k)),c2=k>.66?vec3(.05,.045,.04):vec3(.82,.78,.70);
            vec2 sl=(q-vec2(.23,.5))*vec2(2.17,1.);float m=step(abs(sl.y),.34)*step(abs(fract((sl.x+sl.y*.45)*4.6+.5)-.5),.30*(1.-abs(sl.y)*2.2))*step(abs(sl.x+sl.y*.45),.33);m=max(m,step(.45,q.x)*(step(abs(q.y-.66),.11)*step(q.x,.72+.2*k2)*step(.12,fract(q.x*17.))+step(abs(q.y-.40),.05)*step(q.x,.92)*step(.2,fract(q.x*29.+k))+step(abs(q.y-.27),.04)*step(q.x,.6+.25*k)));
            C_=mix(c1,c2,clamp(m,0.,1.))*(.75+.35*n1.r)*tn;C_*=1.-.35*smoothstep(.5,.75,n2.g);vec2 ed=min(q,1.-q)*vec2(13.,6.);C_=mix(vec3(.05),C_,step(.18,min(ed.x,ed.y)));E_=C_*uNight*2.2;R_=.55;}
          else if(st==13){vec3 lc=seed<.5?vec3(1.,.74,.42):vec3(1.,.30,.13);C_=lc*.6;E_=lc*(1.3+uNight*3.2);R_=.4;}
          else if(st==12){C_=T.c*mix(vec3(.75,.7,.68),vec3(1.25,1.12,1.),nz(vec2(f.x*.003,f.y*.05)+seed*.1,px*.03).r)*uStone*(.65+.6*n1.r)*mix(.45,1.,T.ao);R_=.92;B_=n1.g*.5*near;}
          else if(!outer){
            if(top){C_=raw*.85;B_=n2.g*.15*near;}
            else if(st==4){C_=vec3(.44,.29,.165)*uStone*tn*(.6+.5*n2.r);B_=n2.b*.35*near;}
            else if(st==5){C_=vec3(.05,.03,.06)*tn;float v=smoothstep(.35,.0,n2.b)*(.6+.4*sin(uTime*2.+f.y*.2));E_=vec3(.15,1.,.75)*v*1.4;R_=.3;}
            else{ float fy=fract(vL.y/4.),fx=fract(f.x/5.+.5);float wob=(n2.g-.5)*.09;
              if(fy<.11+wob||fy>.97){C_=raw*1.1;B_=n2.g*.3*near;C_=mix(C_,vec3(.25,.1,.05),step(.86,n2.b*0.+h12(floor(f*vec2(3.,8.))))*.6);}
              else if(fx<.05+wob||fx>.96){C_=raw*.85;}
              else{vec2 id=floor(vec2(f.x/5.+.5,vL.y/4.));C_=vec3(.02);E_=room(vec2(fx,(fy-.1)/.9),rd,vec3(5.,3.6,6.),h12(id+seed*50.),.05+uNight*step(.86,h12(id*1.7+seed)))*1.25;R_=1.;}
            }}
          else if(top){ // roofs
            C_=mix(vec3(.17,.165,.16),vec3(.33,.32,.3),step(.5,seed))*(.7+.55*n1.r)*mix(vec3(1.),tn,.85);
            vec2 ed=vVol.xz*.5-abs(f);float e=min(ed.x,ed.y);C_=mix(C_,vec3(.42,.41,.39),step(e,.7));C_*=mix(.55,1.,smoothstep(.7,1.6,e)+step(e,.7));if(uCity>.5){C_=uPal[12]*(.72+.5*n1.r)*(.85+.3*fract(seed*5.))*mix(vec3(1.),tn,.85)*mix(.6,1.,smoothstep(.7,1.6,e));}
            if(st<4){C_*=1.-.22*bar(f.x/2.4,.025);C_=mix(C_,C_*.55,smoothstep(.60,.72,n2.g*.6+n1.b*.45)*.7);
              if(st==0&&vVol.y>60.&&min(vVol.x,vVol.z)>19.&&fract(seed*3.3)>.5){float d=length(f),w=px*.7;float mk=smoothstep(.35+w,.35,abs(d-6.4))+step(abs(abs(f.x)-1.5),.32)*step(abs(f.y),2.4)+step(abs(f.y),.32)*step(abs(f.x),1.5);C_=mix(C_,vec3(.10,.105,.11),step(d,6.8)*.8);C_=mix(C_,vec3(.72,.62,.18),clamp(mk,0.,1.)*.85);}}
            if(st==4)C_=vec3(.52,.36,.21)*uStone*tn*(.7+.45*n1.r);if(st==5){C_=vec3(.06,.05,.08)*tn;R_=.35;M_=.5;}
            R_=mix(.92,.12,uWet*smoothstep(.5,.35,n1.g));S_*=mix(1.,.2,uWet);B_=n2.g*.04*near;}
          else { // facades
            float lod=smoothstep(.45,1.3,px);
            if(st==0||st==1||st==2){
              float gw=st==0?1.667:(st==1?2.5:2.5),x0,x1,y0,y1;
              if(st==0){x0=.05;x1=.95;y0=seed>.5?.2:.1;y1=.97;}else if(st==1){x0=.2;x1=.8;y0=.24;y1=.86;}else{x0=.28;x1=.72;y0=.27;y1=.8;}
              if(st==1&&seed>.6&&!olden){x0=.03;x1=.97;y0=.32;y1=.82;}if(olden&&st!=0){x0=uWn.x;x1=1.-x0;y0=uWn.y;y1=uWn.z;}if(ltr){x0=.32;x1=.68;y0=.3;y1=.72;}
              vec2 g=vec2(f.x/gw,f.y/4.),id=floor(g),u=g-id;bool shop=gnd&&vL.y<4.;
              if(shop){x0=.04;x1=.96;y0=.1;y1=.8;}
              float w=bar(g.x-x0,x1-x0)*bar(g.y-y0,y1-y0);
              vec2 rid=vec2(floor(f.x/5.),id.y);float h=h13(vec3(rid,seed*40.+side)),h2=h12(id+seed*20.+side);
              float lq=ltr?.3:mix(.05,.42,uNight),lit=mix(step(1.-lq,h),lq,lod);if(shop)lit=mix(.35,1.,uNight);
              vec3 rm=vec3(0.);if(w>.004&&lod<.99)rm=room(vec2(fract(f.x/5.),clamp((u.y-y0)/(y1-y0),0.,1.)),rd,vec3(5.,3.2,6.),h,lit*(.45+.75*h2));
              float blind=step(.55,h2)*step(1.-h*.7,(u.y-y0)/(y1-y0));rm=mix(rm,vec3(.55,.52,.47)*(uAmb*.6+vec3(1.,.75,.45)*lit*.5)*(.8+.2*sin(u.y*220.)*near),blind);
              vec3 avg=vec3(.5,.42,.33)*lit*.75+uAmb*.05;rm=mix(rm,avg,lod);
              vec3 wall,glass;float gm;
              if(st==0){float k=fract(seed*5.3);wall=mix(vec3(.05),vec3(.42,.43,.44),step(.55,k))*(.8+.3*n1.r)*mix(vec3(1.),tn,.7);glass=k<.35?vec3(.30,.40,.47):k<.7?vec3(.36,.45,.43):vec3(.47,.41,.34);if(uCity>.5)glass=uPal[k<.35?7:k<.7?8:9];gm=.88;R_=.35;M_=.6;}
              else if(st==1){wall=stoneCol(seed);
                wall*=(.78+.36*n1.r)*tn;wall*=1.-.35*smoothstep(.45,.75,nz(vec2(f.x*.09,f.y*.006)+seed,px*.05).g);
                float j=max(bar(f.y/4.,.02),bar(f.x/5.,.015));wall*=1.-.4*j;glass=vec3(.16,.19,.21);gm=.7;B_=-.12*j*near;}
              else{float k=fract(seed*9.1);
                wall=T.c*mix(vec3(1.18,1.12,1.1),mix(vec3(1.5,2.1,2.2),vec3(.82,1.05,1.25),fract(k*5.)),step(.45,k))*(.75+.5*n1.r);
                glass=vec3(.12,.14,.16);gm=.6;if(uCity>.5)wall=uPal[k<.4?4:k<.72?5:6]*tn*(.75+.5*n1.r);
                float sill=bar(g.x-.22,.56)*bar(g.y-.21,.06);wall=mix(wall,uCity>.5?uPal[3]:vec3(.5,.47,.42),sill);
                float corn=step(vVol.y-1.6,vL.y);wall=mix(wall,(uCity>.5?uPal[3]:vec3(.44,.4,.35))*(.8+.3*n1.r),corn);w*=1.-corn;}
              if(uSh.w>0.&&olden&&st!=0&&!shop&&fract(seed*23.)<uSh.w){float sw=(x1-x0)*.46,sx=g.x<.5?x0-g.x:g.x-x1;float s_=step(0.,sx)*step(sx,sw)*bar(g.y-y0,y1-y0);wall=mix(wall,uSh.rgb*(.8+.4*n1.r)*(1.-.35*step(.6,fract(f.y*5.))*near),s_);}
              if(st!=0&&!shop&&!ltr){float sk=bar(g.x-x0,x1-x0)*smoothstep(0.,y0,u.y)*step(u.y,y0);wall*=1.-.42*sk*smoothstep(.35,.7,n2.r)*(1.-lod);
                float lt=bar(g.x-x0+.05,x1-x0+.1)*bar(g.y-y1,.07);wall=mix(wall,st==2?wall*vec3(.62,.58,.56):wall*1.22,lt*.8);}
              if(shop)wall=mix(vec3(.08),wall,.4);
              // window frame shading sells depth
              vec2 fe=min((u-vec2(x0,y0)),vec2(x1,y1)-u)*vec2(gw,4.);float fr=(1.-lod)*w*smoothstep(.13,.05,min(fe.x,fe.y));
              float mu=0.;if(st!=0&&!ltr&&!shop){mu=w*(1.-lod)*max(smoothstep(.075,.045,abs(u.x-(x0+x1)*.5)*gw),smoothstep(.07,.035,abs(u.y-mix(y0,y1,.52))*4.));}
              float shade=st==0?0.:(1.-lod)*w*smoothstep(.55,.1,(y1-u.y)*4.)*.6;
              // the glass sits back in the wall: look past the edge of the opening to see its sides
              vec2 u2=u+rd.xy/max(rd.z,.2)*(st==0?.14:.42)/vec2(gw,4.),a2=step(vec2(x0,y0),u2)*step(u2,vec2(x1,y1));float jm=w*(1.-lod)*(1.-a2.x*a2.y);
              C_=mix(wall,glass,w);M_=mix(M_,gm,w);R_=mix(R_,st==0?.05:.1,w);B_*=1.-w;S_*=1.-w;
              float F=pow(1.-clamp(rd.z,0.,1.),4.);E_=rm*w*(1.-fr)*(st==0?.62:.9)*(1.-F);
              C_=mix(C_,vec3(.06),fr*.8);M_=mix(M_,.2,fr);if(mu>0.){C_=mix(C_,fract(seed*19.)>.5?vec3(.42,.40,.36):vec3(.045,.05,.055),mu*.9);M_*=1.-mu;R_=mix(R_,.7,mu);E_*=1.-mu;}C_*=1.-shade;E_*=1.-shade;
              C_=mix(C_,wall*(u2.y>y1?.34:u2.y<y0?.95:.6),jm);M_*=1.-jm;R_=mix(R_,.85,jm);E_*=1.-jm;
              N_=(1.-jm)*(vec2(h12(id+3.3),h12(id+9.1))-.5)*.035*w*(1.-lod);
              if(shop){vec3 nc=neon(h11(floor(f.x/10.)+seed*30.));float sg=bar(g.y-.82,.14);E_+=mix(nc,vec3(1.,.8,.5),.35)*sg*(.15+uNight*2.4)*(.5+.5*step(.35,nz(f*vec2(.06,.02),px*.04).a));}
              if(uNight>.3){float q=h11(seed*77.+side);
                if(q>.45&&vVol.y>24.&&!ltr&&!olden){float sx=f.x-(vVol.x+vVol.z)*.0-(q-.7)*vVol.x*.6,sy=vL.y-9.;float hgt=min(vVol.y-14.,14.+q*22.);
                  float bx=step(abs(sx),1.6)*step(0.,sy)*step(sy,hgt);float gl=step(.42,nz(vec2(sx*.03,floor(sy/2.8)*.37+sy*.03)+seed,px*.03).g);
                  vec3 nc=neon(q*5.);C_=mix(C_,vec3(.02),bx);E_=mix(E_,nc*(.35+gl*3.4)+vec3(gl*.5),bx);M_*=1.-bx;}
                if(q>.3&&st==0)E_+=neon(seed*3.)*step(vVol.y-1.3,vL.y)*3.;}
            } else if(st==3){float k=fract(seed*6.1);vec3 b=k<.4?vec3(.5,.52,.52):k<.7?vec3(.22,.33,.36):vec3(.45,.36,.24);float rb=abs(fract(f.x/.9)-.5);
              float chroma=smoothstep(.04,.30,T.c.r-T.c.b),ru=clamp(chroma+smoothstep(.55,.85,n1.g+.25*nz(vec2(f.x*.2,f.y*.01),px*.1).r-.1),0.,1.);C_=mix(b*(.7+.4*n1.r)*mix(vec3(1.),vec3(tn.b),.6),vec3(.26,.115,.055)*tn.g,ru);M_=.5*(1.-ru);R_=mix(.45,.9,ru);B_=rb*.3*near;C_*=1.-.3*bar(f.y/4.,.03);
              float w=bar(f.x/5.-.2,.6)*bar(f.y/8.-.7,.14);C_=mix(C_,vec3(.1),w);E_=vec3(1.,.8,.5)*w*uNight*.8;}
            else if(st==8){float rb=bar(f.y/4.,.12);C_=vec3(.5,.5,.48)*(.7+.4*n1.r)*tn;C_=mix(C_,mix(vec3(.9,.62,.05),vec3(.03),step(.5,fract((f.x+f.y)*.35))),step(vL.y,4.)*step(2.4,vL.y));M_=.35;R_=.5;
              float p=.65+.35*sin(uTime*3.-vL.y*.35);E_=vec3(.25,.75,1.)*rb*5.*p;B_=-rb*.2*near;}
            else if(st==4){float row=floor(f.y/2.);vec2 b=vec2(f.x/3.2+.5*mod(row,2.)+h11(row)*.2,f.y/2.);float j=max(bar(b.x,.03),bar(b.y,.05));
              C_=mix(vec3(.58,.40,.225),vec3(.47,.31,.17),h12(floor(b)+seed))*uStone*(.72+.45*n1.r)*tn;C_*=1.-.55*j;
              float gb=step(.72,fract(vL.y/16.));float gl=gb*step(.55,nz(floor(f*2.2)/2.2*.09,px*.09).a)*step(.2,fract(f.x*.55))*step(.2,fract(f.y*.8));C_*=1.-.35*gl;
              B_=(-.3*j+n2.g*.12-.2*gl)*near;R_=.95;}
            else{float v=nz(f*.03+seed,px*.03).b,v2=n2.b;C_=mix(vec3(.05,.035,.075),vec3(.13,.09,.15),n1.r)*(.7+.6*v2)*tn*1.15;R_=clamp(T.r*.9,.22,.8);M_=.55;B_=v*.9*near;
              float e=smoothstep(.13,.0,v)*(.55+.45*sin(uTime*1.7-vL.y*.12+seed*9.));E_=mix(vec3(.1,1.,.72),vec3(.75,.2,1.),step(.6,seed))*e*2.6;
              float rb=sin(f.x*2.2+sin(f.y*.2)*1.5);B_+=rb*.22*near;C_*=.7+.3*rb;float sp=smoothstep(.93,.99,sin(f.y*.33+seed*20.+2.6));E_+=mix(vec3(1.,.42,.1),vec3(.15,1.,.8),step(.5,seed))*sp*(1.1+.7*sin(uTime*1.3+f.y*.05+seed*7.));}
          }
          if(ltr&&st!=9&&st!=13&&st!=0&&(top||A.x>.5||vN0.z<0.)){C_*=.34;E_*=.4;}
          if(gnd&&!top&&outer)C_*=mix(.55,1.,smoothstep(0.,5.,vL.y));
          if(uMoss>0.&&!top&&st!=5&&st!=6&&st!=8){float mo=min(1.,uMoss*smoothstep(.47,.60,n1.r*.55+n2.g*.45+.22*exp(-vL.y*.05)-.04));C_=mix(C_,mix(vec3(.022,.042,.010),vec3(.095,.14,.03),n2.r)*(.6+.7*n2.b),mo);R_=mix(R_,.95,mo);M_*=1.-mo;E_*=1.-mo;B_+=mo*n2.g*.25*near;S_*=1.-mo*.6;}
          if(cov>.5){C_=T.c*uCov.rgb*(.8+.35*n1.r);R_=T.r;M_=0.;E_=vec3(0.);S_=T.n;}
          if(tr<3.&&st!=5){float lip=smoothstep(.55,.3,tr+n2.g*.25);C_*=1.-.45*smoothstep(3.,.2,tr)*(.4+.6*n2.g);E_*=1.-smoothstep(1.4,.6,tr);C_=mix(C_,(st==2?vec3(.34,.15,.10):vec3(.40,.38,.35))*(.55+.8*n2.r)*(.8+.4*step(.5,fract(f.y*1.8+.5*floor(f.x*1.1)))),lip);M_*=1.-lip;R_=mix(R_,.95,lip);}
          if(uWet>0.&&!top)R_*=.75;
          applyHeat(vWP,C_,E_,R_);
        }
        diffuseColor.rgb=C_;`,
      roughnessmap_fragment: 'float roughnessFactor=clamp(R_,.04,1.);',
      metalnessmap_fragment: 'float metalnessFactor=M_;',
      normal_fragment_maps: BUMP + 'normal=tilt(normal,-vViewPosition,F_,S_);normal=normalize(normal+vec3(N_,0.));',
      emissivemap_fragment: 'totalEmissiveRadiance=E_;',
    });
  };
  m.customProgramCacheKey = () => 'bld' + org + skin; return m;
}

// kind: 0 city, 1 desert, 2 alien
export function groundMaterial(tex, kind, plan) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  m.defines = { ...m.defines, KIND: kind }; if (plan) m.defines.PLAN = 1;
  m.onBeforeCompile = sh => {
    share(sh, ['uTime', 'tNoise', 'uHeat', 'uHeatV', 'uHeatOn', 'uNight', 'uWet', 'tC', 'tD', 'tW', 'uLava', 'uDeep', 'uNatS', 'uLine']); sh.uniforms.tG = { value: tex }; if (plan) sh.uniforms.tS = { value: plan };
    sh.vertexShader = patch(sh.vertexShader, {
      common: '#include <common>\nattribute float cut;varying float vCut;varying vec3 vWP;',
      begin_vertex: '#include <begin_vertex>\nvWP=transformed;vCut=cut;',
    });
    sh.fragmentShader = patch(sh.fragmentShader, {
      common: `#include <common>
        uniform sampler2D tG,tW;varying vec3 vWP;varying float vCut;uniform float uNight,uWet,uLava,uDeep,uNatS;uniform vec3 uLine;uniform vec4 uCov;${GLSL.common}${GLSL.heat}${SURF_GLSL}
        #ifdef PLAN
        uniform sampler2D tS;
        #endif
        float ln(float x,float w){float f=fwidth(x)+.01;return (1.-smoothstep(w-f*.5,w+f,abs(x)))*min(1.,w*2./f);}`,
      color_fragment: /* glsl */`
        vec3 C_,E_=vec3(0.);float R_=.9,B_=0.;vec2 F_=vWP.xz,S_=vec2(0.);
        { vec2 p=vWP.xz;vec2 gu=p/${(HALF * 2).toFixed(1)}+.5;vec4 G=(gu.x>0.&&gu.x<1.&&gu.y>0.&&gu.y<1.)?texture2D(tG,gu):vec4(0.);
          vec4 a=texture2D(tNoise,p*.0043),b=texture2D(tNoise,p*.031),c=texture2D(tNoise,p*.19);float px=length(fwidth(p)),near=smoothstep(.6,.05,px);
          #if KIND==0
            const float P=${PITCH.toFixed(1)};vec2 q=abs(mod(p+P*.5,P)-P*.5),e=P*.5-q;float mn=min(e.x,e.y);
            // kr: distance to the kerb, below 0 on the road. al: to the centre line. run: along the street. jn: from the crossing.
            float kr=mn-10.,al=mn,run=e.x<e.y?p.y:p.x,jn=max(e.x,e.y)-10.,hw=10.;
            #ifdef PLAN
              if(max(abs(p.x),abs(p.y))<638.){vec4 K=texture2D(tS,gu);kr=K.r;al=abs(K.g);run=K.b;jn=K.a;hw=clamp(al-kr,4.5,13.);}
            #endif
            float road=1.-smoothstep(-.1,.1,kr),walk=smoothstep(-.1,.1,kr)*(1.-smoothstep(4.4,4.6,kr));
            float gs_=step(.5,G.a),ly=road>.5?S_ASPHALT:walk>.5?S_CONCRETE:gs_>.5?S_NAT:S_CONCRETE,sc=road>.5?.1667:walk>.5?.25:gs_>.5?uNatS:.18;
            // snow, sand, ash or moss lies thick on the lots, thin on the roads and swept aside in the wheel tracks
            float lane=min(abs(abs(al-3.4)-1.7),abs(abs(al-6.9)-1.6)),cv=uCov.w*(a.r*.45+b.g*.35+c.r*.25+uCov.w*.55)-road*(.16+.34*smoothstep(1.1,.35,lane)+.12*smoothstep(1.5,5.,al))-walk*.10;cv=cv>.44?1.:0.;if(cv>.5){ly=S_NAT;sc=uNatS;}
            Surf T=surfBig(ly,p*sc,b.r);vec3 tn=tone(T,ly);S_=T.n;
            vec3 asph=vec3(.060,.060,.062)*tn*(.72+.55*b.r);asph=mix(asph,asph*.55,smoothstep(.62,.7,a.g)*.6);
            // wheel-worn lanes, braking marks before the crossings, patched trenches, tar over the cracks, dirt in the gutter
            asph*=1.+.16*smoothstep(1.,.3,lane);asph*=1.-.34*smoothstep(.9,.1,lane)*smoothstep(30.,6.,jn)*step(4.8,jn)*(.4+.9*b.r);
            {vec2 pu=p/vec2(11.,8.);float ph=h12(floor(pu)+3.7);float pt=step(.74,ph)*bar(pu.x-.12,.25+.45*fract(ph*7.))*bar(pu.y-.12,.2+.35*fract(ph*13.));asph=mix(asph,asph*mix(.58,1.35,step(.87,ph)),pt);}
            asph=mix(asph,vec3(.012),.8*near*smoothstep(.016,.004,abs(b.g-.47))*step(.45,a.g));asph*=1.-.4*smoothstep(-1.5,-.1,kr);
            float off=step(6.,jn);
            float wear=.55+.6*b.g;float wm=ln(al-3.4,.09)*step(fract(run/9.),.38)*off*step(7.4,hw)+ln(kr+1.,.08)*off;
            float cw=step(1.,jn)*step(jn,4.6)*step(kr,-.5)*bar(al/1.3,.5);asph=mix(asph,vec3(.62),clamp((wm+cw)*wear,0.,1.)*.85);
            asph=mix(asph,uLine,ln(al-.3,.09)*off*step(5.5,hw)*wear);
            float tl=max(bar(p.x/1.6,.03),bar(p.y/1.6,.03));vec3 wk=vec3(.34,.33,.31)*tn*(.75+.4*b.r)*(1.-.45*tl);wk=mix(wk,vec3(.5),ln(kr-.15,.16)*.6);wk*=1.-.3*smoothstep(.62,.8,c.r*.55+b.g*.5);wk=mix(wk,vec3(.55,.36,.04)*(.7+.5*b.g),ln(kr-.2,.2)*step(jn,14.)*step(4.8,jn)*.85);
            vec3 lot=vec3(.22,.215,.2)*tn*(.65+.6*b.r)*(1.-.3*max(bar(p.x/4.,.02),bar(p.y/4.,.02)));
            vec3 gr=T.c*mix(vec3(.74,.84,.78),vec3(1.22,1.1,1.1),b.r)*(.75+.4*c.g);
            lot*=1.-.35*smoothstep(.6,.8,c.r*.5+b.g*.5);lot=mix(lot,vec3(.045,.07,.02)*(.6+c.g),near*.8*smoothstep(.5,.62,b.r)*max(bar(p.x/4.+.01*c.g,.018),bar(p.y/4.+.01*c.g,.018))*smoothstep(.42,.55,c.r));
            if(gs_>.5&&uCov.w<.01){gr=mix(gr,gr*vec3(1.7,1.35,.75),smoothstep(.5,.72,b.g)*.55);
              #ifdef PLAN
                float pth=smoothstep(.022,.014,abs(a.g-.5))*step(6.,kr);
              #else
                float pth=max(ln(abs(q.x-q.y),1.1),max(ln(length(q)-10.,1.5),1.-smoothstep(2.,2.2,length(q))))*step(max(q.x,q.y),34.);
              #endif
              gr=mix(gr,vec3(.36,.30,.22)*(.7+.35*b.r+.25*c.g),pth);}
            float ck=smoothstep(.055,.0,texture2D(tNoise,p*.037+.2).b)*step(.52,a.g);asph*=1.-.6*ck*near;asph=mix(asph,vec3(.012),.75*smoothstep(.74,.82,c.r*.5+b.g*.5)*step(kr,-2.)*(1.-wm));lot=mix(lot,gr,gs_);
            C_=mix(lot,wk,walk);C_=mix(C_,asph,road);R_=T.r;if(gs_>.5&&road+walk<.5){R_=1.;S_*=.6;E_=uLava*vec3(1.,.22,.03)*smoothstep(.72,.42,T.ao)*(.5+2.4*smoothstep(.42,.66,a.r))*9.;}
            B_=-.03*tl*walk*near;if(cv>.5){C_=T.c*uCov.rgb*(.78+.4*b.r);R_=T.r;B_=(b.g*.3+c.g*.05)*near;}
          #elif KIND==1
            vec2 pr=vec2(p.x*.36-p.y*.93,p.x*.93+p.y*.36);F_=pr;Surf T=surfBig(S_SAND,pr*.0714,b.r);S_=T.n;C_=mix(vec3(.47,.28,.14),vec3(.62,.41,.22),a.r)*(.82+.28*b.r)*tone(T,S_SAND);B_=b.g*.2*near;R_=.97;
            float st=smoothstep(.74,.8,b.g);C_=mix(C_,vec3(.36,.26,.17),st*.6);C_*=1.-.3*smoothstep(.55,.72,a.g)*(.5+.6*c.r);C_=mix(C_,vec3(.30,.22,.15)*(.6+c.g),smoothstep(.70,.76,c.r)*near*.75);C_=mix(C_,C_*1.22,smoothstep(.5,.7,a.b)*.7);
          #elif KIND==3
            // open country: what grows or lies here on the flat, bare rock on slopes and in patches
            vec3 wn3=normalize(cross(dFdx(vWP),dFdy(vWP)));float rk=smoothstep(.93,.84,abs(wn3.y)+(b.g-.5)*.12)+smoothstep(.62,.68,a.g*.6+b.r*.4);float isR=step(.5,rk);
            Surf T=surfBig(isR>.5?S_ROCK:S_NAT,p*(isR>.5?.1:uNatS),b.r);S_=T.n;C_=T.c*mix(isR>.5?vec3(1.):uCov.rgb,vec3(1.),.0)*(.66+.6*a.r)*(.8+.35*b.r);R_=T.r;B_=b.g*.3*near;E_=uLava*vec3(1.,.22,.03)*smoothstep(.72,.42,T.ao)*(.5+2.6*smoothstep(.42,.66,a.r))*9.;
          #else
            float v=texture2D(tNoise,p*.013).b,v2=b.b;C_=mix(vec3(.045,.035,.06),vec3(.13,.075,.075),a.r)*(.6+.65*b.r);Surf T=surfBig(S_CHITIN,p*.05,b.g);S_=T.n;C_*=tone(T,S_CHITIN);B_=(v*1.2+v2*.2)*near;R_=clamp(T.r*1.1,.3,.9);
            float g=smoothstep(.07,.0,v)*(.5+.5*sin(uTime+p.x*.03+a.g*8.));E_=vec3(.12,.95,.7)*g*1.3;
          #endif
          // broken ground: rubble channel shows shattered concrete, char channel shows burnt earth
          float rb=smoothstep(.12,.55,G.b+(b.g-.5)*.5);
          #if KIND==0
            vec3 rc=vec3(.33,.315,.29);
          #elif KIND==1
            vec3 rc=vec3(.5,.36,.22);
          #elif KIND==3
            vec3 rc=vec3(.30,.28,.26);
          #else
            vec3 rc=vec3(.12,.09,.13);
          #endif
          vec4 d1=texture2D(tNoise,p*.045+.3),d2=texture2D(tNoise,p*.12);// cut ground: a shell of broken paving, then soil, then bedrock, read across the slope so steep walls do not smear
          // Depth below this patch of original terrain, including elevated roads.
          vec3 wn=normalize(cross(dFdx(vWP),dFdy(vWP)));
          float dk=smoothstep(.55,1.65,vCut+(b.g-.5)*.7),stone=smoothstep(5.5,9.,vCut+(b.r-.5)*4.);
          float disturbed=smoothstep(.035,.48,abs(vCut));
          float lip=disturbed*(1.-dk)*(.55+.45*(1.-abs(wn.y)));
          rb=max(rb,disturbed);
          vec2 qv=abs(wn.y)>.62?p:abs(wn.x)>abs(wn.z)?vWP.zy:vWP.xy;
          // Use the local surface on the lip. Heavy structural rubble can
          // still cover a natural surface after a building lands on it.
          #if KIND==0
            float crust=S_RUBBLE;
          #elif KIND==2
            float crust=S_CHITIN;
          #else
            float crust=G.b>.65?S_RUBBLE:S_ROCK;
          #endif
          Surf Q=Surf(vec3(.2),.9,vec2(0.),1.);
          if(rb>.004||dk>0.)Q=surfLod(dk<.5?crust:stone>.5?S_ROCK:S_SOIL,qv*(dk<.5?.09:.115),px*.045);
          vec3 rcol;
          if(dk>=.5){
            rb=1.;F_=qv;
            Q.c=mix(vec3(dot(Q.c,vec3(.3,.6,.1))),Q.c,.6);
            rcol=Q.c*mix(vec3(1.),rc*3.2,.2)*(stone>.5?.75:1.1)*(.6+.6*d2.r)
              *mix(.55,1.,Q.ao)*(.87+.175*sin(vWP.y*1.7+b.r*6.));
          }else rcol=rc*tone(Q,crust)*(.7+.5*d2.r)*(.75+.25*smoothstep(0.,.22,d1.b));
          S_=mix(S_,Q.n,rb);E_*=1.-rb;
          C_=mix(C_,rcol,rb);B_=mix(B_,(d1.b*.8+d2.b*.2)*near,rb);R_=mix(R_,.95,rb);
          // Hairline breaks stop at the disturbed edge, including on painted crossings.
          float fissure=abs(d1.g+.22*d2.r-.61);
          C_*=1.-.65*lip*near*(1.-smoothstep(.008,.03+fwidth(fissure),fissure));
          C_=mix(C_,vec3(.02,.018,.016),clamp(G.g*(.6+.7*b.r),0.,.93)*(1.-dk*.55));
          { float mg=smoothstep(uDeep+4.,uDeep-3.,vWP.y+(b.r-.5)*4.);if(mg>0.){float fl=nz(p*.02+uTime*vec2(.004,.003),px*.014).b,f2=nz(p*.06-uTime*.006,px*.04).b;float cr=smoothstep(.35,.75,b.r*.6+d2.g*.45);float hc=(smoothstep(.26,.0,fl)*.8+smoothstep(.2,.0,f2)*.45)*mix(1.,.12,cr)+smoothstep(.3,.12,b.r)*.6;float wq=(gu.x>0.&&gu.x<1.&&gu.y>0.&&gu.y<1.)?texture2D(tW,gu).r:0.;hc*=1.-.93*smoothstep(.05,.8,wq);C_=mix(C_,vec3(.022,.017,.015)*(.6+d2.r),mg);R_=mix(R_,.95,mg);E_+=mg*(vec3(1.,.13,.015)*(.06+hc*4.5)+vec3(1.,.6,.2)*hc*hc*6.);} }
          { vec4 w4=(gu.x>0.&&gu.x<1.&&gu.y>0.&&gu.y<1.)?texture2D(tW,gu):vec4(0.);float wk=clamp(w4.a,0.,1.)*(1.-uCov.w*.4);C_*=1.-.5*wk;R_=mix(R_,.16,wk*.85);S_*=1.-.6*wk; }
          float pud=uWet*(1.-rb)*smoothstep(.56,.38,a.g*.45+b.r*.55);R_=mix(mix(R_,.42,uWet*(1.-rb)),.045,pud);C_*=1.-.45*uWet;B_*=1.-pud;S_*=1.-pud;
          if(pud>.1){B_+=.01*sin(length(fract(p*.35)-.5)*46.-uTime*13.+h12(floor(p*.35))*40.)*near*pud*exp(-6.*length(fract(p*.35)-.5));}
          applyHeat(vWP,C_,E_,R_);
        }
        diffuseColor.rgb=C_;`,
      roughnessmap_fragment: 'float roughnessFactor=R_;', metalnessmap_fragment: 'float metalnessFactor=0.;',
      normal_fragment_maps: BUMP + 'normal=tilt(normal,-vViewPosition,F_,S_);', emissivemap_fragment: 'totalEmissiveRadiance=E_;',
    });
  };
  m.customProgramCacheKey = () => 'ground' + kind + (plan ? 'p' : ''); return m;
}

// Water, lava or alien fluid lying in streets and craters. Depth and flow come from the flood grid.
export function floodMaterial(tex, fluid) {
  const L = { water: [[.075, .085, .078], 0], melt: [[.05, .11, .14], 0], mud: [[.13, .085, .05], 0], ichor: [[.02, .22, .16], 1], lava: [[.03, .02, .018], 2] }[fluid] || [[.075, .085, .078], 0], c = L[0].map(v => v.toFixed(3)).join(',');
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .05, metalness: 0, transparent: true, depthWrite: false });
  m.onBeforeCompile = sh => {
    share(sh, ['uTime', 'tNoise', 'tW', 'uAmb']); sh.uniforms.tG = { value: tex };
    sh.vertexShader = patch(sh.vertexShader, { common: '#include <common>\nuniform sampler2D tG,tW;varying vec3 vWP;', begin_vertex: `vec3 transformed=position;{vec2 q=(modelMatrix*vec4(position,1.)).xz/${(HALF * 2).toFixed(1)}+.5;float d=texture2D(tW,q).r;transformed.y=texture2D(tG,q).r+(d>.004?d:-.45);}vWP=(modelMatrix*vec4(transformed,1.)).xyz;` });
    sh.fragmentShader = patch(sh.fragmentShader, {
      common: `#include <common>\nuniform sampler2D tG,tW;varying vec3 vWP;uniform vec3 uAmb;${GLSL.common}`,
      color_fragment: `vec2 q_=vWP.xz/${(HALF * 2).toFixed(1)}+.5;if(q_.x<0.||q_.x>=1.||q_.y<0.||q_.y>=1.)discard;
        if(texelFetch(tW,ivec2(q_*vec2(textureSize(tW,0))),0).a<0.)discard;
        vec4 W_=texture2D(tW,q_);float D_=W_.r;if(D_<.012)discard;vec2 v_=W_.gb;float sp=length(v_),t0=fract(uTime*.45),t1=fract(uTime*.45+.5),kb=abs(t0*2.-1.);
        #define FLOW(s,ch) mix(texture2D(tNoise,vWP.xz*s-v_*s*t0*2.2).ch,texture2D(tNoise,vWP.xz*s-v_*s*t1*2.2+.31).ch,kb)
        float n0=FLOW(.05,r),n1=FLOW(.17,g),n2=FLOW(.45,g);vec3 E_=vec3(0.);float R_=.05,ab=1.-exp(-D_*1.35);
        ${L[1] === 2 ? 'float cr=smoothstep(.55,.35,n0*.55+n1*.45+min(sp,4.)*-.05);diffuseColor.rgb=mix(vec3(.025,.018,.016),vec3(.06,.03,.02),n1);R_=.8;E_=(vec3(1.,.17,.02)*cr*7.+vec3(1.,.62,.2)*cr*cr*9.)+vec3(.5,.05,.0)*smoothstep(.12,.0,D_)*3.;diffuseColor.a=smoothstep(.012,.05,D_);'
        : `float fo=smoothstep(1.2,6.,sp)*smoothstep(.45,.75,n1*.6+n2*.5)+smoothstep(.10,.03,D_)*.25*n2;diffuseColor.rgb=mix(vec3(${c}),vec3(.62,.66,.68),clamp(fo,0.,.85));R_=mix(.045,.6,clamp(fo,0.,1.));diffuseColor.a=clamp(max(.22+.74*ab,fo),0.,.97)*smoothstep(.012,.06,D_);${L[1] ? 'E_=vec3(.05,1.,.72)*(.25+.9*n1*n1)*(.35+ab);' : ''}`}`,
      roughnessmap_fragment: 'float roughnessFactor=R_;', emissivemap_fragment: 'totalEmissiveRadiance=E_;',
      normal_fragment_maps: `float B_=(n0*.55+n1*.2*(1.+min(sp,6.)*.35)+n2*.05*(1.+min(sp,6.)*.5))*smoothstep(3.,.1,length(fwidth(vWP.xz)))*${L[1] === 2 ? '1.6' : '.38'};` + BUMP,
    });
  };
  m.customProgramCacheKey = () => 'flood' + fluid; return m;
}

// Far hills and peaks, seen across the haze.
export function mountainMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95, metalness: 0 });
  m.onBeforeCompile = sh => {
    share(sh, ['tNoise', 'tC', 'tD', 'uTime', 'uLava', 'uStone']);
    sh.vertexShader = patch(sh.vertexShader, { common: '#include <common>\nvarying vec3 vWP,vWN;', begin_vertex: '#include <begin_vertex>\nvWP=position;vWN=normal;' });
    sh.fragmentShader = patch(sh.fragmentShader, {
      common: `#include <common>\nvarying vec3 vWP,vWN;uniform float uLava;uniform vec4 uCov;uniform vec3 uStone;${GLSL.common}${SURF_GLSL}`,
      color_fragment: `vec3 wn=normalize(vWN);vec4 a=texture2D(tNoise,vWP.xz*.0011),b=texture2D(tNoise,vWP.xz*.006+vWP.y*.004);vec2 uv=abs(wn.x)>abs(wn.z)?vWP.zy:vWP.xy;Surf R=surfBig(S_ROCK,uv*.008,b.r),K=surfAt(S_NAT,vWP.xz*.012);vec3 rk=tone(R,S_ROCK)*mix(vec3(.17,.155,.14),avg(S_ROCK),.55)*uStone*(.55+.8*b.r)*(.8+.3*sin(vWP.y*.09+a.r*9.));
        vec3 nt=avg(S_NAT)*uCov.rgb*(.6+.6*b.g)*mix(vec3(1.),tone(K,S_NAT),.5);float k=smoothstep(.60,.78,wn.y+(b.g-.5)*.35);diffuseColor.rgb=mix(rk,nt,k);vec3 E_=uLava*vec3(1.,.2,.03)*smoothstep(.06,.0,texture2D(tNoise,vWP.xz*.0028).b)*2.5;`,
      emissivemap_fragment: 'totalEmissiveRadiance=E_;',
    });
  };
  m.customProgramCacheKey = () => 'mount'; return m;
}

export function waterMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x06131a, roughness: .07, metalness: 0 });
  m.onBeforeCompile = sh => {
    share(sh, ['uTime', 'tNoise']);
    sh.vertexShader = patch(sh.vertexShader, { common: '#include <common>\nvarying vec3 vWP;', begin_vertex: '#include <begin_vertex>\nvWP=(modelMatrix*vec4(position,1.)).xyz;' });
    sh.fragmentShader = patch(sh.fragmentShader, {
      common: '#include <common>\nvarying vec3 vWP;' + GLSL.common,
      normal_fragment_maps: `vec2 p=vWP.xz;float B_=(texture2D(tNoise,p*.006+uTime*.004).r*3.+texture2D(tNoise,p*.021-uTime*.009).g*1.1+texture2D(tNoise,p*.09+uTime*.02).g*.2)*smoothstep(4.,.2,length(fwidth(p)));` + BUMP,
    });
  };
  return m;
}

// Vertex-coloured material for vehicles, trees, rubble; takes heat like everything else.
export function plainMaterial(opts = {}) {
  const { glow = false, leaf = false, surf = null, scale = .25, car = false, bare = false, dentable = false, ...o } = opts, SF = surf && 'S_' + surf.toUpperCase();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, metalness: .1, ...o });
  m.onBeforeCompile = sh => {
    share(sh, ['uTime', 'tNoise', 'uHeat', 'uHeatV', 'uHeatOn', 'uNight', 'tC', 'tD', 'tLeaf']);
    // Positive radius marks a local crease. A negative value stores the
    // length of a broken post, with its bend direction in local XZ.
    const deform = dentable ? `
      vImpact=aDent;
      if(aDent.w>0.){
        float vDent=1.-smoothstep(.12,1.,distance(position,aDent.xyz)/aDent.w);
        transformed.xz-=aDent.xz/max(.01,length(aDent.xz))*(aDent.w*.23*vDent);
        transformed.y-=min(max(0.,position.y)*.32,aDent.w*.13)*vDent;
      }else if(aDent.w<0.){
        float f=clamp(position.y/-aDent.w,0.,1.);
        transformed.xz+=aDent.xz*(-aDent.w*.11)*smoothstep(.05,.48,f);
        ${glow ? 'vGlow=0.;' : ''}
      }` : '';
    sh.vertexShader = patch(sh.vertexShader, { common: '#include <common>\nvarying vec3 vWP,vLP,vLS;' + (dentable ? 'attribute vec4 aDent;varying vec4 vImpact;' : '') + (leaf ? 'attribute vec2 aCard;varying vec2 vCard;' : '') + (glow ? 'attribute float aGlow;varying float vGlow;' : '') + (car ? 'varying vec3 vRaw;' : ''),
      begin_vertex: `#include <begin_vertex>\nvLP=position;vLS=position;${glow ? 'vGlow=aGlow;' : ''}${car ? 'vRaw=color;' : ''}${leaf ? 'vCard=aCard;' : ''}
        ${deform}
        #ifdef USE_INSTANCING
          vWP=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;vLS=position*length(instanceMatrix[0].xyz)+fract(instanceMatrix[3].xyz*.137)*7.;
        #else
          vWP=(modelMatrix*vec4(position,1.)).xyz;
        #endif` });
    sh.fragmentShader = patch(sh.fragmentShader, {
      common: '#include <common>\nvarying vec3 vWP,vLP,vLS;uniform float uNight;uniform vec4 uCov;' + (dentable ? 'varying vec4 vImpact;' : '') + (car ? 'varying vec3 vRaw;' : '') + (glow ? 'varying float vGlow;' : '') + (leaf ? 'varying vec2 vCard;uniform sampler2D tLeaf;' : '') + GLSL.common + GLSL.heat + SURF_GLSL,
      color_fragment: `#include <color_fragment>\nvec3 E_=vec3(0.);float R_=roughness,M_=metalness;vec2 F_=vec2(0.),S_=vec2(0.);${leaf ? 'if(vCard.x>=0.){vec4 lf=texture2D(tLeaf,vCard);if(lf.a<.42)discard;diffuseColor.rgb*=lf.rgb*7.;R_=.62;}' : ''}${SF ? `{vec3 an=abs(cross(dFdx(vLS),dFdy(vLS)));F_=an.x>an.y&&an.x>an.z?vLS.zy:an.y>an.z?vLS.xz:vLS.xy;Surf T=surfAt(${SF},F_*${scale.toFixed(3)});diffuseColor.rgb*=tone(T,${SF});S_=T.n;R_=clamp(T.r,.2,1.);}` : ''}diffuseColor.rgb*=.65+.7*texture2D(tNoise,vLP.xz*.11+vLP.y*.17).r;
        ${car ? `float burnt=step(vColor.g,vRaw.g*.05);if(vGlow<-.5){diffuseColor.rgb=vRaw*(1.-.8*burnt);if(vGlow>-1.5){R_=.04;M_=.35;diffuseColor.rgb+=.02;}else if(vGlow>-2.5){R_=.85;M_=0.;}else{R_=.2;M_=1.;}}else if(vGlow>.05){diffuseColor.rgb=vRaw;R_=.12;M_=0.;}else{float fk=texture2D(tNoise,vLP.xy*9.+vLP.zz*7.).a;R_=.2+.05*fk;M_=.45;diffuseColor.rgb*=.92+.16*fk;float dirt=smoothstep(.95,.25,vLP.y+.35*texture2D(tNoise,vLP.zy*.7).g)*.55;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.11,.095,.075),dirt);R_=mix(R_,.8,dirt);M_*=1.-dirt;if(burnt>.5){R_=.95;M_=.1;diffuseColor.rgb=mix(vec3(.03),vec3(.16,.07,.03),fk*texture2D(tNoise,vLP.zy).r);}}` : ''}${glow ? `E_+=${car ? 'vRaw*(1.-burnt)' : 'vColor.rgb'}*max(vGlow,0.)*(.25+3.*uNight);` : ''}${bare ? '' : `if(uCov.w>0.){vec3 wn=normalize(cross(dFdx(vWP),dFdy(vWP)));float cv=smoothstep(.35,.75,wn.y${leaf ? '*.5+.45' : ''})*smoothstep(.25,.6,uCov.w*(.55+.9*texture2D(tNoise,vWP.xz*.09).g))*.95;diffuseColor.rgb=mix(diffuseColor.rgb,uCov.rgb*uAV[0]*(.8+.4*texture2D(tNoise,vWP.xz*.3).r),cv);R_=mix(R_,.9,cv);M_*=1.-cv;}`}${dentable ? 'if(vImpact.w>0.){float soot=1.-smoothstep(.2,1.,distance(vLP,vImpact.xyz)/vImpact.w);diffuseColor.rgb*=1.-.78*soot;R_=mix(R_,.94,soot);}' : ''}applyHeat(vWP,diffuseColor.rgb,E_,R_);`,
      roughnessmap_fragment: 'float roughnessFactor=R_;', metalnessmap_fragment: 'float metalnessFactor=M_;', emissivemap_fragment: 'totalEmissiveRadiance+=E_;', normal_fragment_maps: SF ? 'normal=tilt(normal,-vViewPosition,F_,S_);' : leaf ? 'if(vCard.x>=0.)normal=normalize(vNormal);' : '',
    });
  };
  m.customProgramCacheKey = () => 'plain' + glow + leaf + surf + scale + car + bare + dentable; return m;
}
