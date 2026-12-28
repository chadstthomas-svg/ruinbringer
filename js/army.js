import { fly } from './flight.js';
import { canTransform } from './melee.js';
import { wallSweep } from './clearance.js';
import { drive } from './tracks.js';
import { Wreckage } from './wreckage.js';
import {machineGeometry} from './machine-detail.js';
// The defenders: tanks, attack helicopters, jets (or drones on the hive world), plus rival behaviour.
import * as THREE from 'three';
import { chooseSkill } from './rival.js';
import { clamp, rand, wrapAngle, V3 } from './util.js';
import { plainMaterial, PITCH } from './materials.js';
import { bx, cy, merge, paintGeo } from './models.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = V3(), _a = V3(), _b = V3(), _c = V3();
const OLIVE = 0x3d4430, DARK = 0x16181a, GREY = 0x59616a;
const GEO = {
  tank: () => merge([bx(3.8, 1.1, 7.4, 0, 1.25, 0, OLIVE), bx(1, 1.1, 7.8, -1.95, .75, 0, DARK), bx(1, 1.1, 7.8, 1.95, .75, 0, DARK), bx(2.8, .95, 3.6, 0, 2.25, -.3, 0x4a5239), cy(.16, .16, 5.4, 0, 2.35, 4, 0x2b3022, 8, 'x'), bx(.8, .4, .8, .6, 2.9, -.6, DARK)]),
  heli: () => merge([paintGeo(new THREE.SphereGeometry(1.5, 12, 8).scale(.85, 1, 2.1).translate(0, 0, .6), OLIVE), paintGeo(new THREE.SphereGeometry(1.1, 10, 8).scale(.8, .8, 1.3).translate(0, .3, 2.6), 0x0a1014), cy(.5, .22, 6.6, 0, .35, -5.2, OLIVE, 8, 'x'), bx(.2, 2.1, 1.1, 0, 1.2, -8.2, OLIVE), bx(4.6, .16, 1.1, 0, -.2, .1, DARK), cy(.32, .32, 2, -2, -.6, .3, DARK, 8, 'x'), cy(.32, .32, 2, 2, -.6, .3, DARK, 8, 'x'), bx(.3, .3, .3, 0, -1.6, 1.4, 0xff2010, 6)]),
  rotor: () => merge([bx(15, .07, .5, 0, 1.75, .2, DARK), bx(.5, .07, 15, 0, 1.75, .2, DARK)]),
  jet: () => { const w = s => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([s * .8, 0, 3, s * 6.4, 0, -3.2, s * .8, 0, -3.6, s * .8, .12, 3, s * .8, .12, -3.6, s * 6.4, .12, -3.2, s * .6, .2, -4.6, s * 1.6, 2.8, -6.8, s * .6, .2, -6.8, s * .6, .25, -4.6, s * .6, .25, -6.8, s * 1.6, 2.8, -6.8], 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(24), 2)); return paintGeo(g, GREY); }; return merge([cy(.25, 1, 5, 0, 0, 5, GREY, 10, 'x'), cy(1, .85, 9, 0, 0, -2, GREY, 10, 'x'), paintGeo(new THREE.SphereGeometry(.7, 10, 8).scale(.8, .8, 2.2).translate(0, .75, 2.6), 0x0a1014), w(1), w(-1), cy(.7, .7, .3, 0, 0, -6.6, 0xff7a20, 10, 'x', 8)]).scale(1.35, 1.35, 1.35); },
  drone: () => merge([paintGeo(new THREE.OctahedronGeometry(2.6).scale(1, .5, 1.5), 0x231a33), paintGeo(new THREE.SphereGeometry(.8, 10, 8).translate(0, 0, 2.6), 0x40ffc8, 6), ...[0, 1, 2].map(i => paintGeo(new THREE.ConeGeometry(.45, 6, 5).rotateX(-1.9).rotateZ(i * 2.094).translate(0, 0, -2), 0x3a2a52))]),
};
const HP = { tank: 40, heli: 45, jet: 50, drone: 35 }, CAP = { tank: 30, heli: 20, jet: 8, drone: 26 };

export class Army {
  constructor(G, o) {
    this.G = G; this.o = o; this.units = []; this.kills = 0; this.t = 3; this.meshes = {}; this.alien = G.world.kind === 'alien';
    for (const k of this.alien ? ['drone'] : ['tank', 'heli', 'rotor', 'jet']) { const n = CAP[k === 'rotor' ? 'heli' : k], m = new THREE.InstancedMesh(machineGeometry(k, GEO[k]), plainMaterial({ glow: true, surf: 'paint', scale: .3, roughness: .55, metalness: .3, side: k === 'jet' ? THREE.DoubleSide : THREE.FrontSide }), n); m.count = 0; m.frustumCulled = false; m.castShadow = k !== 'rotor'; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); G.scene.add(m); this.meshes[k] = m; }
    this.salvage = new Wreckage(G);
    const hulls = this.salvage.batches.hull;
    this.wrecks = hulls.items; this.wreckMesh = hulls.mesh; this.wreckLimit = hulls.limit;
  }
  threat() { const G = this.G; return clamp(this.o.base + G.levelTime / 240 * this.o.grow + G.world.dead / G.world.total * 1.6, 0, 1.5) * G.diff; }
  spawn(kind) {
    const G = this.G, p = G.player.pos; let u = { kind, hp: HP[kind], p: V3(), v: V3(), yaw: 0, pitch: 0, roll: 0, cd: rand(1, 4), a: rand(6.28), t: 0, seed: Math.random() };
    if (kind === 'tank') { let ok = false; for (let i = 0; i < 12 && !ok; i++) { const a = rand(6.28), d = rand(190, 300); u.p.set(p.x + Math.cos(a) * d, 0, p.z + Math.sin(a) * d); if (G.world.lanes) { let b = 60; for (let k = 0; k < 40; k++) { const q = G.world.lanes[(Math.random() * G.world.lanes.length) | 0], e = Math.hypot(q[0] - u.p.x, q[1] - u.p.z); if (e < b) { b = e; u.lane = q; } } if (b === 60) continue; u.p.x = u.lane[0]; u.p.z = u.lane[1]; } else if (G.world.kind === 'city') { if (Math.random() < .5) u.p.x = Math.round((u.p.x - 48) / PITCH) * PITCH + 48; else u.p.z = Math.round((u.p.z - 48) / PITCH) * PITCH + 48; } ok = Math.max(Math.abs(u.p.x), Math.abs(u.p.z)) < 610 && G.world.height(u.p.x, u.p.z) > -5 && !G.world.solid(u.p.x, 2, u.p.z); } if (!ok) return; u.p.y = G.world.height(u.p.x, u.p.z); }
    else {
      const d = kind === 'jet' ? 900 : 420;
      for (let tries=0; ; tries++) {
        const a = rand(6.28);
        u.p.set(p.x+Math.cos(a)*d,rand(75,130),p.z+Math.sin(a)*d);
        if (wallSweep(G.world,u.p,u.p,kind === 'drone' ? 6 : 12) === Infinity) break;
        if (tries>=7) return;
      }
      if (kind === 'jet') { u.v.copy(p).sub(u.p).setY(0).normalize().multiplyScalar(190); u.cd = 2.9; }
    }
    this.units.push(u);
  }
  count(k) { let n = 0; for (const u of this.units) if (u.kind === k) n++; return n; }
  kill(u, own) {
    if (u.destroyed) return;
    u.destroyed = true; u.hp = 0;
    const G = this.G;
    if (!u.flooded) {
      G.fx.boom(u.p,u.kind === 'tank' ? 6 : 8);
      G.audio.boom(.35);
      G.fx.smoke(u.p,6,3,.06);
    }
    if (own === G.player || !own) { this.kills++; G.onKillUnit(u); }
    this.salvage.release(u);
  }
  sweep() { for (let i = this.units.length - 1; i >= 0; i--) if (this.units[i].hp <= 0) this.units.splice(i, 1); }
  // Share a contact set across one pulse's overlapping lane samples. Record
  // the recipient before a lethal blow can remove it from the army.
  area(p, r, dmg, own, hit = new Set()) {
    for (const u of this.units) {
      if (u.hp<=0 || u.destroyed || hit.has(u) || u.p.distanceTo(p)>=r+5) continue;
      hit.add(u);
      u.hp-=dmg;
      if (u.hp<=0) this.kill(u,own);
    }
    return hit;
  }
  stomp(p, r, own) { for (const u of this.units) if (u.hp > 0 && u.kind === 'tank' && Math.hypot(u.p.x - p.x, u.p.z - p.z) < r) this.kill(u, own); }
  line(o, d, len, r, dmg, own, covered = false, hit = new Set()) {
    for (const u of this.units) {
      if (u.hp<=0 || u.destroyed || hit.has(u)) continue;
      _a.copy(u.p).sub(o);
      const t=_a.dot(d);
      if (t<0 || t>len+(covered ? 0 : 10) || _a.addScaledVector(d,-t).length()>=r) continue;
      hit.add(u);
      u.hp-=dmg;
      if (u.hp<=0) this.kill(u,own);
    }
    return hit;
  }
  touch(p, r) { for (const u of this.units) if (u.hp > 0 && u.p.distanceTo(p) < r) return true; return false; }
  update(dt) {
    const G = this.G, T = G.player, W = G.world, th = this.threat(); this.sweep(); this.t -= dt;
    if (this.t <= 0 && !G.over && !G.menu && (this.o.base || this.o.grow)) { /* no army at all means none, however much falls */ this.t = rand(.9, 2.2) / (.5 + th); if (this.alien) { if (this.count('drone') < Math.min(26, 3 + th * 14)) this.spawn('drone'); } else { const r = Math.random(); if (r < .55) { if (this.count('tank') < Math.min(30, 3 + th * 18)) this.spawn('tank'); } else if (r < .87) { if (th > .18 && this.count('heli') < Math.min(18, th * 10)) this.spawn('heli'); } else if (th > .42 && this.count('jet') < Math.min(8, 1 + th * 5)) this.spawn('jet'); } }
    T.center(_c); const n = { tank: 0, heli: 0, jet: 0, drone: 0 }; const d8 = G.time;
    for (const u of this.units) {
      u.t += dt; u.cd -= dt; const dx = T.pos.x - u.p.x, dz = T.pos.z - u.p.z, D = Math.hypot(dx, dz), ty = Math.atan2(dx, dz);
      if (u.kind === 'tank') {
        if (!drive(this,u,dt,D,ty)) continue;
        if (!u.airborne && u.cd <= 0 && D < 330 && !T.dead) {
          u.cd = rand(2.6,4.6);
          _q.setFromEuler(_e.set(u.pitch,u.yaw,u.roll));
          _a.set(0,2.35,6.76).multiplyScalar(1.15).applyQuaternion(_q).add(u.p);
          _b.copy(_c).sub(_a); _b.x += rand(-7,7); _b.y += rand(-12,8); _b.normalize();
          G.shots.push({kind:'shell',army:1,p:_a.clone(),v:_b.clone().multiplyScalar(230),
            r:4.5,dmg:34,fd:7,t:0,life:3,own:u});
          G.fx.fire(_a,2.5,1,4); G.audio.gun(u.p);
        }
      } else if (u.kind === 'jet') {
        if (!fly(this,u,dt)) continue;
        if (u.cd <= 0 && D < 520 && D > 90 && (dx * u.v.x + dz * u.v.z) > 0) { u.cd = .28; u.shots = (u.shots || 0) + 1; if (u.shots <= 4) this.missile(u, 14); } if (u.t > 13) u.hp = -1;
      } else {
        u.a += dt * (.22 + u.seed * .2) * (u.seed > .5 ? 1 : -1); const R = u.kind === 'drone' ? 95 : 145 + u.seed * 55; _a.set(T.pos.x + Math.cos(u.a) * R, Math.max(62, _c.y + 14 + Math.sin(u.t * .7 + u.seed * 9) * 16 + u.seed * 26), T.pos.z + Math.sin(u.a) * R).sub(u.p); const l = _a.length(); _a.multiplyScalar(Math.min(46, l * .7) / Math.max(l, .01)); u.v.lerp(_a, 1 - Math.exp(-1.3 * dt));
        const yaw = u.yaw + wrapAngle(ty-u.yaw)*Math.min(1,dt*2.4);
        if (!fly(this,u,dt,yaw)) continue;
        if (u.cd <= 0 && D < 300 && !T.dead) { u.cd = rand(3, 5.6); if (u.kind === 'drone') { _b.copy(_c).sub(u.p); _b.y += rand(-14, 10); _b.normalize(); G.shots.push({ kind: 'bolt', army: 1, p: u.p.clone().addScaledVector(_b, 5), v: _b.clone().multiplyScalar(150), r: 5, dmg: 35, fd: 12, t: 0, life: 4, own: u, col: new THREE.Color(.1, 1, .7) }); G.audio.zap(.25); } else this.missile(u, 13); }
      }
      if (u.hp <= 0) continue; const m = this.meshes[u.kind], i = n[u.kind]++; if (i >= CAP[u.kind]) continue; _m.compose(u.p, _q.setFromEuler(_e.set(u.pitch, u.yaw, u.roll)), _s.setScalar(1.15)); m.setMatrixAt(i, _m); if (u.kind === 'heli') { _m.multiply(new THREE.Matrix4().makeRotationY(d8 * 31 + i)); this.meshes.rotor.setMatrixAt(i, _m); }
    }
    this.salvage.update(dt);
    for (const [k, m] of Object.entries(this.meshes)) { m.count = Math.min(m.instanceMatrix.count, n[k === 'rotor' ? 'heli' : k]); m.instanceMatrix.needsUpdate = true; } G.audio.hold('chop', n.heli > 0, clamp(n.heli / 8, .2, 1));
  }
  missile(u, fd) { const G = this.G; _b.set(Math.sin(u.yaw), .04, Math.cos(u.yaw)); G.shots.push({ kind: 'missile', army: 1, p: u.p.clone().addScaledVector(_b, 9), v: _b.clone().multiplyScalar(u.kind === 'jet' ? 220 : 85), r: 7, dmg: 55, fd, t: 0, life: 6, own: u, home: G.player }); G.audio.whoosh(.35); }
  dispose() { this.salvage.dispose(); for (const m of Object.values(this.meshes)) { this.G.scene.remove(m); m.geometry.dispose(); m.material.dispose(); m.dispose(); } }
}

// Rival titan: picks fights, telegraphs beams, answers yours with its own.
export class RivalAI {
  constructor(f) { this.f = f; this.I = { mx: 0, mz: 0, aim: V3(), lock: true }; this.t = 2.5; this.mode = 'close'; this.hold = 0; this.s = 1; }
  think(dt, T, diff) {
    const f = this.f, I = this.I, dx = T.pos.x - f.pos.x, dz = T.pos.z - f.pos.z, D = Math.hypot(dx, dz) || 1, nx = dx / D, nz = dz / D; I.melee = I.nova = I.rage = I.meleeHold = I.signature = I.special = false; T.center(_a); _a.addScaledVector(T.vel, .22); if (!I.aim.lengthSq()) I.aim.copy(_a); I.aim.lerp(_a, 1 - Math.exp(-(f.beam ? 1.25 : 3.2) * diff * dt)); this.t -= dt;
    if (f.rage >= 100) I.rage = true;
    // Remember a crossed threshold even if the rival heals before regaining
    // control. Bosses get an extra form but must still pay to escape a grab.
    if (f.ai && !f.G.duel && f.form < (f.boss ? 3 : 2) && !f.morph && !f.dead && f.hp < f.maxHp * (f.form ? .3 : .5)) this.pendingForm = f.form + 1;
    if (this.pendingForm === f.form + 1 && canTransform(f)) {
      f.transform(this.pendingForm);
      this.pendingForm = 0;
    }
    if (T.fling) { if (T.fling.by === f && T.fling.t > .3 && !T.fling.tried) { T.fling.tried = true; if (Math.random() < .42 * diff) I.melee = true; } } if (f.fling) { I.up = f.fling.t > .55 && Math.random() < dt * 1.1 * diff; I.nova = f.fling.n > 1 && Math.random() < dt * .35 * diff; return I; } if (f.seized) { I.nova = Math.random() < dt * .5 * diff; return I; }
    if (T.dead) { I.mx = I.mz = 0; I.fire = false; I.power = I.bomb = I.up = false; return I; }
    { const k = chooseSkill(this, T, D, dt, diff); if (k) { I[k] = true; I.fire = I.power = I.bomb = I.deep = I.up = I.down = I.run = false; return I; } }
    // answer a beam with a beam
    if (T.beam && !f.beam && this.mode !== 'beam' && f.energy > 30 && Math.random() < dt * 1.5 * diff) { this.mode = 'beam'; this.hold = .45; this.t = 3; }
    if (this.t <= 0) { const r = Math.random(); if (f.energy < 25) { this.mode = 'power'; this.t = 1.8; } else if (D < 50) { this.mode = r < .62 ? 'melee' : r < .8 ? 'nova' : 'back'; this.t = rand(.9, 1.7); } else if (r < .42) { this.mode = 'beam'; this.hold = rand(.7, 2.1); this.t = this.hold + 3; } else if (r < .6) { this.mode = 'bolts'; this.t = 1.6; } else if (r < .68 && f.form > 0 && f.energy > 50) { this.mode = 'deep'; this.hold = 1.3; this.t = 2.6; } else if (r < .75 && f.energy > 80) { this.mode = 'bomb'; this.hold = 2.4; this.t = 3.4; } else { this.mode = 'close'; this.t = rand(1.4, 2.6); } this.s = Math.random() < .5 ? -1 : 1; }
    if (this.mode === 'close' && D > 90 && D < 330 && f.energy > 45 && f.meleeT <= 0 && Math.random() < dt * .3 * diff) { this.mode = 'rush'; this.t = 1.2; I.melee = true; I.run = true; I.power = I.up = I.down = I.fire = false; I.mx = nx; I.mz = nz; return I; } if (this.mode === 'rush' && !f.rush) { this.mode = 'melee'; this.t = 1.5; }
    let a = 0, s = 0; I.fire = I.power = I.bomb = I.up = I.down = I.run = I.deep = false;
    if (this.mode === 'close') { a = D > 34 ? 1 : 0; I.run = D > 90; s = .25 * this.s; } else if (this.mode === 'back') { a = -1; s = .5 * this.s; I.run = true; }
    else if (this.mode === 'melee') { a = D > 26 ? 1 : 0; if (D < 44 && f.meleeT <= 0) { I.melee = true; const r = Math.random(); if (f.combo > 1 && r < .16) I.up = true; else if (f.combo > 1 && r < .28) I.down = true; } if (this.grip > 0) { this.grip -= dt; I.meleeHold = true; } else if (D < 34 && Math.random() < dt * .3 * diff) this.grip = .9; } else if (this.mode === 'nova') { if (D < 72) I.nova = true; this.mode = 'close'; }
    else if (this.mode === 'beam') { this.hold -= dt; I.fire = this.hold > 0; s = f.beam ? 0 : .5 * this.s; if (this.hold < 0 && !f.beam && this.hold < -.5) this.t = Math.min(this.t, .3); } else if (this.mode === 'bolts') { I.fire = Math.floor(this.t * 5) % 2 === 0; s = .8 * this.s; } else if (this.mode === 'bomb') { this.hold -= dt; I.bomb = this.hold > 0; } else if (this.mode === 'deep') { this.hold -= dt; I.deep = this.hold > 0; } else if (this.mode === 'power') { I.power = true; if (f.energy > 85) this.t = 0; }
    if (f.plan.fly) { const dy = T.pos.y - f.pos.y; if (dy > 9) I.up = true; else if (dy < -9) I.down = true; }
    I.mx = nx * a + nz * s; I.mz = nz * a - nx * s; const l = Math.hypot(I.mx, I.mz); if (l > 1) { I.mx /= l; I.mz /= l; } return I;
  }
}
