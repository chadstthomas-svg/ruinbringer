// Development duels are opt-in Free Play rounds. Both slots use rival
// combat rules so controller choice cannot grant player damage reductions,
// upgrades, extra XP, Surge or a faster special. Campaign settings stay intact.
import { FORMS } from './creature.js';
import { canTransform } from './melee.js';
import { clamp, rng } from './util.js';
import { wallSweep } from './clearance.js';

export function duelPreset(search, player) {
  const q = new URLSearchParams(search), opponent = q.get('duel');
  if (!Object.hasOwn(FORMS, opponent) || opponent === player) return null;
  const choose = (k, options, fallback) => options.includes(q.get(k)) ? q.get(k) : fallback;
  const form = choose('form', ['0','1','2','3','grow'], '0');
  return {
    opponent, form: form === 'grow' ? 0 : Number(form), grow: form === 'grow',
    xp: clamp(Math.floor(Number(q.get('xp'))) || 0, 0, 30000),
    controller: choose('controller', ['human','rival','pressure'], 'human'),
    clash: choose('clash', ['neutral','off'], 'neutral'),
    seed: Number(q.get('seed')) >>> 0,
    range: clamp(Number(q.get('range')) || 120, 35, 420)
  };
}

export function prepareDuel(f, preset) {
  const tier = preset.form, form = FORMS[f.key][tier];
  f.ai = true; f.form = tier; f.xp = preset.xp; f.at = [0, 1e9, 1e9, 1e9];
  f.size(form.sc); f.body.setForm(tier); f.baseCol.set(form.col); f.col.set(form.col);
  f.hp0 = f.maxHp; f.maxHp = f.hp = f.hp0 * (form.hp || 1);
  f.duelRoll = rng(preset.seed + 741217 * (1 + Object.keys(FORMS).indexOf(f.key)));
}

export function placeDuel(G) {
  const { world: W, player: a, rival: b, duel } = G;
  prepareDuel(a, duel); prepareDuel(b, duel);
  // Keep the chosen map's safe spawn when a requested distance cannot
  // accommodate both bodies, otherwise prefer the forward view.
  const target = W.rivalSpawn.clone(), r = b.plan.rad;
  for (let i = 0; i < 36; i++) {
    const angle = Math.ceil(i/2) * (i % 2 ? 1 : -1) * Math.PI / 18;
    const x = W.spawn.x + duel.range * Math.sin(angle);
    const z = W.spawn.z + duel.range * Math.cos(angle);
    if (Math.max(Math.abs(x), Math.abs(z)) > 595-r || W.sea(x)) continue;
    const bottom = target.clone().set(x, W.height(x,z)+r, z);
    const top = bottom.clone().setY(bottom.y + b.plan.h - r);
    if (wallSweep(W, bottom, top, r) !== Infinity) continue;
    target.copy(bottom); break;
  }
  const yaw = Math.atan2(target.x-W.spawn.x, target.z-W.spawn.z);
  a.spawn(W.spawn, yaw); b.spawn(target, yaw+Math.PI);
  duel.actualRange = Math.hypot(target.x-W.spawn.x, target.z-W.spawn.z);
}

// Progression uses identical HP thresholds, queues the same legal openings
// for both fighters, and includes the final form in both slots.
export function advanceDuel(f) {
  if (!f.G.duel?.grow || f.form >= 3 || f.morph || f.dead) return;
  const limit = f.form ? .3 : .5;
  if (f.hp <= f.maxHp * limit) f.pendingDuelForm = true;
  if (f.pendingDuelForm && canTransform(f)) {
    f.pendingDuelForm = false;
    f.transform(f.form + 1);
  }
}

export function pilot(f, target, dt) {
  const preset = f.G.duel, original = Math.random;
  let input;
  // A controller has its own random stream. Debris and opponent attacks
  // must not consume that controller's decisions during a side swap.
  try {
    Math.random = f.duelRoll;
    input = f.brain.think(dt, target, 1);
  } finally { Math.random = original; }
  if (preset.controller !== 'pressure' || f.fling || f.seized ||
      f.morph || f.G.clashS || input.nova || input.special || input.signature ||
      f.beam || f.charge || f.bomb || f.deep || f.energy < 15) return input;

  // A second controller tests whether a standing ranged opponent can be
  // reached. Keep real costs, cooldowns, special decisions and movement.
  const dx = target.pos.x - f.pos.x, dz = target.pos.z - f.pos.z;
  const d = Math.hypot(dx, dz) || 1, gap = f.gap(target), chase = gap > 12;
  const rush = gap > 60 && gap < 330 && f.energy > 25;
  return { ...input, aim: target.center(input.aim), mx: chase ? dx/d : 0,
    mz: chase ? dz/d : 0, run: gap > 60, power: false, fire: false,
    deep: false, bomb: false, melee: !f.meleeT && (rush || !chase),
    meleeHold: !chase && input.meleeHold, up: false, down: false };
}
