// Fighters (you and rivals), beams, blasts, energy bolts and the giant bomb.
import * as THREE from 'three';
import { clamp, damp, lerp, rand, wrapAngle, V3 } from './util.js';
import { Body, PLANS, FORMS } from './creature.js';
import { boosts } from './campaign.js';
import { Brawl } from './moves.js';
import { newHit } from './strike.js';
import { meet, clearLine, machineContact, dropOrb } from './rays.js';
import { hostileShot, height as stature, evading } from './lineage.js';
import { canTransform, contact, even, lowAim, protectedTarget } from './melee.js';
import { stepTech, absorbTech, disposeTech } from './techniques.js';
import { paintSkill, clearSkill } from './skill-fx.js';
import { rupture } from './direction.js';
import { quiet, growAt } from './ascent.js';

const _a = V3(), _b = V3(), _c = V3(), _d = V3(), _o = V3(), _u = V3(), _w = V3(), UP = V3(0, 1, 0), SIDE = newHit(), REACH = 1500; // how far a beam carries
export const COST = { bolt: 3, beam: 14, nova: 28, bomb: 45, deep: 38 };
// Power level shown on screen, from the destruction caused so far
export const powerLevel = xp => Math.round(1000 * (1 + xp / 420) ** 1.55);
// The held-input fields a guard blanks: morph, busy and dead all spread this one mask.
const HELD = { mx: 0, mz: 0, fire: false, power: false, bomb: false, up: false, down: false, melee: false, meleeHold: false, nova: false, rage: false, run: false, deep: false };

const _hl = new THREE.Vector3(); // the left hand's own scratch: emit() is called with _a still in use
export class Fighter {
  constructor(G, key, o = {}) {
    this.G = G; this.key = key; const k = this.k = boosts(o.up), q = PLANS[key]; this.base = { ...q, hp: q.hp * k.hide, melee: q.melee * k.might, speed: q.speed * k.speed, run: q.run * k.speed, air: q.air && q.air * k.speed }; this.plan = { ...this.base }; this.sc = 1; this.xp = this.owed = this.blows = 0; this.form = 0; this.at = [0, 1e9, 1e9, 1e9]; this.morph = null; this.deep = 0; this.body = new Body(key, o.tint); /* small fighters: built at titan size, shown smaller */ this.ratio = (stature[key] || q.h) / q.h; if (stature[key]) { for (const k of ['h', 'rad', 'hover']) if (q[k]) this.plan[k] = this.base[k] = q[k] * this.ratio; this.size(1); } this.col = new THREE.Color(o.tint ?? this.plan.col); this.baseCol = this.col.clone(); this.rageCol = new THREE.Color(this.plan.rage);
    this.pos = V3(); this.vel = V3(); this.yaw = 0; this.maxHp = this.hp = this.plan.hp * (o.hp || 1); this.power = o.power || 1; this.energy = 100; this.rage = 0; this.rageT = 0; this.air = false; this.ai = !!o.ai;
    this.charge = 0; this.held = 0; this.beam = null; this.meleeT = 0; this.meleeHit = true; this.side = 1; this.stompT = 0; this.novaCd = 0; this.bomb = 0; this.stag = 0; this.roarT = 0; this.hitT = 0; this.sinceHit = 9; this.dead = false; this.dir = V3(0, 0, 1); this.turn = 0; this.move = 0; this.runA = 0; this.stepT = 0; this.crushT = 0; this.slow = 1; this.dashCd = 0; this.combo = 0; this.comboT = 0; this.fling = null; this.dash = null; this.tilt = 0; this.mv = 'jab'; this.rush = this.grab = this.seized = null; this.wind = this.gripT = this.pull = this.hits = this.hitsT = this.hitDmg = this.surge = this.surgeCd = this.surgeW = this.burstCd = 0;
    this.bm = G.fx.beam(this.col, { titan: 0, harbinger: 2, nhalos: 2, hrimnar: 0 }[key] ?? 1); this.orb = G.fx.orb(this.col); this.lamp = new THREE.PointLight(this.col, 0, 260, 1.3); G.scene.add(this.body.group, this.lamp);
  }
  spawn(p, yaw) { this.pos.copy(p); this.pos.y = this.G.world.height(p.x, p.z) + (this.plan.hover || 0); this.yaw = yaw; this.air = !!this.plan.hover; this.sync(0); }
  center(o) { return o.set(this.pos.x, this.pos.y + this.plan.h * .58, this.pos.z); }
  // The bones are read where the body stands now, not where it was drawn last frame: after a dash those are far apart.
  emit(o) { const g = this.body.group; if (g.position.distanceToSquared(this.pos) > 1) { g.position.copy(this.pos); g.updateMatrixWorld(true); } const e = this.plan.emit; if (e[0] === 'hands') { this.body.point('handL', 0, -2, 1, _hl); this.body.point('handR', 0, -2, 1, o).add(_hl).multiplyScalar(.5); return this.beam ? o.addScaledVector(this.dir, 4) : o; } return this.body.point(e[0], e[1], e[2], e[3], o); }
  // Distance from a point to this fighter's body line
  near(p) { const y = clamp(p.y, this.pos.y + this.plan.rad * .5, this.pos.y + this.plan.h * .92); return Math.hypot(p.x - this.pos.x, p.y - y, p.z - this.pos.z); }
  // Damage: rises a little with every bit of destruction, a lot with every form
  mul() { return this.power * FORMS[this.key][this.form].mul * (1 + Math.min(.5, this.xp / 60000)) * (this.rageT > 0 ? 1.7 : 1); }
  get pl() { return Math.round(powerLevel(this.xp) * (this.rageT > 0 ? 1.7 : 1) * (this.deep || this.charge ? 1 + .25 * Math.max(this.deep, this.charge) : 1)); }
  gain(n) { if (this.G.outcome || this.G.duel) return; this.xp += n * this.k.grow; }
  // Strong enough for the next form. When to change is up to whoever is playing.
  // What falls is banked and flows in at a steady rate, so one great collapse fills
  // the bar over several seconds instead of handing over a whole form at once.
  bank(n) { this.owed += n; }
  absorb(dt) { if (!this.owed || this.morph) return; const n = Math.min(this.owed, this.at[1] / 16 * dt); this.owed -= n; this.gain(n); }
  get ripe() { return !this.morph && !this.dead && this.form < 3 && this.xp >= this.at[this.form + 1]; }
  big = 1; // a titan larger than its kind
  size(s) { s *= this.big; this.sc = s; const p = this.plan, b = this.base; for (const k of ['h', 'rad']) p[k] = b[k] * s; if (b.hover) p.hover = b.hover * s; const v = 1 + (s - 1) * .7; for (const k of ['speed', 'run', 'air']) if (b[k]) p[k] = b[k] * v; this.body.group.scale.setScalar(s * this.ratio); }
  // One place for clearing a fighter's held input: the seven fields an input source can keep down.
  resetHeld() { this.held = this.charge = this.bomb = this.deep = this.wind = this.gripT = this.wantHit = 0; }
  // A form earned in a rush still gets its own stretch of the fight before the next.
  space(n) { const a = this.at; if (n < 3) a[n + 1] = Math.max(a[n + 1], this.xp + (a[n + 1] - a[n]) * .6); }
  transform(n) {
    this.space(n);
    const G = this.G, F = FORMS[this.key][n]; this.morph = { t: 0, from: this.sc / this.big, to: F.sc, n, next: 0 }; this.beam = null; this.charge = this.held = this.bomb = this.deep = 0; this.stag = 0; G.audio.roar(this.key, 1); G.audio.beam(1); if (!this.ai) { if(!quiet)G.slowT = Math.max(G.slowT, .19); G.toast(F.name, 'Power level ' + this.pl.toLocaleString()); }
  }
  // The change itself: the ground shakes, rubble lifts off the street, then the new form bursts out.
  morphing(dt) {
    const M = this.morph, G = this.G, W = G.world, F = FORMS[this.key][M.n]; M.t += dt / 3.3; const t = Math.min(1, M.t); this.roarT = 0; if(!quiet)G.shake(t < .56 ? .12 + t * .42 : .1, true); if (!this.ai) { G.white = Math.max(G.white, Math.exp(-(((t - .56) / .05) ** 2)) * (quiet?0:.13)); G.rush = (quiet?0:.15)*clamp(t * 7) * clamp((.62 - t) * 14); G.rushC.copy(this.col).lerp(_c2.set(F.col), clamp(t * 2)); }
    if ((M.next -= dt) < 0) { M.next = .16; const a = rand(6.28), R = this.plan.rad * rand(1.2, 3.2); if (W.phys) W.phys.kick(_a.set(this.pos.x, W.height(this.pos.x, this.pos.z), this.pos.z), 55 * this.sc, 7 + t * 8, _b.set(0, 14, 0)); W.chunk(this.pos.x + Math.cos(a) * R, W.height(this.pos.x, this.pos.z) + 1, this.pos.z + Math.sin(a) * R, 0, rand(16, 34), 0, rand(1, 2.6)*Math.max(.38,this.ratio), 6); G.fx.ring(_a.set(this.pos.x, W.height(this.pos.x, this.pos.z), this.pos.z), this.plan.rad * 1.4, 12, 40 + t * 30, 7); this.center(_a); if(!quiet)G.fx.flash(_a,F.col,1250*t*Math.max(.22,this.ratio*this.ratio),.19); }
    this.baseCol.lerp(_c2.set(F.col), Math.min(1, dt * 3)); if (!M.grown && t > .55) { M.grown = true; rupture(this,M,F); M.first=this.body.extras.length; this.body.setForm(M.n); this.form = M.n; } { const g = clamp((t - .5) / .16), e = g * g * (3 - 2 * g); this.size(lerp(M.from, M.to, e) * (1 + Math.sin(M.t * 70) * (quiet?0:.006) * (1 - e) * Math.min(1, t * 3))); }
    if (t >= 1) { this.morph = null; this.size(F.sc); this.baseCol.set(F.col); const old = this.maxHp, base = this.hp0 || (this.hp0 = old); this.maxHp = base * F.hp; this.hp = Math.min(this.maxHp, this.hp + this.maxHp * .45); this.energy = 100; this.center(_a); if(!quiet){G.flash=.06; G.fx.shock(_a, 270, 1.2, .64);G.fx.flash(_a,F.col,3100*Math.max(.22,this.ratio*this.ratio),.39)} this.nova(58 * this.sc, 80, quiet); if (!this.ai) this.G.onForm && this.G.onForm(this); }
  }
  // Sent flying. The body ploughs through whatever is in the way until it runs out of speed.
  launch(dir, v, up, by, n = 0) {
    if (protectedTarget(this) || this.G.over || this.G.payout) return; const G = this.G; if (!this.ai && G.rival && G.rival.boss) { if (this.flung > G.time) return; this.flung = G.time + (n ? 9 : 2.5); /* time to fight back between falls */ } this.cancelHold(); this.fling = { t: 0, by, n, skid: 0, wall: 0, down: up < -40, trail: 0 }; this.dash = null; this.vel.set(dir.x, 0, dir.z).normalize().multiplyScalar(v); this.vel.y = up; this.air = true; this.pos.y += up > 0 ? 6 * this.sc : 0; this.beam = null; this.charge = this.held = this.bomb = this.deep = 0; this.meleeT = 0; this.stag = 1; this.yaw = Math.atan2(-dir.x, -dir.z); G.audio.whoosh(2);
  }
  fly(dt, I) {
    const G = this.G, W = G.world, P = this.plan, fx = G.fx, q = this.fling, p = this.pos, low = P.rad * .45; q.t += dt; this.stag = 1; this.vel.y -= 30 * dt; p.addScaledVector(this.vel, dt); const lim = 606; if (Math.abs(p.x) > lim || Math.abs(p.z) > lim) { p.x = clamp(p.x, -lim, lim); p.z = clamp(p.z, -lim, lim); this.vel.multiplyScalar(.2); } if (p.y > 260) this.vel.y = Math.min(this.vel.y, 0);
    let g = W.height(p.x, p.z), sp = this.vel.length(); _d.copy(this.vel).normalize(); if ((q.trail -= dt) <= 0) {
      q.trail = .045; _b.copy(this.vel).multiplyScalar(.55); let n = 0; for (const o of [0, 1]) n += W.damage(_a.copy(p).addScaledVector(_d, P.rad * o).setY(p.y + P.rad * (.5 + o * .3)), P.rad * 1.25, 460, _b); fx.dust(p, P.rad * .8, 1, 10, .5);
      if (n) { this.vel.multiplyScalar(1 - Math.min(.16, n * .0016)); G.shake(Math.min(1.1, .2 + n * .02), true); G.audio.crunch(1); fx.dust(_a, 18, 3, 26); fx.sparks(_a, 12, 60); if (q.wall++ === 0 && sp > 60) { fx.shock(_a, 170, 1.6, .7); G.audio.collapse(1); G.audio.boom(.8); G.shake(1.6); fx.ring(_a, 12, 26, 70, 12); if (W.phys) W.phys.kick(_a, 34, 34, _b); this.hurt(45, null, false); } }
    }
    if (p.y <= g + low) {
      p.y = g + low; const v = -this.vel.y; if (q.skid++ === 0) { // first touch
        const s = clamp((sp + v) / 190, .35, 1.7), R = P.rad * (.9 + s * .8); W.crater(p.x, p.z, R, 3 + s * (q.down ? 15 : 5), q.down ? -30 : -10.5); _a.set(p.x, g + 3, p.z); W.damage(_a, R * 1.3, 220); fx.shock(_a, R * 8, 2, 1); fx.ring(_a, R, 50, 90 * s, 16); fx.fire(_a, R * .5, 8, 30); fx.flash(_a, 0xffa050, 6000, .5); G.shake(2 + s); G.audio.boom(1.2); G.audio.collapse(1); if (W.phys) W.phys.kick(_a, R * 2.6, 26 * s, null); for (let i = 0; i < 16 * s; i++) { const a = rand(6.28), c = Math.cos(a), z = Math.sin(a); W.slab(p.x + c * R * .8, g + 2, p.z + z * R * .8, c * rand(8, 30), rand(16, 44), z * rand(8, 30), 6, rand(.9, 1.6)); } this.hurt(q.down ? 110 : 40, null, false);
      }
      this.vel.y = v > 40 && q.skid < 3 && !q.down ? v * .28 : 0; const f = Math.exp(-(q.down ? 5 : 1.5) * dt); this.vel.x *= f; this.vel.z *= f; q.dug = (q.dug || 0) + sp * dt; if (q.dug > 9 && !W.sea(p.x)) { // dig a trench
        q.dug = 0; W.crater(p.x, p.z, P.rad * .95, clamp(sp * .035, 1.2, 4.6)); fx.dust(p, 14, 3, 20); for (let i = 0; i < 3; i++) { const s = i & 1 ? 1 : -1; W.slab(p.x + _d.z * s * P.rad * .8, g + 2, p.z - _d.x * s * P.rad * .8, _d.z * s * rand(8, 20) + this.vel.x * .3, rand(10, 26), -_d.x * s * rand(8, 20) + this.vel.z * .3, 6, rand(.8, 1.4)); } fx.sparks(p, 8, 40);
      }
    }
    sp = Math.hypot(this.vel.x, this.vel.z); const canTech = !this.dead && q.t > .42 && this.energy > 6; if ((canTech && I.up) || (q.skid && sp < 16) || (this.plan.fly && !q.skid && q.t > 2.3 && !this.dead) || q.t > 6) { // back in control
      const tech = canTech && I.up; this.fling = null; this.stag = tech ? 0 : .8; this.vel.multiplyScalar(.12); if (tech) { this.energy -= 6; this.center(_a); fx.shock(_a, 150, 1.6, .6); fx.flash(_a, this.col, 3000, .3); G.audio.whoosh(2); this.dashCd = .5; } this.air = this.pos.y > g + low + 4; if (!this.air) this.pos.y = g;
    }
    this.tilt = damp(this.tilt, this.fling ? -1.32 : 0, 9, dt); this.body.group.rotation.z = this.fling && !q.skid ? Math.sin(q.t * 9) * .3 : 0;
  }
  // How many times a launched enemy can be caught again
  get links() { return this.surge > 0 ? 5 : 3; }
  // Vanish and reappear in the flight path of the enemy you just launched.
  streak(p) { const fx = this.G.fx, c = this.col; for (let i = 0; i < 22; i++) { const a = rand(6.28), r = this.plan.rad * rand(.1, 1.1), y = rand(0, this.plan.h); for (let j = 0; j < 3; j++) fx.add(p.x + Math.cos(a) * r, p.y + y + j * 5, p.z + Math.sin(a) * r, rand(.7, 1.6), 0, rand(60, 190), 0, 0, rand(.14, .3), 0, 0, c.r * 2 + .6, c.g * 2 + .6, c.b * 2 + .6, 1, 3); } fx.shock(this.center(_c), 90, 1, .35); }
  chase(foe, v) {
    const G = this.G, q = foe.fling;
    if (!q || q.by !== this || q.t <= .14 || q.n >= this.links || protectedTarget(foe) || !this.can(8)) return;
    this.pay(8); this.streak(this.pos); G.audio.whoosh(2); G.audio.zap(.8); const d = _d.copy(foe.vel), s = d.length() || 1; d.multiplyScalar(1 / s); this.pos.copy(foe.pos).addScaledVector(foe.vel, .16).addScaledVector(d, (this.plan.rad + foe.plan.rad) * .8); this.pos.x = clamp(this.pos.x, -606, 606); this.pos.z = clamp(this.pos.z, -606, 606); this.pos.y = Math.max(this.pos.y, G.world.height(this.pos.x, this.pos.z)); this.air = true; this.vel.set(0, 6, 0); this.yaw = Math.atan2(foe.pos.x - this.pos.x, foe.pos.z - this.pos.z); this.streak(this.pos); G.world.damage(this.center(_a), this.plan.rad * 1.5, 500, null); this.dash = { t: 0, foe, flight: q, n: q.n + 1, dx: d.x, dz: d.z, v, k: 0 }; this.mv = 'flurry'; this.meleeT = 1; this.meleeHit = true; this.side = -this.side;
  }
  dashing(dt) {
    const d = this.dash, G = this.G, f = d.foe; d.t += dt; this.vel.set(0, 2, 0); const m = this.mul() * this.plan.melee, van = d.van; if (protectedTarget(f) || (!van && (!f.fling || f.fling !== d.flight || f.fling.by !== this))) { this.dash = null; return; }
    if (!van && f.fling) { // caught: held in the air by a storm of blows
      f.vel.set(0, 1, 0); f.fling.t = Math.min(f.fling.t, .3); if (d.k < 3 && d.t > .13 + d.k * .09) { d.k++; this.side = -this.side; this.mv = 'flurry'; this.meleeT = 1; this.meleeHit = true; if (!this.landed(f, 15 * m, null, false) || f.dead) { this.dash = null; return; } f.center(_a); G.fx.sparks(_a, 12, 55, [this.col.r, this.col.g, this.col.b]); G.fx.shock(_a, 40, .7, .25); G.audio.boom(.4); G.shake(.5); } if (d.t > .36 && this.mv === 'flurry') { this.mv = d.v === 'rise' ? 'rise' : 'smash'; this.meleeT = .75; this.meleeHit = true; } }
    if (d.t < (van ? .17 : .5)) return; this.dash = null; const last = d.n >= this.links || d.v === 'slam', i = van ? 4 : last ? 3 : d.v === 'rise' ? 5 : d.n & 1 ? 1 : 2, a = Math.atan2(d.dx, d.dz) + [0, Math.PI + rand(-.35, .35), rand(1, 2) * (this.side > 0 ? 1 : -1), 0, 0, Math.PI][i]; if (!this.landed(f, (van ? 86 : last ? 84 : 48) * m, null, false) || f.dead) return; f.center(_a); G.impact(_a, this, last ? 1.2 : 1); _d.set(Math.sin(a), 0, Math.cos(a)); f.launch(_d, [0, 125, 150, 45, 160, 24][i], [0, 62, 20, -210, 26, 122][i], this, van ? 0 : last ? 9 : d.n); if (!van) this.say(last ? 'Meteor drop' : d.v === 'rise' ? 'Skyward chase' : 'Chase ' + d.n);
  }
  // The last blow of a string: everything in front goes flying. pw: a breaker, drawn back this far.
  smash(ay, pw = 0) {
    const G = this.G, W = G.world, m = this.mul() * this.plan.melee * (1 + pw * .75), Z = this.sc * (1 + pw * .55); if (pw) { const a = Math.PI / 2 - ay, s0 = this.plan.rad + 26 * this.sc; if (!this.air) G.quakes.push({ p: V3(this.pos.x, 0, this.pos.z), k: pw, own: this, t: 0, st: 1, arms: [-.05, .05].map(o => ({ a: a + o, d: s0, t: .04, n: 3 + Math.round(pw * 5) })) }); G.shake(1 + pw); } _d.set(Math.sin(ay), 0, Math.cos(ay)); const d = _d.clone(); this.center(_a).addScaledVector(d, this.plan.rad + 15 * this.sc);
    this.lowAim = lowAim(this, this.foe());
    const p = _a.clone().setY(this.pos.y + this.plan.h * (.58 - .38 * this.lowAim));
    const targets = G.fighters.map(f => contact(this, f, p, d, 26 * Z));
     _b.copy(d).multiplyScalar(105).setY(26); let n = 0; for (const y of [.2, .5, .8]) n += W.damage(_c.set(p.x, this.pos.y + this.plan.h * y, p.z), 25 * Z, 320 * (1 + pw), _b); if (W.phys) W.phys.kick(p, 34 * Z, 30, _b); let hit = null;
    // An intermediate smash (Orren and Hrimnar) keeps the chain in reach.
    // Standalone smashes, held breakers and the terminal smash still launch.
    const send = pw || !this.inString() || this.finisher();
    for (const [i, point] of targets.entries()) {
      const f = G.fighters[i];
      if (!point || !this.landed(f, 105 * m, null, false)) continue;
      hit = f; G.impact(point, this, 1.15);
      if (send && !f.machine && !f.dead && !f.fling && !f.rush) f.launch(d, 158 + pw * 30, 24, this, 0);
      if (!pw) this.say('Smash');
    }
    G.army && G.army.area(p, 42 * this.sc, 200, this);
    if (n && !hit) G.impact(p, this, .55); if (n || hit) { G.audio.boom(1.1); G.shake(1.7); G.fx.dust(p, 24, 9, 30); G.fx.shock(p, 150, 1.6, .6); G.fx.sparks(p, 30, 80, [this.col.r, this.col.g, this.col.b]); }
  }
  hurt(d, dir, heavy, autoLaunch = true) {
    if (this.dead || this.G.over || this.G.payout || evading(this)) return; if (this.rush && d < 170) { d *= .5; heavy = false; } /* a rush shrugs off small hits */ if (this.morph || (!this.ai && this.G.god)) d = 0; if (this.rageT > 0) d *= .6; if (!this.ai) d *= this.G.armor; d = absorbTech(this, d); this.hp -= d; this.hitT = Math.min(1, this.hitT + d / 60); this.sinceHit = 0; this.rage = Math.min(100, this.rage + d * .06);
    if (autoLaunch && heavy && d > 130 && dir && !this.fling && this.hp > 0) this.launch(dir, clamp(70 + d * .22, 80, 165), 30, null);
    if (heavy && d > 40 && !(this.time0 > this.G.time)) { const R = this.G.rival; if (!this.ai && (!R || R.machine)) this.time0 = this.G.time + 3; /* gunfire can't break your charge again for a while */ this.stag = 1; this.cancelHold(); if (dir) this.vel.addScaledVector(dir, autoLaunch ? 30 : 8); if (this.charge > 0) { this.charge = this.held = 0; } }
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.beam = null; this.charge = 0; this.bomb = 0; this.G.onDown(this); }
  }
  fire(c) {
    const G = this.G; this.energy -= COST.beam + 22 * c; this.energy = Math.max(0, this.energy);
    this.beam = { t: 0, dur: .75 + 2.5 * c, r: lerp(3.2, 11.5, c) * (.35 + .65 * this.sc) * (this.rageT > 0 ? 1.3 : 1), pow: c, len: 0, tick: 0, hit: false }; this.emit(_o); this.dir.copy(this.aim).sub(_o).normalize(); this.fade = 0; this.bm.form(this.form + (this.rageT > 0 ? 1 : 0)); G.fx.flash(_o, this.col, 1500 + 2500 * c, .25); G.fx.spray(_o, this.dir, 8 + Math.round(16 * c), 120, [this.col.r, this.col.g, this.col.b], .8, 1); G.audio.beam(c, this.key, this); if (!this.ai || this.dist() < 300) G.shake(.4 + c); if (c > .5) { G.fx.shock(_o, 90, 1.1); if (this.pos.y < 20) { G.fx.ring(_a.set(this.pos.x, G.world.height(this.pos.x, this.pos.z), this.pos.z), 10, 24, 60, 11); } }
  }
  dist() { return this.pos.distanceTo(this.G.camera.position); }
  sync(dt) { this.body.group.position.copy(this.pos); this.body.group.rotation.y = this.yaw; }
  get grounded() { return !this.air && !this.fling && !this.seized && !this.dash && (!this.plan.hover || this.dead); }
  // A shove or blast can move the fighter or the ground after its animation tick.
  refreshGround() {
    if (!this.grounded) return;
    const W = this.G.world, group = this.body.group;
    this.pos.y = W.height(this.pos.x, this.pos.z);
    if (!W.gdirty && group.position.equals(this.pos) && group.rotation.y === this.yaw) return;
    this.sync(0);
    this.body.plant(W, true);
  }
  update(dt, I) {
    const G = this.G, W = G.world, P = this.plan, fx = G.fx, gy = W.height(this.pos.x, this.pos.z); this.aim = I.aim; I = stepTech(this, dt, I); this.sinceHit += dt; this.hitT = Math.max(0, this.hitT - dt * 3); this.stag = Math.max(0, this.stag - dt * 1.8); this.roarT = Math.max(0, this.roarT - dt); this.novaCd = Math.max(0, this.novaCd - dt); this.dashCd = Math.max(0, this.dashCd - dt);
    if (this.morph) { this.morphing(dt); I = { ...I, ...HELD }; }
    // A repeated escape signal must not also spend a second charge on Nova.
    if (!I.nova) this.waitNovaRelease = false;
    else if (this.waitNovaRelease) I = { ...I, nova: false };
    const rawI = I; if (I.nova && !this.dead && !this.morph && this.burstCd <= 0 && this.energy >= 25 && (this.fling && this.fling.t > .12 || this.seized || this.stag >= .5) && !G.over) { this.burst(); this.waitNovaRelease = true; I = { ...I, nova: false }; } const act = !this.dead && this.stag < .5; const rawUp = I.up; if (this.fling || this.dash || this.rush || this.grab) I = { ...I, ...HELD }; if (this.dash) this.dashing(dt); if (this.dead) I = { ...I, ...HELD };
    // energy and rage
    const powering = act && (I.power || this.morph) && !this.beam && !I.fire && this.bomb <= 0; this.energy = clamp(this.energy + dt * (powering ? 42 : this.rageT > 0 ? 18 : 6.5) * this.k.surge, 0, 100); if (this.sinceHit > 7 && !this.dead) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * .012 * this.k.heal * dt);
    if (powering) { this.pw = Math.min(1, (this.pw || 0) + dt); G.shake(.25, true); if (Math.random() < dt * 9) { const a = rand(6.28); W.chunk(this.pos.x + Math.cos(a) * 22, gy + 1, this.pos.z + Math.sin(a) * 22, rand(-3, 3), rand(20, 42), rand(-3, 3), rand(.8, 2.4), 6); } if (Math.random() < dt * 5) fx.ring(_a.set(this.pos.x, gy, this.pos.z), 14, 12, 34, 7); } else this.pw = 0; this.surging(dt, !!I.power && powering && !this.morph && !this.ai); G.audio.hold('power' + this.ai, powering, .5 + (this.pw || 0) * .5);
    if (I.change && this.ripe && canTransform(this)) this.transform(this.form + 1);
    if (act && I.rage && this.rage >= 100 && this.rageT <= 0) { this.rageT = 20; this.rage = 0; this.hp = Math.min(this.maxHp, this.hp + this.maxHp * .3); this.energy = 100; this.roarT = 1.1; G.audio.roar(this.key, 1); G.shake(1.6); fx.shock(this.center(_a), 260, 2, 1); fx.flash(_a, this.rageCol, 6000, .9); this.nova(46, 70); G.toast && !this.ai && G.toast('Ascended', 'Stronger attacks for 20 seconds'); }
    if (this.rageT > 0) { this.rageT -= dt; } this.col.lerpColors(this.col, this.rageT > 0 ? this.rageCol : this.baseCol, 1 - Math.exp(-6 * dt));

    // movement
    if (this.fling) this.fly(dt, { up: rawUp }); else { this.tilt = damp(this.tilt, this.rush ? P.fly ? 1.05 : .32 : 0, this.rush ? 12 : 7, dt); this.body.group.rotation.z = damp(this.body.group.rotation.z, 0, 8, dt); } const flung = !!this.fling;
    const busy = this.beam || this.charge > .15 || this.bomb > 0 || this.deep > 0 || this.wind > .1 || powering, sp = (this.air && P.fly ? (I.run ? P.air * 1.55 : P.air) : (I.run ? P.run : P.speed)) * (busy ? .32 : 1) * (this.rageT > 0 ? 1.25 : 1) * this.slow * (this.stag > 0 ? .4 : 1), tx = I.mx * sp, tz = I.mz * sp, k = this.air && !P.fly ? .8 : this.air ? 3.2 : 4.5;
    if (!flung) { this.vel.x = damp(this.vel.x, tx, k, dt); this.vel.z = damp(this.vel.z, tz, k, dt); } this.slow = damp(this.slow, 1, 3, dt);
    // Fixed world envelope with space above authored peaks and Stormcrown.
    // A combat launch follows its own trajectory. Descent remains unrestricted.
    const ceiling = Math.max(G.sc?.boss==='fortress' ? 280 : 220,(W.gmax||0)+100);
    if (flung) { /* fly() moves it */ } else if (P.fly) {
      if (I.up && !this.air) { this.air = true; this.vel.y = 30; fx.ring(_a.set(this.pos.x, gy, this.pos.z), 8, 20, 50, 9); G.audio.whoosh(); }
      if (this.air) {
        const climb = clamp((ceiling-this.pos.y)/32)*48;
        const want = this.dead ? -60 : I.down ? -62 : I.up ? climb : 0;
        this.vel.y = damp(this.vel.y,want,4,dt);
      }
    } else if (I.up && !this.air && act && !busy) { this.air = true; this.vel.y = 56; this.pos.y += .5; fx.ring(_a.set(this.pos.x, gy, this.pos.z), 10, 26, 60, 11); W.crater(this.pos.x, this.pos.z, 12, 1.6); G.audio.thud(1); G.shake(.8); }
    if (this.air && !P.fly && !flung) this.vel.y -= 36 * dt;
    if (!flung) {
      const top = Math.max(this.pos.y,ceiling);
      this.pos.addScaledVector(this.vel,dt);
      if (P.fly && this.pos.y>=top && this.vel.y>0) { this.pos.y=top; this.vel.y=0; }
    }
    const lim = 612; this.pos.x = clamp(this.pos.x, -lim, lim); this.pos.z = clamp(this.pos.z, -lim, lim);
    const base = W.height(this.pos.x, this.pos.z) + (this.dead ? 0 : P.hover || 0);
    if (!flung && this.air && this.pos.y <= base) {
      const v = -this.vel.y;
      this.pos.y = base;
      if (!P.hover || this.dead) this.air = false;
      this.vel.y = Math.max(0, this.vel.y);
      if (v > 30 && !P.hover) {
        this.land(v);
        this.pos.y = W.height(this.pos.x, this.pos.z);
      }
    } else if (!flung && !this.air) this.pos.y = this.grounded ? base : damp(this.pos.y, base, 14, dt);

    // facing
    const ax = I.aim.x - this.pos.x, az = I.aim.z - this.pos.z, ay = Math.atan2(ax, az), sv = Math.hypot(this.vel.x, this.vel.z), face = this.tech?.active ? Math.atan2(this.tech.active.dir.x,this.tech.active.dir.z) : busy || I.fire || this.meleeT > 0 || I.lock ? ay : (Math.hypot(I.mx, I.mz) > .1 ? Math.atan2(this.vel.x, this.vel.z) : this.yaw);
    let dy = wrapAngle(face - this.yaw); if (!this.dead && !flung) { const r = clamp(dy * 5, -(P.fly ? 7 : 3.4), P.fly ? 7 : 3.4); this.yaw += r * dt; this.turn = damp(this.turn, r, 5, dt); }
    // walk through things
    this.crushT -= dt; if (this.crushT <= 0 && !flung && (sv > 5 || Math.abs(this.vel.y) > 8 || this.dead)) {
      this.crushT = .07; let n = 0; const d = 34 + sv * 1.5, nx = sv > 1 ? this.vel.x / sv * 3 : 0, nz = sv > 1 ? this.vel.z / sv * 3 : 0; _b.copy(this.vel).multiplyScalar(.7);
      for (const h of [.1, .34, .6, .82]) n += W.damage(_a.set(this.pos.x + nx, this.pos.y + P.h * h, this.pos.z + nz), P.rad * (h > .7 ? .8 : 1.12), d, _b);
      if (n) { this.slow = Math.max(.42, this.slow - n * .008 * (P.fly ? 1.2 : .7)); G.shake(Math.min(.5, n * .03), true); G.audio.crunch(Math.min(1, n / 20), this); for (let i = 0; i < Math.min(3, n); i++) fx.dust(_a.set(this.pos.x + rand(-P.rad, P.rad), this.pos.y + rand(4, P.h * .8), this.pos.z + rand(-P.rad, P.rad)), rand(8, 14), 1, 9); }
    }
    // steps
    this.move = damp(this.move, this.air ? 0 : clamp(sv / P.speed), 7, dt); this.runA = damp(this.runA, clamp((sv - P.speed) / (P.run - P.speed)), 5, dt);
    if (!this.air) { const o0 = Math.sin(this.body.phase - Math.PI / 2), cyc = 4 * this.sc * Math.max(.54,this.ratio) * P.j.hips[1] * Math.sin(P.stride * (.6 + .4 * this.runA)) * .95; this.body.phase += sv / cyc * 6.283 * dt; const o1 = Math.sin(this.body.phase - Math.PI / 2); if (sv > 4 && o0 * o1 < 0) this.step(o1 > 0 ? 'footL' : 'footR', sv); }

    // attacks
    if (act) {
      if (I.fire && !this.beam && this.bomb <= 0 && !powering) { this.held += dt; if (this.held > .2) { const mx = clamp((this.energy - COST.beam) / 22); if (this.energy >= COST.beam) this.charge = Math.min(mx, this.charge + dt / 2.3 * (this.foe() && this.foe().fling && this.foe().fling.by === this ? 2.6 : 1)); else if (!this.ai && this.held < .25) G.audio.deny(); } }
      else if (this.held > 0) { if (this.charge > .06) { const f = this.foe(); if (f && f.fling && f.fling.by === this) this.say('Beam finish'); this.fire(this.charge); } else if (!this.beam && this.energy >= COST.bolt) { const f = this.comboT > 0 && this.can(6) && this.foe(); if (f && !f.fling && this.gap(f) < 30 * this.sc) this.pointBlank(f); else { this.energy -= COST.bolt; this.bolt(); } } this.held = 0; this.charge = 0; }
      this.brawl(dt, I, ay, sv);
      if (I.nova && this.novaCd <= 0 && this.stompT <= 0 && this.energy >= COST.nova) { this.energy -= COST.nova; this.novaCd = 4; this.stompT = 1; this.stomped = false; }
      if (I.bomb && !this.beam && (this.bomb > 0 || this.energy >= COST.bomb)) { if (this.bomb === 0) this.bomb = .02; const g = dt / 4.2; if (this.energy > 0) { this.bomb = Math.min(1, this.bomb + g); this.energy -= g * 55; } G.shake(.2 + this.bomb * .5, true); }
      else if (this.bomb > 0) { if (this.bomb > .18) this.throwBomb(); this.bomb = 0; }
      // Earthbreaker: gather power, then drive it into the ground
      if (I.deep && !this.beam && !this.charge && (this.deep > 0 || this.energy >= COST.deep)) { this.deep = Math.min(1, Math.max(.02, this.deep) + dt / 1.7); G.shake(.15 + this.deep * .4, true); if (Math.random() < dt * 9) { G.deepAim(this, _b); fx.ring(_b, 6 + this.deep * 16, 10, -14, 5); fx.heat(_b, 6 + this.deep * 14, .5 + this.deep * .5, .3); } }
      else if (this.deep > 0) { if (this.deep > .15 && this.energy >= COST.deep * .6) { this.energy = Math.max(0, this.energy - COST.deep); G.deepAim(this, _b); G.earthbreak(_b.clone(), this.deep, this); this.stompT = 1; this.stomped = true; } this.deep = 0; }
    } else { this.held = 0; this.deep = 0; this.cancelHold(); }
    G.audio.hold('charge' + this.ai, this.charge > 0 || this.bomb > 0 || this.deep > 0, Math.max(this.charge, this.bomb, this.deep));
    this.brawlTick(dt, ay, rawI);
    if (this.stompT > 0) { this.stompT = Math.max(0, this.stompT - dt * 1.5); if (!this.stomped && this.stompT < .5) { this.stomped = true; this.nova(76, 78 * this.k.blast); } }
    const u = this.body.u; u.uChg.value = damp(u.uChg.value, Math.max(this.charge, this.beam ? .9 : 0, this.bomb, this.deep, powering ? .5 : 0), 8, dt); this.body.glowUp(dt, this.dead ? 0 : this.morph ? (this.morph.t < .56 ? .73 : .28) : Math.max(this.rageT > 0 ? .9 : 0, this.surge > 0 ? .5 : 0, this.wind * .6, this.rush ? .7 : 0, powering ? .75 : 0, this.charge * .55, this.deep * .8, this.bomb * .7, this.form === 3 ? .34 : 0)); u.uAura.value = damp(u.uAura.value, this.rageT > 0 ? .8 : powering ? .35 : 0, 5, dt); u.uHit.value = this.hitT * .7; u.uCol.value.copy(this.col);
    if(this.morph){const m=this.morph; if(m.grown)for(let j=m.first;j<this.body.extras.length;j++){const e=this.body.extras[j];e.material.userData.grow.value=growAt(m.t)} u.uChg.value=Math.max(u.uChg.value,(quiet?.1:.27)*Math.sin(Math.PI*m.t)**2); }
    this.sync(dt); const c = this.center(_a), h = Math.hypot(ax, az); const fwd = (this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw)) / 90;
    this.body.group.rotation.x = damp(this.body.group.rotation.x, this.air && P.fly ? clamp(fwd, -.4, 1) * .55 : 0, 5, dt); if (Math.abs(this.tilt) > .02) this.body.group.rotation.x = this.tilt; this.body.group.rotation.order = 'YXZ';
    this.body.animate(dt, { tech:this.tech?.active, morph:this.morph, time: G.time + (this.ai ? 7 : 0), move: this.move, run: this.runA, air: this.air, fwd, turn: this.turn, aimYaw: wrapAngle(ay - this.yaw), aimPitch: Math.atan2(I.aim.y - c.y, h), charge: this.charge, charging: this.charge > 0, firing: !!this.beam, power: powering, bomb: this.bomb > 0 || this.deep > .02, melee: this.meleeT, mv: this.mv, lowAim: this.lowAim, lowTarget: this.lowAim && this.foe(), wind: this.wind, grab: !!this.grab, rush: !!this.rush, side: this.side, stomp: this.stompT, stag: this.stag, roar: this.roarT, dead: this.dead }, this.grounded ? W : null);
    // Pose the body before tracing, so the charge and the contact share an emitter.
    this.updateBeam(dt); this.emit(_o); const orbP = _o;
    if (this.bomb > 0) { const r = lerp(3, 27, this.bomb); this.center(orbP); orbP.y = this.pos.y + P.h + r + 8; this.orb.visible = true; this.orb.position.copy(orbP); this.orb.scale.setScalar(r * rand(.985, 1.015)); this.orb.material.uniforms.uCol.value.copy(this.col); fx.glow(orbP, r * 2.4, _c2.copy(this.col).multiplyScalar(.9), .05); for (let i = 0; i < 2; i++) { const a = rand(6.28), q = rand(30, 90); fx.add(orbP.x + Math.cos(a) * q, orbP.y + rand(-60, 20), orbP.z + Math.sin(a) * q, .7, -Math.cos(a) * q * 1.6, rand(10, 50), -Math.sin(a) * q * 1.6, 0, .55, 0, 0, this.col.r * 6, this.col.g * 6, this.col.b * 6, 1, 2); } }
    else if (this.charge > 0) { const r = lerp(1, 5.4, this.charge) * rand(.92, 1.08); this.orb.visible = true; this.orb.position.copy(orbP); this.orb.scale.setScalar(r); this.orb.material.uniforms.uCol.value.copy(this.col); fx.glow(orbP, r * 3.4, _c2.copy(this.col).multiplyScalar(1.1), .05); if (Math.random() < .3 + this.charge) { const a = rand(6.28), b = rand(-1, 1), q = rand(14, 34); fx.add(orbP.x + Math.cos(a) * q, orbP.y + b * q, orbP.z + Math.sin(a) * q, .4, -Math.cos(a) * q * 2.4, -b * q * 2.4, -Math.sin(a) * q * 2.4, 0, .4, 0, 0, this.col.r * 6, this.col.g * 6, this.col.b * 6, 1, 2); } if (this.charge > .5 && Math.random() < dt * 4) fx.ring(_a.set(this.pos.x, gy, this.pos.z), 14, 10, 30, 6); if (this.charge > .75) G.shake(.22, true); }
    else this.orb.visible = false;
    const li = Math.max(this.charge * 900, this.bomb * 2600, this.beam ? 1500 : 0, this.rageT > 0 ? 500 : 0, powering || this.morph ? 1700 : 0) * rand(.85, 1.1); this.lamp.intensity = damp(this.lamp.intensity, li, 14, dt); this.lamp.color.copy(this.col); this.lamp.position.copy(this.orb.visible ? this.orb.position : _o).addScaledVector(this.dir, 5);
    if (this.rageT > 0 || powering) for (let i = 0; i < 2; i++) { const a = rand(6.28), r = P.rad * rand(.7, 1.3); fx.add(this.pos.x + Math.cos(a) * r, this.pos.y + rand(0, P.h * .7), this.pos.z + Math.sin(a) * r, rand(2.5, 6), 0, rand(35, 70), 0, 2, rand(.3, .6), 0, 0, this.col.r * .5, this.col.g * .5, this.col.b * .5, 1, 3); }

    if (this.tech) paintSkill(this, dt);
  }
  step(f, sv) {
    const G = this.G; this.body.point(f, 0, 0, 3, _a); const h = G.world.height(_a.x, _a.z), big = this.plan.fly ? .5 : 1, near = clamp(1 - this.dist() / 420); _a.y = h; G.audio.thud(.35 * big + sv * .004, near); G.shake((.1 + sv * .004) * big * near, true); if (!G.world.sea(_a.x)) { G.world.crater(_a.x, _a.z, 5.5 * this.sc, .35 * big); { const w = G.world.waterAt(_a.x, _a.z); if (w && w.d > .25) for (let i = 0; i < 9; i++) G.fx.add(_a.x + rand(-5, 5), w.y, _a.z + rand(-5, 5), 2.5, rand(-13, 13), rand(9, 22), rand(-13, 13), 3, 1, .5, -24, .55, .6, .64, .45, 0); } for (let i = 0; i < 4; i++) G.fx.dust(_b.set(_a.x + rand(-4, 4), h + 1, _a.z + rand(-4, 4)), 5 * big + 3, 1, 9, .4); } else for (let i = 0; i < 6; i++) G.fx.add(_a.x + rand(-5, 5), -2, _a.z + rand(-5, 5), 4, rand(-12, 12), rand(8, 24), rand(-12, 12), 3, 1.1, .6, -24, .6, .68, .72, .4, 0); G.world.hitProps(_a, 10 * this.sc, null, 40); G.army && G.army.stomp(_a, 10 * this.sc, this);
  }
  land(v) { const G = this.G, r = clamp(v * .5, 16, 46); _a.set(this.pos.x, G.world.height(this.pos.x, this.pos.z), this.pos.z); G.world.crater(_a.x, _a.z, r * .6, 2.4); G.world.damage(_a, r, 70); G.fx.ring(_a, 10, 34, 70, 13); G.fx.shock(_a, r * 4, 1); G.audio.boom(.8); G.shake(1.3); G.army && G.army.area(_a, r * 1.4, 90, this); G.hitFighters(_a, r, 70 * this.mul(), this); }
  nova(r, dmg, tame=false) { const G = this.G; _a.set(this.pos.x, G.world.height(this.pos.x, this.pos.z) + 6, this.pos.z); G.world.crater(_a.x, _a.z, r * .3, 3.5); G.fx.ring(_a, 12, 44, 105, 15); if(!tame){G.fx.shock(_a, r * 4, 2, .9); G.fx.flash(_a, this.col, 3500, .5)} G.fx.heat(_a, r * .3, .8, 1); G.audio.boom(1); if(!tame)G.shake(1.8); G.wave(_a, 14, r, dmg * this.mul(), this, .42); }
  bolt() { this.emit(_o); _d.copy(this.aim).sub(_o).normalize(); this.dir.copy(_d); this.G.shots.push({ kind: 'bolt', contact: 1.25, p: _o.clone().addScaledVector(_d, 5), v: _d.clone().multiplyScalar(270), r: 9 * (.5 + .5 * this.sc), dmg: 80 * this.mul() * this.k.beam, own: this, t: 0, life: 4, col: this.col.clone() }); this.G.audio.zap(); }
  throwBomb() { const p = this.orb.position.clone(), d = this.aim.clone().sub(p).normalize(); this.G.shots.push({ kind: 'bomb', p, v: d.multiplyScalar(125), r: lerp(26, 92, this.bomb) * (.6 + .4 * this.sc), size: lerp(3, 27, this.bomb), dmg: 240 * this.mul() * this.k.blast, own: this, t: 0, life: 9, col: this.col.clone(), orb: this.G.fx.orb(this.col) }); this.G.audio.whoosh(); this.G.shake(1); }
  updateBeam(dt) {
    const B = this.beam, G = this.G, W = G.world, fx = G.fx, bm = this.bm;
    // when it stops, the tail lets go of the titan and chases the head
    if (!B) { if (this.fade > 0 && bm.l) { this.fade -= dt; const k = clamp(1 - this.fade / .4), s = bm.l * k * k; bm.color(this.col); bm.set(_o.copy(bm.o).addScaledVector(bm.d, s), bm.d, bm.l - s, bm.r * (1 - k * .75), 1 - k * k, 0, 1); if (this.fade <= 0) bm.grp.visible = false; } else bm.grp.visible = false; G.audio.hold('beam' + this.ai, false, 0); return; }
    if (this.stag > .8 && !B.clash) { this.beam = null; this.fade = .4; return; }
    const elapsed = B.clash ? dt : Math.min(dt,Math.max(0,B.dur-B.t));
    if (!B.clash) B.t += elapsed;
    const foeB = B.clash && G.fighters.find(f => f !== this); if (foeB) foeB.emit(_d).clone(); this.emit(_o); (foeB ? _d : _d.copy(this.aim)).sub(_o).normalize(); this.dir.lerp(_d, 1 - Math.exp(-(B.clash ? 20 : 5) * dt)).normalize();
    const d = this.dir, r = B.r * clamp(B.t * 6 + .2) * (1 + .35 * Math.exp(-B.t * 9)) * (1 + Math.sin(G.time * 50) * .03); B.len = Math.min((560+B.len)*Math.exp(elapsed)-560, REACH);
    // A hand emitter includes the newly steered forward offset.
    if (this.plan?.emit?.[0]==='hands') this.emit(_o);
    (B.origin ||= V3()).copy(_o); B.radius = r;
    let len = B.len, hitKind = 0, foe = null; const H = B.H || (B.H = newHit());
    if (B.clash) {
      len = W.trace(_o,d,B.clash,2,H);
      hitKind = W.rayKind;
    } else {
      len = W.trace(_o, d, len, 2, H); hitKind = W.rayKind;
      for (const f of G.fighters) if (f !== this && !f.dead) { for (let s = 10; s < len; s += 5) { _b.copy(_o).addScaledVector(d, s); if (f.near(_b) < f.plan.rad * .8 + r * .7) { len = s; foe = f; hitKind = 3; break; } } }
    }
    _c.copy(_o).addScaledVector(d, len); B.end = B.end || V3(); B.end.copy(_c);
    // Tick intervals are half-open: an opening tick, then one every 50 ms
    // strictly before the end. Carry the remainder through uneven frames.
    B.tick -= elapsed;
    while (B.tick < -1e-9) {
      B.tick += .05;
      _o.copy(B.origin); _c.copy(B.end);
      // A beam tick can visit the same moving section via its core, back blast and side rays.
      const touched = W.bodies?.length ? new Map() : null;
      const R = r * 1.5 + 3, hot = this.col, pw = this.mul() * this.k.beam, hard = (45 + 75 * B.pow) * pw; _b.copy(d).multiplyScalar(45); _b.y += 10; const sp = [.4 + hot.r * .6, .4 + hot.g * .6, .4 + hot.b * .6];
      if (hitKind) {
        if (hitKind === 1) { W.strike(H, _c, R, hard, _b, touched); _a.copy(_c).addScaledVector(d, R * .6); W.damage(_a, R * .85, hard * .8, _b, null, touched); }
        if (hitKind === 2) { W.crater(_c.x, _c.z, R * .8, .55 + B.pow * .9); W.damage(_c, R, 50 * pw, _b, null, touched); }
        if (hitKind === 4) { for (let i = 0; i < 5; i++) fx.add(_c.x + rand(-R, R) * .6, -2, _c.z + rand(-R, R) * .6, R * .3, rand(-20, 20), rand(26, 64), rand(-20, 20), 4, rand(.8, 1.5), .5, -30, .62, .68, .72, .5, 0); fx.smoke(_c, R * 1.5, 2, .7, 3); }
        if (foe) { foe.hurt((4.5 + 7 * B.pow) * pw * (foe.ai ? 1 : .28) * even(this, foe), d); foe.vel.addScaledVector(d, 3.5 + 4 * B.pow); }
        W.hitProps(_c, R * 1.3, _b, 60); if (hitKind !== 4) fx.heat(_c, R * 1.25, 1, 1); fx.flash(_a.copy(_c).addScaledVector(d, -r * 1.6), hot, (900 + 1700 * B.pow) * clamp(len / 90, .3, 1), .14); fx.spray(_c, d, 4 + Math.round(7 * B.pow), 55 + 60 * B.pow, sp, .55 + r * .06);
        if (hitKind === 1 || hitKind === 2) { fx.fire(_c, R * .8, 1, 24); if (Math.random() < .5) fx.dust(_c, R * 1.1, 1, 20); if (Math.random() < .3) fx.smoke(_c, R, 1, .09); }
      } else if (H.thin.length) W.strike(H, _c, 0, 0, _b);
      G.army && G.army.line(_o, d, len, r + 6, 60 * pw, this, hitKind === 5); G.shake((hitKind ? .12 : .07) + .2 * B.pow, true);
      // It is as wide as it looks: whatever its sides brush past burns too.
      if (!B.clash && len > 8 && r > 1.5) {
        _u.set(d.z, 0, -d.x).normalize(); _w.crossVectors(d, _u); for (let i = 0; i < 2; i++) { const a = (B.ga = (B.ga || 0) + 2.4), q = r * .85; _a.copy(_o).addScaledVector(_u, Math.cos(a) * q).addScaledVector(_w, Math.sin(a) * q); const t = W.trace(_a, d, Math.max(8, len - R), 6, SIDE); if (W.rayKind !== 1) continue; _a.addScaledVector(d, t + r * .3); W.strike(SIDE, _a, r * .7 + 2.5, hard * .8, _b, touched); fx.heat(_a, r * .9 + 3, 1, 1); fx.spray(_a, d, 3, 60, sp, .5); if (Math.random() < .4) fx.fire(_a, r * .7 + 2, 1, 18); if (Math.random() < .3) fx.dust(_a, r + 3, 1, 14); }
        B.gn = (B.gn || 0) + 1; const s = rand(12, len); if (B.gn % 3 === 0) _a.copy(_o).addScaledVector(d, s); if (B.gn % 3 === 0 && Math.abs(_a.x) < 630 && Math.abs(_a.z) < 630) { const g = W.height(_a.x, _a.z), up = _a.y - g; if (up < r * 2.6) { const sea = W.sea(_a.x); _a.y = sea ? -2 : g + 1; if (!sea) W.scorch(_a.x, _a.z, r * 1.5 + 3, .6); if (up < r * .9 && !sea) W.crater(_a.x, _a.z, r * .9 + 2, .5); W.hitProps(_a, r + 6, _b, 40); if (sea) fx.smoke(_a, r, 1, .6, 2); else fx.dust(_a, r * .8 + 3, 1, 22); } }
      }
    }
    _o.copy(B.origin); _c.copy(B.end);
    if (hitKind || B.clash) fx.glow(_c, r * 4, _c2.copy(this.col).multiplyScalar(.45), .045);
    G.audio.hold('beam' + this.ai, true, B.pow); const pw = clamp((B.dur - B.t) * 8) * .4 + .6; bm.color(this.col); bm.set(_o, d, len + (hitKind ? r * .3 : 0), r, pw, B.clash ? 5 : hitKind, 0); bm.o.copy(_o); bm.d.copy(d); bm.l = len; bm.r = r; if (B.t >= B.dur) { this.beam = null; this.fade = .4; }
  }
  dispose() { clearSkill(this); disposeTech(this); if (this.kin && this.kin.w) this.kin.w.drop(this); this.bm.kill(); dropOrb(this.orb); this.G.scene.remove(this.body.group, this.lamp); this.body.dispose(); }
}
const _c2 = new THREE.Color();

Object.assign(Fighter.prototype, Brawl);

// Shared damage logic, mixed into the game object.
// Spliced onto Game.prototype by main.js (`Object.assign(Game.prototype, Combat)`), so every
// method here runs with a Game as `this`, and Game is declared in main.js. These methods
// read 21 members off it -- army audio camera clashS domes duel fighters flash fx imp impC
// jobs mash plumes quakes shake shots stopT time toast world -- and Game declares all 21.
// main.js carries the same list beside the splice; it used to omit shake and toast, which
// is what a hand-written list does. tests/mixin-contract.mjs derives the list from this
// source and fails if either side of the contract changes without it.
export const Combat = {
  // The instant of a great blow: time stops, light cracks outward from the point of contact.
  impact(p, own, k) { const v = _d.copy(p).project(this.camera); this.stopT = Math.max(this.stopT, .11 * k); if (v.z < 1 && Math.abs(v.x) < 1.4 && Math.abs(v.y) < 1.4) this.imp = { x: v.x * .5 + .5, y: v.y * .5 + .5, k: Math.min(1, k), s: rand(100) }; this.impC.copy(own.col); this.flash = Math.max(this.flash, .3 * k); this.fx.flash(p, own.col, 5000 * k, .3); this.fx.fire(p, 12 * k, 5, 20); },
  // Where an Earthbreaker will land: on the ground under the crosshair, within reach
  deepAim(f, o) { o.copy(f.aim).sub(f.pos).setY(0); const d = o.length() || 1, m = clamp(d, f.plan.rad * 2.4, 240); o.multiplyScalar(m / d).add(f.pos); o.x = clamp(o.x, -606, this.world.coast ? 424 : 606); o.z = clamp(o.z, -606, 606); o.y = this.world.height(o.x, o.z); return o; },
  earthbreak(p, k, own) { const s = .7 + .3 * own.sc; this.quakes.push({ p, k, own, t: 0, R: lerp(20, 50, k) * s, D: lerp(11, 32, k) * s, st: 0, arms: [] }); this.audio.collapse(1); this.fx.shock(p, 120, 1.5, .7); this.fx.flash(p, own.col, 4000, .5); this.fx.heat(p, 12, 1, 1); this.blast(p, 10, 90, own, {}); },
  // Three beats: the ground swells, it blows out from far below, then cracks race outwards along the streets.
  stepQuakes(dt) {
    const W = this.world, fx = this.fx; for (let i = this.quakes.length - 1; i >= 0; i--) {
      const q = this.quakes[i], p = q.p; q.t += dt; const near = clamp(1 - p.distanceTo(this.camera.position) / 700);
      if (q.st === 0) { this.shake((.4 + q.t) * near, true); if (Math.random() < dt * 40) { const a = rand(6.28), r = Math.sqrt(Math.random()) * q.R; fx.dust(_a.set(p.x + Math.cos(a) * r, W.height(p.x, p.z) + 1, p.z + Math.sin(a) * r), 7, 1, 5); if (Math.random() < .3) fx.heat(_a, 7, .8, .6); } if (q.t > .75) q.st = 1; else continue;
        const { R, D } = q, qm = q.own.mul() * q.own.k.blast; W.crater(p.x, p.z, R, D, -10.5 - D); const g = _c.set(p.x, 6, p.z).clone(); W.damage(_a.set(p.x, 2, p.z), R * 1.05, 260 * qm); this.wave(g, R * .5, R * 1.75, 95 * qm, q.own, .8); if (W.phys) W.phys.kick(_a.set(p.x, -4, p.z), R * 1.9, 30 + 16 * q.k, null);
        const n = Math.round(lerp(26, 60, q.k)); for (let j = 0; j < n; j++) { const a = rand(6.28), r = Math.sqrt(Math.random()) * R * .8, o = rand(.5, 1); (j % 3 ? W.slab.bind(W) : W.chunk.bind(W))(p.x + Math.cos(a) * r, 2 + rand(0, 5), p.z + Math.sin(a) * r, Math.cos(a) * r * o, rand(26, 62) * (1.15 - r / R * .5), Math.sin(a) * r * o, j % 3 ? 6 : rand(1.4, 3.2), j % 3 ? rand(1, 1.7) : 13); }
        fx.fire(_a.set(p.x, 8, p.z), R * .7, 16, 40); fx.flash(_a, 0xff7a30, R * 300, 1.2); fx.shock(_a, R * 8, 3, 1.4); fx.ring(_a.set(p.x, 0, p.z), R * .7, 60, R * 1.9, R * .34); fx.heat(_a.set(p.x, W.height(p.x, p.z), p.z), R * .55, 1, 1); this.plumes.push({ p: V3(p.x, 0, p.z), r: R, t: 0 }); this.flash = .8; this.shake(3.4 * near + .8); this.audio.boom(2); this.audio.collapse(1); this.army && this.army.area(_a, R * 1.5, 200, q.own); this.hitFighters(_a, R * 1.1, 150 * qm, q.own);
        for (let a = 0; a < 4; a++) q.arms.push({ a: a * Math.PI / 2 + rand(-.12, .12), d: R * 1.1, t: rand(.05, .2), n: Math.round(lerp(2, 6, q.k)) });
      } else {
        for (const a of q.arms) { if (a.n <= 0 || (a.t -= dt) > 0) continue; a.n--; a.t = rand(.13, .24); a.d += rand(13, 20); a.a += rand(-.1, .1); const x = p.x + Math.cos(a.a) * a.d, z = p.z + Math.sin(a.a) * a.d; if (Math.max(Math.abs(x), Math.abs(z)) > 615 || W.sea(x)) continue; W.crater(x, z, rand(8, 11), rand(3.8, 6)); W.damage(_a.set(x, 2, z), 11, 130 * q.own.mul()); fx.dust(_a, 12, 3, 12); fx.fire(_a, 5, 2, 14); for (let j = 0; j < 3; j++) W.slab(x + rand(-4, 4), 2, z + rand(-4, 4), rand(-8, 8), rand(14, 30), rand(-8, 8), 6, 1); this.shake(.5 * near); this.audio.boom(.7); }
        if (q.t > 4) this.quakes.splice(i, 1);
      }
    }
  },
  hitFighters(p, r, dmg, own, dir) { let h = false; for (const f of this.fighters) { if (f === own || f.dead || (f.machine && own && own.kind)) continue; const d = f.near(p) - f.plan.rad; if (d < r) { h = true; const q = dir || _b.copy(f.pos).sub(p).setY(0).normalize(); f.hurt((own ? even(own, f) : 1) * dmg * (1 - clamp(d / r) * .6) * (f.ai ? 1 : .6), q.clone(), dmg > 60); } } return h; },
  // Expanding pressure wave: damages in rings so walls fail from the inside out
  wave(p, r0, r1, dmg, own, dur, touched = null) { this.jobs.push({ touched: touched ?? new Map(), p: p.clone(), r0, r1, dmg, own, dur, t: 0, last: 0, hit: new Set() }); },
  blast(p, r, dmg, own, o = {}) {
    const W = this.world, fx = this.fx, near = clamp(1 - p.distanceTo(this.camera.position) / 700); const push = o.push || null; const gy = W.height(p.x, p.z);
    if (r > 30) {
      this.wave(p, r * .2, r, dmg, own, .55 + r * .006, o.touched); W.crater(p.x, p.z, r * .55, r * .13); fx.flash(p, o.col || 0xffaa66, r * 260, 1.3); fx.shock(p, r * 5, 3, 1.5); fx.shock(p, r * 2, 2, .6); this.flash = 1.1; this.domes.push({ o: o.orb, p: p.clone(), r, t: 0 }); fx.ring(_a.set(p.x, gy, p.z), r * .4, 60, r * 2.1, r * .3); fx.heat(p, r * .8, 1, 1); fx.heat(_a, r * .65, 1, 1); this.shake(3.2 * near + .8); this.audio.boom(2); this.plumes.push({ p: V3(p.x, gy, p.z), r, t: 0 });
    } else { dropOrb(o.orb); W.damage(p, r, dmg, push, null, o.touched); if (p.y - gy < r * .6) W.crater(p.x, p.z, r * .65, r * .14); fx.boom(p, r); fx.dust(p, r, 3, r); fx.shock(p, r * 4, .5, .45); fx.heat(p, r * .9, .8, 1); this.shake(r * .035 * near); this.army && this.army.area(p, r * 1.3, dmg, own); this.hitFighters(p, r, dmg * (o.fm ?? 1), own); }
  },
  stepCombat(dt) {
    const W = this.world, fx = this.fx; this.stepQuakes(dt);
    for (let i = this.jobs.length - 1; i >= 0; i--) { const j = this.jobs[i]; j.t += dt / j.dur; const r = j.r0 + (j.r1 - j.r0) * Math.sqrt(Math.min(1, j.t)); if (r - j.last > 5 || j.t >= 1) { j.last = r; W.damage(j.p, r, j.dmg * (1.15 - .75 * Math.min(1, j.t)), null, null, j.touched); this.army && this.army.area(j.p, r, 200, j.own); for (const f of this.fighters) if (f !== j.own && !j.hit.has(f) && !(f.machine && j.own && j.own.kind) && f.near(j.p) < r + f.plan.rad) { j.hit.add(f); f.hurt((j.own ? even(j.own, f) : 1) * j.dmg * (1.1 - .4 * Math.min(1, j.t)) * (f.ai ? 1 : .6), _b.copy(f.pos).sub(j.p).setY(.2).normalize().clone(), true); } } if (j.t >= 1) this.jobs.splice(i, 1); }
    for (let i = this.domes.length - 1; i >= 0; i--) { const d = this.domes[i]; d.t += dt / 1.5; if (d.o) { d.o.visible = true; d.o.position.copy(d.p); d.o.scale.setScalar(d.r * (.25 + .8 * Math.sqrt(Math.min(1, d.t * 1.6)))); d.o.material.uniforms.uPow.value = clamp(1.3 - d.t * 1.3); } if (d.t >= 1) { dropOrb(d.o); this.domes.splice(i, 1); } }
    for (let i = this.plumes.length - 1; i >= 0; i--) { const q = this.plumes[i]; q.t += dt; if (Math.random() < dt * 34) { const a = rand(6.28), u = q.t < 2.4, h = q.t * 34; fx.add(q.p.x + Math.cos(a) * q.r * .16, q.p.y + rand(0, 14), q.p.z + Math.sin(a) * q.r * .16, q.r * .22, Math.cos(a) * 4, rand(30, 52), Math.sin(a) * 4, q.r * .06, rand(3.4, 5.5), .28, 0, .14, .12, .11, .85, u ? 1 : 0); if (q.t > .6) { const R = q.r * .25 + q.t * 7; fx.add(q.p.x + Math.cos(a) * R, q.p.y + Math.min(140, 30 + h), q.p.z + Math.sin(a) * R, q.r * .3, Math.cos(a) * 9, rand(3, 10), Math.sin(a) * 9, q.r * .07, rand(3, 5), .3, 0, .15, .13, .12, .8, u ? 1 : 0); } } if (q.t > 4.5) this.plumes.splice(i, 1); }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.t += dt; if (s.home && s.t > .35 && !s.home.dead) { s.home.center(_a).sub(s.p).normalize(); const v = s.v.length(); s.v.addScaledVector(_a, v * 1.7 * dt).setLength(v + 26 * dt); } if (s.grav) s.v.y -= s.grav * dt;
      let touched = null;
      const range = s.v.length()*dt;
      _d.copy(s.v).normalize();
      const stop = W.trace(s.p,_d,range,0,SIDE);
      let L = stop, machine = null, hit = s.t>s.life;
      for (const f of this.fighters) if (f.machine && !f.dead && hostileShot(f,s)) {
        const t = machineContact(f,s.p,_d,L,s.contact ?? s.size ?? 1.25);
        if (t<L || (t===L && stop===range)) { L=t; machine=f; }
      }
      const k = Math.max(1,Math.ceil(L/3));
      for (let q=0;q<k && !hit;q++) {
        s.p.addScaledVector(_d,L/k);
        for (const f of this.fighters) if (!f.machine && !f.dead && hostileShot(f,s) && f.near(s.p)<f.plan.rad*.85+(s.size||0)) {
          hit=true;
          if (s.fd) f.hurt(s.fd,_d.clone());
          break;
        }
        if (this.army && !s.army && this.army.touch(s.p,6+(s.size||0))) hit=true;
      }
      if (!hit && machine) {
        hit=true;
        if (s.fd) machine.hurt(s.fd,_d.clone());
      } else if (!hit && stop<range) {
        hit=true;
        if (SIDE.v && s.dmg>30) W.strike(SIDE,s.p,3,s.dmg,_b.copy(_d).multiplyScalar(30),touched=new Map());
      }
      if (s.kind === 'bolt') { fx.glow(s.p, 5.5, _c2.copy(s.col).multiplyScalar(2.2), .05); fx.glow(s.p, 2.4, _c2.setRGB(3, 3, 3), .05); fx.add(s.p.x, s.p.y, s.p.z, 2.6, 0, 0, 0, -3, .3, 0, 0, s.col.r, s.col.g, s.col.b, 1, 3); }
      else if (s.kind === 'bomb') { s.orb.visible = true; s.orb.position.copy(s.p); s.orb.scale.setScalar(s.size); fx.glow(s.p, s.size * 2.4, _c2.copy(s.col).multiplyScalar(.8), .05); if (Math.random() < .5) fx.sparks(s.p, 3, 60, [s.col.r, s.col.g, s.col.b], .9); }
      else if (s.kind === 'missile') { fx.glow(s.p, 1.9, _c2.setRGB(3, 1.5, .5), .05); s.sm = (s.sm || 0) - dt; if (s.sm < 0) { s.sm = .045; fx.add(s.p.x, s.p.y, s.p.z, 1.4, rand(-1, 1), rand(0, 2), rand(-1, 1), 2.6, 1.7, .5, .4, .5, .5, .5, .5, 0); } }
      else { fx.add(s.p.x, s.p.y, s.p.z, .5, s.v.x * .5, s.v.y * .5, s.v.z * .5, 0, .05, 0, 0, 8, 5, 1.6, 1, 2); }
      if (hit) { this.shots.splice(i, 1); if (s.kind === 'bomb') this.blast(s.p, s.r, s.dmg, s.own, { touched, col: s.col, orb: s.orb }); else this.blast(s.p, s.r, s.dmg, s.own, { touched, fm: s.fm ?? (s.army ? 0 : .55), push: _b.copy(_d).multiplyScalar(30).clone() }); }
    }
    this.clash(dt);
  },
  // Two beams meeting head on: whoever pushes harder drives the join back.
  clash(dt) {
    if (this.duel?.clash === 'off') return;
    const [a, b] = this.fighters; const c = this.clashS; if (!a || !b) return;
    if (!c) {
      if (!a.beam || !b.beam || a.beam.t<.05 || b.beam.t<.05 || !meet(this.world,a.beam,b.beam)) return;
      this.clashS = { t: .5, v: 0, time: 0 }; this.audio.boom(1); this.shake(1.5); this.toast && this.toast('Beam clash', this.duel ? 'Equal controls' : 'Click fast to push it back'); return; }
    c.time += dt;
    const over = !a.beam || !b.beam || a.dead || b.dead ||
      !clearLine(this.world,a.beam.origin,b.beam.origin);
    if (!over) {
      a.emit(_a); b.emit(_c); const d = _a.distanceTo(_c); const pa = a.beam.pow * .35 + a.mul() * .3 + (this.duel ? 0 : (this.mash || 0) * .26);
      const pb = b.beam.pow * .35 + b.mul() * .3 + (this.duel ? 0 : .42 + c.time * .05); this.mash = Math.max(0, (this.mash || 0) - dt * 1.8); c.v = damp(c.v, (pa - pb) * .55, 3, dt); c.t += c.v * dt; a.beam.clash = d * clamp(c.t, .04, .96); b.beam.clash = d * clamp(1 - c.t, .04, .96); _b.copy(_a).lerp(_c, clamp(c.t, .04, .96)); const R = 10 + Math.sin(this.time * 40) * 2;
      this.fx.glow(_b, R * 3.4, _c2.setRGB(1.7, 1.6, 1.5), .045); this.fx.sparks(_b, 7, 95, Math.random() < .5 ? [a.col.r, a.col.g, a.col.b] : [b.col.r, b.col.g, b.col.b], .9); if (Math.random() < dt * 7) { this.fx.shock(_b, 110, 1, .5); this.world.damage(_b, 34, 40); } this.shake(.7, true); if (Math.random() < .4) this.fx.dust(_d.set(_b.x + rand(-20, 20), this.world.height(_b.x, _b.z), _b.z + rand(-20, 20)), 14, 1, 30);
    }
    if (over || c.t < .08 || c.t > .92 || c.time > 9) { this.clashS = null; this.mash = 0; if (a.beam) a.beam.clash = 0; if (b.beam) b.beam.clash = 0; if (!over && this.duel && Math.abs(c.t - .5) < 1e-6) {
        // A dead heat dissipates both beams, without a slot-order tiebreak.
        a.beam = b.beam = null; a.fade = b.fade = .4;
        this.fx.shock(_b, 100, 1.2, .6);
      } else if (!over) { const w = c.t > .5 ? a : b, l = w === a ? b : a; l.beam = null; l.fade = .4; l.stag = 1; l.center(_b); this.blast(_b.clone(), 34, 170 * w.mul(), w, { col: w.col }); w.beam.t = Math.max(0, w.beam.dur - .8); } }
  },
};
