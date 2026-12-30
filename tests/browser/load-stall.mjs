// The first render links every shader the world has never drawn: on this
// machine that one onFirstUse pass held the main thread for ~10 s between
// "Lighting the sky" and "Ready" on every cold load. The warm-up now runs
// renderer.compileAsync over the scene and the effects first, so a cold load
// must not contain a long task anywhere near that size.
import {session} from './session.mjs';
import assert from 'node:assert/strict';

await session(async (page, ready) => {
  await ready();
  const r = await page.evaluate(() => {
    const lt = window.__lt || [];
    return { max: Math.max(0, ...lt), n: lt.length, lt: lt.slice(0, 30), at: Math.round(performance.now()) };
  });
  console.log('cold load long tasks', JSON.stringify(r));
  assert(r.n > 0, 'the long-task observer recorded nothing during the load');
  assert(r.max < 5000, 'the load stalled the main thread for ' + r.max + ' ms: ' + JSON.stringify(r.lt));
  console.log('PASS load without a first-render stall', JSON.stringify({ max: r.max, n: r.n }));
}, {
  setup: async page => page.addInitScript(() => {
    window.__lt = [];
    new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] });
  }),
});
