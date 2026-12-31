// Visual camera shake must not steer the actual shot away from the crosshair.
import {session} from './session.mjs';
import assert from 'node:assert/strict';

await session(async (page, ready) => {
  await ready();
  const out = await page.evaluate(() => {
    const g = window.__game, trace = g.world.trace, origins = [];
    g.state = 'play'; g.rival = null; g.army = null; g.player.morph = null;
    g.world.trace = function (origin, ...args) {
      origins.push(origin.clone());
      return trace.call(this, origin, ...args);
    };
    g.shakeA = 0; g.cam(0, false); const calm = g.aim.clone();
    g.shakeA = 3.6; g.cam(0, false); const shaken = g.aim.clone();
    g.world.trace = trace;
    return {originDrift: origins[0].distanceTo(origins[1]), aimDrift: calm.distanceTo(shaken), origins: origins.map(v => v.toArray())};
  });
  console.log('aim under full shake', JSON.stringify(out));
  assert.equal(out.originDrift, 0, 'screen shake moved the aim-ray origin');
  assert.equal(out.aimDrift, 0, 'screen shake moved the shot point');
}, {mode: 'free', direct: true, options: {place: 'noon', army: false, riv: false}});

console.log('PASS screen shake does not move the shot point');
