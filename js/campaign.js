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
import { newId } from './saves.js';
export { browserCampaign, cloud } from './saves.js';

const ranks = 'SABCD';
const validInt = n=>Number.isSafeInteger(n) && n>=0;
const object = o=>!!o && typeof o==='object' && !Array.isArray(o);
const validId = id=>typeof id==='string' && /^[a-f0-9]{32}$/.test(id);
const isMission = id=>MISSIONS.some(m=>m.id===id);
const isUpgrade = id=>UPGRADES.some(u=>u.id===id);
const sum = values=>Object.values(values).reduce((a,b)=>a+b,0);
const spent = up=>UPGRADES.reduce((n,u)=>n+sum(COSTS.slice(0,up[u.id] || 0)),0);
const same = (a,b)=>JSON.stringify(a)===JSON.stringify(b);
// A save from a newer build is kept, never rewritten, downgraded or merged.
const NEWER = 'Save from a newer version';
const newer = e=>e?.message===NEWER;
const newerNote = 'This save is from a newer version of the game. It is kept untouched. Update the game to continue your campaign.';

// Each installation has a cumulative income counter. Shared history is
// merged with max per writer. A first-clear premium is paid once per mission.
// Legacy saves had no receipts, so only their largest verified base survives.
export const fresh = (run=0)=>({
  v:2, run, rev:0, t:0, earn:0, pts:0, up:{}, done:{},
  base:0, income:{}, premium:{}, plan:[0,0,'']
});

function checked(raw) {
  if (raw==null) return fresh();
  if (object(raw) && Number.isSafeInteger(raw.v) && raw.v>2) throw Error(NEWER);
  if (!object(raw) || (raw.v!==1 && raw.v!==2) || !validInt(raw.run ?? 0) ||
      !validInt(raw.earn) || !validInt(raw.pts) || !validInt(raw.t ?? 0) ||
      !object(raw.done) || !object(raw.up)) throw Error('Invalid progress');
  const s = fresh(raw.run ?? 0);
  s.t = raw.t ?? 0;
  for (const id of Object.keys(raw.done).sort()) {
    const d = raw.done[id];
    if (!isMission(id) || !object(d) || !/^[SABCD]$/.test(d.rank) || !validInt(d.score)) throw Error('Invalid mission');
    s.done[id] = {rank:d.rank,score:d.score};
  }
  for (const id of Object.keys(raw.up).sort()) {
    const level = raw.up[id];
    if (!isUpgrade(id) || !validInt(level) || level>MAX) throw Error('Invalid upgrade');
    if (level) s.up[id] = level;
  }
  if (raw.v===1) {
    s.base = raw.earn;
    s.plan = [0,s.t,''];
  } else {
    if (!validInt(raw.run) || !validInt(raw.rev) || !validInt(raw.base) ||
        !Array.isArray(raw.plan) || raw.plan.length!==3 || !validInt(raw.plan[0]) ||
        !validInt(raw.plan[1]) || !(raw.plan[2]==='' || validId(raw.plan[2])) ||
        !object(raw.income) || !object(raw.premium)) throw Error('Invalid campaign ledger');
    s.rev = raw.rev;
    s.base = raw.base;
    s.plan = raw.plan.slice();
    for (const key of ['income','premium']) for (const id of Object.keys(raw[key]).sort()) {
      if (!(key==='income' ? validId(id) : isMission(id) && s.done[id]) ||
          !validInt(raw[key][id])) throw Error('Invalid receipt');
      s[key][id] = raw[key][id];
    }
  }
  s.earn = s.base+sum(s.income)+sum(s.premium);
  s.pts = s.earn-spent(s.up);
  if (s.earn!==raw.earn || s.pts!==raw.pts) throw Error('Invalid point balance');
  return s;
}

function best(old,rank,score) {
  return {rank:old && ranks.indexOf(old.rank)<ranks.indexOf(rank) ? old.rank : rank,
          score:Math.max(old?.score || 0,score)};
}

function merge(a,b) {
  if (a.run!==b.run) return a.run>b.run ? a : b;
  const s = fresh(a.run);
  s.t = Math.max(a.t,b.t);
  s.rev = Math.max(a.rev,b.rev);
  s.base = Math.max(a.base,b.base);
  for (const key of ['income','premium']) {
    for (const id of Object.keys({...a[key],...b[key]}).sort()) s[key][id] = Math.max(a[key][id] || 0,b[key][id] || 0);
  }
  for (const id of Object.keys({...a.done,...b.done}).sort()) {
    const d = b.done[id];
    s.done[id] = d ? best(a.done[id],d.rank,d.score) : a.done[id];
  }
  // Spending is one complete loadout. Never union incompatible purchases.
  // A refund is also a spending edit. Unselected costs remain available.
  const order = a.plan[0]-b.plan[0] || a.plan[1]-b.plan[1] ||
    a.plan[2].localeCompare(b.plan[2]) || JSON.stringify(a.up).localeCompare(JSON.stringify(b.up));
  const wallet = order>0 ? a : b;
  s.plan = wallet.plan;
  s.up = wallet.up;
  s.earn = s.base+sum(s.income)+sum(s.premium);
  s.pts = s.earn-spent(s.up);
  if (!same(s,a) && !same(s,b)) s.rev++;
  return checked(s);
}

export function further(a,b) {
  let left,right;
  try { left = checked(a); } catch (e) { if (newer(e)) throw e; return checked(b); }
  try { right = checked(b); } catch (e) { if (newer(e)) throw e; return left; }
  return merge(left,right);
}

export class Progress {
  // Memory stores support synchronous unit tests. Browser stores provide
  // atomic commits and subscriptions for every tab of the current account.
  constructor(local) {
    this.guest = local;
    this.remote = this.saving = null;
    this.issue = '';
    this.attach(local);
  }
  attach(local) {
    this.unwatch?.();
    this.local = local;
    this.issue = '';
    this.s = fresh();
    this.refresh();
    this.unwatch = local.watch?.(()=>{if (this.local===local) this.refresh(true);});
  }
  refresh(notify=false) {
    try {
      const next = checked(this.local.get());
      if (same(this.s,next)) return;
      this.s = next;
    } catch (e) { this.issue = newer(e) ? newerNote : 'Could not read the campaign. The original save is untouched.'; }
    if (notify) this.onchange?.();
  }
  ticket() { return {owner:this.local.owner,run:this.s.run,rev:this.s.rev}; }
  open(id) { const i = MISSIONS.findIndex(m=>m.id===id); return i===0 || (i>0 && !!this.s.done[MISSIONS[i-1].id]); }
  get next() { return (MISSIONS.find(m=>!this.s.done[m.id]) || MISSIONS[MISSIONS.length-1]).id; }
  get complete() { return MISSIONS.every(m=>this.s.done[m.id]); }
  level(k) { return this.s.up[k] || 0; }
  cost(k) { return COSTS[this.level(k)] ?? null; }
  get spent() { return spent(this.s.up); }
  atomic(fn) { return this.local.atomic ? this.local.atomic(fn) : fn(); }

  mutate(apply,ticket=this.ticket(),exact=false) {
    const local = this.local;
    const failed = (e)=>{
      if (local===this.local) {
        this.issue = newer(e) ? newerNote : 'Campaign change was not saved. Check browser storage and try again.';
        this.onchange?.();
      }
      return null;
    };
    const commit = ()=>{
      if (local!==this.local || ticket.owner!==local.owner) return null;
      const raw = local.get(), latest = checked(raw);
      const stale = latest.run!==ticket.run || latest.rev<ticket.rev || (exact && latest.rev!==ticket.rev);
      const next = checked(latest);
      const value = stale ? null : apply(next);
      if (value===null || value===false) {
        this.s = latest;
        this.issue = 'Progress changed. Review the current campaign before trying again.';
        this.onchange?.();
        return value;
      }
      next.t = Math.max(latest.t+1,Date.now());
      next.rev = latest.rev+1;
      const saved = checked(next);
      if (raw?.v===1) local.backup?.(raw,null);
      local.set(saved);
      this.s = saved;
      this.issue = '';
      if (this.remote) this.push();
      return value;
    };
    try {
      const pending = this.atomic(commit);
      this.pending = pending?.then ? pending.catch(failed) : null;
      return this.pending || pending;
    } catch (e) { return failed(e); }
  }
  writer() { return this.local.writer?.() || (this.id ??= newId()); }
  plan(s) { s.plan = [s.plan[0]+1,Math.max(Date.now(),s.plan[1]+1),this.writer()]; }
  buy(k) {
    if (!isUpgrade(k)) return false;
    const quote = this.cost(k);
    return this.mutate(s=>{
      const level = s.up[k] || 0, c = COSTS[level];
      if (c===undefined || quote!==c || c>s.pts) return false;
      s.pts -= c; s.up[k] = level+1;
      this.plan(s);
      return true;
    });
  }
  refund() {
    return this.mutate(s=>{
      s.pts = s.earn; s.up = {};
      this.plan(s);
      return true;
    },this.ticket(),true);
  }
  restart(ticket=this.ticket()) {
    return this.mutate(s=>{Object.assign(s,fresh(s.run+1)); return true;},ticket,true);
  }
  award(id,win,rank,dead,score,ticket=this.ticket()) {
    if (!isMission(id) || !/^[SABCD]$/.test(rank) || !validInt(dead) || !validInt(score)) return null;
    return this.mutate(s=>{
      const pay = win ? mission(id).pay*({S:1.5,A:1.3,B:1.15}[rank] || 1) : 0;
      const repeat = Math.round((pay/3+Math.min(60,dead/100))/5)*5;
      const first = win && !s.done[id];
      const n = first ? Math.round((pay+Math.min(120,dead/100))/5)*5 : repeat;
      if (first) s.premium[id] = n-repeat;
      if (repeat) {
        const id = this.writer();
        s.income[id] = (s.income[id] || 0)+repeat;
      }
      s.earn += n;
      s.pts += n;
      if (win) s.done[id] = best(s.done[id],rank,score);
      return n;
    },ticket);
  }

  get canImport() {
    if (this.local===this.guest || !this.remote || !this.confirmed) return false;
    try {
      const guest = checked(this.guest.get());
      return guest.earn>0 && (!this.s.earn || guest.run===this.s.run);
    } catch { return false; }
  }
  importGuest() {
    if (!this.canImport) return false;
    return this.mutate(s=>{
      const raw = this.guest.get(), guest = checked(raw);
      if (!guest.earn || (s.earn && guest.run!==s.run)) return false;
      this.local.backup?.(this.local.get(),raw);
      // Import never changes the signed-in account's reset generation.
      guest.run = s.run;
      Object.assign(s,merge(s,guest));
      return true;
    },this.ticket(),true);
  }

  // Cloud reads never hold the local write lock. Re-read local progress
  // inside the commit so a win during a slow fetch is included in the merge.
  async sync(remote) {
    for (let attempt=0; attempt<3; attempt++) {
      const rawRemote = await remote.get();
      if (this.remote!==remote) return;
      const server = checked(rawRemote);
      const target = await this.atomic(()=>{
        if (this.remote!==remote) return null;
        const raw = this.local.get(), here = checked(raw);
        const merged = merge(here,server);
        const migrate = raw?.v===1 || rawRemote?.v===1;
        if (migrate || (raw && rawRemote && !same(here,server))) this.local.backup?.(raw,rawRemote);
        if (!same(here,merged) || raw?.v===1) this.local.set(merged);
        const changed = !same(this.s,merged);
        this.s = merged;
        this.confirmed = true;
        this.issue = '';
        if (changed) this.onchange?.();
        // A reset is a real write, even when it has zero lifetime earnings.
        return (rawRemote?.v===1 || !same(server,merged)) ? merged : null;
      });
      if (this.remote!==remote || !target) return;
      if (await remote.set(target,rawRemote)!==false) return;
    }
    throw Error('Campaign changed during cloud sync');
  }

  push() {
    const remote = this.remote;
    if (!remote) return;
    if (this.saving) { this.again = true; return this.saving; }
    const send = async()=>{
      do {
        this.again = false;
        try {
          const run = ()=>this.sync(remote);
          await (remote.serialize ? remote.serialize(run) : run());
        } catch (e) {
          if (this.remote===remote) {
            this.issue = newer(e) ? newerNote : 'Cloud sync paused. Your browser copy is still available.';
            this.onchange?.();
          }
        }
      } while (this.again && remote===this.remote);
    };
    const job = send().finally(()=>{ if (this.saving===job) this.saving = null; });
    return this.saving = job;
  }
  async join(remote) {
    const before = this.s, owner = remote?.owner ?? null;
    const switched = owner!==(this.local.owner ?? null);
    if (switched) {
      if (owner && !this.guest.scope) throw Error('Account-scoped storage required');
      this.attach(owner ? this.guest.scope(owner) : this.guest);
    }
    this.remote = remote;
    this.saving = null;
    this.confirmed = false;
    if (switched) this.onchange?.();
    if (remote) await this.push();
    return switched || !same(before,this.s);
  }
}
