// Photographic and baked surface textures, packed into two texture arrays that every shader reads.
import * as THREE from 'three';
import { U } from './util.js';
import { detectSync } from './caps.js';

// Order matters: the index is the layer number used in the shaders.
export const LAYERS = ['concrete', 'brick', 'limestone', 'panel', 'roof', 'paint', 'rust', 'asphalt', 'grass', 'rubble', 'sand', 'sandstone', 'scales', 'hide', 'chitin', 'soil', 'nat', 'rock'];
const FIXED = 16; // the last two layers, nat and rock, are swapped to suit each world
// Texels per layer of the two arrays. 1024 was 72 MiB per array across 18 layers (96 with the mip
// chain), on a machine whose iGPU shares system RAM; 512 is 18 and 24. Measured 2026-12-30 in Edge
// on the Adreno X1-45 (16 GB), seed 478, frozen cameras rendered through the game's own pipeline
// against the arrays at 1024, every material rebound to the arrays under test. At Medium
// (anisotropy 2, 1280x720): six gameplay camera angles differ by 0.07-0.11 levels out of 255 on
// average (0.04-0.12 inside the ground, 0.04-0.11 inside the buildings); twelve fixed camera
// positions by 0.01-0.37 on average, 0.14 with the detail array alone halved and 0.40 with both.
// At High (anisotropy 4, 1920x1080 drawn into 2459x1383) the gameplay angles differ by 0.07-0.16.
// Two controls: the same frozen frame rendered twice with identical arrays differs by 0.00-0.13
// per view, and a frame rendered through the game loop itself (grain, dither, moving particles)
// differs by about 2 between frames of the same state. So the sharpness 1024 adds is not visible
// from where the camera is allowed to go.
export const TEX_MAX = 512;
// One budget for both arrays, level 0 only: TEX_MAX² x 4 bytes x 18 layers x 2. Mipmapped, the
// driver holds 4/3 of it. Eighteen layers always exist: the last two start neutral until a world
// names its nature and rock, and are then uploaded in place at the same size.
export const TEX_BUDGET = 2 * TEX_MAX * TEX_MAX * 4 * LAYERS.length;
// A missing or fractional size means the budget. More than TEX_MAX is capped; a caller that names
// less gets less.
const texSize = s => Math.max(2, Math.min(TEX_MAX, Math.round(s) || TEX_MAX));
const anisSize = a => Math.max(0, Math.round(a) || 0);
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
// Neutral arrays of N texels per layer. N is 1 before the first load and between a context loss
// and its rebuild, so a draw in that window binds a neutral texel rather than an untextured array.
const blank = (N=1) => {
  const bytes=4*N*N, C=new Uint8Array(bytes*LAYERS.length), D=new Uint8Array(C.length);
  neutral(C,D,0,C.length);
  const textures=[C,D].map(d=>new THREE.DataArrayTexture(d,N,N,LAYERS.length));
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

// The anisotropy a caller asks for, on the resident arrays. three re-reads the flag on the next
// upload and the texture unit applies it to every later draw, so no layer is fetched again.
function setAnis(a) {
  const want=anisOf(a);
  if (U.tC.value.anisotropy===want&&U.tD.value.anisotropy===want) return;
  for (const t of [U.tC.value,U.tD.value]) { t.anisotropy=want; t.needsUpdate=true; }
}
// A fresh size asks for fresh arrays. The CPU copy was dropped on upload (see arrayTexture), so
// the layers on the GPU cannot be resampled up: every layer goes back to the missing set and the
// next load repacks all eighteen from source, keeping the size, the anisotropy and the two nature
// names. The arrays the shaders hold are replaced at once, so no frame draws with a texture whose
// storage was disposed, and a load that is already running waits for this one (see
// loadSurfaces). Returns false when the arrays already have the size; that is where a new
// anisotropy alone lands, on the arrays already there.
function resize(N,anis) {
  const old=U.tC.value;
  if (U.tD.value.image.width===N && old.image.width===N) {
    if (anis!=null) setAnis(anis);
    return false;
  }
  const anisNow=anis??old.anisotropy, nat=have.slice();
  for (const t of [old,U.tD.value]) if (t!==color&&t!==detail) t.dispose();
  const [c,d]=blank(N);
  U.tC.value=c; U.tD.value=d;
  have[0]=have[1]='';
  for (let i=0;i<FIXED;i++) missing.add(i);
  request={N,anis:anisNow,nat};
  return true;
}
// The arrays a pending load builds. While it is pending the placeholders above are what the game
// holds, and they must be told apart from loaded arrays of the same size.
let request=null;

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
// The layers are copied into the arrays on the GPU, and three builds their mip chain in the same
// copy (its array branch runs generateMipmap after the upload); the arrays' own generateMipmaps
// flag only governs their first upload. A context without EXT_texture_filter_anisotropic samples
// these layers without it, like the rest of the arrays.
const have=['',''];
export async function setNature(r,nat,rock) {
  await loading; // also the load a size change has just started: the slots are filled in its arrays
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
  // Three kinds of arrays meet here. The first load replaces the 1x1 placeholders. A size change
  // (see resize) put neutral arrays of the new size in their place and left a request behind. And
  // a request that nothing has packed yet, because the load carrying it is this one: the arrays
  // are then placeholders again, which happens when a caller asked for a new size before the first
  // load had finished. The first two are packed whole, on the CPU, and swapped in once.
  const fresh=U.tC.value===color, initial=fresh||!!request, N=initial?size:U.tC.value.image.width;
  const nat=request?request.nat:null;
  if (request) anis=request.anis;
  request=null;
  const bytes=4*N*N, whole=initial&&(fresh||U.tC.value.image.data===null);
  const C=whole?new Uint8Array(bytes*LAYERS.length):U.tC.value.image.data;
  const D=whole?new Uint8Array(C.length):U.tD.value.image.data;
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
    const oldC=U.tC.value, oldD=U.tD.value, anisUsed=anis;
    U.tC.value=arrayTexture(C,N,THREE.SRGBColorSpace,anis);
    U.tD.value=arrayTexture(D,N,THREE.NoColorSpace,anis);
    oldC.dispose(); oldD.dispose();
    // The nature slots the old arrays held go into the new ones, neutral where there was none.
    // Their names are put back as held first, so that the next world load does not take them for
    // missing and leaves them blank; setNature then fetches whatever still differs from that.
    if (nat) {
      have[0]=nat[0]||''; have[1]=nat[1]||'';
      if (renderer) await setNature(renderer,nat[0]||'grass',nat[1]||'rock');
    }
    return anisUsed;
  }
  if (initial) setAnis(anis); // the layers went straight into neutral arrays already on the GPU
  await leaves;
}
// A GPU context restore throws the arrays away: their CPU copy was dropped on
// upload (see arrayTexture) and loadSurfaces would no-op on the caches below.
// Rebuild every layer from source instead, keeping the two nature slots.
export async function reloadSurfaces() {
  const N = Math.max(U.tC.value.image.width, U.tD.value.image.width);
  if (N < 2) return;
  loading = null; // a load marker from before the loss no longer describes anything
  request = null; // ...and neither does a size change that was waiting on it
  const nature = have.slice(); have[0] = have[1] = '';
  const bytes = 4 * N * N, anis = U.tC.value.anisotropy || U.tD.value.anisotropy;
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
// The anisotropy the preset asks for, on the resident arrays. three re-reads the flag on the next
// upload and the texture unit applies it to every later draw, so no layer is fetched again.
// size is capped at TEX_MAX. A caller that names anis -- the game does, with this.q.anis at
// js/main.js:111 -- also updates the resident arrays through setAnis, because three re-reads the
// flag on the next upload. A caller that does not name it must leave the arrays alone: the bare
// loadSurfaces(512) is how tests and callers retry a missing layer, and applying a default there
// would re-upload both arrays and replace their WebGL handles. tests/browser/surfaces.mjs reads
// those handles back to prove nothing was reallocated, so that default turned it red. A fresh
// load still uses 4 when no anis is named, as it always did. An anisotropy this context cannot
// apply is never stored (see anisOf). Called again while a load runs, it waits for that load and
// then looks again, so a size asked for mid-load is honoured and never dropped.
export function loadSurfaces(size,onStep,anis) {
  watchRestore();
  const named=anis!=null;
  if (loading) return loading.catch(()=>{}).then(()=>loadSurfaces(size,onStep,anis));
  const run=async()=>{
    if (!missing.size && !request && U.tLeaf.value!==leaf) {
      // Loaded already. A caller that names a size or an anisotropy (the game names both on every
      // world load: this.q.tex||1024 and this.q.anis) changes the arrays only where they differ,
      // and the size is capped at TEX_MAX like the first load's.
      if (named || size!=null) resize(texSize(size),named?anisSize(anis):null);
      return;
    }
    // Layers are missing, and a retry must not change what is in place: the bare loadSurfaces(512)
    // that tests and callers use only fetches what failed. So the size is the arrays' own unless
    // this is the first load, and the anisotropy is the named one, else the arrays', else the 4 a
    // first load has always had.
    const first=U.tC.value===color, N=first?texSize(size):U.tC.value.image.width;
    const a=named?anisSize(anis):first?4:U.tC.value.anisotropy;
    await load(N,onStep,a);
  };
  const q=loading=run();
  const done=()=>{ if (loading===q) loading=null; };
  q.then(done,done);
  return q;
}
