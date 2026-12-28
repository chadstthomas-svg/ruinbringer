// The campaign: chapters of missions played in order, a boss at the end of each, and upgrades that last.
import { rollWorld } from './worlds.js';

// want: the world to build. Anything left out is rolled from the seed, so a mission always looks the same.
// par: a good time in seconds, for the rank. hit: how much harder than usual everything hits you.
// pay: destruction points for the first win. Replays pay a third.
export const CHAPTERS = [
  { name: 'Landfall', text: 'You wake on the coast. Nobody believes the first reports.', list: [
    { name: 'First Steps', text: 'Flatten 12% of Philadelphia before the army is ready for you.', pay: 100, par: 90, seed: 11, time: 300, want: { kind: 'city', bio: 'temperate', city: 'Philadelphia', hour: 'golden', sky: 'broken' }, goal: { type: 'level', pct: 12 }, army: { base: .02, grow: .25 } },
    { name: 'Timber', text: 'Topple 45 buildings in Chicago.', pay: 120, par: 80, seed: 23, time: 300, want: { kind: 'city', bio: 'temperate', city: 'Chicago', hour: 'dusk', sky: 'clear' }, goal: { type: 'towers', n: 45 }, army: { base: .08, grow: .35 } },
    { name: 'Lights Out', text: 'Black out the port. Destroy its five reactors.', pay: 140, par: 90, hit: 1.2, seed: 37, time: 360, want: { kind: 'city', bio: 'temperate', coast: true, hour: 'night', sky: 'rain', layout: 3 }, goal: { type: 'targets', n: 5 }, army: { base: .14, grow: .4 } },
    { name: 'Iron Tide', text: 'A warship has the harbor in range. Break its guns, then sink it.', pay: 300, par: 150, hit: .8, seed: 41, boss: 'warship', spawn: [240, -144], want: { kind: 'city', bio: 'temperate', coast: true, hour: 'dawn', sky: 'broken', layout: 1 }, goal: { type: 'boss' }, army: { base: .04, grow: .15 } },
  ] },
  { name: 'The Hunt', text: 'Now they know what you are. The army digs in and waits.', list: [
    { name: 'Dug In', text: 'They picked the desert so nobody would see. Wipe out 30 units.', pay: 160, par: 110, hit: .65, seed: 52, time: 330, want: { kind: 'desert', bio: 'dunes', hour: 'noon', sky: 'clear' }, goal: { type: 'army', n: 30 }, army: { base: .5, grow: .5 } },
    { name: 'Whiteout', text: 'Berlin is a trap. Stay standing for two and a half minutes.', pay: 180, hit: 1.5, seed: 64, want: { kind: 'city', bio: 'frozen', city: 'Berlin', hour: 'dawn', sky: 'fall' }, goal: { type: 'survive', sec: 150 }, army: { base: .55, grow: .8 } },
    { name: 'City of Stone', text: 'Bring down 25% of Paris before the clock runs out.', pay: 200, par: 140, hit: 1.5, seed: 75, time: 330, want: { kind: 'city', bio: 'temperate', city: 'Paris', hour: 'golden', sky: 'clear' }, goal: { type: 'level', pct: 25 }, army: { base: .2, grow: .5 } },
    { name: 'Bulwark', text: 'A walking fortress holds London. Break its weapons, then its armour.', pay: 450, par: 190, hit: 1.35, seed: 86, boss: 'walker', want: { kind: 'city', bio: 'temperate', city: 'London', hour: 'noon', sky: 'overcast' }, goal: { type: 'boss' }, army: { base: .06, grow: .15 } },
  ] },
  { name: 'Open War', text: 'Every country has turned its guns on you, and you are not the only giant awake.', list: [
    { name: 'Ash and Iron', text: 'Six reactors feed the war from a city built on lava. Destroy them all.', pay: 220, par: 100, hit: 1.8, seed: 97, time: 360, want: { kind: 'city', bio: 'volcanic', hour: 'dusk', sky: 'fall', layout: 3 }, goal: { type: 'targets', n: 6 }, army: { base: .3, grow: .5 } },
    { name: 'Challenger', text: 'Another titan has claimed Tokyo. Take it back.', pay: 240, par: 140, hit: 1.2, seed: 108, want: { kind: 'city', bio: 'temperate', city: 'Tokyo', hour: 'night', sky: 'rain' }, goal: { type: 'rival' }, rival: true, army: { base: .05, grow: .12 } },
    { name: 'Skyline', text: 'Topple 120 buildings in New York with every jet they have on top of you.', pay: 260, par: 130, hit: 1.8, seed: 119, time: 360, want: { kind: 'city', bio: 'temperate', city: 'New_York_City', hour: 'noon', sky: 'broken' }, goal: { type: 'towers', n: 120 }, army: { base: .45, grow: .6 } },
    { name: 'Stormcrown', text: 'A flying fortress circles Shanghai. Shoot out its engines and bring it down.', pay: 600, par: 210, hit: 1.8, seed: 130, boss: 'fortress', want: { kind: 'city', bio: 'temperate', city: 'Shanghai', hour: 'dusk', sky: 'broken' }, goal: { type: 'boss' }, army: { base: .05, grow: .1 } },
  ] },
  { name: 'The Source', text: 'The signal that woke you is still calling. Follow it.', list: [
    { name: 'Lost Temples', text: 'The last army guards the gate in the jungle. Wipe out 45 units.', pay: 280, par: 170, hit: .65, seed: 141, time: 360, want: { kind: 'desert', bio: 'overgrown', hour: 'dawn', sky: 'clear' }, goal: { type: 'army', n: 45 }, army: { base: .7, grow: .6 } },
    { name: 'Hive World', text: 'You step through to another sky. Shatter all eight hive cores.', pay: 300, par: 110, hit: 1.8, seed: 152, time: 420, want: { kind: 'alien', hour: 'dusk', sky: 'clear' }, goal: { type: 'targets', n: 8 }, army: { base: .45, grow: .7 } },
    { name: 'The Swarm', text: 'The whole hive is coming. Stay standing for three minutes.', pay: 320, hit: 1.4, seed: 163, want: { kind: 'alien', hour: 'golden', sky: 'broken' }, goal: { type: 'survive', sec: 180 }, army: { base: .8, grow: .9 } },
    { name: 'The Hollow King', text: 'The first titan. It called you here to replace you. It has all your forms, so finish it.', pay: 900, par: 210, hit: .75, seed: 174, boss: 'king', want: { kind: 'alien', hour: 'dusk', sky: 'broken' }, goal: { type: 'boss' }, army: { base: 0, grow: 0 } },
  ] },
];
export const MISSIONS = CHAPTERS.flatMap((c, ci) => c.list.map((m, i) => ({ ...m, id: `c${ci + 1}m${i + 1}`, ch: ci, n: i })));
export const mission = id => MISSIONS.find(m => m.id === id) || MISSIONS[0];
export const BOSS = { warship: 'Iron Tide', walker: 'Bulwark', fortress: 'Stormcrown', king: 'The Hollow King' };

// Turn a mission into a scene the game can load.
export function stage(id) {
  const m = mission(id), w = rollWorld(m.seed, m.want);
  return { ...w, id: m.id, camp: true, par: m.par, hit: m.hit || 1, name: m.name, text: m.text, goal: m.goal, targets: m.goal.type === 'targets' ? m.goal.n : 0, time: m.goal.type === 'survive' ? m.goal.sec : m.time || 0, army: m.army, rival: !!m.rival, boss: m.boss || null, spawnAt: m.spawn };
}

// ---------- upgrades ----------
export const COSTS = [80, 160, 260, 380, 520], MAX = COSTS.length;
export const UPGRADES = [
  { id: 'hide', name: 'Thick hide', what: 'Health', step: 12 },
  { id: 'might', name: 'Might', what: 'Strike damage', step: 12 },
  { id: 'beam', name: 'Beam core', what: 'Beam and bolt damage', step: 10 },
  { id: 'surge', name: 'Surge', what: 'Energy recovery', step: 15 },
  { id: 'grow', name: 'Evolution', what: 'Power from destruction', step: 10 },
  { id: 'blast', name: 'Cataclysm', what: 'Bomb, shockwave and deep blast damage', step: 10 },
  { id: 'heal', name: 'Regrowth', what: 'Healing speed', step: 50 },
  { id: 'speed', name: 'Long stride', what: 'Movement speed', step: 5 },
];
// What a set of levels does, as multipliers. No upgrades gives 1 everywhere.
export const boosts = (up = {}) => Object.fromEntries(UPGRADES.map(u => [u.id, 1 + (up[u.id] || 0) * u.step / 100]));

// ---------- progress ----------
// run goes up when the campaign is started over, earn only ever rises, t is the time of the last change.
export const fresh = (run = 0) => ({ v: 1, run, earn: 0, pts: 0, up: {}, done: {}, t: 0 });
// Two copies of the save (this browser, the page's own storage): keep whichever got further.
export function further(a, b) { if (!ok(b)) return a; if (!ok(a)) return b; for (const k of ['run', 'earn', 't']) if (a[k] !== b[k]) return a[k] > b[k] ? a : b; return a; }
const ok = s => !!s && s.v === 1 && Number.isFinite(s.earn) && Number.isFinite(s.pts) && typeof s.up === 'object' && !!s.up && typeof s.done === 'object' && !!s.done;

export class Progress {
  // local: { get(), set(v) }. remote is joined later, if the page has storage of its own.
  constructor(local) { this.local = local; const s = local.get(); this.s = ok(s) ? s : fresh(); this.remote = null; this.saving = null; }
  open(id) { const i = MISSIONS.findIndex(m => m.id === id); return i === 0 || (i > 0 && !!this.s.done[MISSIONS[i - 1].id]); }
  // The first mission not yet won
  get next() { return (MISSIONS.find(m => !this.s.done[m.id]) || MISSIONS[MISSIONS.length - 1]).id; }
  get complete() { return MISSIONS.every(m => this.s.done[m.id]); }
  level(k) { return this.s.up[k] || 0; }
  cost(k) { return COSTS[this.level(k)] ?? null; }
  buy(k) { const c = this.cost(k); if (c === null || c > this.s.pts) return false; this.s.pts -= c; this.s.up[k] = this.level(k) + 1; this.save(); return true; }
  get spent() { return UPGRADES.reduce((n, u) => n + COSTS.slice(0, this.level(u.id)).reduce((a, b) => a + b, 0), 0); }
  refund() { this.s.pts += this.spent; this.s.up = {}; this.save(); }
  // Points for one attempt. Losing still pays for what was wrecked, so a hard mission can always be out-levelled.
  award(id, win, rank, dead, score) {
    const m = mission(id), old = this.s.done[id], pay = win ? m.pay * ({ S: 1.5, A: 1.3, B: 1.15 }[rank] || 1) * (old ? 1 / 3 : 1) : 0, n = Math.round((pay + Math.min(old || !win ? 60 : 120, dead / 100)) / 5) * 5; this.s.pts += n; this.s.earn += n;
    if (win) this.s.done[id] = { rank: old && 'SABCD'.indexOf(old.rank) < 'SABCD'.indexOf(rank) ? old.rank : rank, score: Math.max(score, old ? old.score : 0) }; this.save(); return n;
  }
  restart() { this.s = fresh(this.s.run + 1); this.save(); }
  save() { this.s.t = Date.now(); this.local.set(this.s); this.push(); }
  // One write at a time; the latest state always goes last.
  push() { if (!this.remote) return; if (this.saving) { this.again = true; return; } const s = JSON.parse(JSON.stringify(this.s)); this.saving = this.remote.set(s).catch(() => {}).then(() => { this.saving = null; if (this.again) { this.again = false; this.push(); } }); }
  // Join the page's own storage. Returns true if the copy there was further along and has replaced this one.
  async join(remote) { const r = await remote.get(); this.remote = remote; const w = further(this.s, r), took = w !== this.s; if (took) { this.s = JSON.parse(JSON.stringify(w)); this.local.set(this.s); } else if (this.s.earn && (!ok(r) || r.t !== this.s.t)) this.push(); return took; }
}
// The page's private storage for whoever is playing, or null when there is none (playing locally, signed out).
export async function cloud() {
  const c = window.claude; if (!c || !c.use) return null; const [db, user] = await Promise.all([c.use('db'), c.use('user')]); if (!db || !user) return null; const id = await user.id(); if (!id) return null; const d = db.doc(`data/users/${id}/campaign`);
  // A cached answer may be older than what another device saved, so wait for a real one before ever writing.
  return { async get() { for (let i = 0; i < 4; i++) { const s = await d.get(); if (!s.metadata || !s.metadata.fromCache) return s.exists ? s.data() : null; await new Promise(r => setTimeout(r, 2500)); } throw new Error('storage not reached'); }, set: v => d.set(v) };
}
