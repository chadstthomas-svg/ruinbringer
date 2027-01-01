// Ruinbringer: game loop, camera, controls, scenarios and menus.
import * as THREE from 'three';
import { U, clamp, damp, lerp, rand, rng, smooth, wrapAngle, V3 } from './util.js';
import { Sky, chooseSky } from './sky.js';
import { duelPreset, placeDuel, pilot, advanceDuel } from './duel.js';
import { separateFighters } from './melee.js';
import { Pipeline, bufferSize } from './render.js';
import { StreetLight } from './lighting.js';
import { FX } from './fx.js';
import { buildWorld } from './worldgen.js';
import { loadSurfaces, setNature } from './surfaces.js';
import { loadJolt, joltReady } from './physics.js';
import { Under } from './underground.js';
import { Tips } from './tips.js';
import { BIOMES, rollWorld, newSeed, toCode, fromCode } from './worlds.js';
import { dropOrb } from './rays.js';
import { Fighter, Combat, powerLevel } from './combat.js';
import { Army, RivalAI } from './army.js';
import { Audio } from './audio.js';
import { PLANS, FORMS } from './creature.js';
import { SCENARIOS } from './scenarios.js';
import { gather, CITIES } from './real.js';
import { Pad, ACTIONS, KINDS } from './pad.js';
import { Title, TITLE } from './title.js';
import { CHAPTERS, MISSIONS, UPGRADES, MAX, Progress, cloud, browserCampaign, mission, stage } from './campaign.js';
import { makeBoss } from './boss.js';
import { showTech, practice, rivalMove } from './loadout.js';
import { Chain } from './chain.js';
import { outline } from './outline.js';
import { morphCam, projectPulse } from './direction.js';
import { quiet } from './ascent.js';
import { installPhone, phoneSummary, phoneHud, toggleDisplay } from './phone.js';
import { portrait, framePortrait } from './preview.js';
import { prepareBases } from './props.js';
import { markers } from './markers.js';
import { settings } from './options.js';
import { loadCast } from './cast.js';
import { detectSync, detectAsync, gpuTier, gpuTierReason, highMsaa, idleGpu } from './caps.js';
import { initGlTimer } from './gpu.js';

const $ = id => document.getElementById(id), canvas = $('view');
const QUAL = {
  low: { anis: 1, debris: 450, particles: 420, ao: false, msaa: 0, shadow: 1024, ground: 160, dpr: .8, max: 1.3e6, tex: 512, phys: 130, slabs: 60 },
  medium: { anis: 2, debris: 900, particles: 800, ao: true, msaa: 0, shadow: 2048, ground: 320, dpr: 1, max: 2.1e6, phys: 260, slabs: 130 },
  high: { anis: 4, debris: 1700, particles: 1300, ao: true, msaa: 4, shadow: 3072, ground: 320, dpr: 1.5, max: 3.4e6, phys: 420, slabs: 220 },
};
// A 4x resolve cost about 8 ms a frame on the measured Adreno X1-45, so reserve
// it for recognized discrete GPUs with a supported four-sample path. Integrated
// GPUs may still receive High, but they do not inherit that MSAA cost. Measured
// 2026-12-30 at 1920x1080: Adreno High ran 36.3 ms calm / 54.7 ms under destruction
// at msaa 0, and 44.7 / 63.6 ms at msaa 4. The Graphics panel explains the clamp.
QUAL.high.msaa = highMsaa(detectSync());
// A full quota is not private mode: the write still has to land somewhere, so the
// session keeps this key in memory and says so instead of dropping every later save.
const mem = new Map(), store = { get(k, d) { if (mem.has(k)) return mem.get(k); try { return JSON.parse(localStorage.getItem('ruin.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('ruin.' + k, JSON.stringify(v)); mem.delete(k); } catch (e) { mem.set(k, v); if (e?.name === 'QuotaExceededError') console.warn('Browser storage is full; settings are kept for this session only.'); } } };
const {opt,best}=settings(store.get('opt',{}),store.get('best',{}),{
  roster:PLANS, quality:QUAL, scenes:SCENARIOS, missions:MISSIONS, cities:CITIES, newSeed
});
const save=()=>store.set('opt',opt);
const camp = new Progress(browserCampaign()), inCamp = () => opt.mode === 'camp', sceneId = () => inCamp() ? picked() : opt.scene, picked = () => (camp.open(opt.mission) ? opt.mission : (opt.mission = camp.next));
const cards = () => { const w = rollWorld(opt.seed); return [{ ...w, name: 'New World', brief: `${w.name}. ${w.text}` }, ...SCENARIOS]; }, LEAK = { water: [.6, .66, .7], melt: [.66, .74, .8], mud: [.42, .33, .24] };

const pad = new Pad(store.get('pad', null), v => store.set('pad', v));
const _a = V3(), _b = V3(), _c = V3(), _d = V3();
class Game {
  constructor() {
    this.q = QUAL[opt.quality] || QUAL.medium; const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.shadowMap.enabled = true; r.shadowMap.autoUpdate = false; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.info.autoReset = false;
    // Windows browsers draw flat shader values through a slow extra stage unless told to read the first corner. Every flat value here is the same at all corners.
    { const e = r.getContext().getExtension('WEBGL_provoking_vertex'); if (e) e.provokingVertexWEBGL(e.FIRST_VERTEX_CONVENTION_WEBGL); }
    // The disjoint timer behind one reader, or nothing when the extension is absent.
    this.gpuMs = initGlTimer(r);
    // A lost context leaves a black frame while the mission clock keeps running.
    // Cancel it so the context can come back, hold every frame until it does, and
    // pause on the load screen with a way out. Only a pause this takes is one
    // this gives back; the environment, the surfaces and the shadow map are F6's
    // side of the same event.
    this.lost = false; this.pausedByLoss = false; this.pausedByHide = false;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.onLost(); });
    canvas.addEventListener('webglcontextrestored', () => this.onRestored());
    // Shadows are drawn with the light meshes: swap them in just for that pass.
    { const sm = r.shadowMap, draw = sm.render, on = this.shOn = []; sm.render = (l, s, c) => { if (!sm.needsUpdate) return; const W = this.world; on.length = 0; if (W) for (const h of W.herds) if (h.sh && h.sh.mesh.userData.sh) { h.sh.mesh.visible = true; on.push(h.sh.mesh); } for (const f of this.fighters) if (f.body) f.body.shade(true); draw.call(sm, l, s, c); this.shadowDirty = false; for (const m of on) m.visible = false; on.length = 0; for (const f of this.fighters) if (f.body) f.body.shade(false); }; }
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(58, 1, 1, 6000); this.sky = new Sky(); this.scene.add(this.sky.mesh); this.audio = new Audio(); this.audio.vol = opt.vol;
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.set(this.q.shadow, this.q.shadow); s.camera.left = s.camera.bottom = -330; s.camera.right = s.camera.top = 330; s.camera.near = 10; s.camera.far = 1700; s.bias = -.0006; s.normalBias = .9; this.scene.add(this.sun, this.sun.target);
    this.fx = new FX(this.q); this.fx.addLights(this.scene); this.fx.onBoom = (p, rr) => this.audio.boom(clamp(rr / 26, .15, .9)); this.pipe = new Pipeline(r, this.q);
    this.time = 0; this.levelTime = 0; this.shakeA = 0; this.flash = 0; this.fighters = []; this.shots = []; this.quakes = []; this.jobs = []; this.domes = []; this.plumes = []; this.menu = true; this.state = 'menu'; this.over = false; this.armor = 1; this.diff = 1; this.god = false; this.res = 1; this.ft = 16; this.raw = 16; this.resT = 0; this.gpuFrame = null; this.shadowDirty = false; this.slowT = 0; this.stopT = 0; this.white = 0; this.rush = 0; this.rushC = new THREE.Color(); this.impC = new THREE.Color(); this.imp = null;
    this.yaw = 0; this.pitch = .08; this.camD = 100; this.keys = {}; this.edge = {}; this.mouse = [false, false, false]; this.aim = V3(); this.aimOrigin = V3(); this.score = 0; this.chain = new Chain(); this.comboT = 0; this.resize();
  }
  shake(a, cont) { this.shakeA = cont ? Math.max(this.shakeA, a) : Math.min(3.6, this.shakeA + a); }
  // The name of the move that just landed, with the combo so far
  call(n) { this.callN = n; this.callT = this.time + 1.3; }
  toast(t, s) { const e = $('toast'); e.classList.toggle('ascension',!!this.player?.morph); e.innerHTML = ''; const b = document.createElement('b'), i = document.createElement('span'); b.textContent = t; i.textContent = s || ''; e.append(b, i); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => e.classList.remove('on'), this.player?.morph ? 1350 : 2600); }
  resize() {
    const w=innerWidth || 1280, h=innerHeight || 720;
    const [W,H]=bufferSize(w,h,devicePixelRatio||1,this.q,this.res);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(W, H, false); this.pipe.size(W, H); this.camera.aspect = w / h; this.camera.fov = w < h ? 74 : 58; this.camera.updateProjectionMatrix(); }

  // ---------- setting the stage ----------
  // Climate: ground textures, snow or moss or ash, lava depth, stone colour
  nature(B, L, kind) {
    U.uCov.value.set(...(B ? B.cov : kind === 'alien' ? [1, .62, 1, 0] : [1, 1, 1, 0])); U.uMoss.value = (B && B.moss) || 0; U.uLava.value = (B && B.lava) || 0; U.uDeep.value = (B && B.deep) || (kind === 'alien' ? -400 : -24); U.uNatS.value = B ? B.ns : .2; U.uStone.value.setRGB(...((B && B.stone) || (kind === 'alien' ? [.72, .58, .82] : [1, 1, 1])), THREE.LinearSRGBColorSpace);
  }
  look(L, city, photo) {
    const a = L.az * Math.PI / 180, e = (photo && L.night !== 1 && Math.abs(photo.el - L.el) < 7 ? Math.max(7, photo.el) : L.el) * Math.PI / 180; U.uSunDir.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); const C = (u, v) => u.value.setRGB(...v, THREE.LinearSRGBColorSpace); C(U.uSunCol, L.sun); C(U.uHor, L.hor); C(U.uZen, L.zen);
    U.uAmb.value.copy(U.uHor.value).multiplyScalar(.55).add(new THREE.Color().copy(U.uZen.value).multiplyScalar(.5)); U.uFog.value = L.fog; U.uFogH.value = L.fogH; U.uNight.value = L.night || 0; U.uWet.value = L.wet || 0; const k = this.sky.u; C(k.uCloud, L.cloud); k.uCover.value = L.cover; k.uPlanet.value = L.planet || 0; k.uDisc.value = L.night === 1 ? .1 : photo && L.cover > .7 ? .15 : 1; k.uBolt.value = this.bolt = 0; this.sky.grade(photo, L, a);
    const m = Math.max(...L.sun); this.sun.color.setRGB(L.sun[0] / m, L.sun[1] / m, L.sun[2] / m, THREE.LinearSRGBColorSpace); this.sun.intensity = m * 2.9; this.scene.environment = this.sky.environment(this.renderer, { city, night: L.night > .5, ground: L.ground }, 7); this.scene.environmentIntensity = 1; this.pipe.exposure = L.exp; this.pipe.fin.uniforms.uTint.value.setRGB(...L.tint, THREE.LinearSRGBColorSpace); this.fx.dustCol = L.dust; this.fx.rain(L.rain ? (this.q.particles < 500 ? L.rain / 2 : L.rain) : 0, L.fall || 'rain');
  }
  scenario(id) { if (id === 'title') return { ...TITLE }; if (/^c\d+m\d+$/.test(id)) return stage(id); if (id === 'random') return rollWorld(opt.seed); let s = SCENARIOS.find(x => x.id === id) || SCENARIOS[0]; if (s.id === 'free') { const ct = opt.place.startsWith('city:') && CITIES[opt.place.slice(5)] ? opt.place.slice(5) : null, o = ct ? { ...s, city: ct } : opt.place === 'random' ? rollWorld(opt.seed) : SCENARIOS.find(x => x.id === { city: 'downfall', harbor: 'harbor', desert: 'sands', alien: 'hive', noon: 'free' }[opt.place]) || s; s = { ...o, id: 'free', name: s.name, place: s.place, text: s.text, goal: s.goal, time: 0, seed: opt.seed, army: s.army, targets: 0, rival: opt.riv }; } return s; }
  async load(id, menu) {
    this.loading = true; document.body.classList.add('busy'); try { const tick = async (t, p) => { $('loadt').textContent = t; $('loadb').style.width = p + '%'; await new Promise(r => setTimeout(r, 16)); }; $('load').hidden = false; await tick('Loading surfaces', 4); await loadSurfaces(this.q.tex || 1024, k => { $('loadb').style.width = 4 + k * 24 + '%'; }, this.q.anis); await tick('Starting physics', 28); if (!joltReady()) await Promise.race([loadJolt().catch(e => console.warn('Jolt did not load, using the simple solver', e)), new Promise(r => setTimeout(r, 15000))]);
    this.clear(); this.cancelInput();
    this.duel = !menu && id === 'free' ? duelPreset(location.search, opt.body) : null;
    const sc = this.sc = this.scenario(id), bio = BIOMES[sc.biome];
    if (this.duel) Object.assign(sc, {
      rival: true, boss: null, goal: {type: 'rival'}, time: this.duel.grow ? 120 : 60,
      seed: this.duel.seed, name: 'Practice duel',
      text: PLANS[this.duel.opponent].name + ' • ' + (this.duel.grow ? 'Progression' : FORMS[opt.body][this.duel.form].name)
    });
    this.campaignTicket = !menu && sc.camp ? camp.ticket() : null;
    this.outcome = this.payout = null; this.attemptTick = 0;
    if (bio) { await setNature(this.renderer, bio.nat, bio.rock); sc.fluid = bio.fluid; } else await setNature(this.renderer, sc.kind === 'alien' ? 'soil' : 'grass', 'rock'); this.nature(bio, sc.look, sc.kind); this.look(sc.look, sc.kind === 'city', await this.sky.load(chooseSky(sc.look, sc.seed ?? 0))); this.audio.city = sc.kind === 'city'; const keep = menu ? null : this.keepSeed; this.keepSeed = null; this.seed = sc.seed ?? keep ?? (Math.random() * 1e9) | 0; await tick('Reading the map', 33); const real = await gather(sc, this.seed); await tick(real.city ? 'Raising ' + real.city.name : 'Raising the world', 35); const W = this.world = buildWorld(this.scene, sc, this.seed, this.q, this.renderer, real); this.bindWorld(W); await tick('Laying pipes', 56); if (id === 'title') this.title = new Title(this, calm()); if (joltReady()) try { W.startPhysics(); } catch (e) { console.warn('Physics failed to start; using the simple solver.', e); W.phys = null; }
    await tick('Waking the titan', 62); await loadCast(opt.body, opt.quality); this.player = new Fighter(this, opt.body, { up: this.title || this.duel ? {} : camp.s.up }); this.fighters = [this.player]; this.player.spawn(W.spawn, 0); { const t = W.total, old = [0, clamp(t * .032, 700, 2200), clamp(t * .115, 2600, 8000), clamp(t * .24, 6000, 17000)]; this.player.at = [0, clamp(t * .05, 1500, 6500), clamp(t * .115, 4200, 14500), clamp(t * .23, 9000, 28000)].map((v, i) => sc.camp ? Math.max(v, old[i] * 1.6) : v); } /* the campaign's marks never drop below what its missions were built around */ this.o9k = false; this._rp = false; this.ripeN = 0; if (this.title) this.title.crown();
    if (this.duel) {
      await loadCast(this.duel.opponent, opt.quality);
      const f = this.rival = new Fighter(this, this.duel.opponent, { ai: true });
      this.player.brain = new RivalAI(this.player); f.brain = new RivalAI(f);
      f.I0 = { mx: 0, mz: 0, aim: W.spawn.clone().setY(40) };
      this.fighters.push(f); placeDuel(this);
    } else if (sc.rival) { const o = (sc.camp ? ['titan', 'harbinger', 'astral'] : Object.keys(PLANS)).filter(k => k !== opt.body), key = o[(Math.random() * o.length) | 0]; await loadCast(key, opt.quality); const f = new Fighter(this, key, { ai: true, tint: { titan: 0xff4a1c, harbinger: 0x3dff8a, astral: 0xff2e63 }[key], hp: 2.1 * [.75, 1, 1.4][opt.diff], power: [.5, .7, 1.05][opt.diff] }); f.spawn(W.rivalSpawn, Math.PI); f.brain = new RivalAI(f); f.I0 = { mx: 0, mz: 0, aim: W.spawn.clone().setY(40) }; this.rival = f; this.fighters.push(f); }
    if (sc.boss) { // the chapter's boss takes the rival's place
      const h = [.75, 1, 1.35][opt.diff]; let f; if (sc.boss === 'king') { const key = opt.body === 'harbinger' ? 'astral' : 'harbinger'; await loadCast(key, opt.quality); f = new Fighter(this, key, { ai: true, tint: 0xe9e4ff, hp: 1.35 * h, power: [.45, .6, .95][opt.diff] }); f.boss = true; f.title = 'The Hollow King'; f.big = 1.3; f.size(1); f.body.group.traverse(m => { if (m.material && m.material.userData.grow) m.material.color.setRGB(5.2, 4.9, 4.6); }); /* a paler skin */ f.spawn(W.rivalSpawn, Math.PI); f.brain = new RivalAI(f); f.I0 = { mx: 0, mz: 0, aim: W.spawn.clone().setY(40) }; } else { W.fx = this.fx; f = makeBoss(this, sc.boss, { hp: h, pow: 1 }); W.killedNow = 0; } this.rival = f; this.fighters.push(f);
    }
    if (this.rival?.body && !menu) this.ghost = outline(this.rival, this.fx);
    if (W.phys) for (const f of this.fighters) if (!f.machine) W.phys.titan(f); this.army = this.duel ? null : new Army(this, sc.army); this.armor = [.6, 1, 1.45][opt.diff] * (sc.hit || 1); this.diff = [.7, 1, 1.35][opt.diff]; this.yaw = this.duel ? this.player.yaw : 0; this.pitch = .13; this.levelTime = 0; this.over = false; this.score = 0; this.chain.reset(); this.track = false; this.slowT = 0; this.ending = null; $('combo').classList.remove('on'); $('combon').textContent = ''; $('combon')._v = ''; this.kills = 0; this.menu = menu; await tick('Lighting the sky', 84); { if (!W.org && W.buildings.length) W.streets = new StreetLight(W); for (const h of W.herds) h.board(this.renderer); W.cull(this.camera, null); // draw every hidden effect once now, so the first blast does not stall while shaders build
      prepareBases(W); await this.warmShaders(); // link every program the warm render below would otherwise build on the spot
      const hid = []; for (const s of [this.scene, this.fx.scene]) s.traverse(o => { if (!o.visible) { hid.push(o); o.visible = true; } }); const cn = []; this.scene.traverse(o => { if (o.isInstancedMesh && o.count === 0) { cn.push(o); o.count = 1; } }); this.shadowDirty = true; this.renderer.shadowMap.needsUpdate = true; this.pipe.render(this.scene, this.camera, this.fx); hid.forEach(o => o.visible = false); cn.forEach(o => o.count = 0); }
    this.frame(.016, true); await tick('Ready', 100); $('load').hidden = true; this.last = performance.now();
    } finally { this.loading = false; document.body.classList.remove('busy'); }
  }
  // What the world is told to do when something falls, groans or lands, and the
  // pipes under its streets: every callback it is handed lives here.
  bindWorld(W) {
    W.fx = this.fx; W.onCollapse = (b, com, n) => { this.shadowDirty = true; if (b) { if (b.mark && this.state === 'play') { this.score += 5000; this.toast(b.mark + ' has fallen', ''); } if (b.target && !b.done) { b.done = true; this.toast(b.target === 'reactor' ? 'Reactor destroyed' : 'Hive core shattered', ''); this.blast(V3((b.x0 + b.x1) / 2, 14, (b.z0 + b.z1) / 2), 58, 150, this.player, { col: 0x66ccff }); } } else { const d = com.distanceTo(this.camera.position); this.audio.collapse(clamp(n / 500) * clamp(1.2 - d / 700)); this.shake(clamp(n / 700) * clamp(1 - d / 600)); } };
    W.onGroan = (p, n) => { const k = clamp(1.15 - p.distanceTo(this.camera.position) / 520); this.audio.creak(k); this.shake(.25 * k); };
    W.onImpact = (p, v, h, body, kind) => {
      this.shadowDirty = true;
      const k = clamp(1 - p.distanceTo(this.camera.position) / 650);
      if (v <= 8 || kind === 'water') return;
      this.shake(clamp(v * h * .0016) * k * .8);
      this.audio.collapse(clamp(v * h / 900) * k);
      if (kind === 'wall' || kind === 'section') {
        this.fx.dust(p, clamp(5 + h, 6, 25), 2, v * .5);
        if (v > 18) this.fx.sparks(p, Math.min(12, h + 2), v);
      } else if (h > 14 && v > 14) {
        const s = clamp(h / 60, .4, 1.4);
        this.fx.ring(p, 14, 20, 34 + 30 * s, 15 + 6 * s);
        for (let i = 0; i < 4 * s; i++) this.fx.dust(_a.set(p.x + rand(-18, 18), p.y + rand(4, 26), p.z + rand(-18, 18)), rand(20, 34) * s, 1, 7, .5);
      }
    };
    { const sc = this.sc, un = W.under = new Under(W, sc, rng(this.seed + 5), this.q), lum = Math.min(1, Math.max(...sc.look.sun) / 3 + .15); un.cam = this.camera.position; un.boom = (p, r) => { this.blast(p, r, 130, this.player, {}); }; un.spray = (LEAK[un.fluid] || LEAK.water).map(v => v * lum); }
  }
  // Link every program the first render would otherwise build on the spot: this
  // machine spent ~9.5 s of it inside the warm render alone, holding the load
  // bar between "Lighting the sky" and "Ready". compile() reads object.material
  // only, so the shadow depth materials are swapped in for a second pass, and
  // compileAsync waits on KHR_parallel_shader_compile with the main thread free
  // between checks instead of blocking on the driver.
  async warmShaders() {
    const r = this.renderer, scenes = [this.scene, this.fx.scene], held = [];
    const link = async () => { for (const s of scenes) await r.compileAsync(s, this.camera); };
    await link();
    for (const s of scenes) s.traverse(o => { if (o.material && o.customDepthMaterial && !Array.isArray(o.material)) { held.push([o, o.material]); o.material = o.customDepthMaterial; } });
    await link();
    for (const [o, m] of held) o.material = m;
  }
  clear() { this.ghost?.dispose(); this.ghost = null; this.title = null; this.audio.quiet(); this.fighters.forEach(f => f.dispose()); this.fighters = []; this.player = this.rival = null; if (this.army) { this.army.dispose(); this.army = null; } if (this.world) { this.world.dispose(); this.world = null; } for (const s of this.shots) dropOrb(s.orb); for (const d of this.domes) dropOrb(d.o); this.quakes.length = this.shots.length = this.jobs.length = this.domes.length = this.plumes.length = 0; this.clashS = null; this.callT = 0; this.fx.clear(); this.shakeA = this.flash = this.white = this.rush = this.stopT = 0; this.imp = null; }

  // How fierce things are right now, for the music
  heat() { const P = this.player, R = this.rival; if (!P) return 0; let h = clamp(this.chain.n / 20) * .75 + clamp(this.shakeA / 2) * .3 + (P.beam || P.morph ? .5 : 0) + (P.rageT > 0 ? .4 : 0); if (R && !R.dead) h += .3 + (R.pos.distanceTo(P.pos) < 220 ? .4 : 0); if (this.sc.time && this.sc.time - this.levelTime < 45) h += .35; return clamp(h); }
  // Lightning in bad weather and over volcanoes
  storm(dt) {
    const L = this.sc.look, on = L.wet || this.sc.biome === 'volcanic' || this.sc.rival; this.bolt = (this.bolt || 0) * Math.exp(-dt * 7); if (on && this.state === 'play') { if (Math.random() < dt * (L.wet ? .16 : .07)) { this.boltN = 2 + (Math.random() * 3 | 0); this.boltT = 0; this.audio.thunder(rand(.15, 1)); } if (this.boltN > 0 && (this.boltT -= dt) <= 0) { this.boltN--; this.boltT = rand(.05, .2); this.bolt = rand(.5, 1) * (L.night ? .5 : .8); } }
    const light=opt.dim ? Math.min(.04,this.bolt*.09) : this.bolt;
    this.sky.u.uBolt.value=light; this.scene.environmentIntensity=1+light*1.6;
  }

  // ---------- rules ----------
  onKillUnit(u) { if (this.outcome) return; this.kills = this.army.kills; this.addScore(400); if (this.sc.camp && this.player) this.player.gain(50); }
  addScore(n) { if (this.outcome) return; this.chain.hold(); this.score += n * this.chain.times; }
  onDown(f) {
    // The sinking animation and its secondary blast must not alter the grade.
    if (this.state==='play') this.lockResult(f!==this.player,f.machine ? 7 : 2.6);
    this.audio.roar(f.key,1); this.slowT = 1.6;
    this.fx.shock(f.center(_a),300,2,1.2);
    this.blast(f.center(V3()),26,60,f,{});
  }
  lockResult(win,delay) {
    const P = this.player, W = this.world, sc = this.sc;
    // An exchange that kills both fighters on the same simulation tick is a loss.
    // Later damage belongs to the ending. Settlement runs once after this tick.
    if (this.outcome && (win || !this.outcome.win || this.outcome.tick!==this.attemptTick || this.payout)) return;
    const time = this.levelTime, hp = clamp(P.hp/P.maxHp);
    const pct = 100*W.dead/Math.max(W.total,1), goal = sc.goal.type;
    const tl = goal==='survive' ? hp : goal==='boss' ? clamp(1.25-time/400) : clamp(1-time/(sc.time||240));
    const value = .45+tl*.3+hp*.15+Math.min(.2,pct/150);
    const grade = (goal==='survive' ? clamp(pct/20) : clamp(2-time/sc.par))*.6+hp*.4;
    win = !!win && !P.dead;
    const rank = !win ? 'D' : sc.camp ? grade>.88?'S':grade>.68?'A':grade>.45?'B':'C'
      : value>.82?'S':value>.7?'A':value>.58?'B':'C';
    this.outcome = Object.freeze({
      tick:this.attemptTick, win, time, hp, rank, pct, dead:W.dead, towers:W.levelled,
      fell:!!P.dead, score:Math.round(this.score), kills:this.kills, combo:this.chain.best,
      form:FORMS[P.key][P.form].name, xp:P.xp
    });
    this.ending = {t:delay,win};
    this.cancelInput();
  }
  settle() {
    if (this.payout) return this.payout;
    const k = this.sc.id, cm = this.sc.camp, {win,rank,dead,score} = this.outcome;
    const first = cm && !camp.s.done[k], prev = cm ? camp.s.done[k]?.score||0 : best[k]||0;
    if (score>prev && !cm && !this.duel) { best[k]=score; store.set('best',best); }
    const pay = cm ? camp.award(k,win,rank,dead,score,this.campaignTicket) : 0;
    return this.payout = {prev,first,pay:Promise.resolve(pay).catch(()=>null)};
  }
  progress() { const g = this.sc.goal, W = this.world; if (g.type === 'level') return [W.dead / W.total * 100 / g.pct, `${(W.dead / W.total * 100).toFixed(1)}% of ${g.pct}% levelled`]; if (g.type === 'targets') { const n = W.targets.filter(b => b.done).length; return [n / g.n, `${n} of ${g.n} ${this.sc.kind === 'alien' ? 'hive cores' : 'reactors'} destroyed`]; } if (g.type === 'army') return [this.kills / g.n, `${Math.min(this.kills, g.n)} of ${g.n} units destroyed`]; if (g.type === 'towers') return [W.levelled / g.n, `${Math.min(W.levelled, g.n)} of ${g.n} buildings toppled`]; if (g.type === 'survive') return [this.levelTime / g.sec, 'Stay standing']; if (g.type === 'rival' || g.type === 'boss') return [this.rival ? 1 - this.rival.hp / this.rival.maxHp : 0, `Defeat ${this.rival ? this.rival.title || this.rival.plan.name : 'your rival'}`]; return [0, `${(W.dead / W.total * 100).toFixed(1)}% levelled`]; }
  async finish(win) {
    if (this.over || this.state!=='play') return;
    if (!this.outcome) this.lockResult(win,0);
    this.over = true; this.state = 'end'; this.audio.quiet();
    if (document.pointerLockElement) document.exitPointerLock();
    const result = this.outcome, {prev,first,pay} = this.settle();
    const earned = await pay;
    if (this.outcome!==result || this.state!=='end') return;
    const {rank,pct,score} = result, cm = this.sc.camp;
    const titles = {rival:'The city is yours',survive:'Still standing',boss:this.rival?.title+' is down',targets:'Every target destroyed',army:'The army is gone'};
    $('endh').textContent = result.win ? titles[this.sc.goal.type] || (cm?'Mission complete':'Nothing left standing')
      : result.fell ? 'You fell' : 'Out of time';
    $('rank').textContent = rank;
    endUI(result.win && earned!==null, first);
    const rows = [
      ['Damage',this.money()],['Levelled',pct.toFixed(1)+'%'],['Towers down',result.towers],
      ['Units destroyed',result.kills],['Best chain',result.combo],['Final form',result.form],
      ['Power level',powerLevel(result.xp).toLocaleString()],
      ['Score',score.toLocaleString()+(score>prev && prev?' (new best)':'')]
    ];
    if (cm) rows.unshift(['Destruction points',earned===null?'Save changed':'+'+earned]);
    $('stats').innerHTML = rows.map(([a,b])=>`<li><span>${a}</span><b>${b}</b></li>`).join('');
    show('end');
  }
  money() {
    const m = (this.outcome?.dead ?? this.world.dead)*1.35;
    return m>1000 ? '$'+(m/1000).toFixed(2)+' billion' : '$'+m.toFixed(0)+' million';
  }

  // ---------- each frame ----------
  cancelInput() {
    this.gestures?.cancel(); this.altitude?.cancel(); this.phoneHold?.clear(); this.phoneRecover=false;
    this.keys = {}; this.mouse = [false,false,false]; this.edge = {};
    this.padRun = false; this.mash = 0;
    pad.releaseFirst();
    const p = this.player;
    if (p) p.resetHeld();
  }
  // Hold the view on the rival until it is pressed again or one of them falls.
  lockOnto(on) {
    const R = this.rival; on = !!on && !!R && !R.dead;
    if (on !== this.track) { this.track = on; this.audio.ui(1); }
  }
  input(dt) {
    const touch=this.gestures?.read();
    const vertical=this.altitude?.read(dt);
    const k=this.phoneHold?.size ? {...this.keys} : this.keys;
    if (this.phoneHold?.size) for (const code of this.phoneHold.values()) k[code]=true;
    const e = this.edge, m = this.mouse, f = V3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); let a = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), s = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0); const l = Math.hypot(a, s) || 1; a /= l; s /= l;
    const p = pad, h = p.held, t = p.hit; if (p.pad) { // controller: left stick moves by as much as it is pushed, right stick aims
      const mg = Math.hypot(p.lx, p.ly); if (mg > 0) { a = -p.ly; s = p.lx; } if (t.run) this.padRun = !this.padRun; if (mg < .3) this.padRun = false; const cv = v => v * (.35 + .65 * Math.abs(v)), sl = opt.sens * (this.player.beam ? .55 : 1) * (this.lockOn ? .6 : 1); this.yaw -= cv(p.rx) * 2.9 * sl * dt; this.pitch = clamp(this.pitch + cv(p.ry) * 1.9 * sl * dt * (opt.inv ? -1 : 1), -.85, 1.3); if (t.fire) e.m0 = true; if (t.melee) e.m2 = true; if (t.nova) e.KeyE = true; if (t.rage) e.KeyR = true; if (t.change) e.KeyT = true; if (t.signature) e.KeyZ = true; if (t.special) e.KeyX = true; if (t.lock) e.Tab = true; }
    if (touch) {
      if (touch.x || touch.z) { s=touch.x; a=touch.z; }
      if (touch.tap) e.m0=true;
      if (touch.melee) e.m2=true;
    }
    if (this.freeLook && !p.active && !this.phone) { const x = this.mx / innerWidth, y = this.my / innerHeight; if (x < .1 || x > .9) this.yaw -= Math.sign(x - .5) * dt * 1.7; if (y < .08 || y > .92) this.pitch = clamp(this.pitch + Math.sign(y - .5) * dt * .8, -.8, 1.25); }
    if (e.Tab) this.lockOnto(!this.track);
    practice(this, e); const I = { signature: !!e.KeyZ, special: !!e.KeyX, mx: f.x * a - f.z * s, mz: f.z * a + f.x * s, run: !!(k.ShiftLeft || k.ShiftRight || this.padRun || touch?.run), up: !!(vertical===1 || this.phoneRecover || k.Space || h.up), down: !!(vertical===-1 || k.KeyC || h.down), fire: !!(e.m0 || m[0] || h.fire || touch?.fire), melee: !!e.m2, meleeHold: !!(m[2] || h.melee || touch?.meleeHold), nova: !!e.KeyE, power: !!(k.KeyQ || h.power), bomb: !!(k.KeyF || h.bomb), deep: !!(k.KeyG || h.deep), rage: !!e.KeyR, change: !!e.KeyT, aim: this.aim }; if (this.clashS && e.m0) this.mash = Math.min(2.6, (this.mash || 0) + .55); if (this.clashS) I.fire = false; this.phoneRecover=false; this.edge = {}; return I;
  }
  frame(dt, still) {
    if (this.lost) return; // the picture is gone: hold the clock until the context comes back
    const W = this.world, P = this.player, cam = this.camera; if (!W || !P) return; const rdt = dt; if (this.slowT > 0) { this.slowT -= dt; dt *= .35; } if (this.stopT > 0) { this.stopT -= rdt; dt *= .05; } this.time += dt; U.uTime.value = this.time; const play = this.state === 'play' || this.state === 'end';
    if (!still) {
      this.attemptTick++;
      if (this.state==='play' && !this.outcome) this.levelTime += dt;
      const idle = { mx: 0, mz: 0, aim: _d.set(P.pos.x + Math.sin(this.time * .35) * 60, P.pos.y + 72, P.pos.z + 130).clone() };
      const duel = this.duel && this.state === 'play' && !this.outcome;
      if (duel) advanceDuel(P);
      P.update(dt, duel && this.duel.controller !== 'human' ? pilot(P, this.rival, dt)
        : this.title ? this.title.input(dt) : this.state === 'play' && !this.outcome ? this.input(dt) : idle);
      if (duel) advanceDuel(this.rival);
      if (this.rival && this.rival.machine) this.rival.update(dt, this.state === 'play'); else if (this.rival) this.rival.update(dt, duel ? pilot(this.rival, P, dt) : this.state === 'play' ? this.rival.brain.think(dt, P, this.diff) : { mx: 0, mz: 0, aim: this.rival.I0.aim });
      if (this.fighters.length > 1 && play) {
        if (this.rival.machine) this.rival.push(P);
        else separateFighters(this.fighters[0], this.fighters[1]);
      }
      if (this.army && play && !(this.sc.id === 'free' && !opt.army)) this.army.update(dt); this.stepCombat(dt);
      for (const f of this.fighters) f.refreshGround?.();
      W.update(dt);
      if (this.state === 'play' && !this.outcome) P.absorb(dt);
      if (W.killedNow) { const n = W.killedNow; W.killedNow = 0; if (this.state==='play' && !this.outcome) { this.addScore(n * 10); P.bank(n); if (!this.o9k && P.pl > 9000) { this.o9k = true; if (!P.morph) this.toast("It's over 9,000", 'Power level ' + P.pl.toLocaleString()); } if (P.rageT <= 0) P.rage = Math.min(100, P.rage + n * .0065); } }
      if (this.state === 'play' && !this.outcome && this.chain.step(dt, { towers: W.levelled, cars: W.killedProps || 0, kills: this.kills, blows: P.blows || 0, rival: this.rival })) { this.audio.ui(1); pad.rumble(.2, .5, 160); }
      if (Math.random() < dt * .8 * Math.min(1, W.levelled / 6)) { const b = W.buildings[(Math.random() * W.buildings.length) | 0]; if (b.down) this.fx.smoke(_a.set((b.x0 + b.x1) / 2, 8, (b.z0 + b.z1) / 2), 20, 2, .12, 9); }
      if (this.state==='play' && !this.over) {
        if (!this.outcome) {
          const [p] = this.progress();
          if (P.dead) this.lockResult(false,2.6);
          else if (p>=1 && !['rival','boss'].includes(this.sc.goal.type)) {
            this.slowT = 1; this.lockResult(true,2.2);
          } else if (this.sc.time && this.levelTime>=this.sc.time) this.lockResult(false,0);
        }
        if (this.outcome) {
          this.settle();
          if ((this.ending.t-=rdt)<=0) this.finish(this.outcome.win);
        }
      }
    } else { P.update(.016, { mx: 0, mz: 0, aim: V3(P.pos.x, 60, P.pos.z + 100) }); if (this.rival && this.rival.machine) this.rival.update(.016, false); else if (this.rival) this.rival.update(.016, { mx: 0, mz: 0, aim: this.rival.I0.aim }); W.update(.016); }
    this.cam(dt); this.ghost?.step(dt, P.pos); this.fx.update(dt, cam); if (opt.dim) for (const light of this.fx.lights) light.l.intensity*=.16; this.audio.hold('leak', !!W.under && W.under.loud > .04 && this.state === 'play', W.under ? W.under.loud : 0); this.audio.hold('rain', !!this.sc.look.wet && this.state === 'play', 1); this.audio.hold('wind', this.state === 'play', .8); this.storm(dt); this.audio.mood(dt, this.state === 'menu' || this.title ? 1 : this.heat());
    if (this.state === 'menu' || this.title) U.uCut.value.w = 0; else U.uCut.value.set(P.pos.x, P.pos.y + P.plan.h * .5, P.pos.z, (P.morph ? 40 : 24) * P.sc);
    // when the camera is squeezed inside a building, hide that building
    if (this.state !== 'menu' && !this.title && W.solid(cam.position.x, cam.position.y, cam.position.z)) { const v = W.hit.v; U.uIn.value.set(v.x, v.z, v.W / 2 + 3.5, v.D / 2 + 3.5); } else U.uIn.value.z = -1;
    // sunlight follows the action, snapped so shadow edges do not swim
    const c = _a.copy(P.pos); c.y = 0; c.addScaledVector(_b.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), this.state === 'menu' ? 40 : 130); if (this.title) c.copy(this.title.look).setY(0); const tx = 660 / this.q.shadow * 4; c.x = Math.round(c.x / tx) * tx; c.z = Math.round(c.z / tx) * tx; this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(U.uSunDir.value, 800);
    this.sky.mesh.position.copy(cam.position); const u = this.pipe.fin.uniforms; projectPulse(this,P,u); this.flash = Math.max(0, this.flash - dt * 1.5); const live=this.state==='play' && !this.title;
    const soften=opt.dim;
    u.uFringe.value=opt.clean ? 0 : 1;
    this.pipe.comb.uniforms.uGuard.value=live ? (soften?1:P.ratio<1?.82:.44) : 0;
    u.uFlash.value=live || soften ? Math.min(soften?.07:.6,this.flash*(soften?.24:1.5)) : this.flash*1.5;
    u.uWhite.value=live || soften ? Math.min(soften?.035:.22,this.white*(soften?.15:1)) : this.white;
    if(soften)u.uBreak.value.w*=.45;
    this.white = Math.max(0, this.white - rdt * 3); if (!P.morph) this.rush = Math.max(0, this.rush - rdt * 4); u.uRush.value = quiet || this.state === 'menu' || this.title ? 0 : this.rush; u.uRushC.value.copy(this.rushC); if (this.imp) { this.imp.k -= rdt * 5.5; if (this.imp.k <= 0) this.imp = null; } if (this.imp) u.uImp.value.set(this.imp.x, this.imp.y, Math.min(1, this.imp.k * 1.6), this.imp.s); else u.uImp.value.z = 0; if(soften)u.uImp.value.z*=.48; u.uImpC.value.copy(this.impC); u.uHurt.value = play ? clamp(P.hitT * .8 + (P.hp < P.maxHp * .25 ? .35 + .15 * Math.sin(this.time * 5) : 0)) : 0; if(soften)u.uHurt.value*=.48;
    if (W.streets) W.streets.step();
    if (!this.title && (this.state==='menu' || (P.morph && this.state==='play'))) {
      framePortrait(this,this.state==='menu',U.uCut.value,U.uIn.value);
    } else W.cull(cam,this.title ? null : P,this.renderer,this.fighters);
    for (const f of this.fighters) if (f.body) f.body.detail(cam.position.distanceTo(f.pos)); this.shadowMove(); this.renderer.shadowMap.needsUpdate = this.shadowDirty || this.fighters.some(f => f.morph?.grown); // shadows follow what moved, then wait for it to move again
    this.pipe.render(this.scene, cam, this.fx); this.gpuFrame = this.gpuMs?.() ?? null; this.renderer.info.reset(); if (this.state === 'play') this.hud();
  }
  // The context is gone, so the picture is black while the mission clock would
  // keep running: cancel the event so the context may come back, hold every frame
  // until it does, and pause on the load screen with a way out. Only a pause this
  // took is one this gives back — a pause the player chose stays theirs — and the
  // environment, the surfaces and the shadow map are F6's side of the same event.
  onLost() {
    this.lost = true; this.pausedByLoss = this.state === 'play'; if (this.pausedByLoss) pause();
    const load = $('load'); if (!load.querySelector('button[data-loss]')) { const b = document.createElement('button'); b.dataset.loss = '1'; b.className = 'alt'; b.textContent = 'Reload game'; b.onclick = () => location.reload(); load.append(b); }
    $('loadt').textContent = 'The graphics context was lost. It usually comes back on its own, or reload to start over.'; load.hidden = false; document.body.classList.add('busy');
  }
  onRestored() {
    this.lost = false; this.last = performance.now();
    const load = $('load'), b = load.querySelector('button[data-loss]'); if (b) b.remove();
    if (this.pausedByLoss) { this.pausedByLoss = false; if (this.state === 'pause') resume(); }
    if (!this.loading) { load.hidden = true; document.body.classList.remove('busy'); }
  }
  // Mark the shadow map dirty when a caster, the light or the camera has moved
  // since the last pass. The gate used to redraw on a frame parity alone, so a
  // still scene paid for a full pass every other frame while a moving fighter's
  // shadow ran at half the world's rate. The machines, the loose rubble and the
  // bodies under the street cast too, so their slots ride in the same snapshot.
  shadowMove() {
    const w = this.shW || (this.shW = []), n = this.shM || (this.shM = []); w.length = 0;
    const c = this.camera.position, s = this.sun.position;
    w.push(c.x, c.y, c.z, s.x, s.y, s.z);
    for (const f of this.fighters) w.push(f.pos.x, f.pos.y, f.pos.z);
    const A = this.army, W = this.world;
    if (A) for (const k in A.meshes) { const m = A.meshes[k]; if (!m.castShadow) continue; const a = m.instanceMatrix.array; for (let i = 0; i < m.count; i++) w.push(a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14]); }
    if (W) {
      const dm = W.dm; for (let i = 0; i < dm.count; i++) if (W.da[i]) w.push(W.dp[i * 3], W.dp[i * 3 + 1], W.dp[i * 3 + 2]);
      if (W.phys) for (const h of W.phys.list) if (h.on && !h.pinned) w.push(h.x, h.y, h.z);
      for (const p of W.props) if (p.st === 1) w.push(p.x, p.y, p.z);
    }
    let moved = n.length !== w.length;
    for (let i = 0; !moved && i < w.length; i++) moved = Math.abs(w[i] - n[i]) > .01;
    this.shM = w; this.shW = n; // this frame's snapshot is what the next one compares against
    if (moved) this.shadowDirty = true;
  }
  // Reset the portrait lens before returning to gameplay or the opening.

  cam(dt) {
    if (this.state!=='menu' && this.camera.view?.enabled) this.camera.clearViewOffset();
    if (this.title) return this.title.cam(dt); const P = this.player, cam = this.camera, h = P.plan.h; this.shakeA = Math.max(0, this.shakeA - dt * (1.5 + this.shakeA * 1.6));
    if (this.state==='menu') return portrait(this,P,cam,quiet);
    if (this.track && (!this.rival || this.rival.dead || P.dead)) this.track = false;
    { const R = this.rival, f = P.dash ? P.dash.foe : R && R.fling && R.fling.by === P && R.fling.t < 1.2 ? R : this.track ? R : null; if (f && this.state === 'play') { const y = Math.atan2(f.pos.x - P.pos.x, f.pos.z - P.pos.z), D = Math.hypot(f.pos.x - P.pos.x, f.pos.z - P.pos.z); this.yaw += wrapAngle(y - this.yaw) * (1 - Math.exp(-(P.dash ? 14 : 5) * dt)); this.pitch = damp(this.pitch, clamp(Math.atan2(P.pos.y + h * .8 - f.pos.y - 20, D), -.7, .8), 4, dt); } }
    const cast=P.tech?.active, reach=cast&&!quiet?smooth(0,.27,cast.t)*(1-smooth(cast.duration-.27,cast.duration,cast.t)):0, groundCast=P.key==="hrimnar"&&cast?.kind==="attack", look=clamp(this.pitch+reach*(groundCast?.305:P.ratio<1?.187:.088),-.8,1.33);const flank=reach*(groundCast?1.02:cast?.kind==="attack"?.79:P.key==="nhalos"?.71:.38),lens=this.yaw+flank;const cp=Math.cos(look), d=_d.set(Math.sin(lens)*cp,-Math.sin(look),Math.cos(lens)*cp), ch = Math.max(P.charge, P.bomb, P.deep, P.morph ? 1.4 : 0), want = (P.ratio<1?h*(2.08+reach*2.13):h*1.42) * (1 + reach*(groundCast?.34:.224) + (P.beam ? .22 : 0) + ch * .16 + (P.air && P.plan.fly ? .12 : 0) + P.bomb * .35);
    this.over1 = damp(this.over1 ?? .32, P.beam ? .5 : P.charge > .1 ? .41 : .32, 5, dt); /* step aside so the beam can be seen past the titan */ const t = _a.set(P.pos.x - Math.cos(this.yaw) * h * this.over1, P.pos.y + h * (.86 + (P.ratio<1?.35:0) + reach*(groundCast?.16:.07) + P.bomb * .2), P.pos.z + Math.sin(this.yaw) * h * this.over1); if(cast&&reach>0){const ext=reach*Math.max(h,65)*(groundCast?.49:cast.kind==="attack"||P.key==="nhalos"?.33:0);t.x+=ext*Math.sin(this.yaw);t.z+=ext*Math.cos(this.yaw)}this.ct = this.ct || t.clone(); if (this.ct.distanceTo(t) > 200) this.ct.copy(t); this.ct.x = damp(this.ct.x, t.x, 11, dt); this.ct.y = damp(this.ct.y, t.y, 8, dt); this.ct.z = damp(this.ct.z, t.z, 11, dt);
    _b.copy(d).negate(); let D = this.world.ray(this.ct, _b, want, 3, 12); const tight = D < want ? 1 - D / want : 0; /* Stay back at least this far: the walls in between fade, and a building around the camera is hidden. Rise over what is in the way too. */ if (D < want) D = Math.max(34, want * .66, D - 5); this.lift = damp(this.lift || 0, tight, tight > (this.lift || 0) ? 5 : 2, dt); this.camD = damp(this.camD, D, D < this.camD ? 14 : 4.5, dt); cam.position.copy(this.ct).addScaledVector(d, -this.camD); cam.position.y += this.lift * h * .22; const g = this.world.height(cam.position.x, cam.position.z) + (this.sc.boss === 'fortress' ? 17 : 3.5) /* above the trees when the fight is overhead */; if (cam.position.y < g) cam.position.y = g; if (this.world.coast && cam.position.y < 2) cam.position.y = 2; this.aimOrigin.copy(cam.position);
    const s = quiet ? 0 : this.shakeA, q = this.time * 31; cam.position.x += Math.sin(q * 1.1) * s * .9; cam.position.y += Math.sin(q * 1.37 + 2) * s * .9; _c.copy(cam.position).add(d); cam.up.set(Math.sin(q * .9) * s * .008, 1, 0); cam.lookAt(_c); cam.up.set(0, 1, 0); cam.updateMatrixWorld();
    // Keep chase, manual bearing and the occlusion spring alive under the reveal.
    if (P.morph && !quiet && this.state === 'play') morphCam(this,P,cam,h);
    // where is the crosshair pointing?
    const k = this.world.trace(this.aimOrigin, d, 1500, this.camD + 14); this.aim.copy(this.aimOrigin).addScaledVector(d, k); this.lockOn = false;
    if (this.rival && this.rival.machine && !this.rival.dead) { let bd = .985; for (const p of this.rival.marks()) { const v = _c.copy(p).sub(this.aimOrigin), L = v.length(), a = v.dot(d) / L; if (a > bd && L < k + 80) { bd = a; this.aim.copy(p); this.lockOn = true; } } }
    if (this.lockOn) { /* on a boss */ } else if (this.rival && !this.rival.dead && !this.rival.machine) { this.rival.center(_c); const v = _c.clone().sub(this.aimOrigin), L = v.length(), dt2 = v.dot(d) / L; if (dt2 > .984 && L < k + 60) { this.aim.copy(_c); this.lockOn = true; } }
    else if (this.army) { let bd = .9965; for (const u of this.army.units) { if (u.hp <= 0) continue; const v = _c.copy(u.p).sub(this.aimOrigin), L = v.length(), a = v.dot(d) / L; if (a > bd && L < k + 20) { bd = a; this.aim.copy(u.p); this.lockOn = true; } } }
  }
  hud() {
    showTech(this, pad);
    if (!this.phone) tips.step(this, this.raw ? Math.min(.05, this.raw / 1000) : 0);
    const P = this.player, R = this.rival, W = this.world, set = (id, v) => { const e = $(id); if (e._v !== v) { e._v = v; e.style.transform = `scaleX(${v})`; } }, txt = (id, v) => { const e = $(id); if (e._v !== v) { e._v = v; e.textContent = v; } }; const f2 = v => Math.round(clamp(v) * 250) / 250;
    set('hp', f2(P.hp / P.maxHp)); set('en', f2(P.energy / 100)); set('rg', f2(P.rageT > 0 ? P.rageT / 20 : P.rage / 100)); $('ascend').classList.toggle('ready', P.rage >= 100 || P.rageT > 0); txt('rgt', P.rageT > 0 ? 'Ascended' : P.rage >= 100 ? 'Press ' + (pad.active ? pad.label('rage') : 'R') + ' to ascend' : 'Ascension');
    const [p, t] = this.progress(); set('pr', f2(p)); txt('obj', t); txt('dmg', this.money()); if (this.sc.time) { const s = Math.max(0, Math.ceil(this.sc.time - this.levelTime)); txt('clock', `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`); $('clock').classList.toggle('low', s < 30); } else txt('clock', '');
    const cb = this.chain.n; $('combo').classList.toggle('on', cb > 1); if (cb > 1) { txt('combon', String(cb)); txt('combot', this.chain.name ? (this.phone ? '' : this.chain.name + ' ') + 'x' + this.chain.times : 'chain'); } const c = Math.max(P.charge, P.bomb, P.deep), a = $('ring'); const F = FORMS[P.key][P.form]; txt('who', F.name); { const rp = P.ripe; if (rp !== this._rp) { this._rp = rp; $('lvl').classList.toggle('ready', rp); if (rp) { this.ripeT = this.levelTime; this.ripeN++; this.audio.ui(1); pad.rumble(.3, .7, 260); } } txt('morph', rp ? `Press ${pad.active ? pad.label('change') : 'T'} to become ${FORMS[P.key][P.form + 1].name}` : ''); } txt('pl', P.pl.toLocaleString()); set('xp', P.form > 2 ? 1 : f2((P.xp - P.at[P.form]) / (P.at[P.form + 1] - P.at[P.form]))); if (this._pf !== P.form) { this._pf = P.form; [...$('pips').children].forEach((e, i) => e.classList.toggle('on', i <= P.form)); $('lvl').style.setProperty('--f', '#' + new THREE.Color(F.col).getHexString()); } a.style.setProperty('--c', c.toFixed(2)); a.classList.toggle('full', c > .97); a.classList.toggle('lock', !!this.lockOn); $('ring').style.opacity = this.clashS ? 0 : 1;
    { const cl = this.callT > this.time, h = P.hitsT > 0 ? P.hits : 0, on = cl || h > 1; $('rush').classList.toggle('on', on); if (on) { txt('rushn', cl ? this.callN : 'Combo'); txt('rusht', h > 1 ? `${h} hits, ${Math.round(P.hitDmg)} damage` : ''); } $('surge').hidden = P.surge <= 0; if (P.surge > 0) set('sgf', f2(P.surge / 12)); }
    let cue='', action='';
    const finger = this.phone && !pad.active;
    if ((P.seized || P.stag > .5 && !P.fling) && P.burstCd <= 0 && P.energy >= 25 && R) {
      action='KeyE';
      cue=finger ? 'Break free' : (pad.active ? pad.label('nova') : 'E') + ' to break free';
    } else if (P.fling) {
      if (P.fling.t > .35 && !P.fling.skid) {
        action='Space';
        cue=finger ? 'Recover' : (pad.active ? pad.label('up') : 'Space') + ' to recover';
      }
    } else if (R && R.fling && R.fling.by === P && R.fling.n < P.links && !R.dead && P.can(8)) {
      action='m2';
      cue=finger ? 'Chase' : (pad.active ? pad.label('melee') : 'Right click') + ' to chase';
    } else if (P.ripe && this.levelTime - this.ripeT < 6 && (finger || this.ripeN < 2)) {
      // The button beside the bars says this for as long as it holds. The large
      // line is for the first time in a fight, and on touch it is the button.
      action='KeyT';
      cue=finger ? 'Transform' : 'Press ' + (pad.active ? pad.label('change') : 'T') + ' to transform';
    }
    txt('cue',cue);
    $('cue').classList.toggle('on',!!cue);
    if (this.phone) phoneHud(this,action);
    $('rivalbar').hidden = !R; if (R) { set('rhp', f2(R.hp / R.maxHp)); txt('rname', (mv => mv ? (R.title || FORMS[R.key][R.form].name) + mv : R.title || FORMS[R.key][R.form].name + (R.form ? '' : ', ' + R.plan.role.toLowerCase()))(rivalMove(R))); txt('rsub', !R.machine || R.dead ? '' : R.left ? `${R.left} ${R.left > 1 ? R.what : 'weapon'} left. Break them to weaken its armour` : 'Its armour is gone'); } $('clash').hidden = !this.clashS; if (this.clashS) txt('clasht', this.duel ? 'Equal controls' : pad.active ? 'Tap ' + pad.label('fire') + ' fast' : finger ? 'Tap right side fast' : 'Click fast'); if (this.clashS) set('cl', f2(this.clashS.t));
    // markers for targets and the rival
    markers(this);
  }
  loop(t) {
    requestAnimationFrame(x => this.loop(x)); if (opt.fps && !this.loading && t > this.last && t - this.last < 1000 / opt.fps - 3) return; padFrame(clamp((t - (this.lastP || t)) / 1000, 0, .1)); this.lastP = t; if (this.loading) return; const raw = t - (this.last || t); this.last = t; if (this.state === 'pause' || !this.world || raw <= 0) return; this.raw = raw; this.gpuFrame = null; this.frame(Math.min(raw / 1000, .045)); this.stepRes(t); // hold a smooth frame rate by trading resolution
  }
  // Trade resolution for a steady frame rate, one step at most every ~500 ms: the
  // old 71-frame gate needed 2.4 s per step at 30 fps, so 1.0 -> 0.5 took ~12 s
  // while the GPU sat far over budget. The frame time prefers the disjoint timer,
  // but only for a frame that actually drew: a loop whose frame() was stubbed has
  // no reading of its own and keeps the rAF delta, and a query that spans no work
  // answers ~0. Over 50 ms the step cuts harder than the gentle 0.86.
  stepRes(t) {
    if (document.hidden || this.lost || this.raw >= 1000) return;
    const ms = this.gpuFrame ?? 0, timed = ms > .5, wait = opt.fps === 30 ? 16 : 0; // a chosen limit is not a slow frame
    this.ft = lerp(this.ft, timed ? ms : Math.max(0, this.raw - wait), .06); this.pace = lerp(this.pace ?? 16, Math.max(0, this.raw - wait), .06); this.ftNow = lerp(this.ftNow ?? 16, this.raw - wait, .25); this.steady(timed);
    if (t - (this.resT || 0) < 500) return; // one step at most every ~500 ms
    this.resT = t; const o = this.res;
    // Without a GPU timer a slow frame may be the processor, or a display held at
    // 30 by a power saver. Fewer pixels help neither: if the lowest resolution
    // bought no time, give the picture back and wait before trying again.
    if (t < (this.resHold || 0)) return;
    if (!timed && o === 1) { this.resFt = Math.max(this.ft, this.ftNow); this.resLow = 0; } // ft is still climbing when the first step down comes
    if (!timed && o <= .5 && this.resFt > 27) { this.resLow ||= t; if (t - this.resLow > 2500) { if (this.ft > this.resFt * .9) { this.res = 1; this.resHold = t + 30000; this.resize(); return; } this.resFt = 0; } }
    if (this.ft > 50) this.res = Math.max(.5, this.res * .7); else if (this.ft > 27) this.res = Math.max(.5, this.res * .86); else if (this.ft < 17.5 && this.res < 1) this.res = Math.min(1, this.res * 1.1);
    if (Math.abs(o - this.res) > .01) this.resize();
  }
  // Auto quality: when a fight stays below about 28 frames a second for eight
  // seconds and resolution has nothing left to give, take the next preset down.
  // It never climbs back by itself, so the picture cannot flip between the two.
  steady(timed) {
    if (!opt.auto || this.state !== 'play' || this.title) { this.slowS = 0; return; }
    const spent = this.res <= .55 || this.resHold > this.resT || (timed && this.ft < this.pace * .6), s = Math.min(this.raw, 100) / 1000;
    this.slowS = this.pace > 36 && spent ? (this.slowS || 0) + s : Math.max(0, (this.slowS || 0) - s);
    const next = { high: 'medium', medium: 'low' }[opt.quality]; if (this.slowS < 8 || !next) return;
    this.slowS = 0; opt.quality = next; save(); this.setQuality(QUAL[next]); this.toast(`Graphics set to ${next}`, 'This keeps the fight smooth. You can change it in Settings.');
  }
  // The picture changes now. Rubble, ground detail and models follow with the next world.
  setQuality(q) {
    this.q = this.pipe.q = q; const s = this.sun.shadow; if (s.mapSize.x !== q.shadow) { s.mapSize.set(q.shadow, q.shadow); s.map?.dispose(); s.map = null; }
    this.shadowDirty = true; this.resize();
  }
}
// Combat is spliced into Game and reads the fields only main.js builds: world, camera, fx, audio, army, shots, quakes, jobs, plumes, domes, clashS, mash, duel, flash, stopT, imp, impC, time and fighters.
Object.assign(Game.prototype, Combat);

// ---------- menus ----------
// Controller: one step per frame, in play and in menus
function padFrame(dt) {
  const ch = pad.poll(dt); if (ch) drawPad(); if (document.body.classList.contains('pad') !== pad.active) { document.body.classList.toggle('pad', pad.active); drawPad(); }
  if (!$('help').hidden) litPad();
  if (pad.lost) { if (G.state==='play') pause(); return; }
  if (pad.wait && $('help').hidden) pad.cancelBinding();
  if (pad.wait && pad.raw===1 && !pad.bindBack) { $('helpx').click(); return; }
  if (pad.wait) { if (pad.raw >= 0) { const a = pad.wait, old = pad.map[a], other = ACTIONS.find(x => x[0] !== a && pad.map[x[0]] === pad.raw); if (other) pad.map[other[0]] = old; pad.map[a] = pad.raw; pad.wait = null; pad.store(true); pad.notice = pad.label(a) + ' assigned to ' + ACTIONS.find(x=>x[0]===a)[1] + '.'; drawPad(); const b = $('padmap').querySelector(`[data-a=${a}]`); b && b.focus({ focusVisible: true }); } return; }
  if (!pad.pad) return;
  if (G.state === 'play') { if (pad.hit.pause) pause(); else if (pad.hit.hide) toggleDisplay(G); else { const P = G.player; pad.feel(dt, G.shakeA, P ? Math.max(P.charge, P.bomb, P.deep, P.beam ? 1 : 0) : 0); } return; }
  { const any = !!pad.b && pad.b.some(Boolean), hit = any && !G.anyP; G.anyP = any; if (G.title && !$('title').hidden && G.title.phase !== 'hold') { if (hit) onTitle(pad.b[1] && !pad.o[1]); return; } }
  const id = screens.find(s => !$(s).hidden); if (!id || busy) return; const r = pad.nav($(id)); if (r === 'back') { if (id === 'help') $('helpx').click(); else if (id === 'ups') $('upx').click(); else if (id === 'menu') opening(); else if (id === 'pause') resume(); else if (id === 'end') toMenu(); } else if (r === 'start') { if (id === 'pause') resume(); else if (id !== 'help' && id !== 'ups') (id === 'end' ? $('end').querySelector('.main') : $({ title: 'enter', menu: 'go' }[id])).click(); }
}
// Light up the drawing and the list as buttons are pressed, or when an action is picked.
function litPad() {
  const f = document.activeElement && document.activeElement.dataset ? pad.map[document.activeElement.dataset.a] : -1, b = pad.b || []; for (const e of $('padpic').querySelectorAll('[data-i]')) e.setAttribute('class', b[e.dataset.i] ? 'hit' : +e.dataset.i === f ? 'sel' : ''); for (const e of $('padmap').children) e.classList.toggle('hit', !!b[pad.map[e.dataset.a]]);
  $('lsk').setAttribute('transform', `translate(${pad.lx * 7} ${pad.ly * 7})`); $('rsk').setAttribute('transform', `translate(${pad.rx * 7} ${pad.ry * 7})`);
}
function drawPad() {
  $('padst').setAttribute('role','status');
  $('padst').textContent = [pad.title(),pad.notice,Object.values(pad.map).includes(-1) ? 'Unbound actions need a button. Select an action below.' : ''].join(' ');
   $('padmap').innerHTML = ACTIONS.map(([k, n]) => `<button data-a="${k}"><span>${n}</span><b>${pad.wait === k ? 'Press a button' : pad.label(k)}</b></button>`).join(''); $('rum').checked = pad.rumbleOn; $('pnames').value = pad.names; $('padhint').textContent = `Left stick moves, right stick aims. In menus, ${pad.name(0)} selects and ${pad.name(1)} goes back. To change a button, pick an action, then press the button you want.`; $('padpic').hidden = pad.style !== 'lite'; const K = k => `<kbd>${pad.label(k)}</kbd>`;
  tips.draw();
}
const tips = new Tips(pad);
let G, hardwareCaps = null, hardwareProbe = null, hardwareProbeFailed = false;
const screens = ['title', 'menu', 'help', 'ups', 'pause', 'end'], calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Letters that arrive behind three sliding shutters
function shutter(e, t) { if (e._t === t) return; e._t = t; e.setAttribute('aria-label', t); e.innerHTML = [...t].map((c, i) => `<span aria-hidden="true" style="--i:${i}" data-c="${c}"><b data-c="${c}">${c === ' ' ? '&nbsp;' : c}</b></span>`).join(''); }
function show(id) {
  G?.screenChanged?.(id);
  // Opened from a paused fight: nothing here may leave it without asking.
  if (id==='help') { $('replay').hidden = G.state === 'pause'; drawSettings(); drawPad(); settingsPanel('graphics',false); }
  else if (pad.wait) { pad.cancelBinding(); drawPad(); }
  for (const s of screens) $(s).hidden = s !== id; $('hud').hidden = !!id && id !== 'end'; document.body.dataset.s = id || 'play'; if (id === 'end') $('hud').hidden = true;
  if (id==='help') $('settingtabs').firstElementChild.focus({preventScroll:true});
}
function settingsPanel(name,enter=true) {
  if (pad.wait && name!=='bindings') { pad.cancelBinding(); drawPad(); }
  for (const button of $('settingtabs').children) {
    const active = button.dataset.panel===name;
    button.setAttribute('aria-pressed',active);
    $(button.dataset.panel).hidden = !active;
  }
  if (name === 'graphics') probeHardware();
  document.querySelector('.settings-body').scrollTop = 0;
  if (enter) {
    const first = $(name).querySelector(':is(input,select,button):not([hidden]):enabled');
    if (first) first.focus({preventScroll:true});
  }
}
$('settingtabs').onclick = e => { if (e.target.dataset.panel) settingsPanel(e.target.dataset.panel); };
function hardwareStatus() {
  const c = detectSync(), tier = gpuTier(c), reason = gpuTierReason(c).replace(/^(?:Low|Medium|High):\s*/, '');
  $('gpuinfo').textContent = `Detected renderer: ${c.renderer || 'Unknown WebGL 2 renderer'}. Automatic tier: ${tier} — ${reason} Current preset: ${opt.quality}.${opt.auto ? ' Auto is on.' : ''}`;
  if (hardwareProbeFailed) {
    $('computeinfo').textContent = 'WebGPU and WebNN/NPU checks could not complete. The game continues to render with WebGL 2.';
    return;
  }
  if (!hardwareCaps) {
    $('computeinfo').textContent = 'WebGPU and WebNN/NPU support is checked when Graphics settings open.';
    return;
  }
  const w = hardwareCaps.webgpu || {}, m = hardwareCaps.ml || {};
  const webgpu = !w.api ? 'WebGPU is not available in this browser.' : !w.adapter ? 'The WebGPU API is present, but no adapter is available.' : !w.device ? 'A WebGPU adapter was found, but no device could be created.' : `WebGPU device available${w.vendor || w.architecture ? ` (${[w.vendor,w.architecture].filter(Boolean).join(' / ')})` : ''}.`;
  const webnn = !m.api ? 'WebNN/NPU is not available in this browser.' : m.device === 'npu' ? 'A WebNN NPU is available.' : m.device ? `WebNN ${m.device.toUpperCase()} is available; an NPU was not confirmed.` : 'The WebNN API is present, but no usable device was found.';
  $('computeinfo').textContent = `${webgpu} ${webnn} Rendering stays on WebGL 2; the game does not dispatch workloads to WebGPU or WebNN.${idleGpu(hardwareCaps) ? ` This computer also has a faster ${idleGpu(hardwareCaps)} graphics chip that the browser is not using. In your system's graphics settings, set this browser to high performance.` : ''}`;
}
function probeHardware() {
  if (hardwareProbe) return hardwareProbe;
  $('computeinfo').textContent = 'Checking WebGPU and WebNN/NPU support…';
  hardwareProbe = detectAsync().then(caps => {
    hardwareCaps = caps;
    if (!$('help').hidden && !$('graphics').hidden) hardwareStatus();
  }).catch(() => {
    hardwareProbeFailed = true;
    if (!$('help').hidden && !$('graphics').hidden) hardwareStatus();
  });
  return hardwareProbe;
}
function drawSettings() {
  $('vol').value = opt.vol; $('sens').value = opt.sens; $('inv').checked = opt.inv;
  $('mus').value = opt.mus ?? .7;
  for (const id of ['clean','dim']) $(id).checked=!!opt[id];
  // Explain the automatic recommendation separately from the saved preset.
  hardwareStatus();
  $('msaanote').hidden = QUAL.high.msaa !== 0;
}
// A campaign that could not be read says so where the player is actually looking:
// on the title and main screens, which are what boot shows. camp.issue is set by
// Progress's own constructor at module load (campaign.js:179), but that refresh
// does not notify anything, so without this a save from a newer build looks like
// a campaign that merely reset. Only a real issue shows here; the guest and
// storage notes that drawUps() puts in #saveinfo stay in the Upgrades sheet.
function saveIssue() {
  const text = camp.issue || '';
  for (const e of document.querySelectorAll('.saveissue')) { e.textContent = text; e.hidden = !text; }
}
function drawMenu() {
  drawSettings(); saveIssue();
  const p = PLANS[opt.body], bk = Object.keys(PLANS), F = FORMS[opt.body]; $('bodies').innerHTML = bk.map(k => `<button data-b="${k}" aria-pressed="${k === opt.body}">${PLANS[k].name}</button>`).join(''); document.querySelector('.pick').style.setProperty('--c', '#' + new THREE.Color(p.col).getHexString()); shutter($('tname'), p.name); $('trole').textContent = p.role; $('tnum').textContent = `${bk.indexOf(opt.body) + 1} of ${bk.length}`; $('forms').innerHTML = F.slice(1).map(f => `<li style="--f:#${f.col.toString(16).padStart(6, '0')}">${f.name.split(', ')[1]}</li>`).join(''); $('blurb').textContent = p.blurb;
  const roster = Object.values(PLANS);
  const stat = (label,key,unit) => {
    const value = p[key], top = Math.max(...roster.map(q=>q[key] || 0));
    return '<li data-stat="'+key+'"><span>'+label+'</span><i style="--v:'+(value/top*100)+'%"></i><b>'+value+unit+'</b></li>';
  };
  $('traits').innerHTML = stat('Melee','melee','×') + stat('Health','hp',' HP') + stat('Run','run',' m/s') +
    (p.fly ? stat(p.hover ? 'Hover' : 'Flight','air',' m/s') : '<li><span>Flight</span><b>Grounded · leaps</b></li>');
  phoneSummary(p.name, inCamp(), inCamp()?mission(picked()).name:cards().find(s=>s.id===opt.scene)?.name);
  const C = inCamp(); $('mcamp').setAttribute('aria-pressed', C); $('mfree').setAttribute('aria-pressed', !C); $('chaps').hidden = !C; $('scenes').classList.toggle('camp', C); $('pts').textContent = camp.s.pts.toLocaleString(); $('go').textContent = C ? 'Start mission' : 'Start rampage'; $('diff').value = opt.diff; $('quality').value = opt.auto ? 'auto' : opt.quality; $('fps').value = opt.fps; if (C) return drawCamp();
  const all = cards(); $('scenes').innerHTML = all.map(s => `<button data-s="${s.id}" aria-pressed="${s.id === opt.scene}"><b>${s.name}</b><span>${s.place}</span>${best[s.id] ? `<small>Best ${best[s.id].toLocaleString()}</small>` : ''}</button>`).join(''); const s = all.find(x => x.id === opt.scene) || all[0]; $('brief').textContent = s.brief || s.text; $('rndopt').hidden = !(s.id === 'random' || (s.id === 'free' && opt.place === 'random')); $('code').value = toCode(opt.seed); $('freeopt').hidden = s.id !== 'free'; $('place').value = opt.place; $('god').checked = opt.god; $('army').checked = opt.army; $('riv').checked = opt.riv; $('prac').checked = opt.prac;
}
// The campaign's half of the menu: chapters, then the missions of the one that is open
function drawCamp() {
  const id = picked(), m = mission(id), row = c => MISSIONS.filter(x => x.ch === c); $('chaps').innerHTML = CHAPTERS.map((c, i) => `<button data-c="${i}" aria-pressed="${i === m.ch}" ${camp.open(row(i)[0].id) ? '' : 'disabled'}>${i + 1}. ${c.name}</button>`).join('');
  $('scenes').innerHTML = row(m.ch).map(x => { const on = camp.open(x.id), d = camp.s.done[x.id]; return `<button data-m="${x.id}" aria-pressed="${x.id === id}" ${on ? '' : 'disabled'}><b>${x.name}</b><span>${on ? stage(x.id).place : 'Win the mission before it to unlock'}</span><small>${d ? 'Won, rank ' + (/^[SABCD]$/.test(d.rank) ? d.rank : 'C') : (x.boss ? 'Boss, ' : '') + x.pay + ' points'}</small></button>`; }).join('');
  $('brief').textContent = (m.n ? '' : CHAPTERS[m.ch].text + ' ') + m.text; $('rndopt').hidden = $('freeopt').hidden = true;
}
function pick(id) { opt.replay = camp.s.done[id] ? id : ''; if (id === opt.mission && inCamp()) { save(); return; } opt.mission = id; opt.mode = 'camp'; save(); drawMenu(); G.audio.ui(1); preview(); }
function mode(k) { if (opt.mode === k) return; opt.mode = k; save(); drawMenu(); G.audio.ui(1); $(k === 'camp' ? 'mcamp' : 'mfree').focus(); preview(); }
// Upgrades: what each one gives now and at the next level
let from = 'menu', sure = false;
function drawUps() {
  $('uppts').textContent = camp.s.pts.toLocaleString(); $('uplist').innerHTML = UPGRADES.map(u => { const l = camp.level(u.id), c = camp.cost(u.id); return `<li><div><b>${u.name}</b><span>${u.what}: ${[l && '+' + l * u.step + '% now', c !== null && '+' + (l + 1) * u.step + '% next'].filter(Boolean).join(', ')}</span></div><i aria-label="Level ${l} of ${MAX}">${'<u class="on"></u>'.repeat(l)}${'<u></u>'.repeat(MAX - l)}</i><button data-u="${u.id}" aria-label="${c === null ? u.name + ' is at its highest level' : 'Upgrade ' + u.name + ' for ' + c + ' points'}" ${c === null || c > camp.s.pts ? 'disabled' : ''}>${c === null ? 'Full' : c + ' points'}</button></li>`; }).join('');
  $('uprefund').disabled = !camp.spent; $('upreset').textContent = sure ? 'Press again to erase all progress' : 'Start the campaign over'; $('upreset').disabled = !camp.s.earn;
  $('upimport').hidden = !camp.canImport;
  const info = $('saveinfo');
  info.textContent = camp.issue || (camp.local.temporary ? 'Browser storage is disabled. Progress lasts for this session.' :
    camp.local.owner ? 'Signed-in campaign. Guest progress stays separate until you import it.' :
    window.claude?.use ? 'Playing as a guest. Progress stays in this browser.' : '');
  info.hidden = !info.textContent;
}
function upgrades(back) { from = back; sure = false; drawUps(); show('ups'); $('upx').focus({ focusVisible: false }); }
// The end screen of a campaign mission offers the next step
let ahead = '';
function endUI(win, first) {
  const c = G.sc.camp, m = c && mission(G.sc.id), nx = c && win && MISSIONS[MISSIONS.findIndex(x => x.id === m.id) + 1]; ahead = nx ? nx.id : ''; const last = c && win && m.n === CHAPTERS[m.ch].list.length - 1; $('endp').textContent = !last ? '' : nx ? `Chapter ${m.ch + 1} complete. Next: ${CHAPTERS[nx.ch].name}` : first ? 'The calling has stopped. You are the last titan standing, and the campaign is complete.' : 'Campaign complete.';
  $('next').hidden = !nx; $('next').className = nx ? 'main' : 'alt'; $('retry').className = nx ? 'alt' : 'main'; $('retry').textContent = !c ? 'Play again in a new world' : win ? 'Play it again' : 'Try again'; $('eups').hidden = !c; $('same').hidden = !!c;
}
let busy = false, again = false;
async function loadScene(id, menu) {
  try { await G.load(id, menu); return true; }
  catch (e) {
    if (window.__loadFailed) { window.__loadFailed(e); return false; }
    throw e;
  }
}
async function preview() {
  if (busy) { again = true; return; }
  busy = true;
  try {
    do {
      again = false; G.state = 'menu';
      if (!await loadScene(sceneId(), true)) return;
    } while (again);
  } finally { busy = false; }
}
function roll(n) { if (busy) return; opt.seed = n; save(); drawMenu(); G.audio.ui(1); preview(); }
const tune = sc => sc.rival || sc.boss ? 'm_duel' : (G.seed || 0) % 2 ? 'm_rampage' : 'm_chase';
async function start() {
  if (busy) return;
  busy = true;
  try {
    G.audio.start(); lock();
    if (!await loadScene(sceneId(), false)) return;
  } finally { busy = false; }
  G.god = !G.duel && !inCamp() && opt.scene === 'free' && opt.god; G.prac = !G.duel && !inCamp() && opt.scene === 'free' && opt.prac; G.state = 'play'; show(null); G.audio.heat = .5; G.audio.music(tune(G.sc)); G._pf = -1; $('restart').textContent = inCamp() ? 'Restart this mission' : opt.scene === 'random' ? 'Restart this world' : 'Restart in a new world'; $('again').hidden = inCamp() || opt.scene === 'random'; G.toast(G.sc.name, G.sc.text); G.audio.roar(opt.body, 1); G.player.roarT = 1.2; tips.reset(); if (!document.pointerLockElement) G.freeLook = true; }
function lock() { if (G.phone) { G.freeLook=true; return; } if (pad.active) { G.freeLook = true; return; } try { const p = canvas.requestPointerLock && canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { G.freeLook = true; }); } catch { G.freeLook = true; } }
function pause() { if (G.state !== 'play') return; if (G.outcome) { G.finish(G.outcome.win); return; } G.state = 'pause'; G.cancelInput(); if (document.pointerLockElement) document.exitPointerLock(); G.audio.quiet(); G.audio.suspend(true); show('pause'); }
function resume() { G.cancelInput(); G.audio.suspend(false); G.state = 'play'; show(null); lock(); G.last = performance.now(); }
// The opening, then the title. Any press moves it along.
function onTitle(skip) { const T = G.title; if (!T || busy) return; if (!G.audio.on) { G.audio.start(); G.audio.music('m_menu'); } if (skip ? T.skip() : T.press()) toMenu(); titleUI(); }
function titleUI() { const T = G.title, end = !!T && (T.phase === 'hold' || T.phase === 'reveal'), was = $('tmenu').hidden; $('tmenu').hidden = !end; $('skip').hidden = end; if (T) { const p = T.phase; $('tform').textContent = p === 'rise' || p === 'ready' ? FORMS[G.player.key][3].name : ''; $('skipt').textContent = p === 'idle' ? (G.phone?'Tap to transform':'Press any button to transform') : p === 'ready' ? (G.phone?'Tap to unleash':'Press any button to unleash') : ''; $('skipk').textContent = (pad.active ? pad.name(1) : 'Esc') + ' to skip'; } if (end && was && !$('title').hidden) $('enter').focus({ focusVisible: false }); }
async function opening() {
  if (busy) return;
  busy = true;
  try {
    G.audio.suspend(false); G.state = 'title'; $('tmenu').hidden = $('skip').hidden = true; show('title');
    if (!await loadScene('title', true)) return;
    G.title.onPhase = titleUI;
  } finally { busy = false; }
  titleUI();
}
async function toMenu() { if (ahead) { opt.mission = ahead; opt.replay = ''; ahead = ''; save(); } G.audio.suspend(false); G.audio.music('m_menu'); G.state = 'menu'; show('menu'); drawMenu(); await preview(); }

// WebGPU and WebNN probes run on demand from Graphics settings, not on the
// game's startup path, so capability reporting cannot delay renderer creation.
try { G = new Game(); } catch (e) { $('load').hidden = false; $('loadt').textContent = 'This browser could not start 3D graphics. Turn on hardware acceleration and reload.'; throw e; }
function resolveCampaign() {
  if (!camp.open(opt.mission) || (camp.s.done[opt.mission] && opt.replay !== opt.mission)) {
    opt.mission = camp.next; opt.replay = ''; save();
  }
}
resolveCampaign();
$('cities').innerHTML = Object.entries(CITIES).map(([k, c]) => `<option value="city:${k}">${c.name}</option>`).join(''); $('pnames').innerHTML = KINDS.map(([v, n]) => `<option value="${v}">${n}</option>`).join(''); window.__game = G; window.__pad = pad; installPhone(G,canvas,opt,pause); window.__camp = camp; drawPad(); loadJolt().catch(() => {}); G.audio.mvol = opt.mus ?? .7; $('mus').value = G.audio.mvol; $('mus').oninput = e => { opt.mus = G.audio.mvol = +e.target.value; save(); }; setTimeout(() => G.audio.preload(), 1500); shutter($('logo'), 'Ruinbringer'); drawMenu(); requestAnimationFrame(t => G.loop(t)); { let direct = false; try { direct = sessionStorage.getItem('ruin.direct') === '1'; sessionStorage.removeItem('ruin.direct'); } catch { /* private mode */ } if (direct) { show('menu'); preview(); } else opening(); }

wireMenus();

// The buttons and keys of the menus and the game: everything that only talks
// to the DOM once the game is on screen.
function wireMenus() {
  $('bodies').onclick = async e => { const b = e.target.closest('[data-b]'); if (!b || b.dataset.b === opt.body) return; opt.body = b.dataset.b; save(); drawMenu(); G.audio.ui(1); $('bodies').querySelector(`[data-b=${opt.body}]`).focus(); const pick = opt.body; await loadCast(pick, opt.quality); if (!busy && G.state === 'menu' && G.player && opt.body === pick && G.player.key !== pick) { const p = G.player; p.dispose(); G.player = new Fighter(G, opt.body, { up: camp.s.up }); G.fighters[0] = G.player; G.player.spawn(G.world.spawn, 0); if (G.world.phys) G.world.phys.titan(G.player); } };
  $('scenes').onclick = e => { const m = e.target.closest('[data-m]'); if (m) { pick(m.dataset.m); $('scenes').querySelector(`[data-m=${opt.mission}]`).focus(); return; } const b = e.target.closest('[data-s]'); if (!b || b.dataset.s === opt.scene) return; opt.scene = b.dataset.s; save(); drawMenu(); G.audio.ui(1); $('scenes').querySelector(`[data-s=${opt.scene}]`).focus(); preview(); };
  $('mcamp').onclick = () => mode('camp'); $('mfree').onclick = () => mode('free'); $('chaps').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; const l = MISSIONS.filter(m => m.ch === +b.dataset.c && camp.open(m.id)); pick((l.find(m => !camp.s.done[m.id]) || l[0]).id); $('chaps').querySelector(`[data-c="${b.dataset.c}"]`).focus(); };
  $('upb').onclick = () => upgrades('menu'); $('eups').onclick = () => upgrades('end'); $('upx').onclick = () => { show(from); if (from === 'menu') { drawMenu(); $('upb').focus(); } else $('eups').focus(); }; $('next').onclick = () => { if (busy || !ahead) return; opt.mission = ahead; opt.replay = ''; ahead = ''; save(); start(); };
  $('uplist').onclick = async e => {
    const b = e.target.closest('[data-u]');
    if (!b || b.disabled) return;
    const k = b.dataset.u;
    sure = false;
    if (!await camp.buy(k) || $('ups').hidden) return;
    G.audio.ui(1); drawUps();
    const n = $('uplist').querySelector('[data-u='+k+']');
    (n.disabled ? $('uplist').querySelector('[data-u]:not(:disabled)') || $('upx') : n).focus();
  };
  $('uprefund').onclick = async () => {
    sure = false;
    if (!await camp.refund()) return;
    G.audio.ui(0); drawUps(); $('upx').focus();
  };
  $('upreset').onclick = async () => {
    if (!sure) { sure = camp.ticket(); drawUps(); return; }
    const ticket = sure;
    sure = false;
    if (!await camp.restart(ticket)) return;
    opt.mission = opt.replay = ahead = ''; from = 'menu';
    save(); drawUps(); preview(); $('upx').focus();
  };
  function syncCampaignUI() {
    sure = false;
    if (ahead && !camp.open(ahead)) { ahead = ''; $('next').hidden = true; }
    saveIssue();
    if (!$('ups').hidden) drawUps();
    if (G.state !== 'menu') return;
    const prev = opt.mission;
    resolveCampaign();
    drawMenu();
    if (inCamp() && prev !== opt.mission) preview();
  }
  camp.onchange = syncCampaignUI;
  $('upimport').onclick = async () => {
    if (!camp.canImport || !window.confirm('Merge guest progress into this signed-in campaign? Both copies are kept. The latest spending plan wins if upgrades differ.')) return;
    if (await camp.importGuest()) syncCampaignUI();
  };
  let connecting = 0;
  async function connectCampaign() {
    if (!window.claude?.use && !camp.remote) return;
    const connection = ++connecting;
    try {
      const remote = await cloud();
      if (connection !== connecting) return;
      if ((camp.remote && remote && camp.remote.owner === remote.owner)) await camp.push();
      else await camp.join(remote);
      if (!$('ups').hidden) drawUps();
    } catch {
      if (connection !== connecting) return;
      await camp.join(null);
      console.warn('Account unavailable. Playing as a guest in this browser.');
    }
  }
  connectCampaign();
  window.addEventListener('online',connectCampaign);
  window.addEventListener('focus',connectCampaign);
  $('go').onclick = start; const anew = random => { if (busy) return; if (!inCamp() && (opt.scene === 'free' || random && opt.scene === 'random')) { opt.seed = newSeed(); save(); } start(); }; /* free play keeps its seed, so a new world has to be asked for */ $('retry').onclick = () => anew(true); $('roll').onclick = () => roll(newSeed()); $('code').onchange = e => { const n = fromCode(e.target.value); if (n >= 0) roll(n); else e.target.value = toCode(opt.seed); }; $('code').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); }; $('resume').onclick = resume; $('again').onclick = $('same').onclick = () => { if (busy) return; G.keepSeed = G.seed; start(); }; $('psettings').onclick = () => show('help'); $('restart').onclick = () => anew(false); $('quit').onclick = $('back').onclick = toMenu; $('helpb').onclick = () => show('help'); $('helpx').onclick = () => { const held = G.state === 'pause'; show(held ? 'pause' : G.title ? 'title' : 'menu'); $(held ? 'psettings' : G.title ? 'enter' : 'helpb').focus(); }; $('thelp').onclick = () => show('help'); $('replay').onclick = opening; $('title').onclick = e => { if (!e.target.closest('#thelp')) onTitle(); };
  $('place').onchange = e => { opt.place = e.target.value; save(); drawMenu(); preview(); }; $('god').onchange = e => { opt.god = e.target.checked; save(); }; $('army').onchange = e => { opt.army = e.target.checked; save(); }; $('riv').onchange = e => { opt.riv = e.target.checked; save(); }; $('prac').onchange = e => { opt.prac = e.target.checked; save(); }; $('diff').onchange = e => { opt.diff = +e.target.value; save(); }; $('inv').onchange = e => { opt.inv = e.target.checked; save(); };
  for (const id of ['clean','dim']) $(id).onchange=e=>{opt[id]=e.target.checked;save();};
  $('fps').onchange = e => { opt.fps = +e.target.value; save(); };
  $('quality').onchange = e => { if (G.state === 'pause' && !window.confirm('Changing quality reloads the game and ends this fight. Change it now?')) { e.target.value = opt.auto ? 'auto' : opt.quality; return; } opt.auto = e.target.value === 'auto'; opt.quality = opt.auto ? gpuTier(detectSync()) : e.target.value; save(); try { sessionStorage.setItem('ruin.direct', '1'); sessionStorage.setItem('ruin.graphics','1'); } catch { /* private mode */ } location.reload(); }; $('vol').oninput = e => { opt.vol = +e.target.value; G.audio.volume(opt.vol); save(); }; $('sens').oninput = e => { opt.sens = +e.target.value; save(); };
  try {
    if (sessionStorage.getItem('ruin.graphics')==='1') {
      sessionStorage.removeItem('ruin.graphics');
      show('help'); settingsPanel('graphics');
    }
  } catch { /* Private mode */ }
  $('padmap').onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; pad.wait = pad.wait === b.dataset.a ? null : b.dataset.a; pad.bindBack = !pad.active; pad.notice = pad.wait ? (pad.bindBack ? 'Press a button or Escape to cancel.' : 'Press a button. Back closes Help. Use the mouse to assign Back.') : 'Button change canceled.'; drawPad(); $('padmap').querySelector(`[data-a=${b.dataset.a}]`).focus(); }; $('pnames').onchange = e => { pad.names = e.target.value; pad.store(); drawPad(); }; $('padreset').onclick = () => { pad.wait = null; pad.notice = 'Default buttons restored.'; pad.reset(); drawPad(); }; $('rum').onchange = e => { pad.rumbleOn = e.target.checked; pad.store(); if (pad.rumbleOn) pad.rumble(.6, .6, 200); };
  for (const t of ['mousedown', 'keydown']) addEventListener(t, e => { if (!e.isTrusted) return; pad.active = false; if (!G.audio.on && (G.state === 'menu' || G.state === 'title')) { G.audio.start(); G.audio.music('m_menu'); } if (G.audio.on) G.audio.suspend(G.state === 'pause'); }, true);
  addEventListener('resize', () => { G.resize(); }); addEventListener('blur', () => {
    if (pad.wait) { pad.cancelBinding(); drawPad(); }
    if (G.state === 'play') pause();
  });
  // Hiding the tab takes the pause and the audio with it; coming back gives only
  // them back — a pause the player took stays theirs.
  document.addEventListener('visibilitychange',()=>{ G.last = 0; if (document.hidden) { pad.cancelBinding(); G.pausedByHide = G.state === 'play'; if (G.pausedByHide) pause(); G.audio.suspend(true); } else { const byUs = G.pausedByHide; G.pausedByHide = false; if (byUs && G.state === 'pause') resume(); else if (G.state !== 'pause') G.audio.suspend(false); } });
  addEventListener('keydown', e => {
    if (!$('help').hidden && e.code==='Escape') { e.preventDefault(); $('helpx').click(); return; }
    if (G.state === 'play') {
      if (e.repeat && !G.keys[e.code]) return; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (!e.repeat) G.edge[e.code] = true; G.keys[e.code] = true; if (e.code === 'KeyP' || e.code === 'Escape') pause(); if (e.code === 'KeyH') toggleDisplay(G); } else if (G.state === 'pause' && (e.code === 'KeyP') && !e.repeat && $('help').hidden) resume(); });
  addEventListener('keydown', e => { if (e.defaultPrevented || !G.title || $('title').hidden || e.repeat || e.ctrlKey || e.altKey || e.metaKey || ['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key) || /^F\d+$/.test(e.key)) return; if (!$('tmenu').hidden && (e.key === 'Enter' || e.key === ' ') && document.activeElement.closest('#tmenu button')) return; e.preventDefault(); onTitle(e.key === 'Escape' && $('tmenu').hidden); });
  addEventListener('keyup', e => { G.keys[e.code] = false; });
  canvas.addEventListener('mousedown', e => { if (e.sourceCapabilities?.firesTouchEvents) return; if (G.state !== 'play') return; e.preventDefault(); if (!document.pointerLockElement && !G.freeLook) { lock(); return; } G.mouse[e.button] = true; G.edge['m' + e.button] = true; }); addEventListener('mouseup', e => { G.mouse[e.button] = false; }); addEventListener('contextmenu', e => { if (G.state === 'play') e.preventDefault(); });
  addEventListener('mousemove', e => { if (e.sourceCapabilities?.firesTouchEvents) return; G.mx = e.clientX; G.my = e.clientY; if (G.state !== 'play') return; if (!document.pointerLockElement && !G.freeLook) return; const k = .0023 * opt.sens * (G.player && G.player.beam ? .7 : 1); G.yaw -= clamp(e.movementX, -200, 200) * k; G.pitch = clamp(G.pitch + clamp(e.movementY, -200, 200) * k * (opt.inv ? -1 : 1), -.85, 1.3); });
  document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) G.freeLook = false; else if (G.state === 'play' && !G.freeLook) pause(); });
}
