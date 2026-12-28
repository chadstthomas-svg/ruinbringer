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
  if(key==='Space')g.phoneRecover=false;
}

function powers(g,open=false) {
  // A second finger can close the tray before a held action is released.
  if(!open)for(const id of g.phoneHold.keys())cancelHold(g,id);
  $('powers').hidden=!open;
  $('morePowers').setAttribute('aria-expanded',open);
}

export function toggleDisplay(g) {
  const hidden=$('hud').classList.toggle('off');
  powers(g);
  $('toggleDisplay').setAttribute('aria-pressed',hidden);
  $('toggleDisplay').setAttribute('aria-label',hidden?'Show display':'Hide display');
}

export function phoneHud(g,action) {
  const p=g.player, cue=$('cue');
  if(cue.dataset.action!==action)cue.dataset.action=action;
  $('morePowers').classList.toggle('ready',p.ripe || p.rage>=100);
}

export function installPhone(g,canvas,opt,pause) {
  g.gestures=gestures(g,canvas,opt);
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
    if(g.state==='play' && !g.phoneHold.size)powers(g);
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
      if(b.dataset.action==='KeyT') b.disabled=!p.ripe && !(g.prac && p.form<3);
      if(b.dataset.action==='KeyR') b.disabled=p.rage<100;
    }
    set('liftLabel',p.plan.fly?'Rise':'Jump');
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
      if(k==='Space')g.phoneRecover=true;
    };
    button.onpointerup=e=>g.phoneHold.delete(e.pointerId);
    button.onlostpointercapture=button.onpointercancel=e=>cancelHold(g,e.pointerId);
  }
  g.screenChanged=id=>{
    powers(g);
    if(id!=='help' && id!=='ups')pane();
    if(id==='pause' && g.phone){
      set('battleStats',$('who').textContent+' · Power '+$('pl').textContent+' · '+$('dmg').textContent);
      set('battleDetails',[$('obj').textContent,$('rivalbar').hidden?'':$('rsub').textContent,
        $('tech').hidden || g.prac?'':$('tnote').textContent].filter(Boolean).join(' · '));
    }
  };

  // Detect a small touch viewport, including a paired mouse or gamepad.
  // Browser chrome changes height frequently, so only cancel on rotation or mode changes.
  const coarse=matchMedia('(any-pointer: coarse)');
  let vertical;
  function layout(){
    const upright=innerWidth<=innerHeight;
    const phone=(coarse.matches||navigator.maxTouchPoints>0) && Math.min(innerWidth,innerHeight)<=560;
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
  installLayout(g);
}
