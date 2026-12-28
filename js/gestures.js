// Invisible, relative controls. A finger keeps its original side across the
// centre line. Decide tap vs drag before exposing a button to the fighter.
const HOLD = 150, SLOP = 9; // real milliseconds and CSS pixels
const idle = Object.freeze({x:0, z:0, run:false, fire:false, tap:false, melee:false, meleeHold:false});

export function gestures(game, canvas, options = {}) {
  const active = () => game.state === 'play' && !game.loading && !game.outcome &&
    document.documentElement.classList.contains('phone');
  let left, right, shots = 0, hits = 0, release = false;

  function down(e) {
    if (e.pointerType !== 'touch' || !active()) return;
    e.preventDefault(); // suppress the compatibility mouse press
    const l = e.clientX < innerWidth / 2;
    if (l ? left : right) return;
    const p = {id:e.pointerId, ox:e.clientX, oy:e.clientY, x:e.clientX, y:e.clientY,
      since:e.timeStamp, mode:'waiting', sent:false};
    if (l) left = p; else right = p;
    try { canvas.setPointerCapture(p.id); } catch { /* pointer no longer active */ }
  }
  function decide(p, now) {
    if (p?.mode === 'waiting' && now - p.since >= HOLD) p.mode = 'held';
  }
  function track(p, e) {
    decide(p, e.timeStamp);
    const x = e.clientX, y = e.clientY, d = Math.hypot(x-p.ox, y-p.oy);
    if (d > SLOP && p.mode === 'waiting') p.mode = 'drag';
    // A stationary start keeps the beam charging while the finger steers.
    if (p === right && (p.mode === 'drag' || (p.mode === 'held' && (p.aim || d > SLOP)))) {
      p.aim = true;
      const k = .006 * (options.sens ?? 1) * (game.player?.beam ? .7 : 1) * (game.lockOn ? .6 : 1);
      game.yaw -= (x-p.x)*k;
      game.pitch = Math.max(-.85, Math.min(1.3, game.pitch + (y-p.y)*k*(options.inv ? -1 : 1)));
    }
    p.x = x; p.y = y;
  }
  function drop(p, interrupted) {
    const f = game.player;
    if (p === left) {
      left = null;
      if (interrupted && p.sent && f) f.wind = f.gripT = f.wantHit = 0;
    } else {
      right = null;
      if (interrupted && p.sent && f) f.held = f.charge = 0;
    }
    if (canvas.hasPointerCapture(p.id)) canvas.releasePointerCapture(p.id);
  }
  function update(e) {
    const p = left?.id === e.pointerId ? left : right?.id === e.pointerId ? right : null;
    if (!p || e.pointerType !== 'touch') return;
    if (!active()) return cancel();
    if (e.type === 'pointercancel' || e.type === 'lostpointercapture') return drop(p, true);
    e.preventDefault();
    track(p, e);
    if (e.type === 'pointerup') {
      if (p.mode !== 'drag' && !p.sent) {
        if (p === left) hits = Math.min(3, hits+1);
        else shots = Math.min(3, shots+1);
      }
      if (p === right && p.sent && !game.clashS) release = true;
      drop(p, false);
    }
  }
  function cancel() {
    if (left) drop(left, true);
    if (right) drop(right, true);
    shots = hits = 0;
    release = false;
  }
  function read() {
    if (!left && !right && !shots && !hits && !release) return idle;
    if (!active()) { cancel(); return idle; }
    const now = performance.now();
    decide(left, now); decide(right, now);
    const out = {...idle};
    if (left && left.mode !== 'waiting') {
      const dx = left.x-left.ox, dz = left.oy-left.y, d = Math.hypot(dx,dz);
      if (d > SLOP) {
        const scale = Math.min(1, (d-SLOP)/40) / d;
        out.x = dx*scale; out.z = dz*scale; out.run = d >= 68;
      }
    }
    if (hits) { hits--; out.melee = true; }
    else if (left?.mode === 'held') {
      out.melee = !left.sent; left.sent = out.meleeHold = true;
    }
    // A tap entirely between frames still needs both a press and a release.
    // Never turn rapid taps into a single held beam, or a hold into clash spam.
    if (game.clashS) release = false;
    if (release) release = false;
    else if (shots) {
      shots--; out.tap = out.fire = true; release = !game.clashS;
    } else if (right?.mode === 'held') {
      out.tap = !right.sent; right.sent = out.fire = true;
    }
    return out;
  }
  canvas.addEventListener('pointerdown', down);
  for (const type of ['pointermove','pointerup','pointercancel','lostpointercapture']) {
    canvas.addEventListener(type, update);
  }
  return {cancel, read};
}
