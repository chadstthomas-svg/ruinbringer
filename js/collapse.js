// Falling building sections. Velocities and impulses are in world space.
// A live structural cell weighs one game mass unit, just as it does in World.inspect.
import { V3, rand, clamp } from './util.js';
import { wallBoxes } from './physics.js';

const arm = V3(), relative = V3(), speedAt = V3(), face = V3(), probe = V3(), local = V3(), landing = V3();

function velocity(o, p, out) {
  if (o.sag) return out.set(0, 0, 0);
  const h = o.hinge;
  if (h) return out.crossVectors(h.axis, arm.subVectors(p, h.p)).multiplyScalar(h.wa);
  return out.crossVectors(o.w, arm.subVectors(p, o.pos)).add(o.vel);
}

// Trace back along the approaching velocity to the face the probe entered.
// For glancing strikes only the component normal to that face does crushing work.
function wallNormal(v, id, p, u) {
  v.local(id, local);
  local.set(p.x - v.x - local.x, p.y - v.y - local.y, p.z - v.z - local.z);
  const { x, y, z } = local;
  const tx = u.x ? (2.5 + Math.sign(u.x) * x) / Math.abs(u.x) : Infinity;
  const ty = u.y ? (2 + Math.sign(u.y) * y) / Math.abs(u.y) : Infinity;
  const tz = u.z ? (2.5 + Math.sign(u.z) * z) / Math.abs(u.z) : Infinity;
  if (tx <= ty && tx <= tz) return face.set(-Math.sign(u.x), 0, 0);
  return ty <= tz ? face.set(0, -Math.sign(u.y), 0) : face.set(0, 0, -Math.sign(u.z));
}

function cluster(c, p, normal, speed) {
  if (!c) c = { point: V3(), normal: V3(), count: 0, speed: 0 };
  c.point.add(p); c.normal.addScaledVector(normal, speed);
  c.count++; c.speed += speed;
  return c;
}

function respond(world, o, c, kind, tested) {
  if (!c) return;
  const p = c.point.divideScalar(c.count), speed = c.speed / c.count;
  const n = c.normal.normalize(), ground = kind === 'ground';
  const key = ground ? 'lastGround' : 'lastWall';
  if (speed > 0 && (o[key] === undefined || o.age - o[key] > .22)) {
    o[key] = o.age;
    world.onImpact(p, speed, c.count, o, kind);
    if (ground && speed > 9 && c.count >= 4) {
      const radius = clamp(4 + Math.sqrt(c.count) * 3, 6, Math.min(32, Math.max(8, o.r)));
      world.hitProps(p, radius, null, clamp(speed * 1.8, 16, 70));
    }
  }
  // Slow the contacting edge. Do not remove tangential velocity from the whole section.
  // If both surfaces survived, stop the approach at the intact wall. Otherwise
  // a sliding probe can enter adjacent cells and mistake a seam for a new face.
  if (c.blocked && !o.hinge) {
    const closing = -velocity(o, p, speedAt).dot(n);
    if (closing > 0) impulse(o, p, n, 1.05 * closing / mobility(o, p, n), c.blocked + .001);
    // A slab resting on an intact floor is still part of the scene. Use a
    // real support cell as its wake condition, even on an elevated roof.
    if (c.support && n.y > .85 && o.vel.lengthSq() < 4 && o.w.lengthSq() * o.r ** 2 < 9) {
      if (o.restAt === undefined || o.age - o.restAt > .25) o.restStart = o.age;
      o.restAt = o.age;
      if (o.age - o.restStart >= .8) {
        // Static probes sit 1 m below the cell center. Put the rendered
        // underside flush with the support before parking the section.
        o.pos.y += c.clearance;
        o.matrix.setPosition(o.pos);
        o.sleep = { v: c.support, id: c.id, count: o.n };
        o.vel.set(0, 0, 0); o.w.set(0, 0, 0);
      }
    } else o.restAt = undefined;
    return;
  }
  const fraction = Math.min(.65, 1.8 * c.count / Math.max(1, tested));
  if (o.hinge) o.hinge.wa *= 1 - fraction * .45;
  else {
    const dv = speed * fraction;
    o.vel.addScaledVector(n, dv);
    arm.subVectors(p, o.pos).cross(n);
    o.w.addScaledVector(arm, dv / Math.max(4, o.r * o.r));
  }
}

// Water and soil are sampled on arrival, independent of the visual chunk pool.
export function land(world, p, wet, count, speed, body) {
  if (wet) {
    world.fx?.ring(p, 2 + Math.sqrt(count), 12, 14, 3, [.65, .8, .9]);
    for (let i = 0; i < 8 && world.fx; i++)
      world.fx.add(p.x, p.y, p.z, 1.4, rand(-7, 7), rand(6, 16), rand(-7, 7), 1, .6, .35, -26, .65, .8, .9, .65, 0);
  } else {
    world.rubble(p.x, p.z, Math.min(1.6, .35 * Math.sqrt(count)));
    world.fx?.dust(p, 5 + Math.sqrt(count), 2, Math.min(18, 3 + speed * .35));
  }
  if (body) world.onImpact(p, speed, count, body, wet ? 'water' : 'ground');
}

export function contacts(world, o) {
  let walls = null, ground = null, tested = 0, dusty = 0;
  let depth = -Infinity, landingSpeed = 0, wet = false;
  const small = o.n < 5, e = o.matrix.elements;
  const halfY = 2.5 * (Math.abs(e[1]) + Math.abs(e[9])) + 2 * Math.abs(e[5]);
  const stride = o.n > 900 ? 3 : o.n > 450 ? 2 : 1;
  const phase = (o.tick = (o.tick || 0) + 1) % stride;
  const massFactor = .4 + .08 * Math.min(6, Math.cbrt(o.n));
  const skip = o.hinge ? o.b : null;
  world.chip = .12;
  for (const v of o.vols) {
    if (!v.alive) continue;
    const { nx, ny, nz, hp, rel } = v;
    for (let j = 0, id = 0; j < ny; j++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++, id++) {
      if (!hp[id] || (stride > 1 && (id + j) % stride !== phase)) continue;
      tested++;
      const lx = (i + .5) * 5 - v.W / 2 + rel.x, ly = (j + .5) * 4 + rel.y, lz = (k + .5) * 5 - v.D / 2 + rel.z;
      const x = e[0] * lx + e[4] * ly + e[8] * lz + e[12];
      const y = e[1] * lx + e[5] * ly + e[9] * lz + e[13];
      const z = e[2] * lx + e[6] * ly + e[10] * lz + e[14];
      const floor = world.height(x, z);
      const water = small ? world.waterAt(x, z) : null;
      const submerged = water && water.d > .4 && y - halfY <= water.y;
      let speed;
      if (submerged || y - halfY <= floor) {
        probe.set(x, submerged ? water.y : floor, z);
        speed = Math.max(0, -velocity(o, probe, speedAt).y);
        face.set(0, 1, 0);
        if (small) {
          // Pick the first surface under a real cell. Averaging opposite
          // banks could otherwise plant rubble in a trench below the roof.
          const d = probe.y - (y - halfY);
          if (d > depth) {
            depth = d; wet = !!submerged; landing.copy(probe); landingSpeed = speed;
          }
          continue;
        }
        ground = cluster(ground, probe, face, speed);
        if (Math.random() < .5) world.rubble(x, z, .5);
      } else if (world.solid(x, y - 1, z, skip)) {
        const target = world.hit.v, cell = world.hit.id;
        probe.set(x, y - 1, z);
        velocity(o, probe, speedAt);
        const normal = wallNormal(target, cell, probe, speedAt);
        speed = Math.max(0, -speedAt.dot(normal));
        if (speed < .5 && !(normal.y > 0 && speed > 0)) continue;
        walls = cluster(walls, probe, normal, speed);
        const resistance = target.hp[cell], crush = Math.round(massFactor * speed * speed);
        if (crush >= resistance) world.kill(target, cell, speedAt);
        else target.hp[cell] -= crush;
        // A fragile facade absorbs less energy than a solid pier.
        const recoil = Math.round(Math.min(crush, resistance * 1.4));
        if (recoil < hp[id]) {
          hp[id] -= recoil;
          if (crush < resistance) {
            const depth = (normal.y ? 2 : 2.5) - normal.dot(local);
            walls.blocked = Math.max(walls.blocked || 0, depth);
            if (normal.y > 0) {
              const d = (x - o.pos.x) ** 2 + (z - o.pos.z) ** 2;
              if (!walls.support || d < walls.distance) {
                walls.support = target; walls.id = cell; walls.distance = d;
                walls.clearance = halfY - 1;
              }
            }
          }
          continue;
        }
      } else continue;
      hp[id] = 0; v.alive--; o.n--; v.hurt = v.redo = true;
      if (world.fx) {
        if (Math.random() < .16) world.chunk(x, y, z, speedAt.x * .3 + rand(-14, 14), rand(2, 16), speedAt.z * .3 + rand(-14, 14), rand(.8, 3), v.style);
        if (dusty < 5 && Math.random() < .2) { dusty++; world.fx.dust(probe, rand(10, 22), 1, 6 + speed * .5); }
      }
    }
  }
  if (small && depth >= 0) {
    land(world, landing, wet, o.n, landingSpeed, o);
    return false;
  }
  if (ground && walls) walls.support = null;
  respond(world, o, walls, 'wall', tested);
  respond(world, o, ground, 'ground', tested);
  return o.n > 0;
}

// Sweep and prune by X, then test the actual occupied cuboids of each candidate.
// Restrict the expensive separating-axis test to parts whose swept bounds overlap.
function bounds(o) {
  const list = o.blocks || (o.blocks = []);
  list.length = 0;
  o.low = Infinity; o.high = -Infinity;
  const axes = o.axes || (o.axes = [V3(), V3(), V3()]);
  for (let i = 0; i < 3; i++) axes[i].setFromMatrixColumn(o.matrix, i);
  for (const v of o.vols) {
    if (!v.alive) continue;
    if (v.packedCount !== v.alive) {
      v.packedCount = v.alive;
      v.packed = wallBoxes(v).map(([x,y,z,w,h,d]) => ({
        offset: V3(x,y,z).add(v.rel), half: [w/2,h/2,d/2], radius: Math.hypot(w,h,d)/2,
        start: V3(), end: V3(), min: V3(), max: V3()
      }));
    }
    for (const box of v.packed) {
      box.start.copy(box.offset).applyMatrix4(o.previous);
      box.end.copy(box.offset).applyMatrix4(o.matrix);
      box.min.copy(box.start).min(box.end).addScalar(-box.radius);
      box.max.copy(box.start).max(box.end).addScalar(box.radius);
      o.low = Math.min(o.low, box.min.x); o.high = Math.max(o.high, box.max.x);
      list.push(box);
    }
  }
}

const axis = V3(), delta0 = V3(), delta1 = V3(), normal = V3();
function radius(axes, half, n) {
  return Math.abs(axes[0].dot(n)) * half[0] + Math.abs(axes[1].dot(n)) * half[1] + Math.abs(axes[2].dot(n)) * half[2];
}

// Exact for translation. For rotating sections the centers follow a chord over
// one physics step, with the current orientation used for projections.
function sweep(a, b, first, second, hit) {
  const A = first.axes, B = second.axes;
  delta0.subVectors(b.start, a.start); delta1.subVectors(b.end, a.end);
  let enter = 0, exit = 1, shallow = Infinity, correction = 0;
  for (let i = 0; i < 15; i++) {
    const n = i < 3 ? A[i] : i < 6 ? B[i-3] : axis.crossVectors(A[Math.floor((i-6)/3)], B[i%3]);
    if (i >= 6) { if (n.lengthSq() < 1e-9) continue; n.normalize(); }
    const r = radius(A, a.half, n) + radius(B, b.half, n);
    const s = delta0.dot(n), e = delta1.dot(n), v = e - s;
    if ((s > r && e > r) || (s < -r && e < -r)) return;
    if (Math.abs(v) > 1e-8) {
      const near = (-Math.sign(v) * r - s) / v;
      exit = Math.min(exit, (Math.sign(v) * r - s) / v);
      if (near > enter) {
        enter = near;
        normal.copy(n).multiplyScalar(-Math.sign(v));
        correction = r + Math.sign(v) * e;
      }
      if (enter > exit || enter >= hit.time) return;
    }
    if (!enter && r - Math.abs(s) < shallow) {
      shallow = r - Math.abs(s);
      normal.copy(n).multiplyScalar(s < 0 ? -1 : 1);
      correction = r - (s < 0 ? -e : e);
    }
  }
  if (enter >= hit.time || correction < -1e-6) return;
  // Average the two opposing support faces, retaining the lateral lever arm.
  const ca = hit.a.lerpVectors(a.start, a.end, enter);
  const cb = hit.b.lerpVectors(b.start, b.end, enter);
  const sep = relative.subVectors(cb, ca);
  for (let i = 0; i < 3; i++) {
    ca.addScaledVector(A[i], clamp(sep.dot(A[i]), -a.half[i], a.half[i]));
    cb.addScaledVector(B[i], clamp(-sep.dot(B[i]), -b.half[i], b.half[i]));
  }
  // A separating face at time zero must not mask another approaching
  // cuboid in a perforated section.
  ca.add(cb).multiplyScalar(.5);
  const closing = velocity(first, ca, speedAt).sub(velocity(second, ca, otherSpeed)).dot(normal);
  if (closing <= 0) return;
  hit.time = enter; hit.depth = Math.max(0, correction); hit.closing = closing;
  hit.point.copy(ca); hit.normal.copy(normal);
}

// Inverse effective mass along a contact normal. Hinges can move only about
// their pivot. Free sections receive equal and opposite impulses and torque.
function mobility(o, p, n) {
  if (o.sag) return 0;
  const h = o.hinge;
  arm.subVectors(p, h ? h.p : o.pos).cross(n);
  return h ? arm.dot(h.axis) ** 2 / (o.n * h.h ** 2) : (1 + arm.lengthSq() / Math.max(4, o.r ** 2)) / o.n;
}

export function wake(o) {
  o.sleep = null; o.age = 0; o.restAt = undefined;
  o.lastGround = o.lastWall = undefined;
}

function impulse(o, p, n, amount, depth) {
  if (o.sag) return;
  if (o.sleep) wake(o);
  const h = o.hinge;
  arm.subVectors(p, h ? h.p : o.pos).cross(n);
  if (h) { h.wa += arm.dot(h.axis) * amount / (o.n * h.h ** 2); return; }
  o.vel.addScaledVector(n, amount / o.n);
  o.w.addScaledVector(arm, amount / (o.n * Math.max(4, o.r ** 2)));
  o.pos.addScaledVector(n, depth);
  o.matrix.setPosition(o.pos);
}

const hit = { point: V3(), normal: V3(), a: V3(), b: V3(), time: 2, depth: 0 };
const otherSpeed = V3();
function collide(world, a, b) {
  hit.time = 2;
  for (const x of a.blocks) for (const y of b.blocks) {
    if (x.max.x < y.min.x || x.min.x > y.max.x || x.max.y < y.min.y || x.min.y > y.max.y || x.max.z < y.min.z || x.min.z > y.max.z) continue;
    sweep(x, y, a, b, hit);
  }
  if (hit.time > 1) return;
  const p = hit.point, n = hit.normal;
  const closing = hit.closing;
  const inverse = mobility(a, p, n) + mobility(b, p, n);
  if (inverse < 1e-8) return;
  const force = 1.12 * closing / inverse;
  const wa = a.sag || a.hinge ? 0 : 1/a.n, wb = b.sag || b.hinge ? 0 : 1/b.n;
  const correction = (hit.depth + .001) / (wa + wb || 1);
  impulse(a, p, n, -force, -correction * wa);
  impulse(b, p, n, force, correction * wb);
  if (closing > 2) world.onImpact(p, closing, 1, a, 'section');
  if (closing > 28) {
    const damage = Math.min(100, closing * closing * .018);
    world.tear(a, p, 2.7, damage, null);
    world.tear(b, p, 2.7, damage, null);
  }
  return true;
}

export function collideSections(world) {
  if (world.bodies.length < 2 || world.bodies.every(o => o.sleep)) return;
  const active = world.bodies.filter(o => o.n);
  for (const o of active) bounds(o);
  active.sort((a,b) => a.low - b.low);
  for (let i = 0; i < active.length; i++) {
    const a = active[i];
    for (let j = i + 1; j < active.length && active[j].low <= a.high; j++) {
      const b = active[j];
      if (!a.n || !b.n || (a.sag && b.sag) || (a.sleep && b.sleep)) continue;
      if (collide(world, a, b) && active.length > 2) {
        // Refresh geometry and endpoints after correction or breakage.
        // Preserve the original sort keys until the next physics step.
        const alo = a.low, blo = b.low;
        bounds(a); bounds(b);
        a.low = alo; b.low = blo;
      }
    }
  }
}
