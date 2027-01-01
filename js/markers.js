// Preserve the projected anchor. Allow distance labels to move around text.
import {Vector3} from 'three';

const point = new Vector3(), head = new Vector3();
const room = (a,b)=>a.x+31<b.left || a.x-31>b.right || a.y+13<b.top || a.y-13>b.bottom;
const clamp = (n,lo,hi)=>Math.max(lo,Math.min(hi,n));

// The HUD boxes a distance label has to keep clear of. index.html builds every one
// of these nodes once and nothing ever adds another, so the set that can match is
// a fixed pool: what moves frame to frame is which of them are on screen, and that
// turns on their class, their hidden flag and layout.js's data-placed attribute.
const HUD = '#hud .goal,#clock,#rivalbar,#ring,#toast.on,#combo.on,#rush.on,#cue.on,.me,#tech,#clash,#keys,#padkeys,#phoneTools,#morePowers,.altitude,#powers,#tech>[data-placed],#phoneTools>[data-placed],#powers:not([hidden])>[data-placed]';
// The same nodes with the states the selector tests taken out, so one query finds
// every element that could ever match whether it is on screen or not.
const POOL = '#hud .goal,#clock,#rivalbar,#ring,#toast,#combo,#rush,#cue,.me,#tech,#clash,#keys,#padkeys,#phoneTools,#morePowers,.altitude,#powers,#tech>*,#phoneTools>*,#powers>*';
// Re-match HUD at least this often, whatever the pool says: ten selector queries a
// second at 60 Hz where there used to be sixty. Anything the stamp below cannot see,
// such as a node inserted deeper in #hud than its direct children, lands within this
// many frames.
const REFRESH = 6;

let pool = null, hit = null, stamp = '', wait = 0;

// Every input the HUD selector tests -- the class and hidden state of the pool, the
// data-placed flag, and the number of children #hud has -- plus the viewport, which
// decides whether any of it has a box at all. Property reads only: no selector is
// matched here and no layout is forced.
function hudStamp() {
  let s = document.getElementById('hud').childElementCount + '|' + innerWidth + '|' + innerHeight;
  for (const e of pool) s += '\n' + (e.hidden ? 1 : 0) + e.className + e.childElementCount + (e.dataset.placed === undefined ? '' : '+');
  return s;
}

function blocked() {
  // Matching the selector was 0.14-0.20 ms of the 0.15-0.21 ms this whole call cost,
  // and it cost the same whether or not layout was clean, so it was selector matching
  // and not the forced layout it looked like. Keep the matched nodes instead and
  // re-match only when something that can change the match has changed, or the
  // throttle runs out. The rects below are still read every frame: measured at
  // 0.007-0.010 ms they are cheaper than any change test that would let us skip them.
  if (!pool || !pool.length || !pool[0].isConnected) pool = document.querySelectorAll(POOL);
  const s = hudStamp();
  if (!hit || s !== stamp || --wait <= 0) {
    hit = document.querySelectorAll(HUD);
    stamp = s;
    wait = REFRESH;
  }
  const areas = [];
  for (const element of hit) {
    if (element.hidden || (element.id === 'keys' || element.id === 'padkeys') && !+getComputedStyle(element).opacity) continue;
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

export function markers(g) {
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
      // A double chevron follows the animated head in every form, even on
      // rigs with no baked shoulder badge. Reserve the crown for the King.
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
    e.className = (m[3]?'sm ':'')+(rival?'rival ':'')+(rival&&g.track?'held ':'')+(off?'off ':'')+(covered?'covered':'');
    e.style.transform = 'translate('+x+'px,'+y+'px)';
    const tag=e.firstElementChild, p=!m[3] && place(areas,x,y,rival && covered);
    tag.hidden = !p;
    if (rival) {
      // If the true anchor lands on text or a face, the arrow rides above
      // the label and points back to it. Keep offscreen bearings readable.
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
}
