// The chain counts things a player would call a hit: a building brought down, a
// unit wrecked, a blow on a rival, or five parked cars. Loose pieces of wall only keep the
// chain from running out, so the number stays small enough to mean something.
export const TIERS = [[6, 'Rampage', 1.5], [18, 'Havoc', 2], [40, 'Ruin', 3], [75, 'Cataclysm', 4], [125, 'Extinction', 5]];
const WINDOW = 5, HOLD = 2, SHARE = .025, CARS = 5;

export class Chain {
  constructor() { this.reset(); }
  reset() { this.n = this.best = this.left = 0; this.cars = 0; this.tier = -1; this.seen = null; }
  get times() { return this.tier < 0 ? 1 : TIERS[this.tier][2]; }
  get name() { return this.tier < 0 ? '' : TIERS[this.tier][1]; }
  hold() { if (this.n) this.left = Math.max(this.left, HOLD); }
  // Returns true on the step that reaches a new tier.
  add(n) {
    if (!(n > 0)) return false;
    this.n += n; this.left = WINDOW; this.best = Math.max(this.best, this.n);
    const was = this.tier;
    while (this.tier + 1 < TIERS.length && this.n >= TIERS[this.tier + 1][0]) this.tier++;
    return this.tier > was;
  }
  // Compare this step's tallies with the last step's. Blows count one each; a beam
  // or a technique counts once for every fortieth of the rival's health it takes.
  step(dt, { towers, cars, kills, blows, rival }) {
    const s = this.seen, hp = rival ? rival.hp / rival.maxHp : 1;
    if (!s || s.rival !== rival) { this.seen = { towers, cars, kills, blows, rival, hp }; return false; }
    let n = Math.max(0, towers - s.towers) + Math.max(0, kills - s.kills);
    this.cars += Math.max(0, cars - s.cars); while (this.cars >= CARS) { this.cars -= CARS; n++; }
    if (blows > s.blows) { n += blows - s.blows; s.hp = hp; }
    else if (s.hp - hp >= SHARE) { n += Math.floor((s.hp - hp) / SHARE); s.hp = hp; }
    else if (hp > s.hp) s.hp = hp;
    s.towers = towers; s.cars = cars; s.kills = kills; s.blows = blows;
    if (n) return this.add(n);
    if (this.n && (this.left -= dt) <= 0) { this.n = 0; this.left = 0; this.tier = -1; }
    return false;
  }
}
