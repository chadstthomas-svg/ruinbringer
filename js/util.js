// Shared maths, random numbers, the noise texture and the uniforms every shader reads.
import * as THREE from 'three';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));
export function rng(seed) {
  let s = seed >>> 0;
  const f = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + f() * (b - a);
  f.int = (a, b) => Math.floor(f.range(a, b + 1));
  f.pick = a => a[Math.floor(f() * a.length)];
  return f;
}
export function hash3(i, j, k) {
  let h = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(k | 0, 2147483647 ^ 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let u = x - i, v = y - j, w = z - k; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w);
  const L = lerp, h = hash3;
  return L(L(L(h(i, j, k), h(i + 1, j, k), u), L(h(i, j + 1, k), h(i + 1, j + 1, k), u), v),
    L(L(h(i, j, k + 1), h(i + 1, j, k + 1), u), L(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v), w);
}

// Tiling noise: R soft clouds, G finer clouds, B cell edges (cracks, scales), A white noise.
function makeNoise() {
  const N = 256, d = new Uint8Array(N * N * 4);
  const per = (x, y, p, s) => {
    const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v);
    const h = (a, b) => hash3(((a % p) + p) % p, ((b % p) + p) % p, s);
    return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v);
  };
  const fbm = (x, y, p, s) => { let a = 0, w = .5, t = 0; for (let o = 0; o < 5; o++) { a += w * per(x * p, y * p, p, s + o); t += w; w *= .55; p *= 2; } return a / t; };
  const C = 16;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, o = (y * N + x) * 4;
    d[o] = clamp((fbm(u, v, 4, 1) - .5) * 1.7 + .5) * 255;
    d[o + 1] = clamp((fbm(u, v, 8, 20) - .5) * 1.7 + .5) * 255;
    const cx = Math.floor(u * C), cy = Math.floor(v * C); let a = 9, b = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const gi = ((cx + i) + C) % C, gj = ((cy + j) + C) % C;
      const q = Math.hypot(cx + i + hash3(gi, gj, 77) - u * C, cy + j + hash3(gi, gj, 99) - v * C);
      if (q < a) { b = a; a = q; } else if (q < b) b = q;
    }
    d[o + 2] = clamp((b - a) * 1.6) * 255;
    d[o + 3] = hash3(x, y, 5) * 255;
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

export const HN = 14;
export const U = {
  uTime: { value: 0 }, tNoise: { value: makeNoise() },
  uHeat: { value: Array.from({ length: HN }, () => new THREE.Vector4(0, -999, 0, 1)) },
  uIn: { value: new THREE.Vector4(0, 0, -1, 0) }, uHeatOn: { value: 0 }, uHeatV: { value: Array.from({ length: HN }, () => new THREE.Vector2()) },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
  uAmb: { value: new THREE.Color(.3, .35, .4) }, uHor: { value: new THREE.Color() }, uZen: { value: new THREE.Color() },
  uNight: { value: 0 }, uCut: { value: new THREE.Vector4(0, 0, 0, 0) }, uWet: { value: 0 }, uFog: { value: .0006 }, uFogH: { value: .004 },
  // the character of this world: what covers flat surfaces, moss on walls, glowing cracks, how deep the magma is
  uCov: { value: new THREE.Vector4(1, 1, 1, 0) }, uMoss: { value: 0 }, uLava: { value: 0 }, uDeep: { value: -24 }, uNatS: { value: .167 }, uStone: { value: new THREE.Color(1, 1, 1) },
  // the character of a real city: walls 0-3, brick 4-6, glass 7-9, pitched roofs 10-11, flat roofs 12; window shape; shutters; kind of roof (0: not a real city)
  uPal: { value: Array.from({ length: 13 }, () => new THREE.Color(1, 1, 1)) }, uHue: { value: Array.from({ length: 32 }, () => new THREE.Color(1, 1, 1)) }, uWn: { value: new THREE.Vector4(0, 0, 0, 0) }, uSh: { value: new THREE.Vector4(0, 0, 0, 0) }, uCity: { value: 0 }, uLine: { value: new THREE.Color(.62, .4, .05) },
};
{ const t = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; U.tDry = t; U.tW = { value: t }; } // flood water

export const GLSL = {
  common: /* glsl */`
    uniform float uTime; uniform sampler2D tNoise;
    float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
    float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
    // Coverage of a bar of width w in each unit period, filtered so it never shimmers far away.
    float bar(float x,float w){float f=fwidth(x)+1e-4,a=x+.5*f,b=x-.5*f;
      return clamp((floor(a)*w+min(fract(a),w)-floor(b)*w-min(fract(b),w))/f,0.,1.);}
    vec3 hot(float t){return vec3(1.,.28,.05)*smoothstep(0.,.5,t)*2.2+vec3(1.,.62,.2)*smoothstep(.4,1.,t)*5.;}`,
  // Glow and char left by beams and blasts, on any surface.
  heat: /* glsl */`
    uniform vec4 uHeat[${HN}]; uniform vec2 uHeatV[${HN}]; uniform float uHeatOn;
    // noise with an explicit detail level: safe inside branches, so a skipped branch really costs nothing
    vec4 nz(vec2 u,float s){return textureLod(tNoise,u,max(0.,log2(s*float(textureSize(tNoise,0).x))));}
    void applyHeat(vec3 p,inout vec3 col,inout vec3 emi,inout float rough){
      if(uHeatOn<.5)return; float n=nz(p.xz*.021+p.y*.017,.002).r*.7+nz(p.zy*.06+p.x*.05,.004).g*.3; float c=0.,h=0.;
      for(int i=0;i<${HN};i++){float d=length(p-uHeat[i].xyz)/uHeat[i].w+(n-.5)*.9;
        c=max(c,uHeatV[i].y*smoothstep(1.5,.7,d)); h=max(h,uHeatV[i].x*smoothstep(1.12,.72,d));}
      col=mix(col,vec3(.018,.016,.015),c*.88); rough=mix(rough,.95,c);
      emi+=hot(h*(.55+n*.7))*step(.01,h);
    }`,
  fog: /* glsl */`
    uniform vec3 uSunDir,uSunCol,uHor,uAmb; uniform float uFog,uFogH;
    vec3 fogColor(vec3 d){float s=max(dot(d,uSunDir),0.);return uHor+uSunCol*(.10*pow(s,5.)+.16*pow(s,28.));}
    float fogAmount(vec3 cam,vec3 d,float t){float k=uFogH,dy=d.y*t;
      float h=exp(-max(cam.y,0.)*k)*(abs(dy*k)>1e-3?(1.-exp(-dy*k))/(dy*k):1.);
      return 1.-exp(-uFog*t*max(h,0.));}`,
};
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
