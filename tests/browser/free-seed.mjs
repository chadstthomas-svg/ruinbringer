// A saved Free Play seed must reach world generation and reproduce the same map.
import {session} from './session.mjs';
import assert from 'node:assert/strict';

const seed = 4242;
await session(async (page, ready) => {
  await ready();
  const out = await page.evaluate(async seed => {
    const g = window.__game;
    const snapshot = () => ({
      sceneSeed: g.sc.seed,
      gameSeed: g.seed,
      total: g.world.total,
      buildings: g.world.buildings.slice(0, 24).map(b => [b.x0, b.x1, b.z0, b.z1, b.top, b.total]),
    });
    const first = snapshot();
    await g.load('free', true);
    return {first, second: snapshot(), requested: seed};
  }, seed);
  console.log('free-play seed replay', JSON.stringify(out));
  assert.equal(out.first.sceneSeed, seed, 'Free Play did not retain the saved seed in its scenario');
  assert.equal(out.first.gameSeed, seed, 'Free Play did not pass the saved seed to world generation');
  assert.equal(out.second.sceneSeed, seed, 'Free Play changed the saved seed on reload');
  assert.equal(out.second.gameSeed, seed, 'Free Play generated a new seed on reload');
  assert.equal(out.second.total, out.first.total, 'same seed produced a different world size');
  assert.deepEqual(out.second.buildings, out.first.buildings, 'same seed produced different world geometry');
}, {quality: 'low', mode: 'free', direct: true, options: {scene: 'free', place: 'noon', seed, army: false, riv: false}});

console.log('PASS Free Play reproduces the saved world seed');
