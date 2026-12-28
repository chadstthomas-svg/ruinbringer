// Real places: mountains from satellite elevation data, street plans and buildings from OpenStreetMap, and
// textured street furniture. Everything here is optional: if a file is missing the generated version is used.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp } from './util.js';
import { image } from './surfaces.js';

// Elevation patches, 10.8 km across, by climate: file, latitude, longitude.
const LAND = {
  temperate: [[5396, 42, 2], [5969, 43, -121], [3138, 41, 24], [1252, 43, 19]], frozen: [[337, 49, 85], [2098, 48, 138], [5630, 50, -121], [5357, 59, 116]], glacial: [[1661, -50, -71], [212, 32, 82], [2945, 35, 91], [1267, 59, 114]], overgrown: [[948, 22, 99], [855, -7, 145], [3108, 30, 109], [4585, 22, 83]],
  volcanic: [[1981, 8, -84], [5270, -1, 127], [577, 39, 26], [4263, 40, 78]], dunes: [[4841, 35, -6], [4000, 33, 49], [4626, 40, -115], [1924, 38, 46]], canyon: [[213, 42, -114], [4822, 39, -113], [3660, 46, -112], [2229, -25, 30]],
};
// old: how much of the low and middle rise is old masonry. mix: chance of brick, stone, glass for it. left: drives on the left.
const C = (name, old, mix, left) => ({ name, old, mix, left: !!left });
export const CITIES = {
  Barcelona: C('Barcelona', .7, [.3, .6, .1]), Berlin: C('Berlin', .6, [.35, .45, .2]), Buenos_Aires: C('Buenos Aires', .6, [.35, .5, .15]), Chicago: C('Chicago', .35, [.45, .25, .3]), London: C('London', .65, [.55, .3, .15], true), Los_Angeles: C('Los Angeles', .2, [.25, .4, .35]), Melbourne: C('Melbourne', .35, [.4, .3, .3], true), Mexico_City: C('Mexico City', .55, [.45, .45, .1]), New_York_City: C('New York', .4, [.6, .25, .15]),
  Paris: C('Paris', .85, [.08, .85, .07]), Philadelphia: C('Philadelphia', .5, [.7, .2, .1]), Rome: C('Rome', .85, [.4, .58, .02]), Sao_Paulo: C('São Paulo', .35, [.3, .55, .15]), Shanghai: C('Shanghai', .35, [.35, .4, .25]), Sydney: C('Sydney', .35, [.45, .3, .25], true), Tokyo: C('Tokyo', .15, [.2, .5, .3], true), Toronto: C('Toronto', .35, [.5, .2, .3]),
};
export const coord = l => `${Math.abs(l.lat)}°${l.lat < 0 ? 'S' : 'N'} ${Math.abs(l.lon)}°${l.lon < 0 ? 'W' : 'E'}`;

// Heights 0..1 over a patch, read smoothly so the 8-bit steps never show. u, v in pixels (30 m each).
async function land(key, seed) {
  const l = LAND[key] || LAND.volcanic, [id, lat, lon] = l[Math.abs(seed) % l.length], im = await image(`land/${id}.jpg`), n = im.width, x = new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); im.close();
  const p = x.getImageData(0, 0, n, n).data, d = new Float32Array(n * n); for (let i = 0; i < d.length; i++) d[i] = p[i * 4] / 255;
  const wt = t => [(1 - t) ** 3 / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, t * t * t / 6];
  const at = (u, v) => { u = clamp(u, 1, n - 3); v = clamp(v, 1, n - 3); const i = u | 0, j = v | 0, a = wt(u - i), b = wt(v - j); let s = 0; for (let k = 0; k < 4; k++) for (let m = 0; m < 4; m++) s += d[(j + k - 1) * n + i + m - 1] * a[m] * b[k]; return s; };
  return { id, lat, lon, n, at };
}

// ---------- streets ----------
export const RN = 1024, RT = 1280 / RN;
// Street plan: for every point of the map the distance to the kerb (below 0 is road), the signed distance to the
// centre line, how far along the street it is, and how far it is from the crossing at the nearer end.
async function city(key) {
  const f = await fetch(`city/${key}.json`); if (!f.ok) throw new Error('city ' + f.status); const j = await f.json(), info = CITIES[key];
  const streets = j.s.map(l => { const p = []; for (let i = 1; i < l.length; i += 2) p.push([l[i], l[i + 1]]); const c = [0]; for (let i = 1; i < p.length; i++) c.push(c[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return { w: l[0], p, c, L: c[c.length - 1], e: [-99, -99], links: [0, 0] }; }).filter(s => s.L > 8);
  // which ends meet other streets, and how wide is what they meet
  const ends = streets.flatMap((s, i) => [[s.p[0], i, 0], [s.p[s.p.length - 1], i, 1]]); for (const [p, i, k] of ends) { let n = 0, w = 0; for (const [q, m, h] of ends) if ((m !== i || h !== k) && Math.hypot(p[0] - q[0], p[1] - q[1]) < 13) { n++; w = Math.max(w, streets[m].w); } streets[i].links[k] = n; if (n > 1) streets[i].e[k] = w; }
  const N = RN, F = new Float32Array(N * N * 4), best = new Float32Array(N * N).fill(1e3), t = new Float32Array(N * N).fill(1e3), px = new Float32Array(N * N * 2); for (let i = 0; i < N * N; i++) F[i * 4] = F[i * 4 + 1] = F[i * 4 + 3] = 40;
  for (const s of streets) {
    const seen = [], R = s.w + 9; for (let k = 1; k < s.p.length; k++) {
      const [x0, z0] = s.p[k - 1], [x1, z1] = s.p[k], dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1, l = Math.sqrt(l2), g = v => clamp(Math.floor((v + 640) / RT), 0, N - 1);
      for (let b = g(Math.min(z0, z1) - R); b <= g(Math.max(z0, z1) + R); b++) for (let a = g(Math.min(x0, x1) - R); a <= g(Math.max(x0, x1) + R); a++) {
        const x = (a + .5) * RT - 640 - x0, z = (b + .5) * RT - 640 - z0, h = clamp((x * dx + z * dz) / l2), d = Math.hypot(x - dx * h, z - dz * h); if (d > R) continue; const o = b * N + a; if (d < t[o]) { if (t[o] === 1e3) seen.push(o); t[o] = d; px[o * 2] = (x * dz - z * dx) / l; px[o * 2 + 1] = s.c[k - 1] + h * l; }
      }
    }
    for (const o of seen) { // rounded corners where two streets meet
      const d = t[o] - s.w, old = F[o * 4], h = Math.max(5 - Math.abs(d - old), 0) / 5; F[o * 4] = old === 40 ? d : Math.min(d, old) - h * h * 1.25; if (d < best[o]) { best[o] = d; const run = px[o * 2 + 1]; F[o * 4 + 1] = px[o * 2]; F[o * 4 + 2] = run; F[o * 4 + 3] = Math.min(run - s.e[0], s.L - run - s.e[1]); } t[o] = 1e3;
    }
  }
  const at = (x, z) => { const i = clamp(Math.floor((x + 640) / RT), 0, N - 1), k = clamp(Math.floor((z + 640) / RT), 0, N - 1); return F[(k * N + i) * 4]; };
  // walk every street: f(x, z, dirx, dirz, street, run, distance to the crossing)
  const walk = (step, f, off = step / 2) => { for (const s of streets) for (let r = off; r < s.L; r += step) { let k = 1; while (k < s.c.length - 1 && s.c[k] < r) k++; const l = s.c[k] - s.c[k - 1] || 1, h = (r - s.c[k - 1]) / l, a = s.p[k - 1], b = s.p[k]; f(a[0] + (b[0] - a[0]) * h, a[1] + (b[1] - a[1]) * h, (b[0] - a[0]) / l, (b[1] - a[1]) / l, s, r, Math.min(r - s.e[0], s.L - r - s.e[1])); } };
  // buildings, pulled back from the kerb where the traced street needs more room
  const boxes = []; for (let n = 0; n < j.b.length; n += 5) {
    let [i, k, w, d, h] = j.b.slice(n, n + 5); const bad = (x0, z0, x1, z1) => { const m = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 2.5)); for (let q = 0; q <= m; q++) if (at(x0 + (x1 - x0) * q / m, z0 + (z1 - z0) * q / m) < 2.2) return true; return false; };
    for (let g = 0; g < 8 && w > 1 && d > 1; g++) { const x0 = i * 5 - 640, z0 = k * 5 - 640, x1 = x0 + w * 5, z1 = z0 + d * 5, c = [bad(x0, z0, x0, z1), bad(x1, z0, x1, z1), bad(x0, z0, x1, z0), bad(x0, z1, x1, z1)]; if (!c.some(Boolean)) break; const s = c[0] + c[1] >= c[2] + c[3] ? (c[0] ? 0 : 1) : (c[2] ? 2 : 3); if (s === 0) { i++; w--; } else if (s === 1) w--; else if (s === 2) { k++; d--; } else d--; }
    if (w > 1 && d > 1) boxes.push({ i, k, w, d, h, x: (i + w / 2) * 5 - 640, z: (k + d / 2) * 5 - 640 });
  }
  const green = new Uint8Array(256 * 256); { let o = 0, v = 0; for (const n of j.g) { if (v) green.fill(1, o, o + n); o += n; v ^= 1; } }
  // wide open ground far from any street or house turns to grass, too
  const far = new Float32Array(256 * 256).fill(99); for (const b of boxes) for (let k = 0; k < b.d; k++) far.fill(0, (b.k + k) * 256 + b.i, (b.k + k) * 256 + b.i + b.w); for (let k = 0; k < 256; k++) for (let i = 0; i < 256; i++) if (at(i * 5 - 637.5, k * 5 - 637.5) < 5) far[k * 256 + i] = 0;
  const pass = (a, b) => { for (let y = a; y !== b; y += Math.sign(b - a)) for (let x = a; x !== b; x += Math.sign(b - a)) { const o = y * 256 + x, s = a ? 1 : -1; far[o] = Math.min(far[o], (x + s >= 0 && x + s < 256 ? far[o + s] : 99) + 1, (y + s >= 0 && y + s < 256 ? far[o + s * 256] : 99) + 1); } }; pass(0, 256); pass(255, -1); for (let o = 0; o < far.length; o++) if (far[o] > 5) green[o] = 1;
  return { key, ...info, streets, boxes, green, F, at, walk, utilityLinks: j.utilityLinks, tex() { const T = new THREE.DataTexture(F, N, N, THREE.RGBAFormat, THREE.FloatType); T.magFilter = T.minFilter = THREE.LinearFilter; T.needsUpdate = true; return T; } };
}

// ---------- street furniture ----------
// at: distance from the kerb. w: how common. m: tonnes. turn: which way its front points. lie: long side runs along z.
export const KIT = {
  bench_3a256fd5: { at: 3.2, w: 9, m: .06, wood: 1, park: 3 }, bench_9ad720ea: { turn: Math.PI, at: 3.2, w: 8, m: .08, wood: 1, park: 3 }, trash_bin_558210e4: { at: 1, w: 10, m: .03, park: 1 }, trash_bin_5d3851ec: { at: 1, w: 10, m: .03 }, vending_machine_7ce5f0c1: { turn: Math.PI, at: 3.7, w: 7, m: .3 }, telephone_booth_195c84cd: { at: 1.3, w: 3, m: .3, big: 1 }, dumpster_23f0a1c5: { at: 3.3, w: 6, m: .4, big: 1 }, dumpster_55cf7da2: { at: 3.3, w: 6, m: .5, lie: 1, big: 1 }, advertising_board_dc09459f: { at: 2.6, w: 6, m: .02 }, postbox_5df87772: { at: 1, w: 4, m: .1 },
  bus_shelter_367bdb5c: { turn: Math.PI, at: 2.7, w: 3, m: 1, big: 1 }, bus_shelter_2d5af69b: { turn: Math.PI, at: 2.7, w: 3, m: .8, big: 1 }, newspaper_stand_dabb692d: { at: 1, w: 7, m: .06 }, parking_meter_a1932b57: { at: .6, w: 12, m: .04 }, street_cabinet_386c6c83: { at: 3.9, w: 7, m: .15 }, street_food_stall_6b858d55: { at: 3, w: 3, m: .3, big: 1 }, kiosk_cb8ef019: { at: 3.2, w: 3, m: .6, big: 1 }, food_truck_79769044: { at: -1.5, w: 2.5, m: 3, lie: 1, big: 1, boom: 1, park: .7 }, bicycle_89fe9b1c: { at: .9, w: 8, m: .02, lie: 1 }, motorcycle_13771fe5: { at: .9, w: 5, m: .2, lie: 1, boom: 1 }, scooter_91b031e0: { at: .9, w: 6, m: .12, lie: 1 },
  barrel_or_bucket_c43874da: { at: 3.8, w: 4, m: .12, boom: 1 }, barrel_or_bucket_c9c50046: { at: 3.8, w: 5, m: .04, wood: 1 }, sunshade_184eb162: { at: 3, w: 3, m: .1, park: 2, big: 1 }, picnic_table_56cd826c: { park: 3, m: .08, wood: 1 },
  traffic_cone_61a7ee4d: { m: .01, works: 1 }, traffic_cone_486f76bf: { m: .04, works: 1 }, jersey_barrier_7c820e71: { m: 1.2, works: 1 }, jersey_barrier_250e8eea: { m: .9, works: 1 }, traffic_barricade_0fe3cc82: { m: .1, works: 1 }, fire_hydrant_e4f1c395: { m: .2 },
};
let kit = null;
async function street() {
  const [j, im] = await Promise.all([fetch('street/props.json').then(r => { if (!r.ok) throw new Error('street ' + r.status); return r.json(); }), image('street/atlas.jpg')]);
  const map = new THREE.Texture(im); map.colorSpace = THREE.SRGBColorSpace; map.flipY = false; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.anisotropy = 4; map.needsUpdate = true;
  const b = Uint8Array.from(atob(j.data), c => c.charCodeAt(0)).buffer, geo = {}, size = {};
  for (const [k, [o, nv, ni, s, sz]] of Object.entries(j.parts)) {
    const P = new Int16Array(b, o, nv * 3), T = new Uint16Array(b, o + nv * 6, nv * 2), I = new Uint16Array(b, o + nv * 10, ni), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P, v => v / 32000 * s), 3)); g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(T, v => v / 65535), 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(I), 1)); geo[k] = toCreasedNormals(g, .7); size[k] = sz;
  }
  return { geo, size, map };
}
const soft = p => p.catch(e => { console.warn('Using the generated version:', e.message || e); return null; });
// Everything one world needs. Never fails: what cannot be read comes back as null.
export async function gather(sc, seed) {
  const s = seed | 0; if (!kit) kit = soft(street()).then(v => { if (!v) kit = null; return v; });
  const [l, c, k] = await Promise.all([soft(land(sc.kind === 'alien' ? 'volcanic' : sc.biome || 'temperate', s)), sc.city ? soft(city(sc.city)) : null, sc.kind === 'city' ? kit : null]); return { land: l, city: c, kit: k };
}
