// The form layers link their skin and shadow programs on the first frame they
// draw after setForm, which froze the game mid-growth for half a second or
// more. Both programs must be linked before any transform starts, setForm must
// not link any new form program, and the transform must stay clear of the
// original stall: the remaining long task is the morph's impact FX compiling
// on first use (~250 ms here), which lives in pressure.js/destruct.js, not in
// the form layers this warm-up covers.
import {session} from './session.mjs';
import assert from 'node:assert/strict';
for (const body of ['titan', 'lyra']) await session(async page => {
  await page.evaluate(() => {
    window.__lt = [];
    new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] });
    __game.state = 'play';
  });
  // The warm-up waits for loading to settle, then compiles in idle time.
  const warmed = await page.waitForFunction(() => {
    const G = window.__game;
    if (!G || !G.player) return false;
    const k = G.player.key, keys = G.renderer.info.programs.map(p => p.cacheKey);
    return keys.some(s => s.endsWith('body' + k + 'true')) && keys.some(s => s.endsWith('drape' + true + (k === 'lyra')));
  }, null, { timeout: 30000 }).then(() => true).catch(() => false);
  assert(warmed, body + ': form skin and shadow programs linked before any transform');
  const r = await page.evaluate(async () => {
    const G = window.__game, P = G.player, k = P.key;
    const suffix = ['body' + k + 'true', 'drape' + true + (k === 'lyra')];
    const pre = {};
    for (const p of G.renderer.info.programs) for (const s of suffix) if (p.cacheKey.endsWith(s)) pre[s] = p.cacheKey;
    const from = window.__lt.length, n0 = G.renderer.info.programs.length;
    P.transform(1);
    const t0 = performance.now();
    while (P.form !== 1 && performance.now() - t0 < 12000) await new Promise(r => requestAnimationFrame(r));
    await new Promise(r => setTimeout(r, 600));
    const added = G.renderer.info.programs.slice(n0).filter(p => suffix.some(s => p.cacheKey.endsWith(s)));
    const diff = added.map(p => {
      const s = suffix.find(x => p.cacheKey.endsWith(x)), a = pre[s] && pre[s].split(','), b = p.cacheKey.split(','), d = [];
      if (a) for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) d.push([i, a[i], b[i]]);
      return { s, d: d.slice(0, 8) };
    });
    const addedKeys = G.renderer.info.programs.slice(n0).map(p => p.cacheKey), owners = [];
    G.scene.traverse(o => {
      for (const m of [].concat(o.material || [])) {
        const pr = m && G.renderer.properties.get(m).currentProgram;
        if (pr && addedKeys.includes(pr.cacheKey)) owners.push(o.type + '/' + m.type + (o.name ? '/' + o.name : ''));
      }
    });
    const lt = window.__lt.slice(from);
    return { form: P.form, formProgramsAdded: added.length, diff, owners, programsBefore: n0,
      programsAfter: G.renderer.info.programs.length, longTasksMs: lt,
      maxLongTaskMs: Math.max(0, ...lt), wall: Math.round(performance.now() - t0) };
  });
  console.log('transform ' + body, JSON.stringify(r));
  assert.equal(r.form, 1, body + ': reached form 1');
  assert.equal(r.formProgramsAdded, 0, body + ': setForm linked new form programs: ' + JSON.stringify(r));
  assert(r.maxLongTaskMs < 400, body + ': transform stalled the main thread: ' + JSON.stringify(r));
  console.log('PASS transform without a stall ' + body);
}, { options: { body } });
