// The particle hot loop must keep drawing in the same depth order it always has, and must reuse
// its index and depth buffers instead of building them again every frame.
// node tests/fx-order.mjs .
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {dirname, resolve} from 'node:path';

const script = fileURLToPath(import.meta.url), three = import.meta.resolve('three');
const root = process.argv[2] || resolve(dirname(script), '..');
registerHooks({ resolve(s, c, next) {
  const url = s === 'three' ? three : s.startsWith('three/addons/') ? new URL('../examples/jsm/' + s.slice(13), three).href : null;
  return url ? { url, shortCircuit: true } : next(s, c);
} });
globalThis.location = { search: '' };
const load = name => import(pathToFileURL(resolve(root, 'js', name + '.js')).href);
const T = await import('three'), { FX } = await load('fx'), { rng } = await load('util');
const checks = [];
const check = (name, pass, detail = {}) => checks.push({ name, pass: !!pass, ...detail });

// The loop exactly as it stood before the index buffer in the constructor was put to use: the
// reference the shipped update has to reproduce, byte for byte, so nothing moves in the frame.
function legacy(fx, dt, cam) {
  const p = fx.p, e = fx.e; let n = fx.n;
  for (let i = 0; i < n; i++) {
    const o = i * 16; p[o + 8] += dt; if (p[o + 8] >= p[o + 9]) { n--; if (i !== n) { p.copyWithin(o, n * 16, n * 16 + 16); e.copyWithin(i * 4, n * 4, n * 4 + 4); } i--; continue; }
    const k = Math.exp(-p[o + 10] * dt); p[o + 4] *= k; p[o + 5] = p[o + 5] * k + p[o + 11] * dt; p[o + 6] *= k; p[o] += (p[o + 4] + 1.5 * (p[o + 15] < 2)) * dt; p[o + 1] += p[o + 5] * dt; p[o + 2] += p[o + 6] * dt; p[o + 3] += p[o + 7] * dt * Math.exp(-p[o + 8] * .8) * 1.4; e[i * 4] += e[i * 4 + 1] * dt;
  } fx.n = n;
  const c = cam.position, D = fx.dist, O = [];
  for (let i = 0; i < n; i++) { const o = i * 16; D[i] = (p[o] - c.x) ** 2 + (p[o + 1] - c.y) ** 2 + (p[o + 2] - c.z) ** 2 - (p[o + 15] >= 2 ? 1e7 : 0); O.push(i); }
  O.sort((a, b) => D[b] - D[a]);
  const a0 = fx.a0.array, a1 = fx.a1.array, a2 = fx.a2.array, a3 = fx.a3.array;
  for (let j = 0; j < n; j++) {
    const i = O[j], o = i * 16, q = j * 4, w = i * 4, t = p[o + 8] / p[o + 9], kind = p[o + 15]; a0[q] = p[o]; a0[q + 1] = p[o + 1]; a0[q + 2] = p[o + 2]; a0[q + 3] = p[o + 3];
    const fade = kind >= 2 ? 1 - t * t : Math.min(1, t * 12 + (kind === 1 ? .7 : 0)) * (1 - t) ** 1.1; a1[q] = p[o + 12]; a1[q + 1] = p[o + 13]; a1[q + 2] = p[o + 14]; a1[q + 3] = e[w + 3] * fade; a2[q] = e[w]; a2[q + 1] = kind; a2[q + 2] = t; a2[q + 3] = e[w + 2]; a3[q] = p[o + 4]; a3[q + 1] = p[o + 5]; a3[q + 2] = p[o + 6];
  }
  return O;
}

// Both instances are built from the same seeds, so the only difference between them is which
// update runs. Positions stay well inside ±200 so the 1e7 bias on streaks and glows dominates.
function build(particles, count, seed, still) {
  Math.random = rng(seed);
  const fx = new FX({ particles }); fx.addLights(fx.scene);
  const r = rng(seed + 7);
  for (let i = 0; i < count; i++) {
    const kind = i % 4, x = still ? 12 : (r() - .5) * 200, y = still ? 4 : (r() - .5) * 200, z = still ? -30 : (r() - .5) * 200;
    fx.add(x, y, z, .4 + r() * 9, still ? 0 : (r() - .5) * 20, still ? 0 : r() * 14 - 3, still ? 0 : (r() - .5) * 20, r() * .6, .4 + r() * 5, r() * 2, r() * 4 - 2, r(), r(), r(), .3 + r() * .7, still ? 0 : kind);
  }
  Math.random = rng(seed + 19);
  return fx;
}
const buffers = (fx, n) => [fx.a0.array.slice(0, n * 4), fx.a1.array.slice(0, n * 4), fx.a2.array.slice(0, n * 4), fx.a3.array.slice(0, n * 4)];
const camera = () => { const c = new T.PerspectiveCamera(55, 1.6, .1, 6000); c.position.set(0, 26, 180); return c; };

// Every quality tier, an over-subscribed pool so the eviction path runs, and a full frame run.
for (const [label, particles, count] of [['low', 420, 420], ['medium', 800, 640], ['high', 1300, 1300], ['high overflow', 1300, 1900]]) {
  const seed = 1000 + count, live = build(particles, count, seed), ref = build(particles, count, seed), cam = camera();
  const order = live.order, size = order.length;
  let same = true, frames = 0, moved = 0, worst = 0;
  for (let f = 0; f < 14; f++) {
    const dt = f % 5 === 4 ? .45 : [1 / 30, 1 / 60, 1 / 120][f % 3];
    cam.position.set(Math.sin(f) * 90, 26 + Math.cos(f * .7) * 40, 180 - f * 9);
    const before = live.n; live.update(dt, cam); legacy(ref, dt, cam); frames++;
    if (live.n !== ref.n || live.n !== live.geo.instanceCount || live.mesh.visible !== (live.n > 0)) same = false;
    const A = buffers(live, live.n), B = buffers(ref, ref.n);
    if (live.n !== ref.n || !A.every((a, k) => a.length === B[k].length && a.every((v, i) => Object.is(v, B[k][i])))) same = false;
    if (live.n !== before) moved++;
    worst = Math.max(worst, before - live.n);
    if (live.order !== order || live.order.length !== size) same = false;
  }
  check(label + ' draws the same instance attributes in the same order for ' + frames + ' frames', same, { particles, spawned: count, end: live.n, framesWithDeaths: moved, mostDeaths: worst });
  check(label + ' reuses one Uint16Array index buffer', order instanceof Uint16Array && order.length === particles && live.order === order, { length: order.length });
  // Painter's order: farthest first, streaks and glows last because of the 1e7 bias.
  let sorted = true, split = true, seenFront = false;
  for (let j = 0; j < live.n; j++) {
    const i = live.order[j], k = live.p[i * 16 + 15];
    if (j && live.dist[live.order[j - 1]] < live.dist[i]) sorted = false;
    if (k < 2) { if (seenFront) split = false; } else seenFront = true;
  }
  check(label + ' keeps farthest-first depth order with streaks and glows in front', sorted && split, { n: live.n });
}

// Particles that tie on depth must keep their spawn order: the old comparator was stable, so the
// new sort has to be too. Anything else swaps one overlapping particle for another.
for (const [label, particles] of [['low', 420], ['high', 1300]]) {
  const live = build(particles, particles, 4242, true), ref = build(particles, particles, 4242, true), cam = camera();
  const n = live.n; live.update(0, cam); const O = legacy(ref, 0, cam);
  let identity = live.n === n;
  for (let j = 0; j < n; j++) if (live.order[j] !== j || O[j] !== j) identity = false;
  check(label + ' breaks depth ties in spawn order', identity, { n });
}

const failed = checks.filter(c => !c.pass);
console.log(JSON.stringify({ passed: checks.length - failed.length, total: checks.length, checks }, null, 2));
assert.deepEqual(failed.map(c => c.name), []);
