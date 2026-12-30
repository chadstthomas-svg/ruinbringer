// Backlog item 33: the surface array must not grow past what the source art holds.
//
// The two presets medium and high never named a size, so main.js's
// `q.tex || 1024` handed loadSurfaces 1024 and the arrays were packed at the full
// source resolution. That is 144 MiB per array across 18 layers (192 with the mip
// chain) against 36 and 48 at 512, on a machine whose iGPU shares system RAM.
// The clamp lives in surfaces.js, the file that owns the arrays, so a preset
// cannot ask for more than the art supports by forgetting to name a size.
//
// Two things are asserted, and both fail without the change:
//   1. every preset loads at or below the ceiling, measured from the resident
//      texture rather than from the preset table;
//   2. asking for more than the ceiling does not grow the array. This is the
//      actual saving — without the clamp, loadSurfaces(1024) resizes and the
//      second assertion fails.
//
// The visual half is measured separately and reported, not asserted here: the
// rendered frame at a fixed seed and camera was compared at 512 and 1024 and the
// difference came out inside the run-to-run noise of the same build (mean
// absolute channel difference 0.150 vs 0.153 for two runs at the same size,
// p99 difference 2 vs 5). See the item report.
//
// node surface-tex-clamp.mjs <checkout>
import {session} from './session.mjs';
import assert from 'node:assert/strict';

const seen = {};
for (const quality of ['low', 'medium', 'high']) {
  await session(async (page, ready) => {
    await ready();
    seen[quality] = await page.evaluate(async () => {
      const { U } = await import('./js/util.js');
      const { LAYERS, TEX_MAX } = await import('./js/surfaces.js');
      const C = U.tC.value, D = U.tD.value;
      // RGBA + UNSIGNED_BYTE resolves to SRGB8_ALPHA8 / RGBA8 in three.js: 4
      // bytes per texel, one for each of colour+roughness and slope+occlusion.
      const bytes = 4 * LAYERS.length;
      const per = C.image.width * C.image.height * bytes;
      const mips = Math.floor(Math.log2(Math.max(C.image.width, C.image.height))) + 1;
      return {
        width: C.image.width, detailWidth: D.image.width,
        tex: __game.q.tex ?? null, texMax: TEX_MAX, layers: LAYERS.length,
        // What the driver holds: the CPU copy is dropped on upload, so this is
        // the number that matters and it is not the JS heap.
        gpuMiB: +(2 * per * (4 / 3) / 1048576).toFixed(1),
        cpuResident: Boolean(C.image.data || D.image.data),
      };
    });
  }, { quality, mode: 'free' });
}

const { TEX_MAX } = { TEX_MAX: seen.low.texMax };
assert.equal(TEX_MAX, 512, 'the ceiling is exported so a test can name it');

// 1. No preset exceeds the ceiling. medium and high are the ones that were
//    untested before: session.mjs defaults to quality 'low', which is the one
//    preset that did name a size, so the path these two take had no coverage.
for (const [q, s] of Object.entries(seen)) {
  assert.ok(s.width <= TEX_MAX, `${q} loaded at ${s.width}, past the ${TEX_MAX} ceiling`);
  assert.equal(s.width, s.detailWidth, `${q}: colour and detail arrays disagree`);
  assert.equal(s.cpuResident, false, `${q}: the CPU copy should be released on upload`);
}
assert.equal(seen.low.width, 512, 'low named 512 and keeps it');
// medium and high asked for nothing, and must now land on the ceiling rather
// than on the 1024 the caller's fallback chose.
assert.equal(seen.medium.width, TEX_MAX, 'medium must not fall through to 1024');
assert.equal(seen.high.width, TEX_MAX, 'high must not fall through to 1024');

// 2. The saving itself: exceeding the ceiling cannot grow the array.
await session(async (page, ready) => {
  await ready();
  const r = await page.evaluate(async () => {
    const { U } = await import('./js/util.js');
    const { loadSurfaces } = await import('./js/surfaces.js');
    const before = U.tC.value.image.width;
    await loadSurfaces(1024);
    await loadSurfaces(4096);
    return { before, after: U.tC.value.image.width };
  });
  assert.equal(r.before, 512);
  assert.equal(r.after, 512, `loadSurfaces(1024) grew the array to ${r.after}; the clamp is gone`);
}, { quality: 'high', mode: 'free' });

const gib = q => (seen[q].gpuMiB / 1024).toFixed(3);
console.log('PASS surface arrays stay within the source resolution',
  JSON.stringify({
    ceiling: TEX_MAX,
    low: { width: seen.low.width, gpuMiB: seen.low.gpuMiB },
    medium: { width: seen.medium.width, gpuMiB: seen.medium.gpuMiB },
    high: { width: seen.high.width, gpuMiB: seen.high.gpuMiB },
    savedMiB: +((seen.medium.gpuMiB - seen.low.gpuMiB)).toFixed(1),
  }));
