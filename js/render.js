// Picture pipeline: HDR scene, contact shadows, fog, soft effects layer, bloom, film grade, edge smoothing.
import * as THREE from 'three';
import { U, GLSL } from './util.js';

const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const LIN = 'uniform vec2 uNF;float lin(float d){float z=d*2.-1.;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));}';
// Cap the baseline before adapting. Share one floor and aspect with the
// canvas and HDR pass. Never supersample a tiny viewport just for the floor.
export function bufferSize(w,h,dpr,q,res) {
  const base=Math.min(Math.min(dpr,2)*q.dpr,Math.sqrt(q.max/(w*h)));
  const floor=Math.max(320/Math.max(w,h),200/Math.min(w,h));
  const scale=Math.min(base,Math.max(base*res,floor));
  return [Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale))];
}
export class Pipeline {
  constructor(renderer, q) {
    this.r = renderer; this.q = q; this.floatColor = !!(renderer.extensions?.has?.('EXT_color_buffer_float') || renderer.extensions?.has?.('EXT_color_buffer_half_float')); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.tri = new THREE.Mesh(new THREE.BufferGeometry()); this.tri.frustumCulled = false;
    this.tri.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.tri.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); this.qs = new THREE.Scene(); this.qs.add(this.tri);
    const nf = { value: new THREE.Vector2(1, 6000) }, mk = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: f, depthTest: false, depthWrite: false, toneMapped: false });
    this.nf = nf; const pi = { value: new THREE.Matrix4() }, cm = { value: new THREE.Matrix4() }; this.pi = pi; this.cm = cm; const px = () => ({ value: new THREE.Vector2() });
    this.ao = mk({ tDepth: { value: null }, uNF: nf, pi, px: px(), tNoise: U.tNoise, uF: { value: 1 } }, `uniform sampler2D tDepth,tNoise;uniform mat4 pi;uniform vec2 px;uniform float uF;varying vec2 vUv;${LIN}
      vec3 vp(vec2 u){float d=texture2D(tDepth,u).r;vec4 p=pi*vec4(vec3(u,d)*2.-1.,1.);return p.xyz/p.w;}
      void main(){float d0=texture2D(tDepth,vUv).r;if(d0>.99999){gl_FragColor=vec4(1.);return;}vec3 p=vp(vUv);
        vec3 a=vp(vUv+vec2(px.x,0.))-p,b=p-vp(vUv-vec2(px.x,0.)),c=vp(vUv+vec2(0.,px.y))-p,d=p-vp(vUv-vec2(0.,px.y));
        vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));float R=9.,rs=min(R*uF/-p.z,.16);float ph=texture2D(tNoise,gl_FragCoord.xy/256.).a*6.283,o=0.;
        for(int i=0;i<9;i++){float f=(float(i)+.6)/9.,t=ph+float(i)*2.4;vec3 s=vp(vUv+vec2(cos(t)*px.x/px.y,sin(t))*rs*f)-p;float l=length(s);o+=max(0.,dot(n,s)/l-.07)*smoothstep(R*1.6,0.,l);}
        gl_FragColor=vec4(clamp(1.-o/9.*2.6,0.,1.));}`);
    this.comb = mk({ uGuard:{value:0}, tScene: { value: null }, tFx: { value: null }, tAo: { value: null }, tDepth: { value: null }, uNF: nf, pi, cm, apx: px(), uAoOn: { value: 1 }, uSh: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) }, uAsp: { value: 1 }, uTime: U.uTime, tNoise: U.tNoise, uSunDir: U.uSunDir, uSunCol: U.uSunCol, uHor: U.uHor, uAmb: U.uAmb, uFog: U.uFog, uFogH: U.uFogH, tSkyMap: U.tSkyMap, uSkyMap: U.uSkyMap, uBa: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uBb: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uBc: { value: [new THREE.Color(), new THREE.Color()] } }, `
      uniform vec4 uBa[2],uBb[2];uniform vec3 uBc[2];uniform sampler2D tScene,tFx,tAo,tDepth;uniform mat4 pi,cm;uniform vec2 apx;uniform float uGuard,uAoOn,uAsp,uSkyMap;uniform sampler2D tSkyMap;uniform vec4 uSh[4];varying vec2 vUv;${LIN}${GLSL.fog}
      void main(){vec2 uv=vUv;for(int i=0;i<4;i++){vec2 d=(vUv-uSh[i].xy)*vec2(uAsp,1.);float l=length(d),k=(l-uSh[i].z)/(.035+uSh[i].z*.16);uv-=d/max(l,1e-3)*exp(-k*k)*uSh[i].w*step(.0001,uSh[i].w);}
        vec3 c=texture2D(tScene,uv).rgb;float d=texture2D(tDepth,uv).r;
        if(d<.99999){vec4 p=pi*vec4(vec3(uv,d)*2.-1.,1.);vec3 v=p.xyz/p.w;float t=length(v);vec3 w=normalize((cm*vec4(v,0.)).xyz);
          if(uAoOn>.5){float z=lin(d),s=0.,ws=0.;for(int i=0;i<4;i++){vec2 o=(vec2(i==0||i==2?-.75:.75,i<2?-.75:.75))*apx*1.5;float zz=lin(texture2D(tDepth,uv+o).r),k=exp(-abs(zz-z)*.35)+1e-3;s+=texture2D(tAo,uv+o).r*k;ws+=k;}c*=mix(1.,s/ws,exp(-t*.0012)*.9);}
          // streets walled in by tall buildings see little sky, so what the sun does not reach is darker there
          if(uSkyMap>.5){vec3 q=cm[3].xyz+w*t;vec2 m=q.xz/1280.+.5;if(q.y>-3.&&all(greaterThan(m,vec2(0.)))&&all(lessThan(m,vec2(1.)))){vec4 s=texture2D(tSkyMap,m);float H=max(s.g*255.,1.),o=(1.-s.r)*pow(clamp(1.-q.y/H,0.,1.),1.5),lit=dot(c,vec3(.3,.6,.1))/max(dot(uAmb+uSunCol*.12,vec3(.3,.6,.1)),1e-3);c*=1.-.6*o*smoothstep(.85,.15,lit);}}
          // beams light up the streets they cross, all along their length
          if(uBb[0].w>0.){vec3 q=cm[3].xyz+w*t,N=normalize(cross(dFdx(q),dFdy(q))+1e-9),alb=clamp(c/(max(c.r,max(c.g,c.b))+.12),0.,1.)*.3+.03;if(dot(N,w)>0.)N=-N;for(int i=0;i<2;i++){if(uBb[i].w<=0.)continue;vec3 A=uBa[i].xyz,B=uBb[i].xyz-A,L=A+B*clamp(dot(q-A,B)/max(dot(B,B),.01),0.,1.)-q;float D=length(L),R=uBa[i].w,k=R*1.6/(D+R*1.6);c+=uBc[i]*alb*uBb[i].w*k*k*(.2+.8*max(dot(N,L/max(D,.01)),0.));}}
          c=mix(c,fogColor(w),fogAmount(cm[3].xyz,w,t));}
        vec4 f=texture2D(tFx,uv);
        // Premultiplied smoke and additive strikes can cover the entire chase
        // camera. Keep the attack hue and a bright rim, preserve the scene below.
        float pk=max(f.r,max(f.g,f.b));
        float guard=uGuard*(1.-.62*smoothstep(.14,.62,length(vUv-.5)));
        float k=guard*smoothstep(.35,2.,pk);
        f.rgb*=mix(1.,.65/(.65+pk),k);
        // Whatever is left above the cap keeps its own hue instead of going white.
        if(uGuard>0.){float top=max(f.r,max(f.g,f.b)),cap=2.6+.9*(top/(top+4.));f.rgb*=min(1.,cap/max(top,1e-3));float y=dot(f.rgb,vec3(.3,.59,.11));f.rgb=max(vec3(0.),mix(vec3(y),f.rgb,1.+.45*smoothstep(1.,2.6,top)));}
        f.a*=1.-guard*.56;
        gl_FragColor=vec4(min(c*(1.-min(f.a,1.))+f.rgb,vec3(60.)),1.);}`);
    this.dn = mk({ t: { value: null }, px: px(), th: { value: 0 } }, `uniform sampler2D t;uniform vec2 px;uniform float th;varying vec2 vUv;vec3 s(vec2 o){return texture2D(t,vUv+o*px).rgb;}void main(){vec3 c=s(vec2(0.))*.25+(s(vec2(-1.))+s(vec2(1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.)))*.125+(s(vec2(2.,0.))+s(vec2(-2.,0.))+s(vec2(0.,2.))+s(vec2(0.,-2.)))*.0625;
      if(th>0.){float l=max(c.r,max(c.g,c.b));c*=max(0.,l-th)/max(l,1e-3);c=min(c,vec3(14.));}gl_FragColor=vec4(c,1.);}`);
    this.up = mk({ t: { value: null }, px: px() }, `uniform sampler2D t;uniform vec2 px;varying vec2 vUv;vec3 s(vec2 o){return texture2D(t,vUv+o*px).rgb;}void main(){gl_FragColor=vec4((s(vec2(0.))*4.+(s(vec2(1.,0.))+s(vec2(-1.,0.))+s(vec2(0.,1.))+s(vec2(0.,-1.)))*2.+s(vec2(1.))+s(vec2(-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.)))/16.,1.);}`); this.up.blending = THREE.CustomBlending; this.up.blendSrc = this.up.blendDst = THREE.OneFactor; this.up.transparent = true;
    this.fin = mk({ uFringe:{value:1}, t: { value: null }, tB: { value: null }, uExp: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) }, uTime: U.uTime, uHurt: { value: 0 }, uAsp: { value: 1 }, uFlash: { value: 0 }, uSat: { value: 1.05 }, uBreak:{value:new THREE.Vector4(0,0,0,0)},uBurstTint:{value:new THREE.Color()},uWhite: { value: 0 }, uRush: { value: 0 }, uRushC: { value: new THREE.Color() }, uImp: { value: new THREE.Vector4() }, uImpC: { value: new THREE.Color() } }, `uniform sampler2D t,tB;uniform float uExp,uTime,uHurt,uAsp,uFlash,uSat,uFringe;uniform vec3 uTint,uRushC,uImpC;uniform vec4 uBreak;uniform vec3 uBurstTint;uniform float uWhite,uRush;uniform vec4 uImp;varying vec2 vUv;
      vec3 aces(vec3 x){mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=A*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081);return clamp(B*x,0.,1.);}
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float zig(float x,float s){float i=floor(x),f=fract(x);return mix(h(vec2(i,s)),h(vec2(i+1.,s)),f)-.5;}
      void main(){vec2 q=vUv-.5;float r=dot(q,q);// Bound red-to-blue separation to 0.5 px at rest and 2 px at impact.
        vec2 ca=q*r*(.70+2.1*uImp.z)*uFringe/vec2(textureSize(t,0));vec3 c=vec3(texture2D(t,vUv+ca).r,texture2D(t,vUv).g,texture2D(t,vUv-ca).b);c+=texture2D(tB,vUv).rgb*.085;c*=uExp*uTint*(1.+uFlash);
        c=aces(c*1.35);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,uSat);c=mix(c,c*c*(3.-2.*c),.22);c*=1.-r*.45;c=mix(c,vec3(.45,.01,.0)*l*1.6,uHurt*smoothstep(.1,.5,r)*.8);
        // light streaming upward while a titan transforms
        if(uRush>0.){float X=vUv.x*uAsp*46.,s=0.;for(int i=0;i<2;i++){float id=floor(X*(1.+float(i)*1.7)),rn=h(vec2(id,3.+float(i))),y=fract(vUv.y*.55-uTime*(1.3+2.4*rn)+rn*9.),w=1.-abs(fract(X*(1.+float(i)*1.7))-.5)*2.;s+=step(.62,rn)*smoothstep(0.,.35,y)*smoothstep(1.,.4,y)*w;}float m=smoothstep(.015,.2,r)*uRush;vec3 k=min(uRushC,vec3(1.2));c=mix(c,c*.35+k*.42+(k*.8+.25)*s,m*.88);}
        // a great blow: dark frame, jagged cracks of light, speed lines
        if(uImp.z>0.){vec2 p=(vUv-uImp.xy)*vec2(uAsp,1.);float rr=length(p),an=atan(p.y,p.x)/6.2832+.5,A0=floor(an*11.),A=an*11.+zig(rr*13.,uImp.w+A0*0.)*.85+zig(rr*31.,uImp.w+5.)*.38+zig(rr*71.,uImp.w+9.)*.14,id=mod(floor(A),11.),f=abs(fract(A)-.5),w=.05/(.12+rr*2.2)*(.35+1.1*h(vec2(id,uImp.w+2.))),b=step(.42,h(vec2(id,uImp.w)))*smoothstep(.03,.09,rr);float core=smoothstep(w*.45,0.,f)*b,gl=smoothstep(w*2.2,0.,f)*b,ln=step(.93,h(vec2(floor(an*230.),uImp.w+1.)))*smoothstep(.12,.5,rr);c=mix(c,c*.32,uImp.z*.85);c+=uImp.z*(mix(uImpC,vec3(1.,.28,.12),.45)*gl*.9+vec3(1.)*core+vec3(.8)*ln*.55);}
        // Broken rim and tapering ink rays. The depth-aware world geometry carries the shock.
if(uBreak.w>.0001){
 vec2 J=(vUv-uBreak.xy)*vec2(uAsp,1.);
 float D=length(J),A=atan(J.y,J.x)*.159154943+.5,Tm=uBreak.z;
 float fr=1.-smoothstep(.06,.94,Tm),sweep=.055+1.02*(1.-pow(1.-Tm,3.3));
 float cut=h(vec2(floor(A*116.),2.34));
 float edge=abs(D-sweep-.014*sin(53.*A)-.035*zig(A*68.,3.));
 float rim=(1.-smoothstep(.002,.022+Tm*.028,edge))*smoothstep(.014,.15,Tm)*(.44+.55*cut);
 float lines=0.;
 for(int i=0;i<2;i++){
  float q=(A+.00046*sin(9.*D+Tm*3.))*(i==0?163.:283.);
  float k=h(vec2(floor(q),19.+float(i)));
  float tooth=abs(fract(q)-.5);
  float lengthMask=smoothstep(.235+.24*k+.23*Tm,.556+.37*k+.25*Tm,D);
  lines+=step(.53,k)*(1.-smoothstep(.004,.07+.21*lengthMask,tooth))*lengthMask;
 }
 vec3 tint=mix(normalize(max(vec3(.001),uBurstTint)),vec3(1.),.27);
 float mass=uBreak.w*fr;
 float hold=(1.-smoothstep(.05,.20,Tm))*uBreak.w;
 c=mix(c,mix(c*.29,tint*1.07,smoothstep(.32,.84,dot(c,vec3(.23,.62,.15)))),hold*.63);
 c*=1.-mass*.42*smoothstep(.26,.8,D);
 c+=mass*(rim*(.44+.48*tint)+lines*(.39+.45*tint));
}

        c=mix(c,vec3(1.),clamp(uWhite,0.,1.));
        c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));c+=(h(vUv*913.+fract(uTime))-.5)*.022;gl_FragColor=vec4(c,1.);}`);
    this.fxaa = mk({ t: { value: null }, px: px() }, `uniform sampler2D t;uniform vec2 px;varying vec2 vUv;float L(vec2 o){return dot(texture2D(t,vUv+o*px).rgb,vec3(.299,.587,.114));}
      void main(){vec3 m=texture2D(t,vUv).rgb;float a=L(vec2(-1.)),b=L(vec2(1.,-1.)),c=L(vec2(-1.,1.)),d=L(vec2(1.)),e=dot(m,vec3(.299,.587,.114)),mn=min(e,min(min(a,b),min(c,d))),mx=max(e,max(max(a,b),max(c,d)));if(mx-mn<max(.035,mx*.1)){gl_FragColor=vec4(m,1.);return;}
        vec2 g=vec2(-((a+b)-(c+d)),(a+c)-(b+d));float k=max((a+b+c+d)*.03,1./128.);g=clamp(g/(min(abs(g.x),abs(g.y))+k),-8.,8.)*px;
        vec3 A=.5*(texture2D(t,vUv+g*(-1./6.)).rgb+texture2D(t,vUv+g*(1./6.)).rgb),B=A*.5+.25*(texture2D(t,vUv-g*.5).rgb+texture2D(t,vUv+g*.5).rgb);float l=dot(B,vec3(.299,.587,.114));gl_FragColor=vec4(l<mn||l>mx?A:B,1.);}`);
    this.rts = []; this._p = new THREE.Vector4(); this._v = new THREE.Vector3(); this.exposure = 1;
  }
  size(w, h) {
    w = Math.max(1, w | 0); h = Math.max(1, h | 0);
    if (this.rts.length && w === this.w && h === this.h && !!this.aoT === !!this.q.ao && this.sc.samples === (this.q.msaa ?? 0)) return;
    this.w = w; this.h = h;
    this.rts.forEach(r => r.dispose()); this.rts.length = 0;
    const type = this.floatColor ? THREE.HalfFloatType : THREE.UnsignedByteType, HF = { type, depthBuffer: false, generateMipmaps: false }, rt = (a, b, o = HF) => { const r = new THREE.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), o); this.rts.push(r); return r; };
    this.sc = rt(w, h, { type, samples: this.q.msaa }); this.sc.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.fx = rt(w * .5, h * .5); this.aoT = this.q.ao ? rt(w * .5, h * .5, { depthBuffer: false }) : null; this.full = rt(w, h); this.ldr = rt(w, h, { depthBuffer: false }); this.bl = []; let a = w / 2, b = h / 2; for (let i = 0; i < 6 && b > 6; i++) { this.bl.push(rt(a, b)); a /= 2; b /= 2; }
  }
  pass(m, rt, clear = false) { this.tri.material = m; this.r.setRenderTarget(rt); this.r.autoClear = clear; this.r.render(this.qs, this.cam); }
  render(scene, cam, fx) {
    const r = this.r, { sc, fx: F, full, bl, ldr } = this; this.nf.value.set(cam.near, cam.far); this.pi.value.copy(cam.projectionMatrixInverse); this.cm.value.copy(cam.matrixWorld);
    r.autoClear = true; r.setRenderTarget(sc); r.render(scene, cam);
    fx.sh.tDepth.value = sc.depthTexture; fx.sh.uRes.value.set(F.width, F.height); fx.sh.uNF.value.copy(this.nf.value); r.setRenderTarget(F); r.setClearColor(0, 0); r.clear(); r.autoClear = false; r.render(fx.scene, cam);
    if (this.aoT) { const u = this.ao.uniforms; u.tDepth.value = sc.depthTexture; u.px.value.set(1 / this.w, 1 / this.h); u.uF.value = .5 / Math.tan(cam.fov * Math.PI / 360); this.pass(this.ao, this.aoT); }
    const c = this.comb.uniforms; c.tScene.value = sc.texture; c.tFx.value = F.texture; c.tAo.value = this.aoT && this.aoT.texture; c.uAoOn.value = this.aoT ? 1 : 0; c.tDepth.value = sc.depthTexture; c.apx.value.set(2 / this.w, 2 / this.h); c.uAsp.value = this.w / this.h;
    for (let i = 0; i < 4; i++) { const s = fx.shocks[i], v = c.uSh.value[i]; if (!s) { v.set(0, 0, 0, 0); continue; } this._v.copy(s.p).project(cam); const d = cam.position.distanceTo(s.p), k = 1 - (1 - s.t) ** 2; if (this._v.z > 1) { v.set(0, 0, 0, 0); continue; } v.set(this._v.x * .5 + .5, this._v.y * .5 + .5, k * s.size / d * 1.1, (1 - s.t) * .05 * Math.min(s.str, 1.5)); }
    { let n = 0; for (const b of fx.beams) { if (n > 1 || !b.grp.visible) continue; const u = b.u; c.uBa.value[n].set(...u.uO.value.toArray(), u.uR.value); c.uBb.value[n].set(...u.uE.value.toArray(), u.uPow.value * 3.2); c.uBc.value[n++].copy(b.col); } for (; n < 2; n++) c.uBb.value[n].w = 0; }
    this.pass(this.comb, full);
    let src = full; bl.forEach((t, i) => { const u = this.dn.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.th.value = i ? 0 : 1.1; this.pass(this.dn, t); src = t; }); for (let i = bl.length - 1; i > 0; i--) { const u = this.up.uniforms; u.t.value = bl[i].texture; u.px.value.set(1 / bl[i].width, 1 / bl[i].height); this.pass(this.up, bl[i - 1]); }
    const f = this.fin.uniforms; f.t.value = full.texture; f.tB.value = bl[0].texture; f.uExp.value = this.exposure; f.uAsp.value = this.w / this.h; this.pass(this.fin, ldr);
    this.fxaa.uniforms.t.value = ldr.texture; this.fxaa.uniforms.px.value.set(1 / this.w, 1 / this.h); this.pass(this.fxaa, null); r.autoClear = true;
  }
}
