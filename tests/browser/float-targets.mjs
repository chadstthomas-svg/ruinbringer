// Half-float targets need either color buffer extension; unsupported GPUs need a safe fallback.
import {session} from './session.mjs';
import assert from 'node:assert/strict';

await session(async (page, ready) => {
  await ready();
  const out = await page.evaluate(async () => {
    const {Pipeline} = await import('./js/render.js');
    const THREE = await import('three');
    const make = ext => {
      const p = new Pipeline({extensions: {has: name => name === ext}}, {ao: true, msaa: 4});
      p.size(64, 64);
      const result = {
        scene: p.sc.texture.type,
        effects: p.fx.texture.type,
        full: p.full.texture.type,
        bloom: p.bl.map(t => t.texture.type),
        ao: p.aoT.texture.type,
        ldr: p.ldr.texture.type,
      };
      p.rts.forEach(t => t.dispose());
      return result;
    };
    return {unsupported: make(''), supported: make('EXT_color_buffer_float'), halfOnly: make('EXT_color_buffer_half_float'), half: THREE.HalfFloatType, byte: THREE.UnsignedByteType};
  });
  console.log('float render-target types', JSON.stringify(out));
  const wide = targets => [targets.scene, targets.effects, targets.full, ...targets.bloom];
  assert.ok(wide(out.unsupported).every(type => type === out.byte), 'unsupported float colour buffers kept a HalfFloatType target');
  assert.ok(wide(out.supported).every(type => type === out.half), 'supported float colour buffers lost the HDR HalfFloatType targets');
  assert.ok(wide(out.halfOnly).every(type => type === out.half), 'a phone with half-float support alone lost HDR');
  assert.equal(out.unsupported.ao, out.byte);
  assert.equal(out.unsupported.ldr, out.byte);
}, {quality: 'low'});

console.log('PASS unsupported float colour buffers use byte targets');
