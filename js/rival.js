// When a rival uses its two techniques. It follows the player's rules: same energy, same cooldowns, same busy states.
import { BOOK, reachOf } from './techniques.js';
import { V3 } from './util.js';
const _o = V3(), _t = V3(), _d = V3();
const busy = f => f.morph || f.fling || f.dash || f.seized || f.grab || f.rush || f.G.clashS || f.stag >= .5 || f.held || f.beam || f.charge || f.bomb || f.deep || f.wind || f.meleeT || f.stompT;

// near: farthest gap at which the special lands. guard: it also answers an attack ('all'), or only bolts in flight ('shots').
const SPECIAL = {
  titan: n => ({ near: 66 + n * 9, guard: n ? 'shots' : '' }), astral: () => ({ near: 380 }), harbinger: n => ({ near: 84 + n * 10, guard: 'shots' }),
  orren: n => ({ near: 74 + n * 9, guard: 'all' }), kest: () => ({ near: 240, guard: 'all' }), lyra: n => ({ near: 260, guard: n > 1 ? 'shots' : '' }),
  hrimnar: n => ({ near: n > 1 ? 70 : 40, guard: 'all' }), vespera: n => ({ near: 52 + n * 12, mend: n > 0 }), nhalos: n => ({ near: 230 + n * 28 }),
};
// Farthest useful distance for the signature move, a little inside its true reach.
const REACH = { astral: () => 400, vespera: () => 420, kest: n => 270 + 32 * n, hrimnar: n => 125 + 40 * n, nhalos: n => 230 + 28 * n };

// Returns 'signature', 'special' or nothing. Chances are per second, so the rate is the same at any frame rate.
export function chooseSkill(ai, T, D, dt, diff) {
  const f = ai.f, row = BOOK[f.key]?.[f.form], q = f.tech, n = f.form; ai.skillT = (ai.skillT ?? 4) - dt;
  if (!row || ai.skillT > 0 || q?.active || busy(f) || T.dead || T.morph || T.fling) return;
  const roll = p => Math.random() < dt * p * diff, cast = k => { ai.skillT = (f.boss ? 5 : 2.4) / diff; return k; };
  f.center(_o); T.center(_t); const gap = T.near(_o) - T.plan.rad;
  if (!(q?.specialCd > 0) && f.energy >= row.specialCost) {
    const S = SPECIAL[f.key](n), shots = S.guard && f.G.shots.some(s => s.own === T && s.kind !== 'bomb' && s.p.distanceTo(_o) < 130);
    if (shots && roll(3)) return cast('special');
    if (S.guard === 'all' && (T.beam && D < 420 || T.meleeT > .3 && gap < 34) && roll(1.1)) return cast('special');
    if (S.mend && f.hp < f.maxHp * .55 && roll(.6)) return cast('special');
    if (gap < S.near && roll(1)) return cast('special');
  }
  if (!(q?.attackCd > 0) && f.energy >= row.attackCost && gap < (REACH[f.key]?.(n) ?? 280) && roll(1.6)) {
    if (f.key === 'hrimnar' && T.pos.y - f.G.world.height(T.pos.x, T.pos.z) > 24) return; // the ground split cannot reach a flier
    f.emit(_o); const len = _d.subVectors(_t, _o).length(); if (reachOf(f.G.world, _o, _d.normalize(), len) < len - 5 && Math.random() > .3) { ai.skillT = .4; return; } // a wall in between: sometimes it goes through it anyway
    return cast('signature');
  }
}
