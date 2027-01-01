// Game controllers: play, menus, rumble and button mapping. Works with any pad the browser reports;
// the last one touched is the one in charge.
import { clamp } from './util.js';

// Laid out by position the way Xbox action games are: right trigger fires, bottom button jumps, left button strikes.
export const ACTIONS = [ // id, label, default button (standard layout)
  ['fire', 'Bolt / hold for beam', 7], ['deep', 'Earthbreaker (hold)', 6], ['bomb', 'Giant bomb (hold)', 5], ['power', 'Power up (hold)', 4], ['up', 'Leap or fly up', 0], ['down', 'Fly down', 1], ['melee', 'Strike / chase', 2], ['nova', 'Shockwave', 3], ['run', 'Run', 10], ['rage', 'Ascend', 11], ['change', 'Transform', 12], ['pause', 'Pause', 9], ['hide', 'Hide display', 8], ['signature','Titan attack',14], ['special','Titan special',15], ['lock','Lock on to a rival',13],
];
const OLD = { fire: 7, deep: 6, melee: 5, bomb: 4, up: 0, down: 1, nova: 2, power: 3, run: 10, rage: 11, change: 12, pause: 9, hide: 8 };
export const KINDS = [['auto', 'Automatic'], ['lite', '8BitDo Lite 2'], ['xbox', 'Xbox'], ['nintendo', 'Nintendo'], ['sony', 'PlayStation']];
const NAMES = {
  lite: ['B', 'A', 'Y', 'X', 'L', 'R', 'L2', 'R2', 'Minus', 'Plus', 'Left stick press', 'Right stick press', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Home', 'Star'],
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'Left stick press', 'Right stick press', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Xbox'],
  sony: ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'PS', 'Touchpad'],
  nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', 'Minus', 'Plus', 'Left stick press', 'Right stick press', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Home', 'Capture'],
};
// An 8BitDo Lite 2 with its switch on S reports itself as a Switch Pro Controller, so that id gets the Lite's names; "Button names" can override it.
const brand = id => /2dc8|8bitdo|057e.*2009|2009.*057e|pro controller/i.test(id) ? 'lite' : /057e|nintendo|switch|joy-?con/i.test(id) ? 'nintendo' : /054c|sony|dualsense|dualshock|playstation|^wireless controller/i.test(id) ? 'sony' : 'xbox';

// With the switch on D the Lite 2 may arrive in its raw button order. Put it in the standard one.
const LITE = [1, 0, 4, 3, 6, 7, 8, 9, 10, 11, 13, 14], isLite = p => p.mapping !== 'standard' && /5112|5111|8bitdo lite/i.test(p.id);
const down = b => !!b && (b.pressed || b.value > .35);
function buttons(p) {
  if (!isLite(p)) return p.buttons.map(down); const b = LITE.map(i => down(p.buttons[i])), h = p.axes[9], k = h === undefined || h > 1.05 || h < -1.05 ? -1 : Math.round((h + 1) * 3.5); // the D-pad is a hat: eight steps clockwise from up
  b.push([7, 0, 1].includes(k), [3, 4, 5].includes(k), [5, 6, 7].includes(k), [1, 2, 3].includes(k), down(p.buttons[12])); return b;
}

// Reserve existing owners before filling in new actions. The legacy roster
// did not own the two horizontal D-pad buttons.
export function bindings(saved, count=16) {
  const map = {}, used = new Set(), src = saved || {};
  const valid = i => Number.isInteger(i) && i>=0 && i<count && !used.has(i);
  for (const [id] of ACTIONS) {
    if (valid(src[id])) { map[id] = src[id]; used.add(src[id]); }
  }
  for (const [id,,def] of ACTIONS) if (!(id in map) && valid(def)) {
    map[id] = def; used.add(def);
  }
  for (const [id] of ACTIONS) if (!(id in map)) {
    let i = 0;
    while (i<Math.min(count,16) && used.has(i)) i++;
    map[id] = i<Math.min(count,16) ? i : -1;
    if (map[id]>=0) used.add(i);
  }
  return map;
}

export class Pad {
  constructor(saved, onSave) {
    this.save = onSave;
    const legacy = !saved?.v && Object.keys(OLD).every(id => saved?.map?.[id]===OLD[id]);
    this.profile = bindings(legacy ? null : saved?.map,18);
    this.map = {...this.profile};
    this.rumbleOn = saved?.rumble !== false;
    this.names = Object.hasOwn(NAMES,saved?.names) ? saved.names : 'auto';
    this.far = [0,0,0,0,0,0];
    this.suppressed = new Set();
    this.notice = '';
    if (saved && (saved.v!==3 || ACTIONS.some(([id])=>saved.map?.[id]!==this.map[id]))) this.store();
    this.idx = -1; this.pad = null; this.active = false; this.prev = {}; this.held = {}; this.hit = {}; this.lx = this.ly = this.rx = this.ry = 0; this.wait = null; this.rep = 0; this.dir = ''; this.quakeT = 0; this.blocked = false; this.kind = 'xbox';
  }
  store(edit=false) {
    if (edit) this.profile = bindings(this.map,18);
    this.map = bindings(this.profile,this.b?.length ?? 18);
    this.save({v:3, map:{...this.profile}, rumble:this.rumbleOn, names:this.names});
  }
  reset() { this.profile = bindings(); this.store(); }
  name(i) { return i<0 ? 'Unbound' : NAMES[this.style][i] || 'Button ' + (i+1); }
  cancelBinding() {
    if (!this.wait) return;
    this.wait = null;
    this.notice = 'Button change canceled.';
  }
  releaseFirst() {
    this.b?.forEach((v,i)=>{if(v)this.suppressed.add(i)});
    this.held = {}; this.hit = {};
  }
  get style() { return this.names === 'auto' ? this.kind : this.names; }
  label(a) { return this.name(this.map[a]); }
  title() { if (this.blocked) return 'This browser or page does not allow controllers.'; if (!this.pad) return 'No controller seen yet. Plug one in, click this page, then press any button on it.'; const n = this.pad.id.replace(/\s*\((STANDARD GAMEPAD|Vendor|.*Vendor:).*$/i, '').trim(); return `${n || 'Controller'} connected${this.style === 'lite' && !/lite/i.test(n) ? ', shown as an 8BitDo Lite 2' : ''}.`; }
  // Read the pads. Returns true when something changed that menus should redraw for.
  poll(dt) {
    let l; try { l = navigator.getGamepads ? [...navigator.getGamepads()].filter(p => p && p.connected) : []; } catch { this.blocked = true; l = []; }
    const was = this.pad, on = buttons;
    let cur = null;
    this.lost = !!was && !l.some(p=>p.index===was.index && p.id===was.id);
    if (this.lost) { this.cancelBinding(); this.active = false; this.prev = {}; this.suppressed.clear(); }
    for (const i in this.prev) if (!l.some(p=>p.index===+i)) delete this.prev[i];
    for (const p of l) { const b = on(p), o = this.prev[p.index]; if (!o) { this.prev[p.index] = b; if (b.some(Boolean)) { this.idx = p.index; this.active = true; } continue; } if (b.some((v, i) => v && !o[i]) || p.axes.slice(0, 4).some(a => Math.abs(a) > .55 && Math.abs(a) <= 1.01)) { this.idx = p.index; if (b.some((v, i) => v && !o[i])) this.active = true; } }
    cur = l.find(p => p.index === this.idx) || l[0] || null; this.pad = cur; this.held = {}; this.hit = {}; this.raw = -1; this.dx = this.dy = 0;
    if (!cur) {
      this.lx = this.ly = this.rx = this.ry = 0;
      this.active = false; this.b = this.o = null; this.step = this.dir = '';
      this.map = {...this.profile};
      return this.lost;
    }
    this.idx = cur.index; this.kind = brand(cur.id); const b = on(cur), o = this.prev[cur.index] || b; for (const p of l) if (p !== cur) this.prev[p.index] = on(p); this.prev[cur.index] = b; for (let i = 0; i < b.length; i++) if (b[i] && !o[i] && this.raw < 0) this.raw = i;
    const ax = cur.axes, right = this.right(cur, b), stick = (x, y) => { x = x || 0; y = y || 0; const m = Math.hypot(x, y), k = m < .16 || m > 2 ? 0 : Math.min(1, (m - .16) / .8) / m; return [x * k, y * k]; }; [this.lx, this.ly] = stick(ax[0], ax[1]); [this.rx, this.ry] = stick(ax[right[0]], ax[right[1]]);
    const changed = cur.id!==was?.id || cur.index!==was?.index || b.length!==this.b?.length;
    if (changed) {
      this.map = bindings(this.profile,b.length);
      this.suppressed.clear();
      b.forEach((v,i)=>{if(v)this.suppressed.add(i)});
    }
    for (const i of this.suppressed) if (!b[i]) this.suppressed.delete(i);
    for (const a in this.map) {
      const i = this.map[a];
      this.held[a] = !!b[i] && !this.suppressed.has(i);
      this.hit[a] = this.held[a] && !o[i];
    }
    this.b = b; this.o = o; // directions with key repeat, for menus
    const d = b[12] || this.ly < -.6 ? 'up' : b[13] || this.ly > .6 ? 'down' : b[14] || this.lx < -.6 ? 'left' : b[15] || this.lx > .6 ? 'right' : ''; this.step = ''; if (d !== this.dir) { this.dir = d; this.step = d; this.rep = .42; } else if (d && (this.rep -= dt) < 0) { this.rep = .13; this.step = d; } if (this.step) this.active = true;
    return changed;
  }
  // Which axes the right stick is on. Unmapped pads differ, so watch which ones move while no trigger is down.
  right(p, b) {
    if (p.mapping === 'standard' || p.axes.length < 6) return [2, 3]; const f = this.far; if (this.farId !== p.id) { this.farId = p.id; f.fill(0); }
    if (!b[6] && !b[7]) for (let i = 2; i < 6; i++) { const v = Math.abs(p.axes[i]); if (v < .97) f[i] = Math.max(f[i], v); } return f[5] > .3 ? [2, 5] : f[4] > .3 && f[2] < .3 ? [3, 4] : f[3] > .3 ? [2, 3] : [2, 5];
  }
  rumble(strong, weak, ms) { const a = this.pad && this.active && this.rumbleOn && this.pad.vibrationActuator; if (!a || !a.playEffect) return; try { const p = a.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(strong), weakMagnitude: clamp(weak) }); if (p && p.catch) p.catch(() => {}); } catch { /* no motors */ } }
  // Follow the camera shake, a few updates a second.
  feel(dt, shake, buzz) { if ((this.quakeT -= dt) > 0) return; this.quakeT = .1; const s = clamp(shake * .42), w = clamp(shake * .25 + buzz * .35); if (s > .04 || w > .05) this.rumble(s, w, 140); }
  // The controls a pad can reach on a screen. offsetParent forces a layout, so
  // the list is built once and kept until the document actually changes: a pane
  // opening, a control hidden, disabled or removed, focus moving by hand or the
  // window resizing. The observer watches the whole document, the records it has
  // not delivered yet are read on each call so a change made in the same task
  // still counts, and it only ever drops the list: it never lays anything out.
  controls(root) {
    if (this.navList && this.navRoot === root && !this.navWatch.takeRecords().length) return this.navList;
    this.navRoot = root;
    if (!this.navWatch) {
      this.navWatch = new MutationObserver(() => this.forget());
      for (const type of ['focusin', 'focusout']) document.addEventListener(type, () => { if (!this.navFocusing) this.forget(); }, true);
      addEventListener('resize', () => this.forget());
    }
    this.navList = [...root.querySelectorAll('button,select,input:not([type=text])')].filter(e => !e.disabled && e.offsetParent);
    this.navWatch.disconnect();
    this.navWatch.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    return this.navList;
  }
  forget() { this.navList = null; this.navWatch?.disconnect(); }
  // Move focus between the controls of a screen by direction. nav() runs every
  // pad frame, so a frame with no direction and no button press reads nothing
  // from the DOM and forces no layout.
  nav(root) {
    const s = this.step, b = this.b, edge = i => !!b && b[i] && !this.o[i];
    this.navFocusing = false;
    if (!s && !edge(0) && !edge(1) && !edge(9)) return null;
    const list = this.controls(root), cur = list.includes(document.activeElement) ? document.activeElement : null, go = e => { this.navFocusing = true; e.focus({ focusVisible: true }); this.navFocusing = false; e.scrollIntoView({ block: 'nearest' }); };
    if (s) {
      if (!cur) { const m = root.querySelector('.main'); if (m) go(m); return null; }
      if (cur.type === 'range' && (s === 'left' || s === 'right')) { s === 'left' ? cur.stepDown() : cur.stepUp(); cur.dispatchEvent(new Event('input', { bubbles: true })); return null; }
      const r = cur.getBoundingClientRect(), cx = r.x + r.width / 2, cy = r.y + r.height / 2, v = s === 'up' || s === 'down', sg = s === 'up' || s === 'left' ? -1 : 1; let best = null, bd = 1e9;
      for (const e of list) { if (e === cur) continue; const q = e.getBoundingClientRect(), x = q.x + q.width / 2 - cx, y = q.y + q.height / 2 - cy, a = (v ? y : x) * sg, gap = v ? Math.max(0, q.left - r.right, r.left - q.right) : Math.max(0, q.top - r.bottom, r.top - q.bottom); if (a < 4 || (v ? Math.abs(y) < Math.min(r.height, q.height) * .5 : gap > 0)) continue; const d = a + gap * 2.5 + Math.abs(v ? x : y) * .15; if (d < bd) { bd = d; best = e; } } if (best) go(best);
    }
    if (edge(0)) { if (!cur) { const m = root.querySelector('.main'); if (m) go(m); } else if (cur.tagName === 'SELECT') { cur.selectedIndex = (cur.selectedIndex + 1) % cur.options.length; cur.dispatchEvent(new Event('change', { bubbles: true })); } else cur.click(); return null; }
    if (edge(1)) return 'back'; if (edge(9)) return 'start'; return null;
  }
}
