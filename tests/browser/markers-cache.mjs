// HUD label placement, cached against uncached.
//
// js/markers.js used to re-match a 200-character selector against the whole
// document every frame there was a world-space label to place. It now keeps the
// matched nodes and re-matches only when something that can change the match has
// changed, or once every six frames. This test holds the rendered result still
// while it does that: on every frame of a scripted run it places the labels with
// the shipped code and again with a verbatim copy of the old uncached algorithm,
// and requires the two to land in exactly the same places, pixel for pixel and
// class for class. It also counts how often the selector is matched, so the cost
// cannot quietly come back, and checks the labels still miss the HUD.
import {session} from './session.mjs';
import assert from 'node:assert/strict';

// The shipped selector, so the counter below watches the real one.
const HUD_SEL = '#hud .goal,#clock,#rivalbar,#ring,#toast.on,#combo.on,#rush.on,#cue.on,.me,#tech,#clash,#keys,#padkeys,#phoneTools,#morePowers,.altitude,#powers,#tech>[data-placed],#phoneTools>[data-placed],#powers:not([hidden])>[data-placed]';

// The algorithm as it stood before the cache: match the selector every call, then
// read every box. Kept here word for word so "the uncached path" is a real thing to
// compare against rather than a description of one.
const REFERENCE = String.raw`
window.__refMarkers = (() => {
  const SEL = window.__HUD_SEL;
  const point = new THREE.Vector3(), head = new THREE.Vector3();
  const room = (a,b)=>a.x+31<b.left || a.x-31>b.right || a.y+13<b.top || a.y-13>b.bottom;
  const clamp = (n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  function blocked() {
    const areas = [];
    for (const element of document.querySelectorAll(SEL)) {
      if (element.hidden || (element.id==='keys' || element.id==='padkeys') && !+getComputedStyle(element).opacity) continue;
      const r = element.getBoundingClientRect();
      if (r.width && r.height) areas.push(r);
    }
    return areas;
  }
  function place(areas,x,y,rival) {
    const at = (u,v)=>{
      const p = {x:clamp(u,32,innerWidth-32),y:clamp(v,13,innerHeight-13)};
      if (areas.every(box=>room(p,box)) && (!rival || p.y>=29 && areas.every(box=>room({x:p.x,y:p.y-17},box)))) {
        areas.push({left:p.x-29,top:p.y-10,right:p.x+29,bottom:p.y+10});
        return p;
      }
    };
    for (let step=0;step<Math.max(innerWidth,innerHeight);step+=24) {
      for (let dx=0;dx<=step;dx+=24) {
        const dy=step-dx+24, left=x-dx, right=x+dx;
        const free=at(left,y-dy) || at(left,y+dy) || (dx && (at(right,y-dy) || at(right,y+dy)));
        if (free) return free;
      }
    }
  }
  function protectFace(areas,f,cam) {
    f.body.b.head.getWorldPosition(head);
    point.copy(head).applyMatrix4(cam.matrixWorldInverse);
    if (point.z>=-cam.near) return;
    const radius=clamp(innerHeight*.095*f.plan.h*cam.projectionMatrix.elements[5]/-point.z,14,Math.min(innerWidth,innerHeight)*.27);
    head.project(cam);
    const x=(1+head.x)*innerWidth/2,y=(1-head.y)*innerHeight/2;
    areas.push({left:x-radius,right:x+radius,top:y-radius,bottom:y+radius});
  }
  return function markers(g) {
    const box = document.getElementById('marks'), targets = [], r = g.rival;
    if (g.sc.goal.type==='targets') for (const b of g.world.targets) {
      if (!b.done) targets.push([(b.x0+b.x1)/2,84,(b.z0+b.z1)/2]);
    }
    if (r && !r.dead) {
      if (r.machine) {
        for (const p of r.parts) if (p.alive) targets.push([...r.world(p.at,point).toArray(),true]);
        r.center(point);
        targets.push([point.x,point.y+34,point.z]);
      } else if (r.boss) targets.push([r.pos.x,r.pos.y+r.plan.h+14,r.pos.z]);
      else {
        r.body.b.head.getWorldPosition(head);
        targets.push([head.x,head.y+r.plan.h*.29,head.z,false,true]);
      }
    }
    if (!targets.length && !box.childElementCount) return;
    const areas = targets.length ? blocked() : [];
    for (let i=0; i<Math.max(box.childElementCount,targets.length); i++) {
      let e=box.children[i];
      if (!e) {
        e=document.createElement('i');
        e.append(document.createElement('span'));
        box.append(e);
      }
      const m=targets[i];
      if (!m) { e.hidden=true; continue; }
      const rival=m[4];
      const distance = rival ? r.pos.distanceTo(g.player.pos) : point.set(m[0],m[1],m[2]).distanceTo(g.player.pos);
      if (rival) {
        protectFace(areas,g.player,g.camera);
        protectFace(areas,r,g.camera);
        point.set(m[0],m[1],m[2]);
      }
      point.project(g.camera);
      const behind = point.z>1 || point.z< -1;
      const off = behind || Math.abs(point.x)>1 || Math.abs(point.y)>1;
      e.hidden = !!(m[3] && off);
      if (e.hidden) continue;
      const x = Math.round(clamp(behind ? (point.x>0 ? 0 : innerWidth) : (.5+.5*point.x)*innerWidth,12,innerWidth-12));
      const y = Math.round(clamp(behind ? innerHeight : (.5-.5*point.y)*innerHeight,12,innerHeight-12));
      const covered = areas.some(b=>x+10>=b.left && x-10<=b.right && y+10>=b.top && y-10<=b.bottom);
      e.className = (m[3]?'sm ':'')+(rival?'rival ':'')+(off?'off ':'')+(covered?'covered':'');
      e.style.transform = 'translate('+x+'px,'+y+'px)';
      const tag=e.firstElementChild, p=!m[3] && place(areas,x,y,rival && covered);
      tag.hidden = !p;
      if (rival) {
        const dx=behind ? -point.x : point.x,dy=behind ? 1 : -point.y;
        const turn=off ? Math.atan2(-dx,dy) : covered && p ? Math.atan2(p.x-x,y-p.y+17) : 0;
        e.style.setProperty('--turn',turn+'rad');
      }
      if (p) {
        const text = Math.round(distance/10)*10+' m';
        if (e.dataset.d!==text) e.dataset.d=tag.textContent=text;
        tag.style.transform='translate('+(p.x-x)+'px,'+(p.y-y)+'px)';
      }
    }
  };
})();
`;

// Drive a scripted sequence of frames and compare the two placements on each one.
// The HUD is churned on a schedule so the cached match set and the boxes it holds
// both have to keep up: text that resizes a panel, panels that come and go, and
// the keys panel fading on its opacity transition, which moves nothing in the DOM.
const DRIVE = String.raw`
window.__drive = async ({frames, hudSel}) => {
  const {markers: shipped} = await import('./js/markers.js');
  const g = window.__game, box = document.getElementById('marks');
  const $ = id => document.getElementById(id);
  const read = () => [...box.children].map(e => {
    const tag = e.firstElementChild;
    return {
      hidden: e.hidden, cls: e.className, at: e.style.transform,
      turn: e.style.getPropertyValue('--turn'),
      tagHidden: tag ? tag.hidden : null,
      tagAt: tag ? tag.style.transform : null,
      text: tag ? tag.textContent : null,
    };
  });
  const wipe = () => { while (box.firstChild) box.removeChild(box.firstChild); };
  let mismatches = [], compared = 0, churns = 0, covered = 0, placed = 0;
  const orig = g.hud.bind(g);
  let f = 0;
  const churn = n => {
    // Everything here changes what the selector matches or how big a box is.
    const t = n % 60;
    if (t === 5) { $('toast').innerHTML = '<b>Reactor destroyed</b><span>' + 'x'.repeat(n % 7) + '</span>'; $('toast').classList.add('on'); churns++; }
    if (t === 20) { $('toast').classList.remove('on'); churns++; }
    if (t === 25) { $('combo').classList.add('on'); $('combon')._v = null; $('combon').textContent = String(1000 + n * 37); churns++; }
    if (t === 40) { $('combo').classList.remove('on'); churns++; }
    if (t === 42) { $('rush').classList.add('on'); $('rushn')._v = null; $('rushn').textContent = 'Combo'; $('rusht')._v = null; $('rusht').textContent = (n % 40) + ' hits, 900 damage'; churns++; }
    if (t === 52) { $('rush').classList.remove('on'); churns++; }
    if (t === 8) { $('cue').classList.add('on'); $('cue')._v = null; $('cue').textContent = 'E to break free'; churns++; }
    if (t === 18) { $('cue').classList.remove('on'); churns++; }
    if (t === 0) { $('keys').classList.add('on'); churns++; }        // fades in over .6s
    if (t === 30) { $('keys').classList.remove('on'); churns++; }    // fades out over .6s
    if (t === 12) { $('obj')._v = null; $('obj').textContent = n + ' of 6 reactors destroyed'; churns++; }
    if (t === 16) { $('pl')._v = null; $('pl').textContent = (1234567 + n).toLocaleString(); churns++; }
    if (t === 33) { const rb = $('rivalbar'); rb.hidden = !rb.hidden; churns++; }
    if (t === 45) { $('clash').hidden = false; $('clasht')._v = null; $('clasht').textContent = 'Click fast'; churns++; }
    if (t === 55) { $('clash').hidden = true; churns++; }
    // A panel big enough to sit under the labels, so the covered branch and the
    // search that moves a label off the HUD both have something to do.
    if (t === 2) { const c = $('combo'); c.classList.add('on'); c.style.cssText = 'left:22%;top:28%;width:34%;height:26%;opacity:1;right:auto'; churns++; }
    if (t === 26) { const c = $('combo'); c.classList.remove('on'); c.style.cssText = ''; churns++; }
  };
  g.hud = function () {
    churn(f);                      // the HUD moves first, so both placements see it
    window.__shippedCall = true;
    orig();                        // runs the shipped markers()
    window.__shippedCall = false;
    const got = read();
    wipe();
    window.__refMarkers(g);        // the old uncached algorithm, same inputs
    const want = read();
    wipe();
    shipped(g);                    // put the shipped result back for the next frame
    if (got.length !== want.length) { if (mismatches.length < 5) mismatches.push({f, why: 'label count', got: got.length, want: want.length}); }
    else for (let k = 0; k < got.length; k++) {
      const a = got[k], b = want[k];
      const same = a.hidden === b.hidden && a.cls === b.cls && a.at === b.at && a.turn === b.turn && a.tagHidden === b.tagHidden && a.tagAt === b.tagAt && a.text === b.text;
      if (!same && mismatches.length < 5) mismatches.push({f, label: k, got: a, want: b});
      if (!a.hidden) { placed++; if (a.cls.includes('covered')) covered++; }
    }
    compared++;
    f++;
  };
  const t0 = performance.now();
  while (f < frames && performance.now() - t0 < 60000) await new Promise(r => requestAnimationFrame(r));
  g.hud = orig;
  return {frames: f, compared, churns, placed, covered, mismatches};
};
`;

async function run(label, opts, frames, resizeTo) {
  let result;
  await session(async page => {
    await page.click('#go');
    await page.waitForFunction(() => window.__game?.state === 'play' && !window.__game.loading);
    await page.waitForTimeout(1500);
    await page.evaluate(async () => {
      // devtools' setup() would replace the frame loop with a no-op, so only take
      // the two lines of it this needs: aim the free camera at the middle.
      window.__game.freeLook = true;
      window.__game.mx = innerWidth / 2;
      window.__game.my = innerHeight / 2;
      window.THREE = await import('three');
    });
    await page.evaluate(({src, hudSel}) => { window.__HUD_SEL = hudSel; eval(src); }, {src: REFERENCE, hudSel: HUD_SEL});
    await page.evaluate(src => eval(src), DRIVE);

    // Watch the shipped code's use of the selector while the run goes by.
    await page.evaluate(hudSel => {
      const real = document.querySelectorAll;
      window.__qsa = 0;
      // Only count the matches the shipped code makes; the reference makes one per
      // frame by design and must not be counted against it.
      document.querySelectorAll = function (s) { if (s === hudSel && window.__shippedCall) window.__qsa++; return real.apply(document, arguments); };
    }, HUD_SEL);
    const before = await page.evaluate(() => window.__qsa);
    const driving = page.evaluate(({frames, hudSel}) => window.__drive({frames, hudSel}), {frames, hudSel: HUD_SEL});
    if (resizeTo) { await page.waitForTimeout(1200); await page.setViewportSize(resizeTo); }
    result = await driving;
    const after = await page.evaluate(() => window.__qsa);

    // Where the labels ended up, and whether they are clear of the HUD.
    result.avoid = await page.evaluate(hudSel => {
      const out = [];
      for (const e of document.querySelectorAll(hudSel)) {
        if (e.hidden || (e.id === 'keys' || e.id === 'padkeys') && !+getComputedStyle(e).opacity) continue;
        const r = e.getBoundingClientRect();
        if (r.width && r.height) out.push([e.id || e.className, r.left, r.top, r.right, r.bottom]);
      }
      return out;
    }, HUD_SEL);
    result.labels = await page.evaluate(() => [...document.getElementById('marks').children].map(e => {
      const r = e.getBoundingClientRect(), t = e.firstElementChild;
      return {cls: e.className, hidden: e.hidden, x: r.left, y: r.top, tag: t && !t.hidden ? (() => { const q = t.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom]; })() : null};
    }));
    result.seen = (await page.evaluate(hudSel => [...document.querySelectorAll(hudSel)].map(e => e.id || e.className), HUD_SEL));
    result.queries = after - before;
  }, opts);
  return result;
}

const scenes = [
  ['rival label, desktop', {options: {scene: 'clash'}}, 420],
  ['target labels, desktop', {options: {scene: 'harbor'}}, 420],
  ['rival label, phone layout', {mobile: true, options: {scene: 'clash'}}, 420],
  ['free rampage, rival switched on', {options: {scene: 'free', riv: true}}, 300],
  ['rival label, window resized mid-run', {options: {scene: 'clash'}}, 300, {width: 900, height: 620}],
];

for (const [label, opts, frames, resizeTo] of scenes) {
  const r = await run(label, opts, frames, resizeTo);
  console.log('--- ' + label + ' ---');
  console.log('  ' + r.frames + ' frames compared against the uncached path, ' + r.churns + ' HUD changes, ' + r.placed + ' labels placed, ' + r.covered + ' pushed clear, ' + r.queries + ' selector matches');
  assert.equal(r.compared, r.frames, label + ': the drive did not run every frame');
  assert(r.placed > 0, label + ': no label was ever placed, so nothing was compared');
  assert(r.churns > 0, label + ': the HUD was never churned');
  assert(r.seen.length >= 5, label + ': the HUD selector matched only ' + r.seen.length + ' nodes, so there were no obstacles to avoid');
  assert.deepEqual(r.mismatches, [], label + ': cached placement differs from the uncached path: ' + JSON.stringify(r.mismatches, null, 1));

  // The selector must no longer be matched once per frame -- the uncached code
  // matched it exactly once per frame there was a label. Six frames is the
  // throttle; the scripted churn legitimately changes the match in between.
  const allowed = Math.ceil(r.frames / 6) + r.churns + 8;
  assert(r.queries <= allowed, label + ': matched the HUD selector ' + r.queries + ' times in ' + r.frames + ' frames, expected at most ' + allowed);
  assert(r.queries < r.frames / 2, label + ': matched the HUD selector ' + r.queries + ' times in ' + r.frames + ' frames, so the cache is not doing anything');

  // And the labels really are clear of the HUD, independent of the reference.
  for (const l of r.labels) {
    if (l.hidden || !l.tag) continue;
    const [x0, y0, x1, y1] = l.tag;
    for (const [name, left, top, right, bottom] of r.avoid) {
      const hit = x0 < right && x1 > left && y0 < bottom && y1 > top;
      assert(!hit, label + ': a distance label landed on ' + name + ': ' + JSON.stringify({label: l, box: [left, top, right, bottom]}));
    }
  }
  console.log('  PASS ' + label);
}
console.log('PASS cached HUD label placement matches the uncached path in every frame');
