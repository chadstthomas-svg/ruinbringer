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

// Anisotropy is only real where the driver offers the extension caps.js probes:
// without EXT_texture_filter_anisotropic the arrays record 0 rather than claim a
// filter this context can never apply.
const anisOf = a => detectSync().ext.EXT_texture_filter_anisotropic ? a : 0;
// The two arrays of N texels a layer. Their CPU copy is dropped the moment three has uploaded it,
// so what the game holds on the heap is the two WebGL textures and nothing else.
function arrayTexture(d, N, cs, anis) {
  const t = new THREE.DataArrayTexture(d, N, N, LAYERS.length);
  t.colorSpace = cs;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisOf(anis);
  t.needsUpdate = true;
  t.onUpdate = () => { t.image.data = null; };
  return t;
}
// The anisotropy a caller asks for, on the arrays the game holds. three re-reads the flag on the
// next upload and the texture unit applies it to every later draw, so no layer is fetched again.
function setAnis(a) {
  const want = anisOf(a);
  if (U.tC.value.anisotropy === want && U.tD.value.anisotropy === want) return;
  for (const t of [U.tC.value, U.tD.value]) { t.anisotropy = want; t.needsUpdate = true; }
}
const isPlaceholder = t => t === color || t === detail;
// On the GPU already: its CPU copy was let go when it was uploaded (see arrayTexture).
const uploaded = t => !t.image.data;
const isLost = () => !!globalThis.__game?.renderer?.getContext().isContextLost();
// The fixed layers that are not on the GPU yet.
const freshMissing = () => new Set(Array.from({ length: FIXED }, (_, i) => i));

let loading = null;
// The nature of the world that is loaded, by name, as last handed over.
let have = ['', ''];
// The size a caller has asked for that the arrays in place do not have yet, and the anisotropy
// they are to be sampled with. Set while a size change is being built, and while one waits for a
// lost GPU context to come back.
let wanted = null;
// One draw with these two arrays, and this leaf, bound, in a call of their own, so three uploads
// them and drops their CPU copy before anything else reads their size. Three uploads a texture
// only for a program that samples it, so this needs a scene that holds something drawn with them,
// which is the world's ground and buildings. The first load comes before there is either, and a
// draw that has failed, as it does while the GPU context is lost, leaves the upload pending and the
// copy where it is; so does a page that has no canvas yet, and there the game draws the arrays
// itself once it has one. Returns whether the arrays are on the GPU now.
function settle(arrays) {
  try {
    const g = globalThis.__game;
    if (!g?.pipe?.render) return false;
    const was = [U.tC.value, U.tD.value, U.tLeaf.value], target = g.renderer.getRenderTarget();
    U.tC.value = arrays[0]; U.tD.value = arrays[1];
    g.renderer.setRenderTarget(null);
    try { g.pipe.render(g.scene, g.camera, g.fx); g.pipe.render(g.scene, g.camera, g.fx); }
    finally {
      g.renderer.setRenderTarget(target);
      U.tC.value = was[0]; U.tD.value = was[1]; U.tLeaf.value = was[2];
    }
    return !arrays[0].image.data && !arrays[1].image.data;
  } catch { return false; }
}
// The arrays the game holds are replaced once, complete, so no frame draws with a texture whose
// storage was disposed. The first frame that draws the new ones uploads them and drops their CPU
// copy then (see arrayTexture).
function swapIn(C, D, N, anis) {
  const oldC = U.tC.value, oldD = U.tD.value;
  U.tC.value = arrayTexture(C, N, THREE.SRGBColorSpace, anis); U.tD.value = arrayTexture(D, N, THREE.NoColorSpace, anis);
  if (!isPlaceholder(oldC)) oldC.dispose();
  if (!isPlaceholder(oldD)) oldD.dispose();
}
// Back to neutral arrays of N texels per layer, which never claim to be on the GPU.
function swapOut(N) {
  if (!isPlaceholder(U.tC.value)) U.tC.value.dispose();
  if (!isPlaceholder(U.tD.value)) U.tD.value.dispose();
  const [c, d] = blank(N);
  U.tC.value = c; U.tD.value = d;
}
// Reuse the original GPU arrays after three.js releases their CPU backing.
// This is also the path used for switching a world's two natural surfaces.
let renderer = null;
function upload(i, images, N) {
  const C = new Uint8Array(N * N * 4), D = new Uint8Array(C.length);
  pack(images, N, C, D, 0);
  for (const [d, dst] of [[C, U.tC.value], [D, U.tD.value]]) {
    const t = new THREE.Data3DTexture(d, N, N, 1);
    t.colorSpace = dst.colorSpace;
    try { renderer.copyTextureToTexture(t, dst, null, new THREE.Vector3(0, 0, i)); }
    finally { t.dispose(); }
  }
  return C;
}
// The layers are copied into the arrays on the GPU, and three builds their mip chain in the same
// copy (its array branch runs generateMipmap after the upload); the arrays' own generateMipmaps
// flag only governs their first upload. A context without EXT_texture_filter_anisotropic samples
// these layers without it, like the rest of the arrays.

// One nature layer, read at N texels, put on the GPU as layer FIXED+k of the arrays the game
// holds, and its average colour into slot k of uAV. The two neutral arrays have no storage to
// copy into. An array that has been swapped in and not yet drawn does have: three binds its own
// in the place of one without storage, not of this, and what is copied into it is there when the
// draw that uploads it comes.
async function natureLayer(k, name) {
  const i = FIXED + k, N = U.tC.value.image.width;
  if (N < 2 || isPlaceholder(U.tC.value)) return false;
  const images = await pair(i, name);
  if (!images) return false;
  try {
    const C = upload(i, images, N);
    const m = [0, 0, 0];
    for (let j = 0; j < C.length; j += 64)
      for (let c = 0; c < 3; c++) m[c] += (C[j + c] / 255) ** 2.2;
    U.uAV.value[k].fromArray(m.map(v => Math.max(.004, v / (C.length / 64))));
    return true;
  } catch (e) { console.warn('Ground texture unavailable: ' + name, e); return false; }
}
async function applyNature(names) {
  for (const [k, name] of names.entries()) {
    if (!name || have[k] === name) continue;
    if (await natureLayer(k, name)) have[k] = name;
  }
}
// A world load (js/main.js:122). It waits for a load that is running, which fills the two slots
// itself when it knows the names, and then fetches whatever differs from what is held. A size
// change that was asked for and is not in place yet is built here, at that size, with this world's
// nature in it, instead of being copied into the arrays on their way out.
export async function setNature(r, nat, rock) {
  await loading; // also the load a size change has just started, unless the next line takes that over
  renderer = r;
  const names = [nat, rock];
  if (wanted) return load(wanted.N, null, wanted.anis, names);
  if (U.tC.value.image.width < 2) return;
  // The arrays are copied into here whether or not they have been uploaded yet. Where they have
  // not, the copy is queued behind their upload in the context and is there for the draw that
  // follows: three sends them as the world's ground and buildings first appear in it, and this
  // world is being built at that moment, so they always come first.
  await applyNature(names);
}
// The leaf colour of foliage, fetched once. Returns the texture when it is new, and null when it
// is there already or could not be had. A new one is not given to the game until it is on the GPU
// (see settleLeaf): a texture handed over while the GPU context is lost has no storage, and three
// would never upload it again.
//
// The game binds this leaf only in programs of the world it is about to build, so on the first
// load the draw that carries the arrays to the GPU has nothing in the scene that samples it,
// and it is still without storage after. It is drawn once here instead, by itself, into a
// target of a texel that is let go again at once. Returns whether it is on the GPU.
function settleLeaf(t) {
  try {
    const r = globalThis.__game?.renderer;
    if (!r?.initTexture || !t.image || r.getContext().isContextLost()) return false;
    r.initTexture(t);
    if (!r.properties.get(t).__webglTexture) return false;
    const was = r.getRenderTarget(), rt = new THREE.WebGLRenderTarget(1, 1);
    try {
      const q = new THREE.MeshBasicMaterial({ map: t }), s = new THREE.Scene(), c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
      c.position.z = 1; s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), q));
      r.setRenderTarget(rt); r.render(s, c);
      q.dispose(); s.children[0].geometry.dispose();
    } finally { r.setRenderTarget(was); rt.dispose(); }
    return !t.image.data;
  } catch { return false; }
}
// The game takes this leaf in place of its placeholder, once it is on the GPU.
const handLeaf = t => { U.tLeaf.value = t; leaf.dispose(); };
async function loadLeaf(retry) {
  if (U.tLeaf.value !== leaf) return null;
  try {
    const t = new THREE.Texture(await bitmap('tex/leaf.png', null, retry));
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.needsUpdate = true;
    return t;
  } catch (e) { console.warn('Leaf texture missing', e); return null; }
}
let missing = freshMissing();
// All eighteen layers are read and packed on the CPU, the ones that failed left neutral, and the
// pair goes in place of the one the game held, at the size asked for. They cannot be resampled up
// from what is on the GPU, whose CPU copy was dropped on upload. With no context to draw them,
// the arrays held before stay where they are and the size asked for is kept as wanted.
async function build(N, onStep, anis, nature) {
  const had = { N: U.tC.value.image.width, have: have.slice() }, wasWanted = wanted;
  const bytes = 4 * N * N, C = new Uint8Array(bytes * LAYERS.length), D = new Uint8Array(C.length), left = freshMissing();
  neutral(C, D, 0, C.length);
  const files = Array.from({ length: FIXED }, (_, i) => [i, pair(i, LAYERS[i])]);
  const leafLoading = loadLeaf(true);
  let k = 0;
  for (const [i, file] of files) {
    const images = await file;
    if (images) {
      try { pack(images, N, C, D, i * bytes); left.delete(i); }
      catch (e) { console.warn('Surface unavailable: ' + LAYERS[i], e); }
    }
    onStep?.(++k / files.length);
    await new Promise(r => setTimeout(r));
  }
  // The nature slots take the names this world has, neutral where it has none.
  const names = (nature || had.have).slice(); have = ['', ''];
  swapIn(C, D, N, anis);
  const newLeaf = await leafLoading;
  const drawn = settle([U.tC.value, U.tD.value]);
  // The scene was not there to draw the arrays in, or has nothing in it that samples them. They
  // are whole, so they stay where they are, and the game's next frame uploads them.
  const whole = U.tC.value.image.width === N && !!U.tC.value.image.data && !!U.tD.value.image.data;
  if (!drawn && !whole && globalThis.__game?.pipe?.render && !isLost()) {
    // The draw failed with the context there, which no draw of a bound array does: whatever was
    // held before goes back, and the layers that were read stay listed for the next load.
    swapOut(had.N);
    have = had.have;
    left.forEach(i => missing.add(i));
    wanted = wasWanted || (had.N >= 2 ? { N, anis } : null);
    newLeaf?.dispose();
    return false;
  }
  wanted = null;
  missing = left;
  if (renderer) await applyNature(names);
  // The leaf goes in with the arrays where the scene drew it, and on its own where it did not.
  if (newLeaf) {
    if (drawn) handLeaf(newLeaf);
    else if (whole && settleLeaf(newLeaf)) handLeaf(newLeaf);
    else newLeaf.dispose();
  }
  return drawn;
}
async function load(size, onStep, anis, nature) {
  // Three kinds of load. The first, and every one that builds new arrays, see build(). The other
  // only fetches the layers that failed last time into the arrays already in place: uploaded one
  // by one, because their CPU copy is gone, or packed into it where the draw that was to carry
  // them to the GPU has not happened yet. A size that was asked for and is not in place yet is
  // built as soon as there is a context to draw it, and is kept as wanted until then.
  if (isPlaceholder(U.tC.value) || (size != null && U.tC.value.image.width !== size)) return build(size, onStep, anis, nature);
  if (wanted && U.tC.value.image.width !== wanted.N) {
    if (isLost()) {
      if (anis != null) wanted.anis = anis;
      return;
    }
    return build(wanted.N, onStep, wanted.anis, nature);
  }
  const N = U.tC.value.image.width, C = U.tC.value.image.data, D = U.tD.value.image.data;
  const files = [...missing].map(i => [i, pair(i, LAYERS[i])]);
  const leafLoading = loadLeaf(true);
  let k = 0;
  for (const [i, file] of files) {
    const images = await file;
    if (images) {
      try {
        if (C && D) pack(images, N, C, D, i * 4 * N * N);
        else upload(i, images, N);
        missing.delete(i);
      } catch (e) { console.warn('Surface unavailable: ' + LAYERS[i], e); }
    }
    onStep?.(++k / files.length);
    await new Promise(r => setTimeout(r));
  }
  // The leaf was missing, or layers were packed and are not on the GPU yet. The arrays are
  // brought in by one draw; layers uploaded one by one are already there. The leaf does not need
  // the scene for its own (see settleLeaf).
  const newLeaf = await leafLoading;
  if (newLeaf || (C && D && missing.size < files.length)) {
    const drawn = C && D && settle([U.tC.value, U.tD.value]);
    if (newLeaf) {
      if (drawn || (!isLost() && settleLeaf(newLeaf))) handLeaf(newLeaf);
      else newLeaf.dispose();
    }
  }
}
// A GPU context restore throws the arrays away: their CPU copy was dropped on
// upload (see arrayTexture) and loadSurfaces would no-op on the caches below.
// Rebuild every layer from source instead, keeping the size, the filter and the
// two nature slots. A nature slot is filled with the name last handed over (see
// setNature), or stays neutral where there is none. A size change that was
// waiting when the context went is dropped: what comes back is what was there.
export async function reloadSurfaces() {
  const lost = isLost();
  const N = Math.max(U.tC.value.image.width, U.tD.value.image.width, wanted ? wanted.N : 0);
  if (N < 2) return;
  loading = null; // a load marker from before the loss no longer describes anything
  const waiting = lost ? null : wanted;
  wanted = null;
  const nature = have.slice(); have = ['', ''];
  const bytes = 4 * N * N, anis = waiting ? waiting.anis : U.tC.value.anisotropy || U.tD.value.anisotropy;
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
  swapIn(C, D, N, anis);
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
// size is capped at TEX_MAX (512), whatever the caller asks for. The game passes this.q.tex||1024
// on every world load (js/main.js:111), which is no longer the size allocated: both arrays are
// TEX_MAX a layer on every preset, and two of them are TEX_BUDGET bytes.
//
// A caller that names anis -- the game does, with this.q.anis -- also updates the resident arrays
// through setAnis, because three re-reads the flag on the next upload. A caller that does not name
// it must leave the arrays alone: the bare loadSurfaces(512) is how tests and callers retry a
// missing layer, and applying a default there would re-upload both arrays and replace their WebGL
// handles. tests/browser/surfaces.mjs reads those handles back to prove nothing was reallocated,
// so that default turned it red. A fresh load still uses 4 when no anis is named, as it always
// did. An anisotropy this context cannot apply is never stored (see anisOf). Called again while a
// load runs, it waits for that load and then looks again, so a size asked for mid-load is honoured
// and never dropped. What the promise settles with is the arrays as they are when it resolves.
export function loadSurfaces(size, onStep, anis) {
  watchRestore();
  const named = anis != null;
  if (loading) return loading.catch(() => { }).then(() => loadSurfaces(size, onStep, anis));
  const run = async () => {
    if (!missing.size) {
      // Loaded already. A caller that names a size or an anisotropy (the game names both on every
      // world load: this.q.tex||1024 and this.q.anis) changes the arrays only where they differ,
      // and the size is capped at TEX_MAX like the first load's. With the context lost the arrays
      // cannot be built, so the size is kept as wanted for the next call that can build them.
      // A caller that names no size and has nothing to retry asks for the arrays as the game
      // would load them now, which is TEX_MAX: a smaller array an earlier caller asked for goes
      // back to the budget. With a layer missing the same call is the retry it always was, and
      // keeps the size in place. Only a caller that names anis changes the filter.
      const N = size == null ? (missing.size ? null : TEX_MAX) : texSize(size);
      if (N != null && U.tC.value.image.width !== N) {
        if (isLost()) {
          wanted = { N, anis: named ? anisSize(anis) : U.tC.value.anisotropy };
          return;
        }
        await load(N, onStep, named ? anisSize(anis) : U.tC.value.anisotropy);
        return;
      }
      if (named) setAnis(anisSize(anis));
      return;
    }
    // The size is the one waiting, else the caller's unless this is the first load, and the
    // anisotropy is the named one, else the one waiting, else a first load's 4, else the arrays'.
    // A retry -- the bare loadSurfaces(512) that tests and callers use -- keeps the size and the
    // filter in place and only fetches what failed.
    const first = isPlaceholder(U.tC.value);
    const N = wanted ? wanted.N : first ? texSize(size) : U.tC.value.image.width;
    const a = named ? anisSize(anis) : wanted ? wanted.anis : first ? 4 : U.tC.value.anisotropy;
    await load(N, onStep, a);
  };
  const q = loading = run();
  const done = () => { if (loading === q) loading = null; };
  q.then(done, done);
  return q;
}
