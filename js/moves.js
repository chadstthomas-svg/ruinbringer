// Close combat: strings of blows, launchers, dives, homing rushes, grabs, vanishing strikes, bursts and Surge.
// MOVES holds the numbers, POSES the acting, Brawl the rules (mixed into Fighter).
import { bodyGap, verticalGap, contact, even, lowAim, protectedTarget } from './melee.js';
import { clamp, lerp, rand, V3 } from './util.js';

const _p = V3(), _q = V3(), _d = V3(), _w = V3(), _v = V3();
// rate: speed of the blow. at: how much of it is left at the moment of contact. r: reach. go: speed away and up for what it hits.
export const MOVES = {
  jab: { rate: 3.7, at: .62, r: 23, dmg: 46 }, cross: { rate: 3.6, at: .62, r: 24, dmg: 50 }, knee: { rate: 3.4, at: .6, r: 23, dmg: 56 }, thrust: { rate: 3.4, at: .6, r: 30, dmg: 54 },
  spin: { rate: 2.5, at: .5, r: 26, dmg: 66, round: 1 }, smash: { rate: 1.9, at: .6, big: 1, go: [158, 24] }, breaker: { rate: 1.7, at: .62, big: 1, go: [185, 30] },
  rise: { rate: 2.2, at: .58, r: 27, dmg: 74, go: [26, 118], name: 'Rising blow' }, slam: { rate: 2, at: .5, r: 28, dmg: 88, go: [46, -200], name: 'Hammer drop' }, ram: { rate: 2.6, at: 2 }, toss: { rate: 2.2, at: 2 }, flurry: { rate: 9, at: 2 },
};
// What repeated strikes turn into. The last one always sends its target flying.
export const STRINGS = { kest:['jab','knee','spin','cross'],orren:['cross','smash','jab','smash'],lyra:['spin','thrust','knee','cross'],hrimnar: ['cross','smash','spin','thrust'], vespera:['jab','knee','cross','spin','smash'], nhalos:['thrust','jab','cross','thrust','spin'], titan: ['cross', 'jab', 'spin', 'smash'], astral: ['jab', 'cross', 'knee', 'spin', 'smash'], harbinger: ['cross', 'thrust', 'jab', 'spin', 'smash'] };
export const PRICE = { rush: 9, vanish: 20, chase: 8, grab: 6, breaker: 16, burst: 25, blank: 6 };

// ---------- acting ----------
// Joint angles for a blow with the left side (A leads, B is the other side); the right side mirrors it. [winding up, contact]
const BOTH = (a, o = {}) => ({ armA: [a[0], 0, a[1]], armB: [a[0], 0, -a[1]], foreA: [a[2], 0, 0], foreB: [a[2], 0, 0], ...o });
export const POSES = {
  jab: [{ hips: [0, .25, 0], spine: [.05, .3, 0], chest: [0, .6, 0], armA: [.75, 0, .3], foreA: [-2.1, 0, 0], armB: [-1, 0, -.15], foreB: [-1.7, 0, 0], legA: [.35, 0, .05], shinA: [.35, 0, 0], legB: [-.35, 0, -.05], shinB: [.45, 0, 0] }, { hips: [0, -.35, 0], spine: [.2, -.35, 0], chest: [.05, -.75, 0], armA: [-1.55, 0, -.1], foreA: [-.04, 0, 0], armB: [.35, 0, -.35], foreB: [-1.9, 0, 0], legA: [-.55, 0, .05], shinA: [.6, 0, 0], legB: [.5, 0, -.05], shinB: [.2, 0, 0], footB: [-.4, 0, 0], jaw: [.3, 0, 0] }],
  cross: [{ hips: [0, .35, 0], spine: [0, .4, .05], chest: [0, .85, 0], armA: [-.5, 0, 1.45], foreA: [-1.15, 0, 0], armB: [-.8, 0, -.1], foreB: [-1.5, 0, 0], legB: [-.4, 0, 0], shinB: [.5, 0, 0], legA: [.3, 0, .1] }, { hips: [0, -.4, 0], spine: [.25, -.5, 0], chest: [.1, -.95, 0], armA: [-1.5, 0, -.5], foreA: [-.75, 0, 0], armB: [.5, 0, -.5], foreB: [-1.2, 0, 0], legA: [-.4, 0, .05], shinA: [.5, 0, 0], legB: [.4, 0, -.1], shinB: [.25, 0, 0], jaw: [.45, 0, 0] }],
  knee: [{ spine: [.3, .15, 0], ...BOTH([-1.7, .25, -.6]), legA: [.5, 0, 0], shinA: [.9, 0, 0], legB: [-.3, 0, 0], shinB: [.5, 0, 0] }, { hips: [-.15, -.2, 0], spine: [-.2, -.2, 0], chest: [.25, 0, 0], ...BOTH([-.35, .2, -1.5]), legA: [-1.9, 0, 0], shinA: [2.1, 0, 0], footA: [.4, 0, 0], legB: [.25, 0, 0], shinB: [.05, 0, 0], jaw: [.3, 0, 0] }],
  thrust: [{ hips: [0, .3, 0], spine: [-.1, .3, 0], chest: [0, .7, 0], armA: [.9, 0, .15], foreA: [-2.3, 0, 0], armB: [-1.4, 0, -.2], foreB: [-.4, 0, 0], legB: [-.5, 0, 0], shinB: [.6, 0, 0] }, { hips: [0, -.5, 0], spine: [.4, -.4, 0], chest: [.2, -.7, 0], armA: [-1.75, 0, -.05], foreA: [0, 0, 0], handA: [-.2, 0, 0], armB: [.9, 0, -.3], foreB: [-.3, 0, 0], legA: [-.95, 0, 0], shinA: [.8, 0, 0], legB: [.8, 0, 0], shinB: [.1, 0, 0], footB: [-.5, 0, 0] }],
  spin: [{ spine: [.15, .5, 0], chest: [.1, .5, 0], ...BOTH([-.4, .5, -1.2]), legA: [-.3, 0, .1], shinA: [.7, 0, 0], legB: [-.3, 0, -.1], shinB: [.7, 0, 0] }, { spine: [-.15, -.2, -.25], chest: [0, -.3, 0], armA: [.3, 0, 1.1], armB: [-.3, 0, -1.1], foreA: [-.4, 0, 0], foreB: [-.4, 0, 0], legA: [-1.25, 0, .75], shinA: [.08, 0, 0], footA: [.5, 0, 0], legB: [.1, 0, 0], shinB: [.3, 0, 0], jaw: [.5, 0, 0] }],
  smash: [{ hips: [0, .5, 0], spine: [-.25, .5, 0], chest: [-.15, .9, 0], armA: [1.1, 0, .55], foreA: [-1.9, 0, 0], armB: [-1.5, 0, -.25], foreB: [-.5, 0, 0], legA: [.6, 0, .1], shinA: [.7, 0, 0], legB: [-.7, 0, -.1], shinB: [.9, 0, 0], jaw: [.2, 0, 0] }, { hips: [.1, -.55, 0], spine: [.45, -.45, 0], chest: [.2, -.95, 0], neck: [-.3, .4, 0], head: [-.2, .5, 0], armA: [-1.6, 0, -.15], foreA: [0, 0, 0], armB: [.95, 0, -.6], foreB: [-.6, 0, 0], legA: [-1, 0, .05], shinA: [.95, 0, 0], legB: [.85, 0, -.1], shinB: [.1, 0, 0], footB: [-.6, 0, 0], jaw: [.7, 0, 0] }],
  rise: [{ hips: [.2, .3, 0], spine: [.55, .3, 0], chest: [.2, .5, 0], neck: [-.3, 0, 0], armA: [.5, 0, .25], foreA: [-1.2, 0, 0], armB: [-.8, 0, -.2], foreB: [-1.5, 0, 0], legA: [-.95, 0, .1], shinA: [1.5, 0, 0], legB: [-.75, 0, -.1], shinB: [1.4, 0, 0] }, { hips: [-.15, -.35, 0], spine: [-.35, -.3, 0], chest: [-.25, -.5, 0], neck: [-.35, 0, 0], head: [-.25, 0, 0], armA: [-2.95, 0, .05], foreA: [-.35, 0, 0], armB: [.4, 0, -.55], foreB: [-.9, 0, 0], legA: [-.85, 0, 0], shinA: [1.25, 0, 0], legB: [.35, 0, 0], shinB: [.05, 0, 0], footB: [-.5, 0, 0], jaw: [.75, 0, 0] }],
  slam: [{ spine: [-.4, 0, 0], chest: [-.3, 0, 0], neck: [.2, 0, 0], ...BOTH([-2.95, .15, -.75]), legA: [.25, 0, .1], shinA: [.5, 0, 0], legB: [-.4, 0, -.1], shinB: [.5, 0, 0], jaw: [.3, 0, 0] }, { hips: [.25, 0, 0], spine: [.7, 0, 0], chest: [.4, 0, 0], neck: [-.35, 0, 0], ...BOTH([-.75, -.12, -.05]), legA: [-.85, 0, .18], shinA: [1.3, 0, 0], legB: [-.7, 0, -.18], shinB: [1.3, 0, 0], jaw: [.75, 0, 0] }],
  ram: [{}, { hips: [.1, .5, 0], spine: [.45, .3, 0], chest: [.15, .55, 0], neck: [-.35, -.4, 0], armA: [-.9, 0, .35], foreA: [-2.1, 0, 0], armB: [.9, 0, -.35], foreB: [-.7, 0, 0], legA: [-.7, 0, 0], shinA: [1.1, 0, 0], legB: [.8, 0, 0], shinB: [.35, 0, 0], footB: [-.6, 0, 0], jaw: [.4, 0, 0] }],
  wind: [{}, { hips: [0, .6, 0], spine: [-.3, .5, 0], chest: [-.2, 1, 0], neck: [0, -.6, 0], head: [0, -.6, 0], armA: [1.25, 0, .7], foreA: [-1.7, 0, 0], armB: [-1.45, 0, -.1], foreB: [-.25, 0, 0], legA: [.75, 0, .15], shinA: [.8, 0, 0], legB: [-.85, 0, -.15], shinB: [1, 0, 0], jaw: [.35, 0, 0] }],
  hold: [{}, { spine: [-.1, 0, 0], chest: [-.1, 0, 0], armA: [-1.55, 0, -.1], foreA: [-.25, 0, 0], armB: [-.5, 0, -.9], foreB: [-1.6, 0, 0], legA: [-.4, 0, .1], shinA: [.5, 0, 0], legB: [.4, 0, -.1], shinB: [.2, 0, 0], jaw: [.4, 0, 0] }],
  toss: [{}, { hips: [.1, -.6, 0], spine: [.4, -.5, 0], chest: [.1, -.9, 0], armA: [-1.3, 0, -.6], foreA: [0, 0, 0], armB: [.6, 0, -.7], legA: [-.8, 0, 0], shinA: [.8, 0, 0], legB: [.7, 0, 0], jaw: [.6, 0, 0] }],
};
POSES.breaker = [POSES.wind[1], POSES.smash[1]]; POSES.flurry = POSES.jab;
const ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
// Lay a pose over the joint targets. k: which side leads.
export function pose(T, p, k, w) { if (w <= 0) return; for (const n in p) { const e = n[n.length - 1], b = e === 'A' ? n.slice(0, -1) + (k > 0 ? 'L' : 'R') : e === 'B' ? n.slice(0, -1) + (k > 0 ? 'R' : 'L') : n, t = T[b], v = p[n]; t[0] = lerp(t[0], v[0], w); t[1] = lerp(t[1], v[1] * k, w); t[2] = lerp(t[2], v[2] * k, w); } }
// The whole blow at moment q (0 to 1): wind up, snap through contact, hang there, recover. Returns the turn of the hips.
export function act(T, mv, q, k, low = 0, hover = false) { const P = POSES[mv] || POSES.jab, M = MOVES[mv], c = M.at > 1 ? .01 : 1 - M.at, a = ease(q / (c * .5)), b = ease((q - c * .55) / (c * .42)), r = ease((q - .76) / .24); pose(T, P[0], k, a * (1 - b)); pose(T, P[1], k, b * (1 - r));
  // Follow the contact height with a forward hinge and a descending lead
  // arm. Blend it out with the rest of the action instead of snapping back.
  const weight = low * b * (1 - r), side = k > 0 ? 'L' : 'R';
  if (weight && ['cross','jab','thrust','smash','breaker'].includes(mv)) {
    const hinge = low * a * (1-r) * (hover ? 1 : mv === 'cross' ? .73 : .86);
    T.hips[0] += hinge * .87;
    T.spine[0] += hinge * .56;
    T.neck[0] -= hinge * .75;
    for (const leg of ['R','L']) {
      T['leg'+leg][0] -= hinge * 1.38;
      T['shin'+leg][0] += hinge * .95;
    }
    T['arm' + side][0] += weight * .86;
    T['fore' + side][0] += weight * (mv === 'cross' ? .54 : .12);
  } else if (weight && (mv === 'spin' || mv === 'knee')) {
    T['leg' + side][0] += weight * .61;
    T.spine[0] += weight * .22;
  }
  return mv === 'spin' ? -k * 6.28319 * ease((q - .08) / .74) : 0; }

// ---------- rules ----------
// Spliced onto Fighter.prototype by combat.js (`Object.assign(Fighter.prototype, Brawl)`),
// so every method here runs with a Fighter as `this`. The methods are written in this
// file and Fighter is declared in combat.js, so neither file states the whole contract.
// What these methods require of `this`: 52 members, all of them declared by Fighter, plus
// two fields Brawl creates itself on first use and Fighter therefore never declares --
// holdBlocked and wantMv. tests/mixin-contract.mjs holds the list and fails if either
// side of the contract changes without it.
export const Brawl = {
  // The enemy within reach of a rush, if any
  foe() { return this.G.fighters.find(f => f !== this && !f.dead); },
  gap(f) { if (!f.machine) return bodyGap(this, f); this.center(_p); return Math.max(0, f.near(_p) - f.plan.rad - this.plan.rad); },
  // Hurt someone up close. Long combos count for less, blow by blow.
  deal(f, d, dir, heavy) {
    if (protectedTarget(f)) return;
    const h0 = f.hp, count = this.hitsT > 0 ? this.hits : 0;
    const s = Math.max(.42, 1 - .06 * Math.max(0, count - 3));
    // Launch is owned by the move, including the last hit of a normal string.
    f.hurt(d * s * even(this, f) * (this.surge > 0 ? 1.15 : 1) * (f.ai ? 1 : .6), dir ? dir.clone() : null, heavy, false);
    if (f.hp >= h0) return;
    this.hitDmg = (count ? this.hitDmg : 0) + h0 - f.hp;
    this.hits = count + 1; this.blows++; this.hitsT = 1.9;
    if (!this.ai) this.G.stopT = Math.max(this.G.stopT, .035);
  },
  landed(f, d, dir, heavy) {
    const hp = f.hp;
    this.deal(f, d, dir, heavy);
    return f.hp < hp;
  },
  inString() {
    const chain = STRINGS[this.key] || STRINGS.astral;
    return this.combo && chain[this.combo - 1] === this.mv ? this.combo : 0;
  },
  finisher() { return this.inString() === (STRINGS[this.key] || STRINGS.astral).length; },
  cancelHold() {
    this.wind = this.wantHit = this.gripT = 0;
    this.holdBlocked = true;
  },
  say(n) { if (!this.ai && this.G.call) this.G.call(n); },
  pay(n) { if (this.surge <= 0) this.energy = Math.max(0, this.energy - n); },
  can(n) { return this.surge > 0 || this.energy >= n; },
  begin(id) { this.lowAim = 0; this.mv = id; this.meleeT = 1; this.meleeHit = false; this.side = -this.side; this.comboT = 1.15; this.G.audio.whoosh(MOVES[id].big ? 2 : 1); },

  // Reads the strike button and what is held with it.
  brawl(dt, I, ay, sv) {
    if (this.fling || this.grab || this.seized || this.dash || this.rush || this.morph) return this.cancelHold();
    const G = this.G, P = this.plan, f = this.foe(), M = f && f.machine; this.comboT = Math.max(0, this.comboT - dt); if (this.comboT <= 0) this.combo = 0; const D = f ? this.gap(f) : 1e9;
    if (!I.meleeHold || I.melee) this.holdBlocked = false;
    if (I.melee) { this.wantHit = .3; this.wantMv = I.power ? 'vanish' : I.up ? 'rise' : I.down ? 'slam' : I.run && D > 26 ? 'rush' : ''; } else this.wantHit = Math.max(0, (this.wantHit || 0) - dt);
    if (I.melee && this.wantMv) this.holdBlocked = true;
    const prey = I.melee && this.can(PRICE.chase) && G.fighters.find(o => o !== this && o.fling && o.fling.by === this && o.fling.n < this.links && o.fling.t > .14 && !protectedTarget(o)); if (prey) { this.wantHit = 0; return this.chase(prey, this.wantMv); }
    // keep the button down: seize what is in front, or draw back for a breaker
    if (I.meleeHold && !this.holdBlocked && !this.beam && (!this.air || P.fly)) { this.gripT += dt; if (this.gripT > .34 && this.meleeT < .4 && !this.charge) { if (f && !M && !f.fling && !protectedTarget(f) && !f.seized && D < 24 * this.sc && this.can(PRICE.grab) && !this.wind) { this.seize(f); return; } if (this.can(PRICE.breaker)) { if (!this.wind) this.side = -this.side; this.wind = Math.min(1, this.wind + dt / 1.05); G.shake(.1 + this.wind * .3, true); if (Math.random() < dt * 10) { _p.set(this.pos.x, G.world.height(this.pos.x, this.pos.z), this.pos.z); G.fx.ring(_p, P.rad * 1.5, 8, 20 + 20 * this.wind, 5); } } } }
    else { if (this.wind > .12) { this.pay(PRICE.breaker); this.pull = this.wind; this.begin('breaker'); this.side = -this.side; this.say(this.wind > .9 ? 'Titan breaker, full' : 'Titan breaker'); } this.wind = 0; this.gripT = 0; }
    if (this.wantHit > 0 && this.meleeT <= 0 && !this.beam && !this.wind) {
      const w = this.wantMv; this.wantHit = 0;
      if (w === 'vanish' && f && !M && !f.fling && !f.morph && D < 260 && this.can(PRICE.vanish)) return this.vanish(f);
      if (w === 'rush' && this.can(PRICE.rush)) return this.dashIn(f && D < 420 ? f : null, I);
      if (w === 'rise' || w === 'slam') { this.combo = 0; this.begin(w); if (w === 'slam' && this.air) this.vel.y = -95; else if (w === 'rise' && this.air && P.fly) this.vel.y = Math.max(this.vel.y, 40); return; }
      const S = STRINGS[this.key] || STRINGS.astral; this.combo = this.combo >= S.length ? 1 : this.combo + 1; this.begin(S[this.combo - 1]); if (D > 4 && D < 60 || P.fly && sv < 80) this.vel.addScaledVector(_d.set(Math.sin(ay), 0, Math.cos(ay)), P.fly ? 55 : 34); // step into it
    }
  },
  // Runs every frame, whatever state the fighter is in.
  brawlTick(dt, ay, I) {
    this.hitsT = Math.max(0, this.hitsT - dt); this.surge = Math.max(0, this.surge - dt); this.surgeCd = Math.max(0, this.surgeCd - dt); this.burstCd = Math.max(0, this.burstCd - dt); if (this.seized && (this.seized.dead || !this.seized.grab || this.seized.grab.f !== this)) this.seized = null;
    if (this.rush) this.rushing(dt, I); if (this.grab) this.grabbing(dt, ay, I); if (this.stag >= .5) this.cancelHold();
    if (this.meleeT > 0) { const M = MOVES[this.mv];
      if (!this.meleeHit) this.lowAim = M.go && !M.big ? 0 : lowAim(this, this.foe());
      this.meleeT = Math.max(0, this.meleeT - dt * M.rate * (this.surge > 0 ? 1.25 : 1)); if (!this.meleeHit && this.meleeT < M.at) { this.meleeHit = true; if (M.at < 1) M.big ? this.smash(ay, this.mv === 'breaker' ? this.pull : 0) : this.strike(ay, M); } }
  },
  strike(ay, M) {
    const G = this.G, W = G.world, P = this.plan, s = this.sc, m = this.mul() * P.melee;
    const fw = V3(Math.sin(ay), 0, Math.cos(ay));
    this.lowAim = M.go ? 0 : lowAim(this, this.foe());
    _p.copy(this.pos).addScaledVector(fw, M.round ? 0 : P.rad + 13 * s);
    _p.y += P.h * (.5 - .3 * this.lowAim);
    const R = (M.round ? P.rad + 22 : M.r) * s;
    const targets = G.fighters.map(f => contact(this, f, _p, fw, R, M.round));
    _w.copy(fw).multiplyScalar(60); _w.x += fw.z * this.side * 25; _w.z -= fw.x * this.side * 25; _w.y = M.go ? clamp(M.go[1], -60, 60) : 12; let n = 0;
    if (M.round) for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, c = Math.cos(a), z = Math.sin(a), R = P.rad + 15 * s; _w.set(z * -50 * this.side, 14, c * 50 * this.side); n += W.damage(_q.set(this.pos.x + c * R, this.pos.y + P.h * .28, this.pos.z + z * R), 14 * s, 150, _w); } else for (const y of [.25, .5, .75]) n += W.damage(_q.set(_p.x, this.pos.y + P.h * y, _p.z), 17 * s, 130, _w);
    let hit = null;
    const go = M.go || (this.finisher() ? [110, 34] : null);
    for (const [i, point] of targets.entries()) {
      if (!point) continue;
      const f = G.fighters[i], d = M.round ? f.pos.clone().sub(this.pos).setY(0).normalize() : fw;
      if (!this.landed(f, M.dmg * m, d, M.dmg * m > 60)) continue;
      hit = f;
      G.fx.sparks(point, 22, 55, [this.col.r, this.col.g, this.col.b]);
      if (go && !f.machine && !f.dead && !f.fling && !f.rush) {
        G.impact(point, this, .85); f.launch(d, go[0], go[1], this, 0);
      }
    }
    G.army && G.army.area(_p, R + 6, 100, this); if (M.name && hit) this.say(M.name); if (M === MOVES.slam) this.pound(_q.copy(this.pos).addScaledVector(fw, P.rad + 14 * s));
    if (n || hit) { G.audio.boom(.6); G.shake(.9); G.fx.dust(_p, 16, 6, 16); G.fx.shock(_p, 60, .8, .4); }
  },
  // Both fists into the ground
  pound(p) { const G = this.G, W = G.world, g = W.height(p.x, p.z); if (this.pos.y - g > 34) return; const s = this.sc; p.y = g + 2; W.crater(p.x, p.z, 15 * s, 4); W.damage(p, 22 * s, 170); G.fx.ring(p, 10, 34, 80, 13); G.fx.shock(p, 110, 1.4, .6); G.fx.fire(p, 9, 4, 20); G.audio.boom(1); G.shake(1.5); if (W.phys) W.phys.kick(p, 34 * s, 22, null); for (let i = 0; i < 8; i++) { const a = rand(6.28); W.slab(p.x + Math.cos(a) * 12, g + 2, p.z + Math.sin(a) * 12, Math.cos(a) * 16, rand(14, 32), Math.sin(a) * 16, 6, rand(.8, 1.4)); } },

  // ---------- homing rush ----------
  dashIn(f, I) { const G = this.G; this.pay(PRICE.rush); this.center(_p); _d.copy(I.aim).sub(_p); if (!this.plan.fly) _d.y = 0; if (_d.lengthSq() < 1) _d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.rush = { t: 0, f, d: _d.normalize().clone(), n: 0 }; this.charge = this.held = 0; /* intentional partial: a rush drops only the beam charge, not the whole held group */ this.streak(this.pos); G.audio.whoosh(2); G.audio.boom(.6); G.shake(.8); if (!this.air) { G.world.crater(this.pos.x, this.pos.z, 10 * this.sc, 1.6); G.fx.ring(_p.setY(G.world.height(_p.x, _p.z)), 10, 24, 70, 11); } },
  rushing(dt, I) {
    const q = this.rush, G = this.G, W = G.world, P = this.plan; q.t += dt; let f = q.f; if (f && protectedTarget(f)) f = q.f = null; this.center(_p); const D = f ? this.gap(f) : 1e9;
    if (this.fling || this.dead || this.stag >= .9 || this.morph || q.t > (f ? 1.35 : .6)) { this.rush = null; this.vel.multiplyScalar(.3); return; }
    if (f) { f.center(_q); _d.copy(_q).sub(_p); if (!f.machine) _d.y = verticalGap(this, f); if (!P.fly && Math.abs(_d.y) < 26) _d.y = 0; _d.normalize(); q.d.lerp(_d, 1 - Math.exp(-14 * dt)).normalize(); }
    if (D < 7 * this.sc) { // contact
      this.rush = null; this.vel.multiplyScalar(.12);
      if (!this.landed(f, 72 * this.mul() * P.melee, q.d, true)) return;
      this.mv = 'ram'; this.lowAim = 0; this.meleeT = .8; this.meleeHit = true; this.combo = 1; this.comboT = 1.3;
      f.center(_q); G.impact(_q, this, .7);
      if (!f.machine && !f.dead && !f.rush) { f.stag = 1; f.vel.addScaledVector(q.d, 46); }
      G.audio.boom(.9); G.fx.shock(_q, 120, 1.3, .5); G.fx.sparks(_q, 26, 70, [this.col.r, this.col.g, this.col.b]); this.say('Comet rush'); return;
    }
    const sp = (P.fly ? 255 : 190) * (.7 + .3 * this.sc); this.vel.copy(q.d).multiplyScalar(sp); if (!P.fly && q.d.y <= .05) this.vel.y = Math.min(0, this.vel.y); else this.air = true; this.yaw = Math.atan2(q.d.x, q.d.z); this.slow = 1;
    if ((q.n -= dt) <= 0) { q.n = .04; _w.copy(this.vel).multiplyScalar(.5); let n = 0; for (const y of [.2, .5, .8]) n += W.damage(_q.set(_p.x + q.d.x * P.rad, this.pos.y + P.h * y, _p.z + q.d.z * P.rad), P.rad * 1.25, 420, _w); if (n) { G.shake(Math.min(1, .3 + n * .02), true); G.audio.crunch(1); G.fx.dust(_q, 16, 3, 24); } const g = W.height(this.pos.x, this.pos.z); if (this.pos.y - g < 14) { G.fx.ring(_v.set(this.pos.x, g, this.pos.z), 8, 12, 34, 7); if (!W.sea(this.pos.x)) W.crater(this.pos.x, this.pos.z, P.rad * .7, .9); } }
    for (let i = 0; i < 5; i++) { const a = rand(6.28), r = P.rad * rand(.4, 1.3); G.fx.add(_p.x + Math.cos(a) * r, this.pos.y + rand(.1, .95) * P.h, _p.z + Math.sin(a) * r, rand(.8, 2), -q.d.x * 60, -q.d.y * 60, -q.d.z * 60, 0, rand(.16, .32), 0, 0, this.col.r * 2 + .4, this.col.g * 2 + .4, this.col.b * 2 + .4, 1, 3); }
  },

  // ---------- grab and throw ----------
  seize(f) {
    if (f.machine || f.fling || f.seized || protectedTarget(f)) return;
    this.cancelHold(); f.cancelHold(); f.meleeT = 0;
    const G = this.G; this.pay(PRICE.grab); this.grab = { t: 0, f, n: 0 }; f.seized = this; f.stag = 1; f.beam = null; f.rush = null; f.wind = 0; f.charge = f.held = f.bomb = f.deep = 0; this.meleeT = 0; G.audio.whoosh(2); G.audio.thud(1.2); f.center(_q); G.impact(_q, this, .4); this.say('Seized'); },
  grabbing(dt, ay, I) {
    const g = this.grab, f = g.f, G = this.G; g.t += dt; if (protectedTarget(f) || f.seized !== this || this.stag >= .5 || this.fling || this.dead) { if (f.seized === this) f.seized = null; this.grab = null; return; }
    f.stag = 1; f.vel.set(0, 0, 0); this.vel.multiplyScalar(.8); _d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); const R = (this.plan.rad + f.plan.rad) * .92, lift = 8 * this.sc * clamp(g.t * 5), k = 1 - Math.exp(-22 * dt); _q.copy(this.pos).addScaledVector(_d, R); f.pos.x = lerp(f.pos.x, _q.x, k); f.pos.z = lerp(f.pos.z, _q.z, k); f.pos.y = Math.max(lerp(f.pos.y, this.pos.y + lift, k), G.world.height(f.pos.x, f.pos.z)); f.air = true; f.yaw = this.yaw + Math.PI;
    if (g.n < 3 && g.t > .28 + g.n * .19) { g.n++; if (!this.landed(f, 26 * this.mul() * this.plan.melee, null, false)) return; this.side = -this.side; this.mv = 'flurry'; this.meleeT = 1; this.meleeHit = true; f.center(_q); G.fx.sparks(_q, 16, 50, [this.col.r, this.col.g, this.col.b]); G.fx.shock(_q, 50, .8, .3); G.audio.boom(.5); G.shake(.8); }
    if (g.t > .95) { this.grab = null; f.seized = null; this.mv = 'toss'; this.meleeT = 1; this.meleeHit = true; const up = I.up ? 120 : I.down ? -180 : 34; _d.set(Math.sin(ay), 0, Math.cos(ay)); if (!this.landed(f, 62 * this.mul() * this.plan.melee, null, false) || f.dead) return; f.center(_q); G.impact(_q, this, .8); f.launch(_d, I.up || I.down ? 50 : 176, up, this, 0); G.audio.boom(1); this.say('Titan toss'); }
  },

  // ---------- vanishing strike, burst, point blank, Surge ----------
  vanish(f) { const G = this.G; this.pay(PRICE.vanish); this.streak(this.pos); G.audio.whoosh(2); G.audio.zap(.8); _d.copy(f.pos).sub(this.pos).setY(0); if (_d.lengthSq() < 1) _d.set(0, 0, 1); _d.normalize(); this.pos.copy(f.pos).addScaledVector(_d, (this.plan.rad + f.plan.rad) * 1.15); this.pos.x = clamp(this.pos.x, -606, 606); this.pos.z = clamp(this.pos.z, -606, 606); this.pos.y = Math.max(f.pos.y, G.world.height(this.pos.x, this.pos.z) + (this.plan.hover || 0)); this.air = this.plan.fly && (this.air || !!this.plan.hover) || this.pos.y > G.world.height(this.pos.x, this.pos.z) + 5; this.vel.set(0, 0, 0); this.yaw = Math.atan2(-_d.x, -_d.z); this.streak(this.pos); G.world.damage(this.center(_p), this.plan.rad * 1.4, 400, null); this.combo = 0; this.dash = { t: 0, foe: f, n: 0, dx: -_d.x, dz: -_d.z, van: true, k: 0 }; this.meleeT = 1; this.mv = 'smash'; this.meleeHit = true; this.side = -this.side; this.say('Vanishing strike'); },
  burst() {
    const G = this.G; this.energy -= PRICE.burst; this.burstCd = 9; const by = this.seized; if (by) by.grab = null; this.seized = null; const was = !!this.fling; this.fling = null; this.stag = 0; this.vel.multiplyScalar(.1); this.air = this.pos.y > G.world.height(this.pos.x, this.pos.z) + (this.plan.hover || 0) + 4; this.center(_p); G.fx.shock(_p, 260, 2.4, .9); G.fx.flash(_p, this.col, 7000, .5); G.flash = Math.max(G.flash, .5); G.audio.boom(1.1); G.audio.whoosh(2); G.shake(1.6); G.world.damage(_p, 40 * this.sc, 120, null); this.roarT = .5;
    for (const f of G.fighters) if (f !== this && !f.dead && this.gap(f) < 70 * this.sc) { _d.copy(f.pos).sub(this.pos).setY(0).normalize(); if (this.landed(f, 40 * this.mul(), null, false) && !f.dead && !f.machine) f.launch(_d, 110, 34, this, 1); } this.say('Burst'); return was;
  },
  // Energy fired from the palm in the middle of a string, without letting it end
  pointBlank(f) { if (protectedTarget(f)) return; const G = this.G; this.pay(PRICE.blank); this.emit(_p); f.center(_q); _d.copy(_q).sub(_p).normalize(); _q.addScaledVector(_d, -f.plan.rad * .7); G.fx.flash(_q, this.col, 4000, .25); G.fx.shock(_q, 90, 1.2, .4); G.fx.fire(_q, 9, 4, 24); G.fx.sparks(_q, 24, 80, [this.col.r, this.col.g, this.col.b]); G.world.damage(_q, 15 * this.sc, 150, _w.copy(_d).multiplyScalar(50)); this.deal(f, 48 * this.mul() * this.k.beam, _d, false); this.meleeT = Math.min(this.meleeT, .02); this.comboT = 1.2; G.audio.zap(); G.audio.boom(.6); G.shake(.8); this.say('Point blank'); },
  surging(dt, on) { if (on && this.energy >= 100 && this.surgeCd <= 0 && this.surge <= 0) { this.surgeW += dt; if (this.surgeW > .9) { const G = this.G; this.surgeW = 0; this.surge = 12; this.surgeCd = 34; this.center(_p); G.fx.shock(_p, 220, 2, .9); G.fx.flash(_p, this.col, 6000, .6); G.audio.boom(1); G.audio.roar(this.key, .7); G.shake(1.4); this.say('Surge'); } } else this.surgeW = 0; },
};
