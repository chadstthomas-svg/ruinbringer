// The three input masks in Fighter.update spread one shared HELD const, resetHeld clears
// exactly the seven-field held group, and dashIn keeps its partial reset on purpose.
// node held-mask.mjs <checkout>
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root = process.argv[2];
if (!root) throw Error('Provide a trusted game checkout');
const combat = readFileSync(resolve(root, 'js/combat.js'), 'utf8');
const moves = readFileSync(resolve(root, 'js/moves.js'), 'utf8');

// Every fire:false mask blanks the same thirteen fields, dead included.
const want = ['bomb', 'deep', 'down', 'fire', 'melee', 'meleeHold', 'mx', 'mz', 'nova', 'power', 'rage', 'run', 'up'].join(',');
const m = combat.match(/const HELD = \{([^}]*)\}/);
assert(m, 'HELD const missing');
const keys = m[1].split(',').map(x => x.split(':')[0].trim()).filter(Boolean).sort().join(',');
assert.equal(keys, want, 'HELD keys: ' + keys);
for (const g of ['if (this.morph) {', 'if (this.fling || this.dash || this.rush || this.grab)', 'if (this.dead)']) {
  const i = combat.indexOf(g);
  assert(i >= 0, 'guard missing: ' + g);
  assert(/\.\.\.HELD/.test(combat.slice(i, i + 400)), 'guard not using HELD: ' + g);
}
// resetHeld covers exactly held/charge/bomb/deep/wind/gripT/wantHit.
const r = combat.match(/resetHeld\(\) \{[^}]*\}/);
assert(r, 'resetHeld missing');
const got = [...r[0].matchAll(/this\.\w+/g)].map(x => x[0].slice(5)).sort().join(',');
assert.equal(got, ['held', 'charge', 'bomb', 'deep', 'wind', 'gripT', 'wantHit'].sort().join(','), 'resetHeld fields: ' + got);
// dashIn's charge+held reset stays a deliberate partial.
assert(/this\.charge = this\.held = 0; \/\* intentional partial/.test(moves), 'moves.js dashIn partial reset not marked intentional');
console.log(JSON.stringify({masks: 3, heldFields: keys.split(',').length, resetHeld: got.split(',').length}));
