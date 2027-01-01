import { gestures } from './gestures.js';
import { installLayout } from './layout.js';

const $=id=>document.getElementById(id);
const set=(id,text)=>{const el=$(id);if(el.textContent!==text)el.textContent=text;};
const choices=()=>document.querySelectorAll('#phoneChoices button');
function pane(id='') {
  $('menu').dataset.pane=id;
  for(const button of choices()) button.setAttribute('aria-expanded',button.getAttribute('aria-controls')===id);
  if(id) $(id).scrollTop=0;
}

export function phoneSummary(fighter,campaign,mission) {
  set('pickedFighter',fighter);
  set('pickedMode',campaign?'Campaign':'Single missions');
  set('pickedMission',mission||'Choose mission');
}

function cancelHold(g,id) {
  const key=g.phoneHold.get(id);
  if(!g.phoneHold.delete(id))return;
  if(key==='KeyF')g.player.bomb=0;
  if(key==='KeyG')g.player.deep=0;
}

function movementLabels(g) {
  const flies=g.player.plan.fly;
  set('liftLabel',flies?'Rise':'Jump');
  set('diveButton',flies?'Dive':'Down');
  // Ground fighters only use Down as a strike / throw modifier.
  const hidden=!flies && $('powers').hidden;
  const dive=$('diveButton');
  if(dive.hidden!==hidden){
    if(hidden && dive.classList.contains('held'))g.altitude.cancel();
    dive.hidden=hidden;
  }
}

// Keep the vertical thumb independent of the steering and aiming fingers.
// Input is expressed through the same up/down flags as Space and C.
function altitude(g) {
  const lift=$('liftLabel'), dive=$('diveButton');
  let owner=null, direction=0, remaining=0;
  function engage(button) {
    direction=button===lift?1:-1;
    // Even a complete tap between two frames registers. Give hovering
    // fighters a small useful step without extending a sustained press.
    remaining=g.player.plan.fly && !g.player.fling ? .14 : Number.EPSILON;
    lift.classList.toggle('held',direction>0);
    dive.classList.toggle('held',direction<0);
  }
  function release(cancelled) {
    owner=null;
    if(cancelled)remaining=0;
    lift.classList.remove('held');
    dive.classList.remove('held');
  }
  for(const button of [lift,dive]){
    button.onpointerdown=e=>{
      if(owner!==null || e.button!==0 || g.state!=='play' || g.loading || g.outcome)return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      owner=e.pointerId;
      engage(button);
    };
    button.onpointermove=e=>{
      if(e.pointerId!==owner)return;
      const other=direction>0?dive:lift;
      if(!other.hidden && document.elementFromPoint(e.clientX,e.clientY)===other)engage(other);
    };
    button.onpointerup=e=>{if(e.pointerId===owner)release(false);};
    button.onpointercancel=button.onlostpointercapture=e=>{if(e.pointerId===owner)release(true);};
    button.onclick=e=>{
      if(e.detail===0 && owner===null && g.state==='play'){engage(button);release(false);}
    };
  }
  return {
    cancel:()=>release(true),
    read(dt=1/60){
      if(owner===null && remaining<=0)return 0;
      remaining=Math.max(0,remaining-dt);
      return direction;
    }
  };
}

function powers(g,open=false) {
  // A second finger can close the tray before a held action is released.
  if(!open)for(const id of g.phoneHold.keys())cancelHold(g,id);
  $('powers').hidden=!open;
  $('morePowers').setAttribute('aria-expanded',open);
  if(g.phone && g.player)movementLabels(g);
}

export function toggleDisplay(g) {
  const hidden=$('hud').classList.toggle('off');
  g.altitude.cancel();
  powers(g);
  $('toggleDisplay').setAttribute('aria-pressed',hidden);
  $('toggleDisplay').setAttribute('aria-label',hidden?'Show display':'Hide display');
}

export function phoneHud(g,action) {
  const p=g.player, cue=$('cue');
  movementLabels(g);
  if(cue.dataset.action!==action)cue.dataset.action=action;
  $('morePowers').classList.toggle('ready',p.ripe || p.rage>=100);
}

export function installPhone(g,canvas,opt,pause) {
  g.gestures=gestures(g,canvas,opt);
  g.altitude=altitude(g);
  g.phoneHold=new Map();
  const hud=$('hud'), menu=$('menu'), more=$('morePowers');
  const sizes=document.querySelectorAll('.fullscreen');
  function screenSize(){
    for(const button of sizes){
      button.hidden=!g.phone || !document.fullscreenEnabled;
      button.textContent=document.fullscreenElement?'Exit full screen':'Full screen';
    }
  }
  for(const button of sizes)button.onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{button.textContent='Full screen unavailable';}
  };
  document.addEventListener('fullscreenchange',screenSize);
  const use=code=>{
    if(!g.phone || g.state!=='play' || g.loading || !code || hud.classList.contains('off'))return;
    powers(g);
    if(code==='Space') g.phoneRecover=true;
    else g.edge[code]=true;
  };
  const press=(element,callback)=>{
    element.onclick=callback;
    if(element.tagName!=='BUTTON')element.onkeydown=e=>{
      if(g.phone && !e.repeat && ['Enter','Space'].includes(e.code)){
        e.preventDefault();e.stopPropagation();callback();
      }
    };
  };
  for(const button of choices())button.onclick=()=>{
    const id=button.getAttribute('aria-controls');
    pane(menu.dataset.pane===id?'':id);
  };
  canvas.addEventListener('pointerdown',()=>{
    if(!g.phone)return;
    if(g.state==='menu')pane();
    if(g.state==='play' && !g.phoneHold.size && !$('diveButton').classList.contains('held'))powers(g);
  });
  $('toggleDisplay').onclick=()=>toggleDisplay(g);
  $('phonePause').onclick=pause;
  press($('tattack'),()=>use('KeyZ'));
  press($('tspecial'),()=>use('KeyX'));
  press($('cue'),()=>use($('cue').dataset.action));
  more.onclick=()=>{
    const p=g.player;
    for(const b of $('powers').querySelectorAll('[data-action]')) {
      if(b.dataset.action==='KeyY') b.hidden=!g.prac;
      if(b.dataset.action==='Tab') {b.hidden=!g.rival||g.rival.dead;b.textContent=g.track?'Let go':'Lock on';b.setAttribute('aria-pressed',!!g.track);}
      if(b.dataset.action==='KeyT') b.disabled=!p.ripe && !(g.prac && p.form<3);
      if(b.dataset.action==='KeyR') b.disabled=p.rage<100;
    }
    powers(g,$('powers').hidden);
  };
  for(const button of $('powers').children) {
    if(button.dataset.action){button.onclick=()=>use(button.dataset.action);continue;}
    const k=button.dataset.hold;
    button.onpointerdown=e=>{
      if(g.state!=='play'||!g.phone)return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      g.phoneHold.set(e.pointerId,k);
    };
    button.onpointerup=e=>g.phoneHold.delete(e.pointerId);
    button.onlostpointercapture=button.onpointercancel=e=>cancelHold(g,e.pointerId);
  }
  g.screenChanged=id=>{
    powers(g);
    if(id!=='help' && id!=='ups')pane();
    if(id==='pause' && g.phone){
      set('flightHint',g.player.plan.fly?'Hold Rise to climb or Dive to descend. Slide between them to reverse. Release to hover.':'Tap Jump to leap while moving. Use Down under + with a strike to slam.');
      set('battleStats',$('who').textContent+' · Power '+$('pl').textContent+' · '+$('dmg').textContent);
      set('battleDetails',[$('obj').textContent,$('rivalbar').hidden?'':$('rsub').textContent,
        $('tech').hidden || g.prac?'':$('tnote').textContent].filter(Boolean).join(' · '));
    }
  };

  // Detect a small touch viewport, including a paired mouse or gamepad, and any
  // size of screen whose main pointer is a finger. A touch laptop has a trackpad
  // first, so it keeps the desktop layout.
  // Browser chrome changes height frequently, so only cancel on rotation or mode changes.
  const coarse=matchMedia('(any-pointer: coarse)'), finger=matchMedia('(hover: none) and (pointer: coarse)');
  let vertical;
  function layout(){
    const upright=innerWidth<=innerHeight;
    const phone=(coarse.matches||navigator.maxTouchPoints>0) && (finger.matches || Math.min(innerWidth,innerHeight)<=560);
    if(g.phone===phone && upright===vertical)return;
    if(g.phone||phone){
      if(g.state==='play')g.cancelInput();
      powers(g);pane();
    }
    vertical=upright;g.phone=phone;
    document.documentElement.classList.toggle('phone',phone);
    screenSize();
    for(const el of [$('tattack'),$('tspecial'),$('cue')]){
      if(phone){el.setAttribute('role','button');el.tabIndex=0;}
      else {el.removeAttribute('role');el.removeAttribute('tabindex');}
      el._v=null;
    }
    $('clasht')._v=null;
  }
  layout();
  addEventListener('resize',layout);
  coarse.addEventListener('change',layout);
  finger.addEventListener('change',layout);
  installLayout(g);
}
