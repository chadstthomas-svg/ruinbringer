// Photographic and baked surface textures, packed into two texture arrays that every shader reads.
import * as THREE from 'three';
import { U } from './util.js';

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

const blank = srgb => { const t = new THREE.DataArrayTexture(new Uint8Array(4 * LAYERS.length).fill(srgb ? 160 : 128), 1, 1, LAYERS.length); t.needsUpdate = true; return t; };
U.uAV = { value: [new THREE.Vector3(.08, .11, .03), new THREE.Vector3(.16, .15, .13)] };
U.tC = { value: blank(true) }; U.tD = { value: blank(false) }; { const t = new THREE.DataTexture(new Uint8Array([90, 120, 50, 255]), 1, 1); t.needsUpdate = true; U.tLeaf = { value: t }; }

export const image = async src => {
  try { const r = await fetch(src); if (!r.ok) throw new Error(src + ' ' + r.status); return await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); }
  catch { const m = new Image(); m.crossOrigin = 'anonymous'; m.src = src; await m.decode(); return createImageBitmap(m, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); } // where direct reads are blocked
};
// Read one surface into a slice: colour + roughness, slope + occlusion.
function slice(a, b, N, C, D, o) {
  const cv = new OffscreenCanvas(N, N), cx = cv.getContext('2d', { willReadFrequently: true }), dv = new OffscreenCanvas(N * 2, N * 2), dx = dv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(a, 0, 0, N, N); dx.drawImage(b, 0, 0, N * 2, N * 2); a.close(); b.close(); const p = cx.getImageData(0, 0, N, N).data, q = dx.getImageData(0, 0, N * 2, N * 2).data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const s = (y * N + x) * 4, t = o + s, u = (y * 2 * N + x) * 4, v = ((y + N) * 2 * N + x) * 4;
    C[t] = p[s]; C[t + 1] = p[s + 1]; C[t + 2] = p[s + 2]; C[t + 3] = q[v]; D[t] = q[u]; D[t + 1] = q[u + N * 4]; D[t + 2] = q[v + N * 4]; D[t + 3] = 255;
  }
}
const pair = l => Promise.all([image(`tex/${l}_c.jpg`), image(`tex/${l}_d.jpg`)]);
// Swap the two natural layers: what grows or lies on the ground here, and what rock is underneath.
let have = ['', ''];
export async function setNature(renderer, nat, rock) {
  await done; if (!done || U.tC.value.image.width < 2) return; const N = U.tC.value.image.width;
  for (const [k, name] of [nat, rock].entries()) {
    if (have[k] === name) continue; try {
      const [a, b] = await pair(name), C = new Uint8Array(N * N * 4), D = new Uint8Array(N * N * 4); slice(a, b, N, C, D, 0); const m = [0, 0, 0]; for (let i = 0; i < C.length; i += 64) for (let c = 0; c < 3; c++) m[c] += (C[i + c] / 255) ** 2.2; U.uAV.value[k].fromArray(m.map(v => Math.max(.004, v / (C.length / 64))));
      for (const [d, dst] of [[C, U.tC.value], [D, U.tD.value]]) { const t = new THREE.Data3DTexture(d, N, N, 1); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = dst.colorSpace; t.needsUpdate = true; renderer.copyTextureToTexture(t, dst, null, new THREE.Vector3(0, 0, FIXED + k)); t.dispose(); }
      have[k] = name;
    } catch (e) { console.warn('Ground texture missing: ' + name, e); }
  }
}
let done = null;
export function loadSurfaces(size, onStep, anis = 4) {
  return done || (done = (async () => {
    const N = size, n = LAYERS.length, C = new Uint8Array(N * N * 4 * n), D = new Uint8Array(N * N * 4 * n); let k = 0;
    const files = LAYERS.slice(0, FIXED).map(pair);
    for (let i = 0; i < FIXED; i++) { const [a, b] = await files[i]; slice(a, b, N, C, D, i * N * N * 4); onStep && onStep(++k / FIXED); await new Promise(r => setTimeout(r)); }
    const mk = (d, cs) => { const t = new THREE.DataArrayTexture(d, N, N, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = cs; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = anis; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; }; return t; };
    U.tC.value = mk(C, THREE.SRGBColorSpace); U.tD.value = mk(D, THREE.NoColorSpace);
    const lf = new THREE.Texture(await image('tex/leaf.png')); lf.colorSpace = THREE.SRGBColorSpace; lf.generateMipmaps = true; lf.minFilter = THREE.LinearMipmapLinearFilter; lf.needsUpdate = true; U.tLeaf.value = lf;
  })().catch(e => { console.warn('Surface textures did not load, using plain ones.', e); }));
}
