// The same capsule endpoints as Fighter.near. Vertical steering points at the
// nearest overlapping band instead of steering a large body into the ground.
import { clamp } from './util.js';
import { wallSweep } from './clearance.js';
import { evading } from './lineage.js';
import { Vector3, Quaternion } from 'three';

const foot = f => f.pos.y + f.plan.rad * .5;
const crown = f => f.pos.y + f.plan.h * .92;
export function verticalGap(a, b) {
  return Math.max(0, foot(b) - crown(a)) - Math.max(0, foot(a) - crown(b));
}
export function bodyGap(a, b) {
  const dy = verticalGap(a, b);
  return Math.max(0, Math.hypot(b.pos.x - a.pos.x, dy, b.pos.z - a.pos.z) - a.plan.rad - b.plan.rad);
}

export function separateFighters(a, b) {
  if (a.seized === b || b.seized === a) return; // the active grip owns spacing
  const dy = verticalGap(a, b), m = (a.plan.rad + b.plan.rad) * .95;
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz);
  if (d * d + dy * dy >= m * m) return;
  const push = (Math.sqrt(m * m - dy * dy) - d) * .5;
  if (push < 1e-6) return;
  const x = push * (d ? dx / d : Math.sin(a.yaw)), z = push * (d ? dz / d : Math.cos(a.yaw));
  a.pos.x -= x; a.pos.z -= z; b.pos.x += x; b.pos.z += z;
}

// The three small fighters land more often than the giants they face, so their
// blows on a giant are evened out form by form. Measured with duel-gate.mjs; the
// numbers are in tests/combat/duel-results.md. Everything else they hit is unchanged.
export const EVEN = { orren: [.87, .8, .6, .74], kest: [.86, .93, 1, .96], lyra: [.81, .95, 1, 1] };
export const even = (f, u) => f.ratio < 1 && !u.machine && !(u.ratio < 1) ? EVEN[f.key]?.[f.form] ?? 1 : 1;
export function canTransform(f) {
  return !f.dead && !f.morph && !f.seized && !f.grab && !f.fling && !f.dash &&
    !f.rush && f.stag < .5 && !f.G.clashS && !f.G.over && !f.G.payout;
}
export function protectedTarget(f) {
  return f.dead || f.morph || evading(f) || (!f.machine && !f.ai && f.G?.god);
}

// Fraction of the low version of a blow. Hover is a normal fighting stance.
// Full correction on a road step, fading out on jumps and with height gaps.
export function lowAim(a, b) {
  if (!b || b.machine) return 0;
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
  if (Math.hypot(dx, dz) > a.plan.rad + b.plan.rad + 40 * a.sc ||
      dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw) < 0) return 0;
  const h = a.plan.h, fall = a.pos.y + h * .5 - (b.pos.y + b.plan.h * .82);
  const step = a.pos.y - (a.plan.hover || 0) - b.pos.y + (b.plan.hover || 0);
  return clamp(fall / (h * .3)) * clamp((18 - Math.abs(step)) / 10);
}

// Test the intact grid before the same swing damages scenery. The contact
// point is also the origin for fighter sparks and impact camera feedback.
export function contact(a, b, p, fw, radius, round = false) {
  if (a === b || protectedTarget(b) || b.near(p) - b.plan.rad >= radius) return null;
  if (b.machine) return b.center(p.clone());
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
  if (!round && (dx * fw.x + dz * fw.z < Math.hypot(dx, dz) * .35 ||
      dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw) < 0)) return null;
  const hit = b.pos.clone().setY(clamp(p.y, foot(b), crown(b)));
  if (wallSweep(a.G.world, a.center(p.clone()), hit) !== Infinity) return null;
  return hit;
}

const handMoves = ['jab', 'cross', 'thrust', 'smash', 'breaker'];
function follow(s) {
  if (!s.lowAim || !s.melee || !handMoves.includes(s.mv)) return 0;
  const attack = clamp((1 - s.melee) / .36), release = clamp((s.melee - .13) / .23);
  const w = attack * release;
  return w*w*(3-2*w) * clamp(s.lowAim * 1.5);
}

// Hovering fighters dip towards street level, staying above the ground.
export function dive(s, plan) { return (plan.hover || 0) * follow(s) * .88; }

const axis = new Vector3(), pole = new Vector3(), segment = new Vector3();
const turn = new Quaternion(), local = new Quaternion();
function steer(bone, child, end, weight) {
  const desired = end.sub(segment.setFromMatrixPosition(bone.matrixWorld)).normalize();
  bone.parent.getWorldQuaternion(local).invert();
  desired.applyQuaternion(local);
  segment.copy(child.position).normalize().applyQuaternion(bone.quaternion);
  turn.setFromUnitVectors(segment, desired).multiply(bone.quaternion);
  bone.quaternion.slerp(turn, weight);
  bone.updateMatrixWorld(true);
}

// A two-link reach for the low variant only. Swing the joints in local space,
// preserving the lengths, natural elbow side, planted feet and authored twist.
export function aimLeadHand(body, s) {
  const w = follow(s), f = s.lowTarget;
  if (!w || !f || f.machine) return;
  const side = s.side > 0 ? 'L' : 'R', bones = body.b;
  const arm = bones['arm'+side], fore = bones['fore'+side], hand = bones['hand'+side];
  const root = segment.setFromMatrixPosition(arm.matrixWorld);
  const target = f.pos.clone().setY(f.pos.y + f.plan.h * .84);
  axis.copy(target).sub(root);
  const distance = axis.length(), scale = body.group.scale.y;
  const a = fore.position.length() * scale, b = hand.position.length() * scale;
  if (distance > (a + b) * 1.7 || distance < .01) return;
  axis.normalize();
  const reach = clamp(distance, Math.abs(a - b) + .01, a + b - .01);
  const along = (a*a - b*b + reach*reach) / (2 * reach);
  pole.setFromMatrixPosition(fore.matrixWorld).sub(root).projectOnPlane(axis);
  if (pole.lengthSq() < .0001) pole.set(s.side, 0, 0).projectOnPlane(axis);
  pole.setLength(Math.sqrt(Math.max(0, a*a - along*along))).addScaledVector(axis, along).add(root);
  steer(arm, fore, pole, w);
  steer(fore, hand, target, w);
}
