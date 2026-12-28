// The two techniques of the fighter being played: what the corner of the display shows, and practice mode.
import { BOOK } from './techniques.js';
const $ = id => document.getElementById(id), put = (e, s) => { if (e._t !== s) { e._t = s; e.textContent = s; } };

// Practice, a tick box in free rampage: T always has the next form ready and Y refills everything.
export function practice(G, edge) {
  const P = G.player; if (!G.prac || !P || P.dead || G.over || P.morph) return;
  if (edge.KeyT && P.form < 3) P.xp = Math.max(P.xp, P.at[P.form + 1] + 1);
  if (edge.KeyY) { P.energy = 100; P.hp = P.maxHp; if (P.tech) P.tech.attackCd = P.tech.specialCd = 0; }
}

// The move a rival is making, for the name over its health bar.
export const rivalMove = R => { const A = R.tech?.active; return A ? ': ' + BOOK[R.key][A.form][A.kind] : ''; };

let slots;
export function showTech(G, pad) {
  const P = G.player, box = $('tech'), row = BOOK[P.key]?.[P.form], off = !row || P.dead || !!P.morph; if (box.hidden !== off) box.hidden = off; if (off) return;
  slots = slots || ['attack', 'special'].map(k => { const e = $('t' + k); return [k, e, ...['kbd', 'b', 'small', 'i'].map(s => e.querySelector(s))]; });
  const q = P.tech || {}, a = q.active, col = P.body.u.uCol.value.getHexString(); if (box._c !== col) { box._c = col; box.style.setProperty('--t', '#' + col); }
  for (const [k, e, key, name, stat, bar] of slots) {
    const cd = q[k + 'Cd'] || 0, cost = row[k + 'Cost'], on = a?.kind === k, ok = cd <= 0 && P.energy >= cost;
    put(key, pad.active ? pad.label(k === 'attack' ? 'signature' : 'special') : k === 'attack' ? 'Z' : 'X'); put(name, row[k]); put(stat, on ? '' : cd > 0 ? Math.ceil(cd) + ' s' : ok ? 'Ready' : 'Low energy');
    const c = on ? 'on' : ok ? 'ok' : ''; if (e.className !== c) e.className = c; const w = Math.round((on ? 1 - Math.min(1, a.t / a.duration) : cd > 0 ? 1 - cd / row[k + 'Cd'] : Math.min(1, P.energy / cost)) * 100) / 100; if (bar._w !== w) { bar._w = w; bar.style.transform = `scaleX(${w})`; }
  }
  const sp = a?.kind === 'special' && a.fired; put($('tnote'), sp && P.key === 'orren' ? `${Math.round(a.bank)} damage stored` : sp && P.key === 'harbinger' ? `${a.caught} shots caught` : q.guard > 0 ? `Armour ${Math.ceil(q.shield)}, ${Math.ceil(q.guard)} s left` : q.rebirth > 0 ? `Rebirth ready, ${Math.ceil(q.rebirth)} s left` : a ? row[a.kind + 'Text'] : G.prac ? (P.form < 3 ? 'Practice: T for the next form, Y to refill' : 'Practice: Y to refill') : '');
}
