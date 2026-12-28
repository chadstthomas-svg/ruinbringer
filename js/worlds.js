// The world randomizer. One seed picks a climate, a layout, the hour, the weather, a mission and a name.
// The same code always gives the same world.
import { rng, lerp } from './util.js';
import { CITIES } from './real.js';

// nat / rock: ground textures. ns: texture scale. cov: what lies on flat surfaces (tint and amount).
export const BIOMES = {
  temperate: { label: 'Temperate', nat: 'grass', rock: 'rock', ns: .2, tree: ['broad'], leaf: [1.05, 1, .9], cov: [1, 1, 1, 0], fluid: 'water', mount: 300, dust: [.46, .42, .36], ground: 0x5c5a56 },
  frozen: { label: 'Frozen', nat: 'snow', rock: 'rock', ns: .111, tree: ['pine'], cov: [1, 1, 1, .74], fluid: 'melt', fall: 'snow', mount: 620, dust: [.66, .70, .76], ground: 0xaab4c0, stone: [.62, .72, .85], chill: [.93, 1, 1.1], wild: .35, trees: 1.4 },
  overgrown: { label: 'Overgrown', nat: 'moss', rock: 'rock', ns: .1667, tree: ['broad', 'broad'], leaf: [.75, 1.05, .6], cov: [.85, 1, .8, .5], moss: 1, fluid: 'mud', mount: 420, dust: [.36, .36, .26], ground: 0x3a4028, stone: [.52, .62, .52], chill: [.98, 1.05, .9], wild: .75, trees: 3 },
  volcanic: { label: 'Volcanic', nat: 'basalt', rock: 'basalt', ns: .0833, tree: ['dead'], cov: [1.15, 1.05, 1, .56], lava: 1, deep: -8, fluid: 'lava', fall: 'ash', mount: 900, dust: [.20, .17, .15], ground: 0x2a2422, stone: [.42, .38, .38], chill: [1.12, .9, .78], wild: .6, trees: .7 },
  dunes: { label: 'Desert', nat: 'sand', rock: 'sandstone', ns: .0714, tree: ['palm'], cov: [1, 1, 1, .56], fluid: 'water', mount: 240, dust: [.62, .48, .32], ground: 0xb08a5c, chill: [1.06, 1, .9], wild: .5, trees: .6 },
  glacial: { label: 'Glacial', nat: 'ice', rock: 'rock', ns: .0714, tree: ['pine'], cov: [1, 1, 1, .3], fluid: 'melt', fall: 'snow', mount: 800, dust: [.62, .68, .76], ground: 0x8fb0c4, stone: [.55, .68, .85], chill: [.9, 1, 1.14], wild: 1 },
  canyon: { label: 'Canyon', nat: 'soil', rock: 'rock', ns: .1667, tree: ['dead'], cov: [1, .9, .8, 0], fluid: 'water', mount: 460, dust: [.5, .36, .24], ground: 0x7a5a40, stone: [1.25, .82, .6], chill: [1.08, .98, .88] },
};

const HOURS = {
  dawn: { label: 'dawn', el: [8, 13], sun: [3.5, 2.05, 1.25], hor: [.74, .50, .42], zen: [.15, .22, .42], exp: .86, night: .15 },
  noon: { label: 'midday', el: [38, 60], sun: [3.9, 3.5, 2.95], hor: [.52, .62, .72], zen: [.055, .18, .50], exp: .70, night: 0 },
  golden: { label: 'golden hour', el: [13, 20], sun: [3.9, 2.35, 1.2], hor: [.80, .50, .33], zen: [.15, .25, .46], exp: .82, night: 0 },
  dusk: { label: 'dusk', el: [7, 11], sun: [3.1, 1.15, .6], hor: [.46, .22, .22], zen: [.07, .065, .15], exp: 1.02, night: .4 },
  night: { label: 'night', el: [32, 48], sun: [.24, .32, .50], hor: [.055, .062, .095], zen: [.010, .014, .032], exp: 1.85, night: 1 },
};
const SKIES = {
  clear: { cover: .3, fog: 1, dim: 1 }, broken: { cover: .5, fog: 1.1, dim: 1 }, overcast: { label: 'heavy cloud', cover: .86, fog: 1.5, dim: .42 }, rain: { label: 'rain', cover: .84, fog: 1.7, dim: .36, rain: 4600, wet: 1 }, fall: { cover: .72, fog: 1.7, dim: .6, fall: 3800 }, haze: { label: 'thick haze', cover: .55, fog: 2.6, dim: .75 },
};
const mul = (a, b) => a.map((v, i) => v * b[i]), cap = s => s[0].toUpperCase() + s.slice(1);
const A = ['Kar', 'Vel', 'Os', 'Mar', 'Tor', 'Bel', 'Ryn', 'Hal', 'Dra', 'Sol', 'Ast', 'Quor', 'Ves', 'Nor', 'Cal', 'Ild', 'Zan', 'Pell'], B = ['a', 'e', 'o', 'i', 'en', 'an', 'ar', 'os'];
const C = { temperate: ['ford', 'burg', 'ton', 'gate', 'mouth'], frozen: ['holm', 'vik', 'frost', 'heim'], overgrown: ['wood', 'mere', 'fen', 'grove'], volcanic: ['forge', 'cinder', 'maw', 'gard'], dunes: ['abad', 'zar', 'hadra', 'sar'], glacial: ['fjall', 'rim', 'jokul'], canyon: [' Gulch', ' Mesa', ' Rift', ' Drop'], alien: ['-IX', ' Prime', '-Theta', ' Nest'] };

export const toCode = n => (n >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(-7);
export const fromCode = s => { const t = String(s || '').toLowerCase().replace(/[^0-9a-z]/g, '').slice(0, 7); return t ? parseInt(t, 36) % 0x7fffffff : NaN; };
export const newSeed = () => (Math.random() * 0x7ffffffe) | 0;

// want fixes any of the choices (kind, bio, city, coast, hour, sky, layout); a bare seed always rolls the same world.
export function rollWorld(seed, want = {}) {
  const r = rng(seed ^ 0x5bd1e995); for (let i = 0; i < 4; i++) r();
  const wild = want.kind ? want.kind !== 'city' : r() < .3, kind = want.kind || (wild ? (r() < .3 ? 'alien' : 'desert') : 'city'), bio = kind === 'alien' ? null : want.bio ? want.bio : wild ? r.pick(['canyon', 'canyon', 'glacial', 'overgrown', 'volcanic', 'dunes']) : r.pick(['temperate', 'temperate', 'frozen', 'frozen', 'overgrown', 'overgrown', 'volcanic', 'dunes']), B0 = BIOMES[bio || 'temperate'];
  const coast = kind === 'city' && (want.kind ? !!want.coast : r() < .28), hour = HOURS[want.hour || r.pick(['dawn', 'noon', 'noon', 'golden', 'golden', 'dusk', 'night'])], sk = want.sky || r.pick(B0.fall && kind !== 'alien' ? ['clear', 'fall', 'fall', 'overcast'] : bio === 'dunes' || bio === 'canyon' ? ['clear', 'broken', 'haze'] : ['clear', 'broken', 'broken', 'overcast', 'rain']), S = SKIES[sk];
  const LAYOUTS = [
    { label: 'high-rise city', tall: r.range(1, 1.25), old: .1, dens: 1, land: 2 }, { label: 'old town', tall: .45, old: .85, dens: 1, land: 1 }, { label: 'garden city', tall: .7, old: .35, dens: .8, park: .3, land: 1 }, { label: 'industrial city', tall: .6, old: .4, dens: .95, ind: .45, land: 1 }, { label: 'megacity', tall: 1.35, old: 0, dens: 1.1, land: 3 },
  ], layout = { ...r.pick(LAYOUTS) };
  if (want.layout != null) Object.assign(layout, { label: 'city', ...LAYOUTS[want.layout] });
  const goal = kind === 'desert' ? r.pick([{ type: 'army', n: 35 }, { type: 'level', pct: 40 }, { type: 'rival' }]) : kind === 'alien' ? r.pick([{ type: 'targets', n: 5 }, { type: 'level', pct: 45 }]) : r.pick([{ type: 'level', pct: 35 }, { type: 'level', pct: 45 }, { type: 'targets', n: 4 }, { type: 'army', n: 35 }, { type: 'rival' }, { type: 'rival' }]);
  const ch = B0.chill || [1, 1, 1], dim = S.dim, tone = a => mul(a, ch), grey = hour.night === 1 ? .35 : .72, hz = r.range(.92, 1.08);
  const look = {
    az: r.range(0, 360), el: r.range(...hour.el), sun: tone(hour.sun).map(v => v * lerp(1, dim, .85) * hz), hor: tone(hour.hor).map((v, i, a) => { const m = (a[0] + a[1] + a[2]) / 3; return lerp(v, m * grey + v * (1 - grey) * .5, (1 - dim) * .8); }), zen: hour.zen.map((v, i, a) => lerp(v, (a[0] + a[1] + a[2]) / 3 * 1.3, (1 - dim) * .8)),
    cloud: [1, .96, .93], cover: Math.min(.92, S.cover + r.range(-.08, .08)), fog: .00072 * S.fog, fogH: .006, exp: hour.exp * lerp(1.45, 1, dim), tint: ch.map(v => lerp(1, v, .25)), night: hour.night, wet: S.wet || 0, rain: S.rain || S.fall || 0, fall: S.fall ? B0.fall : 0, planet: kind === 'alien' ? 1 : 0, dust: kind === 'alien' ? [.28, .2, .27] : B0.dust, ground: kind === 'alien' ? 0x2a1c22 : B0.ground,
  };
  if (bio === 'volcanic') { const n = hour.night === 1 ? .22 : 1; look.hor = [.46 * n, .20 * n, .12 * n]; look.zen = [.09 * n, .055 * n, .06 * n]; look.sun = look.sun.map((v, i) => v * [1, .74, .52][i]); look.cover = Math.max(.7, look.cover); look.cloud = [.8, .55, .48]; look.exp *= 1.35; }
  const key = bio || 'alien', name = cap(r.pick(A) + (r() < .6 ? r.pick(B) : '') + (coast ? r.pick([' Bay', ' Harbor', 'port']) : r.pick(C[key])));
  const what = kind === 'alien' ? 'alien colony' : kind === 'desert' ? { canyon: 'rock spires and temples', glacial: 'temples on the ice', overgrown: 'lost jungle temples', volcanic: 'temples among lava fields', dunes: 'temple ruins' }[bio] : (coast ? 'coastal ' : '') + layout.label;
  const text = { level: `Bring down ${goal.pct}% of it before the clock runs out.`, targets: `Destroy all ${goal.n} ${kind === 'alien' ? 'hive cores' : 'power reactors'}.`, army: `Wipe out ${goal.n} units.`, rival: 'Another titan holds this place. Beat it.' }[goal.type];
  // some codes land in a real city; its own dice, so the rest of the world a code gives stays as it was
  const rc = rng(seed ^ 0x2b7e15), city = want.city ? want.city : kind === 'city' && !coast && rc() < .6 ? rc.pick(Object.keys(CITIES)) : null, title = city ? CITIES[city].name : name;
  return {
    id: 'random', city, seed, code: toCode(seed), name: title, place: cap(`${bio ? B0.label.toLowerCase() + ' ' : ''}${city ? title : what}, ${hour.label}${S.label ? ', ' + S.label : S.fall ? ', ' + (B0.fall === 'ash' ? 'falling ash' : 'snowfall') : ''}`), text, kind, coast, tall: layout.tall, targets: goal.type === 'targets' ? goal.n : 0, goal, time: goal.type === 'rival' ? 0 : 360,
    army: { base: r.range(.12, .4), grow: r.range(.4, .65) }, rival: goal.type === 'rival', look, biome: bio, gen: { ...layout, mesa: bio === 'canyon' ? r.int(20, 34) : bio === 'glacial' || bio === 'volcanic' ? r.int(8, 18) : 0, peaks: r.range(.7, 1.3), rot: r() },
  };
}
