// Lighting that skips work nobody can see. Changes three.js's own light loop, so every material benefits.
import * as THREE from 'three';
import { U } from './util.js';

const C = THREE.ShaderChunk, HIT = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
function swap(chunk, from, to) { if (C[chunk].includes(from)) C[chunk] = C[chunk].replace(from, () => to); else console.warn('Lighting shortcut not applied to', chunk); }
// Lamps that are off, out of range or behind the surface
swap('lights_fragment_begin', 'getPointLightInfo( pointLight, geometryPosition, directLight );', 'toL = pointLight.position - geometryPosition; if ( pointLight.color.r + pointLight.color.g + pointLight.color.b > 0.0 && dot( toL, toL ) < pointLight.distance * pointLight.distance && dot( toL, geometryNormal ) > 0.0 ) { getPointLightInfo( pointLight, geometryPosition, directLight );');
swap('lights_fragment_begin', 'PointLight pointLight;', 'PointLight pointLight; vec3 toL;');
{ const s = C.lights_fragment_begin, i = s.indexOf('getPointLightInfo'), j = s.indexOf(HIT, i); if (i > 0 && j > i) C.lights_fragment_begin = s.slice(0, j) + HIT + ' }' + s.slice(j + HIT.length); }
// Walls facing away from the sun need no shadow lookup
{ const s = C.lights_fragment_begin, a = 'getDirectionalLightInfo( directionalLight, directLight );', i = s.indexOf(a), j = s.indexOf(HIT, i); if (i > 0 && j > i) C.lights_fragment_begin = s.slice(0, i) + a + ' if ( dot( geometryNormal, directLight.direction ) > 0.0 ) {' + s.slice(i + a.length, j) + HIT + ' }' + s.slice(j + HIT.length); }
// On rough surfaces a reflection is only a blur of the light already gathered from that side
swap('lights_fragment_maps', 'vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', 'vec3 iblRadiance; if ( material.roughness > 0.8 && metalnessFactor < 0.3 ) iblRadiance = iblIrradiance * RECIPROCAL_PI; else iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );');

// ---------- baked street light ----------
// A small map of how much sky each spot can see and how tall its surroundings are. Deep streets sit in shade; it is baked again, a slice at a time, when buildings fall.
const N = 128, HALF = 640, STEP = HALF * 2 / N, DIRS = Array.from({ length: 12 }, (_, i) => [Math.cos(i * Math.PI / 6 + .13), Math.sin(i * Math.PI / 6 + .13)]);
// The cells looked at from each spot, as whole-cell offsets: nine steps along each direction.
const REACH = 9, NEAR = new Int8Array(DIRS.flatMap(([cx, cz]) => Array.from({ length: REACH }, (_, i) => [Math.round(cx * (i + 1)), Math.round(cz * (i + 1))]).flat()));
U.tSkyMap = { value: null }; U.uSkyMap = { value: 0 };
export class StreetLight {
  constructor(W) {
    this.W = W; this.h = new Float32Array(N * N); this.d = new Uint8Array(N * N * 4); this.t = new THREE.DataTexture(this.d, N, N); this.t.magFilter = this.t.minFilter = THREE.LinearFilter; this.row = this.end = N; this.xa = 0; this.xb = N; this.was = new Float32Array(N * N); this.seen = 0; U.tSkyMap.value = this.t; U.uSkyMap.value = W.kind === 'city' || W.kind === undefined ? 1 : 0; this.heights(); this.bake(0, N);
  }
  heights() { const h = this.h.fill(0); for (const b of this.W.buildings) if (!b.down) for (const v of b.vols) { if (v.alive < v.n0 * .4 || v.hide) continue; const x0 = Math.max(0, Math.floor((v.x - v.W / 2 + HALF) / STEP + .5)), x1 = Math.min(N - 1, Math.floor((v.x + v.W / 2 + HALF) / STEP - .5)), z0 = Math.max(0, Math.floor((v.z - v.D / 2 + HALF) / STEP + .5)), z1 = Math.min(N - 1, Math.floor((v.z + v.D / 2 + HALF) / STEP - .5)), t = v.y + v.H; for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (t > h[z * N + x]) h[z * N + x] = t; } }
  bake(a, b, xa = 0, xb = N) {
    const { h, d } = this; for (let z = a; z < b; z++) for (let x = xa; x < xb; x++) {
      let open = 0, tall = 0, w = 0; for (let n = 0; n < NEAR.length; n += REACH * 2) { let m = 0, top = 0; for (let s = 1; s <= REACH; s++) { const i = x + NEAR[n + s * 2 - 2], k = z + NEAR[n + s * 2 - 1]; if (i < 0 || k < 0 || i >= N || k >= N) break; const q = h[k * N + i], e = q / (s * STEP); if (e > m) { m = e; top = q; } } const c = 1 / (1 + m * m); open += c; tall += top * (1 - c); w += 1 - c; }
      const o = (z * N + x) * 4; d[o] = open / DIRS.length * 255; d[o + 1] = Math.min(255, w > 0 ? tall / w : 0); d[o + 3] = 255;
    } this.t.needsUpdate = true;
  }
  // A fallen building only changes what is seen within REACH cells of it, so only
  // that box is baked again, a few rows a frame.
  step() {
    if (this.row < this.end) { const a = this.row; this.row = Math.min(this.end, a + 8); this.bake(a, this.row, this.xa, this.xb); return; }
    if (this.W.levelled === this.seen) return;
    this.seen = this.W.levelled; const old = this.was, h = this.h; old.set(h); this.heights();
    let x0 = N, x1 = -1, z0 = N, z1 = -1; for (let z = 0, i = 0; z < N; z++) for (let x = 0; x < N; x++, i++) if (h[i] !== old[i]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; z1 = z; }
    if (x1 < 0) return;
    this.xa = Math.max(0, x0 - REACH); this.xb = Math.min(N, x1 + REACH + 1); this.row = Math.max(0, z0 - REACH); this.end = Math.min(N, z1 + REACH + 1);
  }
  dispose() { this.t.dispose(); U.uSkyMap.value = 0; }
}
