// The sky: real photographed skies graded to each world's light, or a procedural one with lit clouds, stars and planets,
// and the reflection map made from it.
import * as THREE from 'three';
import { U, GLSL, rng } from './util.js';
import { image } from './surfaces.js';

// Where the sun sits in each picture (share of its width, degrees up), and its average colour low down and high up.
export const PHOTOS = {
  EveningSkyHDRI022B: { u: 0.4972, el: 4.7, lo: [.447, .260, .194], hi: [.110, .150, .217] },
  EveningSkyHDRI030B: { u: 0.5056, el: 6.5, lo: [.635, .566, .423], hi: [.024, .035, .044] },
  NightSkyHDRI008: { stars: 1, u: 0.5028, el: 48.3, lo: [.141, .163, .191], hi: [.123, .153, .202] },
  belfast_sunset_puresky: { u: 0.6056, el: 2.3, lo: [.581, .374, .235], hi: [.118, .127, .197] },
  evening_road_01_puresky: { u: 0.6139, el: 17.4, lo: [.179, .195, .185], hi: [.066, .102, .149] },
  industrial_sunset_puresky: { u: 0.6000, el: 4, lo: [.557, .443, .412], hi: [.268, .312, .401] },
  kloofendal_38d_partly_cloudy_puresky: { u: 0.6000, el: 37.8, lo: [.127, .136, .143], hi: [.045, .058, .082] },
  kloofendal_48d_partly_cloudy_puresky: { u: 0.5944, el: 48, lo: [.199, .216, .265], hi: [.231, .252, .330] },
  kloofendal_overcast_puresky: { u: 0.5917, el: 22.7, lo: [.181, .194, .219], hi: [.266, .300, .371] },
  kloppenheim_03_puresky: { u: 0.6000, el: 58.5, lo: [.170, .180, .191], hi: [.811, .811, .813] },
  kloppenheim_06_puresky: { u: 0.6056, el: 7.9, lo: [.246, .213, .191], hi: [.067, .099, .161] },
  overcast_soil_puresky: { u: 0.4694, el: 35, lo: [.203, .191, .179], hi: [.463, .459, .463] },
  rustig_koppie_puresky: { u: 0.5972, el: 28.3, lo: [.263, .340, .440], hi: [.023, .042, .098] },
  scythian_tombs_puresky: { u: 0.6000, el: 13.2, lo: [.301, .259, .214], hi: [.188, .198, .217] },
  table_mountain_1_puresky: { u: 0.6361, el: 12.8, lo: [.342, .407, .439], hi: [.068, .078, .112] },
};
const POOL = { // which pictures suit which light
  night: ['NightSkyHDRI008'], grey: ['overcast_soil_puresky', 'kloofendal_overcast_puresky', 'EveningSkyHDRI030B'], noon: ['kloofendal_48d_partly_cloudy_puresky', 'kloofendal_38d_partly_cloudy_puresky'], clear: ['rustig_koppie_puresky', 'kloofendal_38d_partly_cloudy_puresky'], broken: ['kloppenheim_03_puresky', 'kloofendal_48d_partly_cloudy_puresky'],
  low: ['evening_road_01_puresky', 'table_mountain_1_puresky', 'kloppenheim_06_puresky', 'scythian_tombs_puresky'], dusk: ['EveningSkyHDRI022B', 'industrial_sunset_puresky', 'belfast_sunset_puresky', 'scythian_tombs_puresky'],
};
export function chooseSky(L, seed) {
  if (L.photo !== undefined) return L.photo; if (L.planet) return null; const wet = L.wet || L.cover > .7; if (L.night === 1) return wet ? 'overcast_soil_puresky' : POOL.night[0];
  const p = wet && L.el > 14 ? POOL.grey : L.el > 26 ? (L.cover > .55 ? POOL.broken : L.cover < .36 ? POOL.clear : POOL.noon) : L.night ? POOL.dusk : wet ? ['EveningSkyHDRI030B', 'scythian_tombs_puresky'] : POOL.low; return p[Math.abs(seed | 0) % p.length];
}

const frag = /* glsl */`
  ${GLSL.common}
  uniform vec3 uSunDir,uSunCol,uHor,uZen,uCloud; uniform float uCover,uNight,uPlanet,uDisc,uPhoto,uBolt; uniform sampler2D tSky; uniform vec2 uSkyA; uniform vec3 uGLo,uGHi; varying vec3 vD;
  float dens(vec2 p){float a=texture2D(tNoise,p*.055+uTime*.0006).r*.6+texture2D(tNoise,p*.17+uTime*.0011).g*.28+texture2D(tNoise,p*.61).g*.12;
    return smoothstep(1.-uCover,1.-uCover+.34,a);}
  // The pictures are small, so read them with a bicubic filter and add fine cloud texture from noise, on the clouds only.
  vec3 skyTex(vec2 u){vec2 z=vec2(1024.,272.),p=u*z-.5,f=fract(p);p-=f;vec2 f2=f*f,f3=f2*f,g=1.-f,w0=g*g*g/6.,w1=(4.-6.*f2+3.*f3)/6.,w3=f3/6.,w2=1.-w0-w1-w3,a=w0+w1,b=w2+w3,x0=(p-.5+w1/a)/z,x1=(p+1.5+w3/b)/z;
    vec3 t=(texture2D(tSky,x0).rgb*a.x+texture2D(tSky,vec2(x1.x,x0.y)).rgb*b.x)*a.y+(texture2D(tSky,vec2(x0.x,x1.y)).rgb*a.x+texture2D(tSky,x1).rgb*b.x)*b.y;return t*t;}
  vec3 photo(vec3 d,float s){
    float hh=clamp(d.y,0.,1.); vec2 u=vec2(uSkyA.x-(atan(d.x,d.z)-uSkyA.y)*.1591549,(90.-degrees(asin(clamp(d.y,-1.,1.))))/180.*512./272.); u.y=min(u.y,.96);
    vec2 q=d.xz/(hh+.22); vec3 n=texture2D(tNoise,q*.31).rgb,m=texture2D(tNoise,q*.83).rgb; float up=smoothstep(.03,.25,d.y); u+=((n.rg-.5)*.007+(m.gb-.5)*.002)*up;
    vec3 c=skyTex(u); float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b)),cl=smoothstep(.62,.28,(hi-lo)/max(hi,1e-4))*up; c*=1.+(m.r-.5+n.r-.5)*.24*cl;
    c*=mix(uGLo,uGHi,sqrt(hh)); float l=dot(c,vec3(.3,.6,.1)); vec3 w=uSunCol/max(uSunCol.r,.01);
    c*=mix(vec3(1.),w*1.12,(.30+.55*s*s)*exp(-hh*2.2)*(1.-uNight*.5)); c/=1.+l*.62; return mix(c,uHor*.8,uNight*smoothstep(.2,0.,d.y)*.85); }
  void main(){
    vec3 d=normalize(vD); float h=max(d.y,0.),s=max(dot(d,uSunDir),0.);
    vec3 c=mix(uHor,uZen,pow(h,.5)); c+=uSunCol*(.10*pow(s,5.)+.16*pow(s,28.)+.5*pow(s,300.))*(1.-.0*h);
    if(uPhoto>.5)c=photo(d,s)*(uPhoto>1.5?.42:1.)+uSunCol*(.05*pow(s,24.)+.4*pow(s,300.))*(1.-uNight*.8);
    if(uPhoto<.5&&uNight>.01&&d.y>0.||uPhoto>1.5){vec3 q=d*190.;vec3 i=floor(q);float r=h13(i);
      c+=vec3(.8,.9,1.)*step(.9965,r)*smoothstep(.55,.0,length(fract(q)-.5))*uNight*1.4*smoothstep(0.,.25,h);}
    if(uPlanet>0.){vec3 pc=normalize(vec3(-.42,.25,.87));float r=.27;float b=dot(d,pc);
      float q=acos(clamp(b,-1.,1.))/r; vec3 t=normalize(cross(pc,vec3(.25,1.,.1))),u=cross(t,pc);
      vec2 pp=vec2(dot(d,t),dot(d,u))/r;
      if(q<1.){float z=sqrt(max(0.,1.-dot(pp,pp)));vec3 n=normalize(t*pp.x+u*pp.y-pc*z);
        float band=texture2D(tNoise,vec2(pp.x*.05,pp.y*.6+.02*sin(pp.x*3.))).r;
        vec3 pcx=mix(vec3(.75,.42,.28),vec3(.35,.22,.38),band)*(.04+1.1*max(0.,dot(n,normalize(uSunDir+vec3(.3,.5,-.4)))));
        c=mix(c,pcx+uHor*.35,smoothstep(1.,.985,q)*.93);}
      vec2 rr=vec2(pp.x,(pp.y+pp.x*.12)*4.6);float R=length(rr);
      float ring=smoothstep(1.35,1.45,R)*smoothstep(2.35,2.2,R)*(.45+.55*texture2D(tNoise,vec2(R*.7,.3)).g);
      if(!(q<1.&&pp.y>-pp.x*.12))c=mix(c,vec3(.95,.8,.68)*.7,ring*.6);}
    if(uPhoto<.5&&d.y>.005){vec2 p=d.xz/(d.y+.16)*1.5;float a=dens(p);
      if(a>.001){vec2 l=normalize(uSunDir.xz+1e-4)*.55;float sh=clamp(dens(p+l)*.65+dens(p+l*2.1)*.45,0.,1.);
        vec3 lit=uCloud*(uHor*.42+uZen*.35)+uSunCol*uCloud*(.42*exp(-sh*2.3)+.9*pow(s,14.)*(1.-a)*.8);
        c=mix(c,lit,a*smoothstep(.0,.16,d.y)*.95);}}
    c+=uSunCol*uDisc*smoothstep(.99955,.9998,s)*24.;
    if(uBolt>.001){float g=texture2D(tNoise,d.xz/(max(d.y,0.)+.2)*.4+uSkyA.yx).r;c+=vec3(.62,.72,1.)*uBolt*(.12+g*g*1.5)*smoothstep(-.02,.12,d.y);}
    c=mix(c,uHor*.5,smoothstep(0.,-.12,d.y));
    gl_FragColor=vec4(c,1.);
  }`;

export class Sky {
  constructor() {
    this.u = { uCloud: { value: new THREE.Color(1, 1, 1) }, uCover: { value: .5 }, uPlanet: { value: 0 }, uDisc: { value: 1 }, uPhoto: { value: 0 }, uBolt: { value: 0 }, tSky: { value: null }, uSkyA: { value: new THREE.Vector2() }, uGLo: { value: new THREE.Color(1, 1, 1) }, uGHi: { value: new THREE.Color(1, 1, 1) } };
    for (const k of ['uTime', 'tNoise', 'uSunDir', 'uSunCol', 'uHor', 'uZen', 'uNight']) this.u[k] = U[k];
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
      vertexShader: 'varying vec3 vD;void main(){vD=mat3(modelMatrix)*position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: frag,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(4600, 48, 32), this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; // after everything solid, so hidden sky is never shaded
  }
  // Load a photographed sky. Resolves to its facts, or null to use the procedural one.
  async load(name) {
    const f = name && PHOTOS[name]; if (!f) return null; if (this.name === name) return f;
    try { const t = new THREE.Texture(await image('sky/' + name + '.jpg')); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; const o = this.u.tSky.value; this.u.tSky.value = t; if (o) o.dispose(); this.name = name; return f; } catch (e) { console.warn('Sky picture missing: ' + name, e); return null; }
  }
  // Grade the picture so its horizon meets the fog and its top suits the world's light, keeping most of its own colour.
  grade(f, L, az) {
    this.u.uPhoto.value = f ? (f.stars ? 2 : 1) : 0; if (!f) return; this.u.uSkyA.value.set(f.u, az); const lum = c => c[0] * .3 + c[1] * .6 + c[2] * .1, fit = (o, want, src, k) => { const a = lum(want) / lum(src); o.setRGB(...want.map((w, i) => a * Math.min(2.6, Math.max(.4, w / src[i] / a)) ** k), THREE.LinearSRGBColorSpace); };
    fit(this.u.uGLo.value, L.hor, f.lo, .85); fit(this.u.uGHi.value, L.zen.map((z, i) => (z * .9 + L.hor[i] * (.05 + .2 * L.cover)) * .85), f.hi, .75);
  }
  // Reflections see the sky plus a rough skyline, so glass towers look as if they stand among others.
  environment(renderer, look, seed) {
    this.envArgs = { renderer, look, seed };
    // The reflection target is a GL object a context loss takes with it, and the
    // shadow map goes with it, so rebuild both when the context returns. This
    // listener is added on the first call, after the renderer exists: three
    // registers its own handler in the renderer's constructor and wipes its GL
    // state there, so by the time this fires the context is usable again.
    if (!this.watching) {
      this.watching = true;
      renderer.domElement.addEventListener('webglcontextrestored', () => {
        const G = globalThis.__game;
        if (!G || !this.envArgs) return;
        this.dropGenerator(); // its render targets and materials died with the context
        const scene = this.mesh.parent;
        if (scene) scene.environment = this.environment(this.envArgs.renderer, this.envArgs.look, this.envArgs.seed);
        G.renderer.shadowMap.needsUpdate = true;
      });
    }
    const s = new THREE.Scene(), r = rng(seed), junk = [];
    const m = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 24), this.mat); s.add(m); junk.push(m.geometry);
    const sun = U.uSunDir.value, amb = U.uAmb.value, g = new THREE.BoxGeometry(1, 1, 1); junk.push(g);
    const add = (x, y, z, w, h, d, c) => { const mt = new THREE.MeshBasicMaterial({ color: c, toneMapped: false }); const b = new THREE.Mesh(g, mt); b.position.set(x, y, z); b.scale.set(w, h, d); s.add(b); junk.push(mt); };
    const gc = new THREE.Color(look.ground).multiplyScalar(.55).multiply(new THREE.Color().copy(amb).add(U.uSunCol.value.clone().multiplyScalar(.3)));
    add(0, -30, 0, 1700, 2, 1700, gc);
    if (look.city) for (let i = 0; i < 90; i++) {
      const a = r() * 6.283, d = r.range(150, 420), h = r.range(30, 150), facing = Math.max(0, -Math.cos(a) * sun.x - Math.sin(a) * sun.z);
      const c = new THREE.Color(.5, .47, .44).multiplyScalar(r.range(.35, 1)).multiply(amb.clone().multiplyScalar(1.1).add(U.uSunCol.value.clone().multiplyScalar(facing * .4)));
      if (look.night) c.add(new THREE.Color(r() < .25 ? 0x2a1040 : 0x2a1c0c).multiplyScalar(r() * .9));
      add(Math.cos(a) * d, h / 2 - 30, Math.sin(a) * d, r.range(20, 45), h, r.range(20, 45), c);
    }
    const old = this.u.uDisc.value; this.u.uDisc.value = 0;
    // One generator for the life of the sky: building and disposing one around
    // every call threw away its ping-pong target, its lod meshes and its blur
    // and GGX materials each time, only to build identical ones on the next
    // call. It belongs to one renderer, so a second renderer replaces it.
    if (!this.gen || this.genR !== renderer) { this.dropGenerator(); this.gen = new THREE.PMREMGenerator(renderer); this.genR = renderer; }
    const rt = this.gen.fromScene(s, .012, 1, 2000);
    this.u.uDisc.value = old; junk.forEach(j => j.dispose());
    if (this.rt) this.rt.dispose(); this.rt = rt; return rt.texture;
  }
  // A lost context takes the generator's render targets and materials with it,
  // and a generator built against the old renderer cannot serve the new one, so
  // throw it away rather than keep a dead object: the next call builds a live one.
  dropGenerator() { this.gen?.dispose(); this.gen = this.genR = null; }
}
