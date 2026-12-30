// Photographic and baked surface textures, packed into two texture arrays that every shader reads.
import * as THREE from 'three';
import { U } from './util.js';
import { detectSync } from './caps.js';

// Order matters: the index is the layer number used in the shaders.
export const LAYERS = ['concrete', 'brick', 'limestone', 'panel', 'roof', 'paint', 'rust', 'asphalt', 'grass', 'rubble', 'sand', 'sandstone', 'scales', 'hide', 'chitin', 'soil', 'nat', 'rock'];
const FIXED = 16; // the last two layers, nat and rock, are swapped to suit each world
const L = Object.fromEntries(LAYERS.map((n, i) => [n, i]));
export const LAYER_DEFS = LAYERS.map((n, i) => `#define S_${n.toUpperCase()} ${i}.`).join('\n');

// tC: colour + roughness. tD: surface slope x, y, occlusion.
export const SURF_GLSL = /* glsl */`
  precision highp sampler2DArray;
  ${LAYER_DEFS}
  uniform sampler2DArray tC, tD; uniform vec3 uAV[2];
  struct Surf { vec3 c; float r; vec2 n; float ao; };
  Surf surfAt(float l, vec2 uv) { vec4 a = texture(tC, vec3(uv, l)), b = texture(tD, vec3(uv, l)); return Surf(a.rgb, a.a, b.xy * 2. - 1., b.z); }
  Surf surfLod(float l, vec2 uv, float s) { float k=max(0.,log2(s*float(textureSize(tC,0).x))); vec4 a = textureLod(tC, vec3(uv, l),k), b = textureLod(tD, vec3(uv, l),k); return Surf(a.rgb, a.a, b.xy * 2. - 1., b.z); }
  // Two offset, differently scaled reads blended by noise, so the tiling never shows on big surfaces.
  Surf surfBig(float l, vec2 uv, float k) { Surf a = surfAt(l, uv), b = surfAt(l, vec2(-uv.y, uv.x) * .73 + .37); k = smoothstep(.40, .60, k); return Surf(mix(a.c, b.c, k), mix(a.r, b.r, k), mix(a.n, vec2(b.n.y, -b.n.x), k), mix(a.ao, b.ao, k)); }
  // Average colour of each layer, so a layer can lend its detail to any tint.
  const vec3 AV[16] = vec3[16](vec3(.214,.22,.214),vec3(.23,.092,.06),vec3(.42,.37,.285),vec3(.40,.40,.41),vec3(.02,.021,.017),vec3(.04,.05,.055),vec3(.46,.42,.40),vec3(.058,.055,.054),vec3(.078,.112,.025),vec3(.22,.19,.165),vec3(.54,.32,.145),vec3(.44,.245,.11),vec3(.21,.20,.15),vec3(.215,.19,.165),vec3(.064,.042,.057),vec3(.073,.041,.022));
  vec3 avg(float l) { int i = int(l + .5); return i < 16 ? AV[i] : uAV[i - 16]; }
  vec3 tone(Surf s, float l) { return min(s.c / avg(l), vec3(3.)); }
  // Tilt a view-space normal by a surface slope given in the uv directions.
  vec3 tilt(vec3 N, vec3 P, vec2 uv, vec2 n) { vec3 a = dFdx(P), b = dFdy(P), q = cross(b, N), r = cross(N, a); vec2 s = dFdx(uv), t = dFdy(uv); vec3 T = q * s.x + r * t.x, B = q * s.y + r * t.y; float d = max(dot(T, T), dot(B, B)); return d < 1e-20 ? N : normalize(N + (T * n.x + B * n.y) * inversesqrt(d)); }
  Surf mixS(Surf a, Surf b, float k) { return Surf(mix(a.c, b.c, k), mix(a.r, b.r, k), mix(a.n, b.n, k), mix(a.ao, b.ao, k)); }`;

// Neutral linear slope and full ambient light. Alpha in the color array
// is roughness, not coverage. Never feed the shader transparent black.
function neutral(C, D, offset, bytes) {
  for (let t=offset; t<offset+bytes; t+=4) {
    C[t]=C[t+1]=C[t+2]=128; C[t+3]=192;
    D[t]=D[t+1]=128; D[t+2]=D[t+3]=255;
  }
}
const blank = () => {
  const C=new Uint8Array(4*LAYERS.length), D=new Uint8Array(C.length);
  neutral(C,D,0,C.length);
  const textures=[C,D].map(d=>new THREE.DataArrayTexture(d,1,1,LAYERS.length));
  textures[0].colorSpace=THREE.SRGBColorSpace;
  for (const t of textures) t.needsUpdate=true;
  return textures;
};
const [color,detail]=blank();
U.uAV = { value: [new THREE.Vector3(.08, .11, .03), new THREE.Vector3(.16, .15, .13)] };
U.tC={value:color}; U.tD={value:detail};
const leaf=new THREE.DataTexture(new Uint8Array([90,120,50,255]),1,1);
leaf.colorSpace=THREE.SRGBColorSpace; leaf.needsUpdate=true;
U.tLeaf={value:leaf};

const decode = data => createImageBitmap(data,{colorSpaceConversion:'none',premultiplyAlpha:'none'});
async function bitmap(src, cache, retry) {
  try {
    let data=cache?.get(src);
    if (!data) {
      const r=await fetch(src,retry?{cache:'reload'}:undefined);
      if (!r.ok) throw new Error(src+' '+r.status);
      data=await r.blob();
    }
    const result=await decode(data);
    cache?.set(src,data);
    return result;
  } catch {
    // Some hosts permit loading an image but not fetching its bytes.
    cache?.delete(src);
    const m=new Image(); m.crossOrigin='anonymous'; m.src=src; await m.decode();
    const result=await decode(m);
    cache?.set(src,m);
    return result;
  }
}
export const image = src => bitmap(src);
// Read one surface into a slice: colour + roughness, slope + occlusion.
function slice(a, b, N, C, D, o) {
  const cv = new OffscreenCanvas(N, N), cx = cv.getContext('2d', { willReadFrequently: true }), dv = new OffscreenCanvas(N * 2, N * 2), dx = dv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(a, 0, 0, N, N); dx.drawImage(b, 0, 0, N * 2, N * 2); const p = cx.getImageData(0, 0, N, N).data, q = dx.getImageData(0, 0, N * 2, N * 2).data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const s = (y * N + x) * 4, t = o + s, u = (y * 2 * N + x) * 4, v = ((y + N) * 2 * N + x) * 4;
    C[t] = p[s]; C[t + 1] = p[s + 1]; C[t + 2] = p[s + 2]; C[t + 3] = q[v]; D[t] = q[u]; D[t + 1] = q[u + N * 4]; D[t + 2] = q[v + N * 4]; D[t + 3] = 255;
  }
}
// Keep only the successfully fetched mate of a failed pair. Close all
// decoded bitmaps and drop the retained source as soon as the pair succeeds.
const incomplete=new Map();
async function pair(i,name) {
  const prior=incomplete.get(i);
  const cache=prior?.name===name?prior.cache:new Map();
  const parts=await Promise.allSettled(['c','d'].map(k=>bitmap('tex/'+name+'_'+k+'.jpg',cache,!!prior)));
  const bad=parts.find(p=>p.status==='rejected');
  if (bad) {
    for (const p of parts) p.value?.close();
    incomplete.set(i,{name,cache});
    console.warn('Surface missing: '+name,bad.reason);
    return null;
  }
  incomplete.delete(i);
  return parts.map(p=>p.value);
}

function pack(images,N,C,D,offset) {
  const [a,b]=images;
  try { slice(a,b,N,C,D,offset); }
  finally { a.close(); b.close(); }
}

// Reuse the original GPU arrays after three.js releases their CPU backing.
// This is also the path used for switching a world's two natural surfaces.
let renderer=null;
function upload(i,images,N) {
  const C=new Uint8Array(N*N*4), D=new Uint8Array(C.length);
  pack(images,N,C,D,0);
  for (const [d,dst] of [[C,U.tC.value],[D,U.tD.value]]) {
    const t=new THREE.Data3DTexture(d,N,N,1);
    t.colorSpace=dst.colorSpace;
    try { renderer.copyTextureToTexture(t,dst,null,new THREE.Vector3(0,0,i)); }
    finally { t.dispose(); }
  }
  return C;
}
const have=['',''];
export async function setNature(r,nat,rock) {
  await loading;
  renderer=r;
  const N=U.tC.value.image.width;
  if (N<2) return;
  for (const [k,name] of [nat,rock].entries()) {
    if (have[k]===name) continue;
    const i=FIXED+k, images=await pair(i,name);
    if (!images) continue;
    try {
      const C=upload(i,images,N);
      const m=[0,0,0];
      for (let j=0;j<C.length;j+=64)
        for (let c=0;c<3;c++) m[c]+=(C[j+c]/255)**2.2;
      U.uAV.value[k].fromArray(m.map(v=>Math.max(.004,v/(C.length/64))));
      have[k]=name;
    } catch (e) { console.warn('Ground texture unavailable: '+name,e); }
  }
}
// Anisotropy is only real where the driver offers the extension caps.js probes:
// without EXT_texture_filter_anisotropic the arrays record 0 rather than claim a
// filter this context can never apply.
const anisOf = a => detectSync().ext.EXT_texture_filter_anisotropic ? a : 0;
function arrayTexture(d,N,cs,anis) {
  const t=new THREE.DataArrayTexture(d,N,N,LAYERS.length);
  t.colorSpace=cs;
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.magFilter=THREE.LinearFilter;
  t.minFilter=THREE.LinearMipmapLinearFilter;
  t.generateMipmaps=true;
  t.anisotropy=anisOf(anis);
  t.needsUpdate=true;
  t.onUpdate=()=>{ t.image.data=null; };
  return t;
}
async function loadLeaf(retry) {
  if (U.tLeaf.value!==leaf) return;
  try {
    const t=new THREE.Texture(await bitmap('tex/leaf.png',null,retry));
    t.colorSpace=THREE.SRGBColorSpace;
    t.generateMipmaps=true;
    t.minFilter=THREE.LinearMipmapLinearFilter;
    t.needsUpdate=true;
    U.tLeaf.value=t;
    leaf.dispose();
  } catch (e) { console.warn('Leaf texture missing',e); }
}
const missing=new Set(Array.from({length:FIXED},(_,i)=>i));
let loading=null;
async function load(size,onStep,anis) {
  const initial=U.tC.value===color, N=initial?size:U.tC.value.image.width;
  const bytes=4*N*N;
  const C=initial?new Uint8Array(bytes*LAYERS.length):U.tC.value.image.data;
  const D=initial?new Uint8Array(C.length):U.tD.value.image.data;
  const leaves=loadLeaf(!initial);
  const files=[...missing].map(i=>[i,pair(i,LAYERS[i])]);
  let k=0;
  for (const [i,file] of files) {
    const images=await file;
    if (images) {
      try {
        if (C&&D) pack(images,N,C,D,i*bytes);
        else upload(i,images,N);
        missing.delete(i);
      } catch (e) { console.warn('Surface unavailable: '+LAYERS[i],e); }
    }
    if (initial&&missing.has(i)) neutral(C,D,i*bytes,bytes);
    onStep?.(++k/files.length);
    await new Promise(r=>setTimeout(r));
  }
  if (initial) {
    neutral(C,D,FIXED*bytes,2*bytes);
    U.tC.value=arrayTexture(C,N,THREE.SRGBColorSpace,anis);
    U.tD.value=arrayTexture(D,N,THREE.NoColorSpace,anis);
    color.dispose(); detail.dispose();
  }
  await leaves;
}
// A GPU context restore throws the arrays away: their CPU copy was dropped on
// upload (see arrayTexture) and loadSurfaces would no-op on the caches below.
// Rebuild every layer from source instead, keeping the two nature slots.
export async function reloadSurfaces() {
  const N = U.tC.value.image.width;
  if (N < 2) return;
  loading = null; // a load marker from before the loss no longer describes anything
  const nature = have.slice(); have[0] = have[1] = '';
  const bytes = 4 * N * N, anis = U.tC.value.anisotropy;
  const C = new Uint8Array(bytes * LAYERS.length), D = new Uint8Array(C.length);
  neutral(C, D, 0, C.length);
  for (let i = 0; i < LAYERS.length; i++) {
    const name = i < FIXED ? LAYERS[i] : nature[i - FIXED];
    if (!name) continue; // a nature slot the world has not chosen yet stays neutral
    const images = await pair(i, name);
    if (images) {
      try {
        pack(images, N, C, D, i * bytes);
        if (i < FIXED) missing.delete(i); else have[i - FIXED] = name;
      } catch (e) {
        console.warn('Surface unavailable: ' + name, e);
        if (i < FIXED) missing.add(i); else have[i - FIXED] = '';
      }
    } else if (i < FIXED) missing.add(i); else have[i - FIXED] = '';
    await new Promise(r => setTimeout(r));
  }
  const oldC = U.tC.value, oldD = U.tD.value;
  U.tC.value = arrayTexture(C, N, THREE.SRGBColorSpace, anis);
  U.tD.value = arrayTexture(D, N, THREE.NoColorSpace, anis);
  oldC.dispose(); oldD.dispose();
}
// Rebuild the arrays when the context comes back. Registered from the first
// load, after the renderer exists; never at module scope, where there is no
// canvas yet. three wipes its own GL state first, in the renderer's handler.
let watching = false;
function watchRestore() {
  if (watching || !globalThis.__game?.renderer) return;
  watching = true;
  globalThis.__game.renderer.domElement.addEventListener('webglcontextrestored', () => {
    reloadSurfaces().catch(e => console.warn('Surface reload failed', e));
  });
}
export function loadSurfaces(size,onStep,anis=4) {
  watchRestore();
  if (loading) return loading;
  if (!missing.size && U.tLeaf.value!==leaf) return Promise.resolve();
  loading=load(size,onStep,anis).finally(()=>{loading=null});
  return loading;
}
