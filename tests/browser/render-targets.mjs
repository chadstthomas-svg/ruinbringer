// Render-target lifecycle across a resolution descent — the facts backlog item
// 31 rests on, pinned so they cannot drift without a failure here.
//
// Item 31 reads: "render.js:96-101 disposes and rebuilds 11 targets whenever
// dimensions change, each time dropping the depth texture ... roughly seven
// reallocs during a full 1.0 -> 0.5 descent ... It still lands a driver
// reallocation exactly when the player is already seeing a hitch." Measured
// on 2026-12-30 the reallocation is real but small, and the item is not fixable
// inside js/render.js alone, because tests/browser/buffers.mjs:18 and :20 pin
// the behaviour it wants removed:
//
//   :18  p.w===W && p.h===H && p.sc.width===W && p.sc.height===H
//   :20  gone===(area===W*H?0:old.length)   // every outgoing target disposed
//
// "allocate at maximum size once and use viewport/scissor" breaks both (the
// scene target would no longer be W x H) and "quantise res to discrete steps"
// breaks :18 and changes the rendered resolution, which the post chain cannot
// absorb. A cache that reuses already-allocated targets is structurally
// impossible while :20 holds, because disposing the outgoing bundle is what
// frees the GL objects any cache would want to keep. The larger half of the
// hitch is in any case in Game.resize() in js/main.js, where renderer.setSize()
// costs ~2.5x the target rebuild, and that file is outside this one.
//
// So this test does not assert a new allocation scheme. It pins the three
// properties that hold today and would otherwise regress silently: the targets
// are exactly the drawing buffer's size at every step, they are rebuilt once
// per distinct dimension set and never per frame, and the rebuild is cheap.
import {session} from './session.mjs';
import assert from 'node:assert/strict';

for (const quality of ['low', 'medium', 'high']) {
  await session(async page => {
    const out = await page.evaluate(async () => {
      const g = __game;
      // setup() replaces G.loop with a no-op, so take hold of the real one first.
      const loop = g.loop.bind(g), frame = g.frame, raf = window.requestAnimationFrame;
      (await import('./js/devtools.js')).setup();
      window.requestAnimationFrame = () => 0;
      const gl = g.renderer.getContext(), p = g.pipe, r = g.renderer;

      // Count real rebuilds by identity, and check the dimensions after every
      // single size() call — not only the ones that rebuilt, because an early
      // return that leaves stale dimensions is exactly the failure to catch.
      let rebuilds = 0, calls = 0; const dimErrors = [];
      const origSize = p.size.bind(p);
      p.size = (w, h) => {
        calls++;
        const before = p.rts[0];
        origSize(w, h);
        if (p.rts[0] !== before) rebuilds++;
        const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
        if (p.rts.length && !(p.w === W && p.h === H && p.sc.width === W && p.sc.height === H))
          dimErrors.push({ asked: [w, h], now: [p.w, p.h], sc: [p.sc.width, p.sc.height], canvas: [W, H] });
      };

      // Drive the shipped loop by hand with a fixed frame time, the way
      // tests/browser/frame-loop.mjs:56-66 drives it, so the descent below runs
      // the real stepRes()/resize() path rather than a re-implementation of it.
      g.frame = () => {};
      const descent = ms => {
        g.res = 1; g.resize(); g.ft = 16; g.fc = 0; g.resT = 0; g.last = 100; g.state = 'play';
        rebuilds = 0; calls = 0; dimErrors.length = 0;
        let t = 100, n = 0; const steps = [];
        while (g.res > .5 && n < 4000) {
          const before = g.res; t += ms; loop(t); n++;
          if (g.res !== before) steps.push({ res: +g.res.toFixed(4), w: p.w, h: p.h });
        }
        return { frameMs: ms, frames: n, rebuilds, calls, dimErrors: dimErrors.slice(), distinct: new Set(steps.map(s => s.w + 'x' + s.h)).size, steps };
      };
      const gentle = descent(60); // over the 27 ms budget, under the 50 ms cut
      const hard = descent(120);  // over 50, so each step cuts by 0.7

      // The guard: repeated resize() at an unchanged res must rebuild nothing.
      g.res = 1; g.resize(); rebuilds = 0; calls = 0;
      for (let i = 0; i < 50; i++) g.resize();
      const idle = { rebuilds, calls };
      p.size = origSize;

      // What one rebuild actually costs. The JS dispose+construct alone is
      // free (median 0 ms); the cost item 31 is about is the driver work three.js
      // does lazily on the next bind, so every target is bound and cleared and
      // the GPU is drained with readPixels before the clock stops.
      const { bufferSize } = await import('./js/render.js');
      const dims = [];
      for (let i = 0; i <= 40; i++) { const d = bufferSize(innerWidth, innerHeight, devicePixelRatio || 1, g.q, Math.max(.5, 1 - i * .0125)); if (!dims.length || dims[dims.length - 1][0] !== d[0] || dims[dims.length - 1][1] !== d[1]) dims.push(d); }
      const px4 = new Uint8Array(4);
      const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px4);
      const bindAll = () => { for (const t of p.rts) { r.setRenderTarget(t); r.clear(); } r.setRenderTarget(null); };
      const jsOnly = [], withDriver = [], steady = [];
      for (let rep = 0; rep < 8; rep++) for (const [w, h] of dims) {
        sync();
        let t0 = performance.now(); p.size(w, h); jsOnly.push(performance.now() - t0);
        t0 = performance.now(); bindAll(); sync(); withDriver.push(performance.now() - t0);
        t0 = performance.now(); bindAll(); sync(); steady.push(performance.now() - t0);
      }
      const stat = a => { const s = [...a].sort((x, y) => x - y); return { n: s.length, median: +s[s.length >> 1].toFixed(3), p90: +s[s.length * .9 | 0].toFixed(3), max: +s[s.length - 1].toFixed(3) }; };
      const jsMs = stat(jsOnly), allocMs = stat(withDriver), steadyMs = stat(steady);
      // Difference of medians, not the median of a difference: a summary of what
      // the rebuild adds, used only for the ceiling below and the printed line.
      const median = jsMs.median + (allocMs.median - steadyMs.median), p90 = jsMs.p90 + (allocMs.p90 - steadyMs.p90);

      // Put the live loop back the way it was found, as frame-loop.mjs:73-75 does.
      g.frame = frame; window.requestAnimationFrame = raf; g.res = 1; g.resize();
      g.ft = 16; g.fc = 0; g.resT = 0; g.last = performance.now(); raf(t => g.loop(t));

      return {
        viewport: [innerWidth, innerHeight], ao: !!g.q.ao, msaa: g.q.msaa, rts: p.rts.length, bloomMips: p.bl.length,
        gentle, hard, idle, ladderDims: dims.length,
        rebuildMs: { jsOnly: jsMs, alloc: allocMs, steady: steadyMs, netMedian: +median.toFixed(3), netP90: +p90.toFixed(3) },
      };
    });
    console.log(quality, JSON.stringify(out));

    // 1. Dimensions: the scene target is exactly the drawing buffer at every
    //    step of the descent. buffers.mjs is what walks the portrait sizes; this
    //    holds the same line against the real stepRes()/resize() path.
    for (const d of [out.gentle, out.hard])
      assert.deepEqual(d.dimErrors, [], 'render-target dimensions drifted from the drawing buffer: ' + JSON.stringify(d.dimErrors));

    // 2. Bounded: exactly one rebuild per distinct dimension set, never one per
    //    frame. A per-frame reallocation would be hundreds here, not four.
    for (const d of [out.gentle, out.hard]) {
      assert.equal(d.rebuilds, d.distinct, 'render targets were rebuilt ' + d.rebuilds + ' times for ' + d.distinct + ' distinct dimension sets: the guard at render.js:96 is not holding');
      assert.ok(d.rebuilds <= 8, 'a 1.0 -> 0.5 descent rebuilt the render targets ' + d.rebuilds + ' times, expected a handful: ' + JSON.stringify(d.steps));
    }
    // The gentle path is the one item 31 is about ("roughly seven reallocs
    // during a full 1.0 -> 0.5 descent"); the measured number is printed above.
    // If a later change to stepRes() in main.js makes the descent take more,
    // smaller steps, this and the <= 8 above are where it shows up first.
    assert.ok(out.gentle.rebuilds >= 2, 'the gentle descent did not step at all: ' + JSON.stringify(out.gentle));

    // 3. Unchanged dimensions rebuild nothing, ever.
    assert.equal(out.idle.rebuilds, 0, 'resize() at an unchanged res rebuilt the render targets ' + out.idle.rebuilds + ' times in ' + out.idle.calls + ' calls');

    // 4. Cheap. This test measures 2.4-4.4 ms net median across the three tiers
    //    on this machine (about 0 ms of JS plus the driver allocation the next
    //    bind pays for); the ceiling is roughly five times the worst of those,
    //    so ordinary load cannot fail it while a rebuild an order of magnitude
    //    dearer would.
    assert.ok(out.rebuildMs.netMedian < 20, 'the render-target rebuild now costs ' + out.rebuildMs.netMedian + ' ms net median (p90 ' + out.rebuildMs.netP90 + ' ms)');

    console.log('PASS render targets are exact, once per step, and cheap (' + quality + ': ' + out.rts + ' targets + ' + out.bloomMips + ' bloom mips, ' + out.gentle.rebuilds + ' rebuilds in a 1.0 -> 0.5 descent, ' + out.rebuildMs.netMedian + ' ms net median)');
  }, { quality, setup: async page => page.setViewportSize({ width: 1366, height: 768 }) });
}
