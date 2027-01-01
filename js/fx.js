// Smoke, fire, sparks, beams, shockwaves, light flashes and rain. All drawn in one soft, half-size layer.
import * as THREE from 'three';
import { U, GLSL, HN, clamp, rand, V3 } from './util.js';

const _v = V3(), _d = V3(), _q = new THREE.Quaternion(), Z = V3(0, 0, 1); let _D; const byD = (a, b) => _D[b] - _D[a];
const DEPTH = /* glsl */`uniform sampler2D tDepth;uniform vec2 uRes,uNF;float lin(float d){float z=d*2.-1.;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));}
  float sceneZ(){return lin(texture2D(tDepth,gl_FragCoord.xy/uRes).r);}`;

export class FX {
  constructor(q) {
    this.scene = new THREE.Scene(); this.N = q.particles; const N = this.N; this.n = 0;
    this.sh = { tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uNF: { value: new THREE.Vector2(1, 6000) } };
    // particle state
    this.p = new Float32Array(N * 16); // x y z size | vx vy vz grow | life max drag lift | r g b kind
    this.e = new Float32Array(N * 4); // rot spin seed alpha
    this.order = new Uint16Array(N); this.dist = new Float32Array(N);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.a0 = mk('i0', 4); this.a1 = mk('i1', 4); this.a2 = mk('i2', 4); this.a3 = mk('i3', 4); this.geo = g;
    const u = { ...this.sh }; for (const k of ['uTime', 'tNoise', 'uSunDir', 'uSunCol', 'uHor', 'uAmb', 'uFog', 'uFogH']) u[k] = U[k];
    this.mat = new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */`attribute vec4 i0,i1,i2,i3;varying vec2 vU;varying vec4 vC,vM;varying vec3 vP,vRt,vUp;varying float vZ;
        void main(){vU=position.xy;vC=i1;vM=vec4(i2.y,i2.z,i2.w,i2.x);vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
          float c=cos(i2.x),s=sin(i2.x);vec2 q;
          if(i2.y>1.5&&i2.y<2.5){vec3 v=i3.xyz;vec2 d=vec2(dot(v,r),dot(v,u));float l=length(d);d=l>.01?d/l:vec2(1.,0.);vec2 o=position.xy*vec2(i0.w+l*.022,i0.w);q=vec2(o.x*d.x-o.y*d.y,o.x*d.y+o.y*d.x);}
          else q=vec2(position.x*c-position.y*s,position.x*s+position.y*c)*i0.w;
          vRt=r*c+u*s;vUp=u*c-r*s;vec3 w=i0.xyz+r*q.x+u*q.y;vP=w;vec4 mv=viewMatrix*vec4(w,1.);vZ=-mv.z;gl_Position=projectionMatrix*mv;}`,
      fragmentShader: /* glsl */`${GLSL.common}${GLSL.fog}${DEPTH}varying vec2 vU;varying vec4 vC,vM;varying vec3 vP,vRt,vUp;varying float vZ;
        void main(){float r2=dot(vU,vU);if(r2>1.)discard;float dz=sceneZ()-vZ;if(dz<-1.)discard;float kind=vM.x,age=vM.y,seed=vM.z;
          if(kind>1.5){float a=exp(-r2*(kind>2.5?3.2:4.))*(1.-r2);if(kind>2.5)a=a*a;a*=smoothstep(-1.,1.,dz);gl_FragColor=vec4(vC.rgb*a*vC.a,0.);return;}
          vec2 uv=vU*.19+seed*vec2(7.3,3.1);float n=texture2D(tNoise,uv+age*.03).r*.62+texture2D(tNoise,uv*2.7-age*.05).g*.38;
          float body=smoothstep(1.,.15,sqrt(r2)+(n-.5)*1.15);float a=body*smoothstep(0.,1.,body+.1);a*=vC.a*smoothstep(0.,1.,dz/9.)*(.25+.75*smoothstep(30.,120.,vZ))*smoothstep(3.,30.,vZ);if(a<.004)discard;
          float z=sqrt(max(0.,1.-r2));vec2 b=vU*.85+(n-.5)*1.3;vec3 V=normalize(cameraPosition-vP),N=normalize(vRt*b.x+vUp*b.y+V*z*.8);
          float l=clamp(dot(N,uSunDir)*.62+.38,0.,1.);l*=l;float bk=pow(max(0.,dot(-V,uSunDir)),6.)*(1.-a)*.7;
          vec3 c=vC.rgb*(uSunCol*(l*.42+bk)+uAmb*(.85+.45*N.y))*(.62+.6*n);
          vec3 em=vec3(0.);if(kind>.5){float h=clamp((1.-age*1.45)*1.25+(n-.5)*1.5,0.,1.);em=(vec3(1.,.2,.03)*smoothstep(.05,.45,h)*2.2+vec3(1.,.55,.14)*smoothstep(.35,.8,h)*4.5+vec3(1.,.85,.6)*smoothstep(.75,1.,h)*6.);c*=.35;}
          vec3 d=vP-cameraPosition;float t=length(d);d/=t;float f=fogAmount(cameraPosition,d,t);c=mix(c,fogColor(d),f);
          gl_FragColor=vec4((c+em*(1.-f))*a,a);}`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
    this.beams = []; this.shocks = []; this.heatI = 0; this.lights = []; this.shake = 0; this.jobs = [];
  }
  addLights(scene) { for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffffff, 0, 420, 1.35); scene.add(l); this.lights.push({ l, t: 0, m: 1, i: 0 }); } }
  flash(p, col, i, t = .35) { let b = this.lights[0]; for (const L of this.lights) if (L.t <= 0) { b = L; break; } else if (L.t < b.t) b = L; b.l.position.copy(p); b.l.position.y += 8; b.l.color.set(col); b.i = i; b.t = b.m = t; }
  // kind 0 smoke, 1 fire turning to smoke, 2 spark streak, 3 glow
  add(x, y, z, s, vx, vy, vz, grow, life, drag, lift, r, g, b, a, kind) {
    let i; if (this.n < this.N) i = this.n++; else i = (Math.random() * this.N) | 0; const o = i * 16, p = this.p; p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = s; p[o + 4] = vx; p[o + 5] = vy; p[o + 6] = vz; p[o + 7] = grow; p[o + 8] = 0; p[o + 9] = life; p[o + 10] = drag; p[o + 11] = lift; p[o + 12] = r; p[o + 13] = g; p[o + 14] = b; p[o + 15] = kind;
    const q = i * 4; this.e[q] = rand(6.28); this.e[q + 1] = rand(-.25, .25); this.e[q + 2] = Math.random(); this.e[q + 3] = a;
  }
  dustCol = [.42, .385, .34];
  dust(p, s, n = 1, sp = 6, a = .62) { const c = this.dustCol; for (let i = 0; i < n; i++) { const t = rand(.75, 1.15); this.add(p.x + rand(-s, s) * .3, p.y + rand(-1, 3), p.z + rand(-s, s) * .3, s * rand(.6, 1), rand(-sp, sp), rand(.2, 1) * sp * .5, rand(-sp, sp), s * .32, rand(2.6, 6), .9, .5, c[0] * t, c[1] * t, c[2] * t, a, 0); } }
  smoke(p, s, n = 1, dark = .12, life = 5) { for (let i = 0; i < n; i++) { const t = dark * rand(.7, 1.3); this.add(p.x + rand(-s, s) * .4, p.y, p.z + rand(-s, s) * .4, s * rand(.5, 1), rand(-2, 2), rand(5, 12), rand(-2, 2), s * .4, life * rand(.7, 1.2), .3, 1.5, t, t * .95, t * .9, .6, 0); } }
  fire(p, s, n, sp = 12) { for (let i = 0; i < n; i++) this.add(p.x + rand(-s, s) * .4, p.y + rand(-s, s) * .3, p.z + rand(-s, s) * .4, s * rand(.45, .95), rand(-sp, sp), rand(0, sp), rand(-sp, sp), s * .55, rand(1, 2.3), 1.7, 3, .13, .12, .11, .9, 1); }
  sparks(p, n, sp, c = [1, .55, .18], s = .55) { for (let i = 0; i < n; i++) { const a = rand(6.28), u = rand(-.2, 1), k = Math.sqrt(Math.max(0, 1 - u * u)), v = sp * rand(.3, 1); this.add(p.x, p.y, p.z, s * rand(.5, 1.2), Math.cos(a) * k * v, u * v, Math.sin(a) * k * v, 0, rand(.4, 1.5), .5, -22, c[0] * 7, c[1] * 7, c[2] * 7, 1, 2); } }
  glow(p, s, c, life = .1, a = 1) { this.add(p.x, p.y, p.z, s, 0, 0, 0, 0, life, 0, 0, c.r, c.g, c.b, a, 3); }
  glass(p, push) { for (let i = 0; i < 3; i++) this.add(p.x + rand(-3, 3), p.y + rand(-2, 2), p.z + rand(-3, 3), .32, rand(-12, 12), rand(-2, 8), rand(-12, 12), 0, rand(1, 2.4), .2, -24, 1.4, 1.7, 2, .8, 2); }
  heat(p, r, h = 1, c = 1) {
    const H = U.uHeat.value, V = U.uHeatV.value; for (let i = 0; i < HN; i++) if (V[i].x > .3 && _v.set(H[i].x, H[i].y, H[i].z).distanceTo(p) < H[i].w * .6) { H[i].w = Math.max(H[i].w, r); V[i].x = Math.max(V[i].x, h); V[i].y = Math.max(V[i].y, c); return; }
    const i = this.heatI = (this.heatI + 1) % HN; H[i].set(p.x, p.y, p.z, r); V[i].set(h, c);
  }
  shock(p, size, str = 1, dur = .7) { if (this.shocks.length > 3) this.shocks.shift(); this.shocks.push({ p: p.clone(), size, str, t: 0, dur }); }
  boom(p, r) { this.fire(p, r, r > 12 ? 9 : 4, r * 1.3); this.sparks(p, Math.min(26, 5 + r), 18 + r * 2.2); this.smoke(p, r * .9, r > 9 ? 3 : 1, .1); this.flash(p, 0xff9040, 90 * r, .3); this.onBoom && this.onBoom(p, r); }
  ring(p, r, n = 26, sp = 55, s = 12, c = this.dustCol) { for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rand(.2), t = rand(.75, 1.1), v = sp * rand(.8, 1.1); this.add(p.x + Math.cos(a) * r, p.y + rand(1, 3), p.z + Math.sin(a) * r, s * rand(.6, 1), Math.cos(a) * v, rand(1, 6), Math.sin(a) * v, s * .5, rand(1.6, 3.4), 1.7, .3, c[0] * t, c[1] * t, c[2] * t, .55, 0); } }

  // Sparks thrown back off whatever a beam strikes, or forward out of its mouth.
  spray(p, d, n, sp, c = [1, .55, .18], s = .6, fwd = 0) { for (let i = 0; i < n; i++) { const a = rand(6.28), u = fwd ? rand(.55, 1) : -rand(-.15, .85), k = Math.sqrt(1 - u * u), v = sp * rand(.35, 1); _v.set(Math.cos(a), Math.sin(a * 1.7 + i), Math.sin(a)); _v.addScaledVector(d, -_v.dot(d)).normalize(); this.add(p.x, p.y, p.z, s * rand(.5, 1.2), (d.x * u + _v.x * k) * v, (d.y * u + _v.y * k) * v + 6, (d.z * u + _v.z * k) * v, 0, rand(.35, 1.1), 1.1, -26, 1.4 + c[0] * 6, 1.4 + c[1] * 6, 1.4 + c[2] * 6, 1, 2); } }

  // ---------- beams ----------
  // One tube of light, worked out per pixel from how close each line of sight passes to its axis. style: 0 burning breath, 1 wound energy, 2 dark-cored lightning, 3 machine laser
  beam(color, style = 3) {
    const u = { uTime: U.uTime, tNoise: U.tNoise, ...this.sh, uCol: { value: new THREE.Color(color) }, uLen: { value: 1 }, uR: { value: 1 }, uPow: { value: 1 }, uHit: { value: 0 }, uTail: { value: 0 }, uForm: { value: 0 }, uO: { value: V3() }, uD: { value: V3(0, 0, 1) }, uX: { value: V3() }, uY: { value: V3() }, uE: { value: V3() } };
    const blend = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
    const g = new THREE.CylinderGeometry(1, 1, 1, 20, 1, false).rotateX(Math.PI / 2).translate(0, 0, .5), grp = new THREE.Group();
    const tube = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, ...blend, defines: { STYLE: style },
      vertexShader: /* glsl */`uniform vec3 uO,uD,uX,uY;uniform float uLen,uR;varying vec3 vW;void main(){vec3 w=uO+(uX*position.x+uY*position.y)*uR*3.7+uD*mix(-uR*3.6,uLen+uR*3.6,position.z);vW=w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: /* glsl */`${GLSL.common}${DEPTH}uniform vec3 uCol,uO,uD,uX,uY;uniform float uPow,uR,uLen,uHit,uTail,uForm;varying vec3 vW;
        float nz(vec2 p,float l){return textureLod(tNoise,p,l).r*.6+textureLod(tNoise,p*2.3+.37,l).g*.4;}
        void main(){
          vec3 V=normalize(vW-cameraPosition),C=cameraPosition-uO,fw=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
          float wall=sceneZ()/max(dot(V,fw),.05),dv=dot(uD,V),sn=sqrt(max(1.-dv*dv,1e-4)),cd=dot(C,uD),cv=dot(C,V);
          float s=clamp((cd-cv*dv)/(sn*sn),0.,uLen),t=clamp(s*dv-cv,.5,wall);s=clamp(cd+t*dv,0.,uLen);vec3 p=C+V*t-uD*s;float T=uTime,z=s/uR,e=(uLen-s)/uR;
          // thickness along its length: slim at the mouth, a rolling head while it travels, spreading where it lands
          float R=mix(.5,1.,smoothstep(0.,3.5,z));R*=1.+.06*sin(z*1.5-T*34.)+.04*sin(z*.7-T*21.);
          R*=uHit<.5?1.+.55*exp(-pow(e-.9,2.)*.55)*step(.5,1.-uTail):1.+.55*smoothstep(3.,0.,e);R*=mix(1.,smoothstep(0.,14.,z),uTail);R=max(R,.02)*uR;
          float d=length(p),x=d/R;bool far=d>uR*2.3&&x>1.7;float mo=length(C+V*clamp(-cv,.5,wall))/uR;if(d>uR*3.6&&mo>3.4)discard;
          // out in the faint glow there is nothing fine to work out
          if(far&&mo>3.4){float nr=smoothstep(uR,uR*13.,t)*.6+.4;gl_FragColor=vec4(uCol*exp(-x*1.35)*smoothstep(3.6,1.6,d/uR)*(STYLE==3?.4:.55)*nr*uPow,0.);return;}
          vec3 S=normalize(cross(V,uD)+1e-5),F=normalize(uD*dv-V);float sx=dot(p,S)/uR,q=clamp(dot(p,S)/R,-1.,1.);vec3 n=S*q+F*sqrt(1.-q*q);float an=atan(dot(n,uY),dot(n,uX))/6.28318;
          float lod=clamp(log2(t/(uR*26.)/sn),0.,5.);
        #if STYLE==0
          float f=nz(vec2(an*2.,z*.045-T*1.7),lod),f2=nz(vec2(an*3.+.3,z*.11-T*3.1),lod),fl=f*.6+f2*.4,x2=x*(1.+(fl-.5)*1.5)+(f2-.5)*.25;
        #elif STYLE==3
          float fl=.5+.5*sin(z*2.2-T*46.),x2=x;
        #else
          float f=nz(vec2(an+z*.03,z*.05-T*2.1),lod),f2=nz(vec2(an*3.-z*.05,z*.13-T*3.7),lod),fl=f*.55+f2*.45,x2=x*(1.+(fl-.5)*.7);
        #endif
          float body=smoothstep(1.08,.72,x2),core=smoothstep(.6,.2,x2),halo=exp(-x*1.35)*smoothstep(3.6,1.6,d/uR);
          vec3 hot=mix(uCol,vec3(1.),.72),c;float al=body;
        #if STYLE==0
          c=mix(uCol*(.35+2.3*fl*fl),hot*(.9+1.5*fl),smoothstep(.45,1.05,core+(fl-.5)*.9))*body;
        #elif STYLE==1
          float grain=smoothstep(.35,.72,fl);c=mix(uCol*(.3+1.7*grain),hot*2.1,core*core)*body;c+=hot*1.2*smoothstep(.16,.0,abs(x2-.86))*grain;
        #elif STYLE==2
          float rim=smoothstep(.22,.0,abs(x2-.56));c=(uCol*(.05+1.5*fl*fl)*smoothstep(.3,.7,x2)+hot*3.2*rim*(.45+fl))*body;
        #else
          c=(uCol*(1.3+.9*fl)+hot*2.6*smoothstep(.62,.35,x2)+uCol*1.6*smoothstep(.14,0.,abs(x2-.9)))*body;
        #endif
          c+=uCol*halo*(STYLE==3?.4:.4+.3*fl)*(STYLE==2?1.-body*.95:1.);float near=smoothstep(uR,uR*13.,t)*.6+.4;c*=near;
          // strands wound around it, passing in front and behind
          float N=STYLE==3||far?0.:2.+min(uForm,2.),A=(1.22+.1*sin(z*.4-T*9.))*smoothstep(0.,5.,z)*R/uR;
          for(float k=0.;k<4.;k++){if(k>=N)break;float w=STYLE==2?1.9:STYLE==0?4.6:2.7,th=z/w-T*(STYLE==2?11.:19.)+k*6.28318/N,j=0.,m=1.;
          #if STYLE==2
            float b=floor(T*22.)+k*7.;j=(nz(vec2(z*.055+b*.37,b*.11),lod)-.5)*2.3+(nz(vec2(z*.2+b*.7,b*.3),lod)-.5)*.8;m=smoothstep(.42,.55,nz(vec2(z*.013-T*.6,k*.21+b*.05),lod))*1.5;
          #elif STYLE==0
            j=(nz(vec2(z*.04-T*1.3,k*.3),lod)-.5)*2.;m=smoothstep(.4,.62,nz(vec2(z*.03-T*1.6,k*.27+.1),lod));
          #endif
            float a=A+(STYLE==1?0.:.12*k),hx=a*sin(th)+j,hz=cos(th),g=abs(sx-hx)/sqrt(1.+pow(a*hz/w/sn,2.)),l=smoothstep(.12,.0,g)*2.4+smoothstep(.42,.0,g)*.45;
            float v=hz>0.?1.:1.-body*.92;c+=mix(uCol,vec3(1.),smoothstep(.1,0.,g)*.6)*l*v*m*smoothstep(0.,2.,z)*smoothstep(0.,1.5,e)*(uTail>.5?.6:1.);}
          // flare at the mouth
          if(uTail<.5&&mo<3.4){float m=mo;vec3 o=C-V*cv;float g=atan(dot(o,uY),dot(o,S))/6.28318,ray=nz(vec2(g*3.,T*.9),0.);c+=(hot*1.4*exp(-m*m*3.4)+uCol*pow(ray,3.)*4.*exp(-m*1.6))*smoothstep(3.4,1.6,m);}
          gl_FragColor=vec4(c*uPow,min(al*.93,1.)*uPow);}` }));
    // the burst where it lands: a hard light, jets thrown outward and rings running along the surface
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, ...blend,
      vertexShader: /* glsl */`uniform vec3 uE;uniform float uR,uHit;varying vec2 vU;varying float vZ;void main(){vU=position.xy;vec4 v=viewMatrix*vec4(uE,1.);v.xyz+=normalize(-v.xyz)*uR*1.6;v.xy+=position.xy*(uR*(uHit>4.5?9.:6.)+3.);vZ=-v.z;gl_Position=projectionMatrix*v;}`,
      fragmentShader: /* glsl */`${GLSL.common}${DEPTH}uniform vec3 uCol;uniform float uPow,uR;varying vec2 vU;varying float vZ;void main(){float m=length(vU);if(m>1.)discard;float a=atan(vU.y,vU.x)/6.28318,T=uTime;
        float n=texture2D(tNoise,vec2(a*2.,m*.16-T*1.5)).r*.55+texture2D(tNoise,vec2(a*5.,m*.3-T*2.6)).g*.45,jet=smoothstep(.42,.78,n)*exp(-m*3.4)*(1.-m),r=0.;for(int i=0;i<2;i++){float f=fract(T*2.6+float(i)*.5);r+=smoothstep(.05,0.,abs(m-f*.8))*(1.-f)*(1.-f);}
        vec3 h=mix(uCol,vec3(1.),.7);vec3 c=h*exp(-m*m*70.)*2.2+uCol*exp(-m*7.)*.8+mix(uCol,h,jet)*jet*2.6+uCol*r*.5;c*=smoothstep(-uR*2.5,uR,sceneZ()-vZ)*smoothstep(1.,.7,m)*(.22+.78*smoothstep(uR*3.,uR*17.,vZ));gl_FragColor=vec4(c*uPow,0.);}` }));
    hit.renderOrder = 6; tube.renderOrder = 5; for (const k of [tube, hit]) { k.frustumCulled = false; grp.add(k); }
    const b = { grp, u, g, o: V3(), d: V3(0, 0, 1), l: 0, r: 0, col: new THREE.Color(color), form: n => { u.uForm.value = n; }, color: c => { u.uCol.value.set(c); b.col.set(c); },
      // what: how it ends. 0 still travelling, 1 building, 2 ground, 3 a titan, 4 sea, 5 another beam. tail: let go of, burning out
      set: (o, d, len, r, pow, what = 0, tail = 0) => { u.uO.value.copy(o); u.uD.value.copy(d); u.uX.value.set(d.z, 0, -d.x); if (u.uX.value.lengthSq() < 1e-4) u.uX.value.set(1, 0, 0); u.uX.value.normalize(); u.uY.value.crossVectors(d, u.uX.value); u.uLen.value = Math.max(len, .1); u.uR.value = r; u.uPow.value = pow; u.uHit.value = what; u.uTail.value = tail; u.uE.value.copy(o).addScaledVector(d, len); hit.visible = what > 0; grp.visible = pow > .01; },
      kill: () => { this.scene.remove(grp); this.beams.splice(this.beams.indexOf(b), 1); g.dispose(); hit.geometry.dispose(); tube.material.dispose(); hit.material.dispose(); } };
    grp.visible = false; this.scene.add(grp); this.beams.push(b); return b;
  }
  // Charged energy ball
  orb(color) {
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, tNoise: U.tNoise, ...this.sh, uCol: { value: new THREE.Color(color) }, uPow: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec3 vN,vV,vO;varying float vZ;void main(){vec4 w=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*normal);vV=cameraPosition-w.xyz;vO=position;vec4 mv=viewMatrix*w;vZ=-mv.z;gl_Position=projectionMatrix*mv;}',
      fragmentShader: `${GLSL.common}${DEPTH}uniform vec3 uCol;uniform float uPow;varying vec3 vN,vV,vO;varying float vZ;void main(){float dz=sceneZ()-vZ;if(dz<-1.)discard;float f=dot(normalize(vN),normalize(vV));vec3 q=normalize(vO);
        float n=texture2D(tNoise,q.xy*.5+uTime*vec2(.35,.2)).r*.6+texture2D(tNoise,q.zy*1.1-uTime*vec2(.5,.7)).g*.4;float arc=smoothstep(.07,.0,abs(n-.5));
        vec3 c=mix(uCol*2.2,vec3(2.6)+uCol*2.,smoothstep(.35,.95,f+(n-.5)*.5))*(.6+.8*n)+uCol*arc*5.;float a=smoothstep(0.,.35,f);gl_FragColor=vec4(c*a*uPow,a*uPow);}`,
    });
    const o = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), m); o.visible = false; o.frustumCulled = false; o.renderOrder = 9; this.scene.add(o); return o;
  }
  // ---------- rain ----------
  // kind: rain, or slow drifting snow / ash
  rain(n, kind = 'rain') {
    if (this.rainM) { this.scene.remove(this.rainM); this.rainM.geometry.dispose(); this.rainM.material.dispose(); this.rainM = null; } if (!n) return;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const s = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) s[i] = Math.random(); g.setAttribute('sd', new THREE.InstancedBufferAttribute(s, 3)); g.instanceCount = n;
    this.rainM = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uAmb: U.uAmb, uSunCol: U.uSunCol, ...this.sh }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: kind === 'rain' ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
      vertexShader: kind !== 'rain' ? `attribute vec3 sd;uniform float uTime;varying float vZ,vA;varying vec2 vQ;void main(){vec3 B=vec3(190.,130.,190.);vec3 p=sd*B;p.y-=uTime*(${kind === 'ash' ? '5.' : '9.'}+sd.x*6.);p.x+=uTime*(7.+sd.y*5.)+sin(uTime*.8+sd.z*40.)*2.5;p.z+=sin(uTime*.6+sd.x*50.)*2.5;p=mod(p-cameraPosition,B)-B*.5+cameraPosition;vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);vQ=vec2(position.x,position.y*2.-1.);p+=(r*vQ.x+u*vQ.y)*(.13+.16*sd.x);vec4 mv=viewMatrix*vec4(p,1.);vZ=-mv.z;vA=smoothstep(2.,9.,vZ)*smoothstep(110.,60.,vZ);gl_Position=projectionMatrix*mv;}` : `attribute vec3 sd;uniform float uTime;varying float vZ,vA;void main(){vec3 B=vec3(170.,120.,170.);vec3 p=sd*B;p.y-=uTime*(150.+sd.x*40.);p.x+=uTime*14.;p=mod(p-cameraPosition,B)-B*.5+cameraPosition;vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);p+=r*position.x*.055+vec3(-.09,1.,0.)*position.y*4.2;vec4 mv=viewMatrix*vec4(p,1.);vZ=-mv.z;vA=smoothstep(2.,14.,vZ)*(1.-position.y);gl_Position=projectionMatrix*mv;}`,
      fragmentShader: kind !== 'rain' ? `${DEPTH}uniform vec3 uAmb,uSunCol;varying float vZ,vA;varying vec2 vQ;void main(){if(sceneZ()<vZ)discard;float a=smoothstep(1.,.2,dot(vQ,vQ))*vA;gl_FragColor=vec4(${kind === 'ash' ? 'vec3(1.,.32,.08)*step(.93,fract(vA*91.7+vQ.x*0.))*2.+uAmb*.25' : 'uAmb*1.1+uSunCol*.12'},1.)*a*${kind === 'ash' ? '.6' : '.85'};}` : `${DEPTH}uniform vec3 uAmb;varying float vZ,vA;void main(){if(sceneZ()<vZ)discard;gl_FragColor=vec4((uAmb*.9+.05)*vA*.55,0.);}` })); this.rainM.frustumCulled = false; this.rainM.renderOrder = 20; this.scene.add(this.rainM);
  }

  update(dt, cam) {
    const p = this.p, e = this.e; let n = this.n; // integrate, drop the dead
    for (let i = 0; i < n; i++) {
      const o = i * 16; p[o + 8] += dt; if (p[o + 8] >= p[o + 9]) { n--; if (i !== n) { p.copyWithin(o, n * 16, n * 16 + 16); e.copyWithin(i * 4, n * 4, n * 4 + 4); } i--; continue; }
      const k = Math.exp(-p[o + 10] * dt); p[o + 4] *= k; p[o + 5] = p[o + 5] * k + p[o + 11] * dt; p[o + 6] *= k; p[o] += (p[o + 4] + 1.5 * (p[o + 15] < 2)) * dt; p[o + 1] += p[o + 5] * dt; p[o + 2] += p[o + 6] * dt; p[o + 3] += p[o + 7] * dt * Math.exp(-p[o + 8] * .8) * 1.4; e[i * 4] += e[i * 4 + 1] * dt;
    } this.n = n;
    const c = cam.position, D = this.dist, O = this.order; for (let i = 0; i < n; i++) { const o = i * 16, x = p[o] - c.x, y = p[o + 1] - c.y, z = p[o + 2] - c.z; D[i] = x * x + y * y + z * z - (p[o + 15] >= 2 ? 1e7 : 0); O[i] = i; } _D = D; O.subarray(0, n).sort(byD);
    const a0 = this.a0.array, a1 = this.a1.array, a2 = this.a2.array, a3 = this.a3.array;
    for (let j = 0; j < n; j++) {
      const i = O[j], o = i * 16, q = j * 4, w = i * 4, t = p[o + 8] / p[o + 9], kind = p[o + 15]; a0[q] = p[o]; a0[q + 1] = p[o + 1]; a0[q + 2] = p[o + 2]; a0[q + 3] = p[o + 3];
      const fade = kind >= 2 ? 1 - t * t : Math.min(1, t * 12 + (kind === 1 ? .7 : 0)) * (1 - t) ** 1.1; a1[q] = p[o + 12]; a1[q + 1] = p[o + 13]; a1[q + 2] = p[o + 14]; a1[q + 3] = e[w + 3] * fade; a2[q] = e[w]; a2[q + 1] = kind; a2[q + 2] = t; a2[q + 3] = e[w + 2]; a3[q] = p[o + 4]; a3[q + 1] = p[o + 5]; a3[q + 2] = p[o + 6];
    }
    this.geo.instanceCount = n; for (const a of [this.a0, this.a1, this.a2, this.a3]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } this.mesh.visible = n > 0;
    for (const L of this.lights) { if (L.t > 0) { L.t -= dt; L.l.intensity = Math.max(0, L.t / L.m) * L.i; } else L.l.intensity = 0; }
    const V = U.uHeatV.value; let on = 0; for (let i = 0; i < HN; i++) { V[i].x = Math.max(0, V[i].x - dt * (.12 + V[i].x * .1)); V[i].y = Math.max(0, V[i].y - dt * .012); if (V[i].x + V[i].y > 0) on = 1; } U.uHeatOn.value = on;
    for (let i = this.shocks.length - 1; i >= 0; i--) { const s = this.shocks[i]; s.t += dt / s.dur; if (s.t >= 1) this.shocks.splice(i, 1); }
    this.shake = Math.max(0, this.shake - dt * (1.6 + this.shake * 1.5));
  }
  clear() { this.n = 0; this.shocks.length = 0; U.uHeatV.value.forEach(v => v.set(0, 0)); this.shake = 0; this.lights.forEach(l => { l.t = 0; l.l.intensity = 0; }); }
}
