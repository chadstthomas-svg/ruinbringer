// The modelled bodies: nine fighters, each with a body and the parts its three forms add. They are baked
// ahead of time (see bake() in devtools.js) and stored small: every number in as few bits as the eye needs,
// written as differences from its neighbour, one plane per byte, then deflated and
// written as text inside a JSON file, which every host serves.
import * as THREE from 'three';
import { BONES, geometry, growth, setLevels } from './titans.js';
import { simplify } from './crowd.js';

export const WIDE = { position: 3, aRoot: 3, normal: 2, color: 3, aGlow: 1, aBake: 4, skinIndex: 4, skinWeight: 4 };
const NAMES = ['Body', 'I', 'II', 'III', 'Rival', 'King'], half = THREE.DataUtils.toHalfFloat;

// ---------- reading one file ----------
export function decode(buf, key) {
  const n0 = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n0))), B = new Uint8Array(buf, 4 + n0);
  if (head.key !== key || head.bones !== BONES.join()) throw Error('Wrong skeleton: ' + key); let at = 0;
  const plane2 = n => { const o = new Uint16Array(n), lo = at, hi = at + n; let v = 0; for (let i = 0; i < n; i++) o[i] = v = (v + (B[lo + i] | B[hi + i] << 8)) & 65535; at += n * 2; return o; };
  const plane1 = n => { const o = new Uint8Array(n); let v = 0; for (let i = 0; i < n; i++) o[i] = v = (v + B[at + i]) & 255; at += n; return o; };
  return head.parts.map((p, pi) => {
    const g = new THREE.BufferGeometry(), n = p.n; g.name = key + ' ' + NAMES[pi];
    for (const k of p.has) {
      const w = WIDE[k], R = p.range[k];
      if (k === 'normal') { const x = plane2(n), y = plane2(n), d = new Int16Array(n * 4); for (let i = 0; i < n; i++) { let a = x[i] / 2047.5 - 1, b = y[i] / 2047.5 - 1; const c = 1 - Math.abs(a) - Math.abs(b), t = Math.max(-c, 0); a += a >= 0 ? -t : t; b += b >= 0 ? -t : t; const l = 32767 / Math.hypot(a, b, c); d[i * 4] = a * l; d[i * 4 + 1] = b * l; d[i * 4 + 2] = c * l; } g.setAttribute(k, new THREE.BufferAttribute(d, 4, true)); }
      else if (k === 'skinIndex' || k === 'skinWeight') { const d = new Uint8Array(n * 4); for (let c = 0; c < 4; c++) { const s = plane1(n); for (let i = 0; i < n; i++) d[i * 4 + c] = s[i]; } g.setAttribute(k, new THREE.BufferAttribute(d, 4, k === 'skinWeight')); }
      else if (k === 'color') { const d = new Uint16Array(n * 4).fill(65535), m = R[0][1]; if (m > 1) { const f = new Float32Array(n * 3); for (let c = 0; c < 3; c++) { const s = plane2(n); for (let i = 0; i < n; i++) f[i * 3 + c] = (s[i] / 4095) ** 2 * m; } g.setAttribute(k, new THREE.BufferAttribute(f, 3)); } else { for (let c = 0; c < 3; c++) { const s = plane2(n); for (let i = 0; i < n; i++) d[i * 4 + c] = (s[i] / 4095) ** 2 * m * 65535; } g.setAttribute(k, new THREE.BufferAttribute(d, 4, true)); } }
      else { const f = new Float32Array(n * w), top = k === 'aBake' || k === 'aGlow' ? 4095 : 65535; for (let c = 0; c < w; c++) { const s = plane2(n), [a, b] = R[c], q = (b - a) / top; for (let i = 0; i < n; i++) f[i * w + c] = a + s[i] * q; } if (k === 'aBake') { const h = new Uint16Array(n * 4); for (let i = 0; i < h.length; i++) h[i] = half(f[i]); g.setAttribute(k, new THREE.Float16BufferAttribute(h, 4)); } else g.setAttribute(k, new THREE.BufferAttribute(f, w)); }
    }
    const m = p.i, I = n > 65535 ? new Uint32Array(m) : new Uint16Array(m), a = at, b = at + m, c = at + 2 * m; let v = 0; for (let i = 0; i < m; i++) { const z = B[a + i] | B[b + i] << 8 | B[c + i] << 16; v += (z >>> 1) ^ -(z & 1); I[i] = v; } at += m * 3; g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
  });
}

// ---------- fetching only who is needed ----------
const sets = new Map(), asked = new Map(); let near = false;
// High keeps the full model for close-ups. The other settings start one step lighter, which is still finer than what the game could sculpt on the spot.
export function loadCast(key, quality) {
  near = quality === 'high'; if (new URLSearchParams(location.search).get('cast') === 'stock') return Promise.resolve();
  if (!asked.has(key)) asked.set(key, (async () => {
    try {
      const r = await fetch(new URL(`../cast/${key}.json`, import.meta.url)); if (!r.ok) throw Error(r.status);
      const full = decode(await new Response(new Blob([Uint8Array.from(atob((await r.json()).deflate64), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(), key), mid = [];
      for (const g of full) { const m = simplify(g, .5), l = simplify(m, 1.05); setLevels(g, [g, m, l]); setLevels(m, [m, m, l]); mid.push(m); await new Promise(r => setTimeout(r)); } sets.set(key, { full, mid });
    } catch (e) { asked.delete(key); console.warn('No baked model for ' + key + ', sculpting it here instead.', e); }
  })()); return asked.get(key);
}
const part = (key, i) => { const s = sets.get(key); return s && s[near ? 'full' : 'mid'][i]; };
export const castBase = key => part(key, 0) || geometry(key);
export const castLayer = (key, n) => part(key, n) || growth(key, n);
// Rivals wear shoulder fins and the Hollow King an open crown, so both can be told apart once everyone is glowing.
export function markOpponent(body, tint) {
  const slot = tint === 0xe9e4ff ? 5 : [0xff4a1c, 0x3dff8a, 0xff2e63].includes(tint) ? 4 : 0, g = slot && part(body.key, slot); if (!g) return;
  const m = new THREE.SkinnedMesh(g, body.mesh.material); m.castShadow = m.receiveShadow = true; body.level(m); body.mesh.add(m); m.bind(body.mesh.skeleton, body.mesh.bindMatrix); body.badge = m;
}
