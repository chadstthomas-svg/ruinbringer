// The opening. Two names stand as buildings: the studio's, which a titan at its final form blows apart,
// and the game's, which is there when the dust clears. Real cells, real beam, real collapse.
import { clamp, damp, lerp, rand, smooth, V3 } from './util.js';
import { World, Volume, CX, CY } from './destruct.js';
import { STYLE as S } from './materials.js';
import { dropOrb } from './rays.js';
import { FORMS, PLANS } from './creature.js';

const BACK = -288; // where the game's name stands
export const TITLE = { id: 'title', biome: 'temperate', name: 'Ruinbringer', place: '', text: '', kind: 'city', stage: [0, BACK], tall: .42, seed: 7, gen: { land: 0, park: 0, old: .35 }, goal: { type: 'free' }, time: 0, army: { base: 0, grow: 0 },
  look: { az: 42, el: 11, photo: 'EveningSkyHDRI030B', sun: [3.7, 1.75, .85], hor: [.46, .21, .16], zen: [.075, .06, .13], cloud: [.95, .66, .6], cover: .7, fog: .0010, fogH: .005, exp: 1.0, tint: [1.03, .99, .97], night: .55, dust: [.44, .34, .28], ground: 0x3a302c } };

// ---------- letters on a grid of cells, row 0 at the bottom ----------
// s: how many cells wide an upright is. b: how many rows thick a bar is.
export function glyph(ch, w, h, s, b) {
  const g = Array.from({ length: h }, () => new Uint8Array(w)), R = (x0, x1, y0, y1, v = 1) => { for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) g[y][x] = v; };
  const m = Math.round((h - b) / 2), L = () => R(0, s, 0, h), r = () => R(w - s, w, 0, h), top = () => R(0, w, h - b, h), mid = () => R(0, w, m, m + b), bot = () => R(0, w, 0, b), nip = (...c) => { for (const [x, y] of c) R(x, x + 1, y, y + 1, 0); }, TL = [0, h - 1], TR = [w - 1, h - 1], BL = [0, 0], BR = [w - 1, 0];
  switch (ch) {
    case 'S': top(); mid(); bot(); R(0, s, m, h); R(w - s, w, 0, m + b); R(w - s, w, h - b - 1, h); R(0, s, 0, b + 1); nip(TL, TR, BL, BR, [0, m], [w - 1, m + b - 1]); break;
    case 'T': top(); { const a = Math.floor((w - s) / 2) - (w - s & 1 ? 0 : 0); R(a, a + s + (w - s & 1), 0, h); } break;
    case 'H': L(); r(); mid(); break;
    case 'O': L(); r(); top(); bot(); nip(TL, TR, BL, BR); break;
    case 'M': L(); r(); for (let x = s; x < w / 2; x++) { const d = Math.round((x - s + .5) / (w / 2 - s) * h * .42), e = Math.ceil(h * .32); R(x, x + 1, h - d - e, h - d); R(w - 1 - x, w - x, h - d - e, h - d); } break;
    case 'A': L(); r(); top(); R(0, w, m - 1, m - 1 + b); nip(TL, TR, [0, h - 2], [w - 1, h - 2]); break;
    case 'G': L(); r(); top(); bot(); R(w - s, w, m + b, h - b - 1, 0); R(Math.floor(w / 2), w, m, m + b); nip(TL, TR, BL, BR); break;
    case 'E': L(); top(); bot(); R(0, w - 1, m, m + b); break;
    case 'U': L(); r(); bot(); nip(BL, BR); break;
    case 'I': R(0, w, 0, h); break;
    case 'B': L(); r(); top(); mid(); bot(); R(w - 1, w, m, m + b, 0); nip(TR, BR); break;
    case 'R': L(); R(w - s, w, m, h); top(); mid(); R(w - 1, w, m, m + 2, 0); nip(TR, [w - 1, h - 2]); for (let y = 0; y < m; y++) { const a = Math.round(lerp(w - s, w - s - 2, y / (m - 1))); R(a, a + s, y, y + 1); } break; // the leg kicks out
    case 'N': { const q = Math.max(2, s - 1); R(0, q, 0, h); R(w - q, w, 0, h); for (let y = 0; y < h; y++) { const c = lerp(q - .5, w - q - .5, 1 - y / (h - 1)); R(Math.round(c - 1), Math.round(c + 2), y, y + 1); } break; }
  }
  return g;
}

function letter(ch, x, y, z, w, h, d, s, b, style, seed, glow = .2, q = .9) {
  const g = glyph(ch, w, h, s, b), v = new Volume(x, y, z, w, h, d, style, seed, y === 0), cap = style === S.GLASS ? S.FIN : S.TRIM; if (g.some(r => r.includes(0))) v.carve((i, j) => g[j][i]); else v.sculpt = true;
  // a ledge along every edge that faces the sky, so the shape reads from far off
  for (let j = 0; j < h; j++) for (let i = 0, a = -1; i <= w; i++) { const on = i < w && g[j][i] && (j === h - 1 || !g[j + 1][i]); if (on && a < 0) a = i; if (!on && a >= 0) { const n = i - a; v.trim.push({ b: [(a + n / 2) * CX - v.W / 2, (j + 1) * CY + .3, 0, n * CX + 1, 1.2, v.D + 1], st: cap, seed: .55, cell: v.idx(a + (n >> 1), j, d - 1) }); a = -1; } }
  // a line of light round the front of the letter, in short lengths that go out with the wall behind them
  const at = (i, j) => i >= 0 && j >= 0 && i < w && j < h && g[j][i], Z = v.D / 2 + .5, tube = (x, y, a, c, i, j) => v.trim.push({ b: [x, y, Z, a, c, 1], st: S.LIGHT, seed: glow, cell: v.idx(i, j, d - 1) });
  const runs = (n, on, f) => { for (let a = 0; a < n; a++) if (on(a)) { let b = a; while (b + 1 < n && b - a < 2 && on(b + 1)) b++; f(a, b + 1, (a + b) >> 1); a = b; } };
  for (const s of [-1, 1]) { for (let j = 0; j < h; j++) if (s > 0 || j) runs(w, i => at(i, j) && !at(i, j + s), (a, b, m) => tube((a + b) / 2 * CX - v.W / 2, (j + (s > 0 ? 1 : 0)) * CY - s * q / 2, (b - a) * CX, q, m, j)); for (let i = 0; i < w; i++) runs(h, j => at(i, j) && !at(i + s, j), (a, b, m) => tube((i + (s > 0 ? 1 : 0)) * CX - v.W / 2 - s * q / 2, (a + b) / 2 * CY, q, (b - a) * CY, i, m)); }
  return v;
}
const PALE = [.15, .28, .41, .54], raise = (W, vols) => { const b = World.prototype.add.call(W, vols); if (W.phys) for (const v of vols) W.phys.wall(v); return b; };

// The studio's name: GAMES as five great brick blocks, a dark deck across them, ST THOMAS in pale stone on top.
// One material to a word, so the eye reads the shape and not the wall.
const WIDE = 335;
function studio(W) {
  const low = [], deck = [], up = []; let x = -WIDE / 2;
  for (const [i, c] of [...'GAMES'].entries()) { const n = { M: 14, E: 10 }[c] || 11, cx = x + (n + 2) * CX / 2, v = letter(c, cx, 0, 0, n, 15, 4, 3, 3, S.BRICK, .62 + i * .001); v.root = true; low.push(v); const e = new Volume(cx, v.H, 0, n + 2, 2, 3, S.GLASS, .02); e.parent = v; deck.push(e); x += (n + 2) * CX; }
  x = -WIDE / 2; for (const [i, c] of [...'ST THOMAS'].entries()) { if (c === ' ') { x += 2 * CX; continue; } const n = c === 'M' ? 9 : 7, v = letter(c, x + n * CX / 2, deck[0].y + deck[0].H, 0, n, 12, 3, 2, 2, S.STONE, PALE[i % 4]); v.parent = deck.find(e => Math.abs(v.x - e.x) <= e.W / 2) || deck[4]; up.push(v); x += (n + 1) * CX; }
  return raise(W, [...low, ...deck, ...up]);
}
export const NAME = { w: 550, h: 80 };
export function game(W, z = BACK) {
  const w = { I: 3, N: 11, E: 8 }; let x = -NAME.w / 2; const out = []; [...'RUINBRINGER'].forEach((c, i) => { const n = w[c] || 9, v = letter(c, x + n * CX / 2, 0, z, n, 20, 3, 3, 3, S.BRICK, .62 + (i % 4) * .001, .2, 1.4); x += (n + 2) * CX; out.push(raise(W, [v])); }); return out;
}

// ---------- the show ----------
export class Title {
  constructor(G, calm) {
    this.G = G; this.calm = calm; this.t = 0; this.phase = 'idle'; this.look = V3(0, 58, 0); this.eye = V3(); this.aim = V3(0, 60, 260); this.sway = 0;
    this.old = studio(G.world); G.world.spawn.set(0, 0, -135);
  }
  // Called once the titan exists. It waits in its first form; the player sets off the change.
  crown() { const P = this.G.player; if (P.ratio < 1) { P.ratio = 1; for (const k of ['h', 'rad', 'hover']) if (P.base[k]) P.base[k] = PLANS[P.key][k]; P.size(1); } /* the small ones are giants too for the opening, or the letters would hide them */ P.at = [0, 0, 0, 0]; if (P.plan.fly) { P.air = true; P.pos.y = 26; } P.sync(0); if (this.calm) this.reveal(); }
  // Straight to the last form, for whoever skips the change
  full() { const P = this.G.player, F = FORMS[P.key][3]; if (P.form < 3) P.body.setForm(3); P.morph = null; P.form = 3; P.size(F.sc); P.baseCol.set(F.col); P.col.set(F.col); for (const e of P.body.extras) e.material.userData.grow.value = 1; }
  // Distance at which something this wide and tall fills the picture
  fit(w, h) { const c = this.G.camera, t = Math.tan(c.fov * Math.PI / 360); return Math.max(w / 2 / (t * c.aspect), h / 2 / t); }
  to(p) { this.phase = p; this.t = 0; this.onPhase && this.onPhase(); }
  // Any button moves it along: change, then fire, then skip ahead. Returns true when it is time for the menu.
  press() { const p = this.phase, t = this.t; if (p === 'idle') this.rise(); else if (p === 'ready') this.begin(); else if (p === 'charge' || p === 'fire') { if (t > .5) this.reveal(); } else if (p === 'reveal' || p === 'hold') return true; return false; }
  skip() { if (this.phase === 'reveal' || this.phase === 'hold') return this.t > .7; this.reveal(); return false; }
  rise() { this.to('rise'); this.G.player.transform(3); }
  begin() { const G = this.G; this.to('charge'); G.audio.roar(G.player.key, 1); G.player.roarT = 1; }
  input(dt) {
    const G = this.G, P = G.player, I = { mx: 0, mz: 0, aim: this.aim, lock: true }; this.t += dt; const t = this.t; P.energy = 100; P.hp = P.maxHp; if (P.plan.fly && P.air) { const y = this.phase === 'hold' || this.phase === 'reveal' ? 34 : 26; P.vel.y = 0; P.pos.y = damp(P.pos.y, y + Math.sin(G.time * .9) * 2, 2, dt); }
    if (this.phase === 'idle') { /* waits for the player */ }
    else if (this.phase === 'rise') { if (!P.morph) this.to('ready'); }
    else if (this.phase === 'ready') { I.power = true; G.shake(.12, true); }
    else if (this.phase === 'charge') { P.rageT = 9; if (t < .3) I.power = true; else if (t < 3) I.fire = true; else { this.to('fire'); G.slowT = .9; G.audio.boom(2); G.blast(V3(0, 62, -4), 26, 400, P, {}); } G.shake(.15 + smooth(.2, 2.8, t) * .75, true); }
    else if (this.phase === 'fire') {
      // through the middle, along the top row to the left, then back across the bottom row
      const a = smooth(.35, 1.15, t), b = smooth(1.2, 2.55, t); this.aim.set(lerp(-a, 1, b) * 600, lerp(lerp(40, 78, a), -110, b), 262); P.rageT = 9;
      if (!this.big && t > 2.35) { this.big = true; G.blast(V3(-60, 40, 0), 70, 500, P, { col: P.col }); G.blast(V3(90, 60, 0), 60, 500, P, { col: P.col }); } if (t > 4.1) G.white = Math.max(G.white, smooth(4.1, 4.55, t) * 1.1); if (t > 4.6) this.reveal();
    } else if (this.phase === 'reveal') { G.white = Math.max(G.white, this.calm ? 0 : 1.15 - t * 1.1); if (t > 2.6) this.to('hold'); P.rageT = 9; }
    else { P.rageT = 9; if ((this.next = (this.next ?? 5) - dt) < 0) { this.next = rand(9, 14); P.roarT = 1.3; G.audio.roar(P.key, .8); G.shake(.8); } }
    if (this.phase === 'reveal' || this.phase === 'hold') { this.aim.set(Math.sin(G.time * .3) * 60, 70, -40); this.air(dt); }
    return I;
  }
  // Smoke and embers drifting past the name
  air(dt) { const fx = this.G.fx; if (Math.random() < dt * 9) { const x = rand(-260, 260); fx.add(x, rand(2, 50), rand(-250, -120), .45, rand(-3, 9), rand(6, 20), rand(-3, 3), 0, rand(2, 4), 0, 0, 7, 2.6, .7, 1, 2); } if (Math.random() < dt * 1.6) fx.smoke(V3(rand(-280, 280), 3, rand(-330, -190)), 22, 1, .10, 9); }
  // Under the white-out: clear what is left of the old name, raise the new one, stand the titan behind it.
  reveal() {
    const G = this.G, W = G.world, P = G.player; this.full(); this.to(this.calm ? 'hold' : 'reveal'); P.beam = null; P.charge = P.held = 0; for (const s of G.shots) dropOrb(s.orb); G.jobs.length = G.shots.length = 0; for (const d of G.domes) dropOrb(d.o); G.domes.length = G.plumes.length = 0; G.slowT = 0;
    for (const v of this.old.vols) { v.hp.fill(0); v.alive = 0; W.release(v); if (W.phys) W.phys.crack(v); } this.old.left = 0; this.old.dirty = false; for (const o of W.bodies) o.vols.forEach(v => W.release(v)); W.bodies.length = 0;
    for (let i = 0; i < 110; i++) W.rubble(rand(-230, 230), rand(-250, -60), rand(.3, .9));
    this.name = game(W); // a few chips off the tops: they have seen some fighting
    for (const [x, y, r] of [[-131, 80, 5], [108, 80, 5], [196, 80, 4]]) W.damage(V3(x, y, BACK + 6), r, 400); for (const b of this.name) { b.dirty = false; for (const v of b.vols) if (v.hurt) W.rebuild(v); }
    P.size(P.sc * 1.5); P.pos.set(0, P.plan.fly ? 34 : 0, BACK - 78); P.yaw = 0; P.vel.set(0, 0, 0); P.roarT = 1.8; P.sync(0); this.next = 8; if (!this.calm) { G.audio.roar(P.key, 1); G.fx.clear(); for (let i = 0; i < 26; i++) G.fx.dust(V3(rand(-240, 240), rand(4, 40), rand(-262, -120)), rand(26, 44), 1, 9); G.shake(1.6); }
  }
  cam(dt) {
    const G = this.G, c = G.camera, end = this.phase === 'reveal' || this.phase === 'hold', w = Math.sin(G.time * .13); let D, y, ly, x;
    if (end) { const k = this.phase === 'hold' ? 1 : smooth(0, 2.6, this.t); D = this.fit(NAME.w * 1.1, 190) * lerp(.9, 1, k) + 8; y = 16; ly = 74; x = w * 22; this.look.set(0, ly, BACK); this.eye.set(x, y, BACK + D); }
    else if (this.phase === 'rise' || this.phase === 'ready') { // round the titan as it changes, far enough back for the size it will reach
      const P = G.player, h = P.plan.h, H = P.base.h * FORMS[P.key][3].sc, m = P.morph ? P.morph.t : 1, u = this.phase === 'ready' ? this.t : 0, a = lerp(-.75, .55, smooth(0, 1, m)) + Math.min(.4, u * .05), R = H * lerp(.92, 1.06, m); this.look.set(P.pos.x, P.pos.y + h * lerp(.6, .56, m), P.pos.z); this.eye.set(P.pos.x + Math.sin(a) * R, P.pos.y + H * .16, P.pos.z + Math.cos(a) * R); }
    else if (this.phase === 'charge' && this.t < 2.2) { // up close while the power builds
      const P = G.player, h = P.plan.h, k = smooth(0, 2.2, this.t), a = lerp(.95, .5, k), R = h * lerp(1.02, .74, k); this.look.set(P.pos.x, P.pos.y + h * lerp(.66, .8, k), P.pos.z); this.eye.set(P.pos.x + Math.sin(a) * R, P.pos.y + h * lerp(.2, .5, k), P.pos.z + Math.cos(a) * R); }
    else { const k = this.phase === 'idle' ? clamp(this.t / 7) * .35 : this.phase === 'charge' ? .35 + smooth(0, 3, this.t) * .65 : 1; D = this.fit(WIDE * 1.1, 140) * lerp(1.12, .98, k) + 10; this.look.set(0, lerp(58, 64, k), 0); this.eye.set(w * 26 * (1 - k), lerp(30, 12, k), D); }
    c.position.copy(this.eye); const s = G.shakeA, q = G.time * 31; c.position.x += Math.sin(q * 1.1) * s; c.position.y = Math.max(G.world.height(c.position.x, c.position.z) + 3, c.position.y + Math.sin(q * 1.37 + 2) * s); G.shakeA = Math.max(0, s - dt * (1.5 + s * 1.6)); c.up.set(0, 1, 0); c.lookAt(this.look); c.updateMatrixWorld();
  }
}
