import {arrange, keys, powerKeys, move, orientation, readLayout, relative} from './layout-grid.js';

const $=id=>document.getElementById(id);
const storageKey='ruin.layout';
const names=['Pause','Clear view','More','Signature','Special','Action','Vitals','Mission','Timer',
  'Jump / rise','Dive','Shockwave','Power up','Bomb','Earthbreak','Transform','Ascend','Refill'];

function position(element,r){
  if(!r){
    if(!element.hasAttribute('data-placed'))return;
    element.removeAttribute('data-placed');
    for(const k of ['x','y','w','h','k'])element.style.removeProperty('--'+k);
    return;
  }
  element.dataset.placed='';
  const k=r.size/100;
  const vars={x:r.x+'px',y:r.y+'px',w:r.w/k+'px',h:r.h/k+'px',k};
  for(const [key,value] of Object.entries(vars))element.style.setProperty('--'+key,value);
}

export function installLayout(g) {
  const editor=$('layoutEditor'), panel=$('layoutPanel'), strip=$('layoutWidgets'), slider=$('layoutSize');
  const bounds=()=>$('layoutBounds').getBoundingClientRect();
  const targets=[$('phonePause'),$('toggleDisplay'),$('morePowers'),$('tattack'),$('tspecial'),
    $('cue'),document.querySelector('.me'),document.querySelector('.goal'),$('clock'),
    $('liftLabel'),$('diveButton'),...$('powers').children];
  let raw;
  try{raw=localStorage.getItem(storageKey);}catch{ /* session-only fallback */ }
  let saved=readLayout(raw),draft=null,drag=null,selected='attack',tray=false,rects;
  const widgets={};
  const profile=()=>draft[orientation()];

  function apply(){
    const prefs=saved[orientation()];
    const custom=g.phone && Object.keys(prefs).length>0;
    const boxes=custom?arrange(prefs,bounds()):null;
    document.documentElement.toggleAttribute('data-layout',!!boxes);
    keys.forEach((key,i)=>position(targets[i],boxes?.[key]));
  }

  function select(key) {
    selected=key;
    for(const id of keys)widgets[id].setAttribute('aria-pressed',id===key);
    $('layoutSelection').textContent=names[keys.indexOf(key)];
    slider.value=rects[key].size;
    $('layoutValue').textContent=slider.value+'%';
  }
  function draw(){
    rects=arrange(profile(),bounds());
    if(!rects){
      close(false);
      $('layoutStatus').textContent='Enlarge the game window to edit controls.';
      return;
    }
    $('layoutHeading').textContent=orientation()==='portrait'?'Portrait':'Landscape';
    $('layoutLayer').textContent=tray?'Main':'Powers';
    widgets.lift.textContent=g.player.plan.fly?'Rise':'Jump';
    widgets.dive.textContent=g.player.plan.fly?'Dive':'Down';
    for(const key of keys){
      const b=widgets[key],power=powerKeys.includes(key);
      b.hidden=power?!tray:tray&&key==='cue';
      b.disabled=power!==tray;
      position(b,rects[key]);
    }
    select(selected);
  }
  function dock(){
    const next={'center':'top','top':'bottom','bottom':'center'};
    panel.dataset.dock=next[panel.dataset.dock]||'center';
  }
  function uncover(){
    if(!rects)return;
    const r=rects[selected];
    for(let i=0;i<2;i++){
      const b=panel.getBoundingClientRect();
      if(r.x+r.w<=b.left||r.x>=b.right||r.y+r.h<=b.top||r.y>=b.bottom)break;
      dock();
    }
  }
  function stop(){
    if(!drag)return;
    const {id,button}=drag;
    drag=null;
    editor.classList.remove('dragging');
    if(button.hasPointerCapture(id))button.releasePointerCapture(id);
  }
  function resize(){
    stop();
    if(draft && !g.phone)close(false);
    if(draft){draw();uncover();}
    apply();
  }
  function close(commit){
    if(!draft)return;
    stop();
    if(commit){
      saved=draft;
      try{
        localStorage.setItem(storageKey,JSON.stringify(saved));
        $('layoutStatus').textContent='Controls saved in this browser.';
      }catch{
        $('layoutStatus').textContent='Storage unavailable. Layout applies until you reload.';
      }
    }
    draft=null;
    editor.hidden=true;
    $('pause').hidden=g.state!=='pause';
    apply();
    if(g.state==='pause')$('editLayout').focus({preventScroll:true});
  }

  keys.forEach((key,i)=>{
    const button=document.createElement('button');
    button.type='button';
    button.dataset.widget=key;
    button.setAttribute('aria-label',names[i]);
    const icon=targets[i].querySelector('svg');
    if(icon)button.append(icon.cloneNode(true));
    else button.textContent=names[i];
    widgets[key]=button;
    strip.append(button);
    button.onpointerdown=e=>{
      if(drag||e.button!==0||button.disabled)return;
      e.preventDefault();
      select(key);
      button.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,button,x:e.clientX,y:e.clientY,start:rects[key],safe:bounds()};
    };
    button.onpointermove=e=>{
      if(e.pointerId!==drag?.id)return;
      const {x,y,start,safe}=drag;
      if(!drag.current && Math.hypot(e.clientX-x,e.clientY-y)<3)return;
      editor.classList.add('dragging');
      drag.current=move(start,safe,start.x+e.clientX-x,start.y+e.clientY-y);
      position(button,drag.current);
    };
    button.onpointerup=e=>{
      if(e.pointerId!==drag?.id)return;
      if(drag.current)profile()[key]=relative(drag.current,drag.safe);
      stop();draw();uncover();
    };
    button.onlostpointercapture=button.onpointercancel=e=>{
      if(e.pointerId===drag?.id){stop();draw();}
    };
    button.onkeydown=e=>{
      if(e.key==='Enter'||e.key===' '){select(key);return;}
      if(!e.key.startsWith('Arrow'))return;
      e.preventDefault();select(key);
      const r=rects[key],safe=bounds(),d=e.shiftKey?10:3;
      const x=r.x+d*((e.key==='ArrowRight')-(e.key==='ArrowLeft'));
      const y=r.y+d*((e.key==='ArrowDown')-(e.key==='ArrowUp'));
      profile()[key]=relative(move(r,safe,x,y),safe);
      draw();uncover();
    };
  });
  $('editLayout').onclick=()=>{
    if(!g.phone||g.state!=='pause')return;
    draft=readLayout(JSON.stringify(saved));
    $('layoutStatus').textContent='';
    tray=false;selected='attack';
    $('pause').hidden=true;
    editor.hidden=false;
    panel.dataset.dock='center';
    draw();uncover();
    $('layoutSize').focus({preventScroll:true});
  };
  $('movePanel').onclick=dock;
  $('layoutLayer').onclick=()=>{
    stop();tray=!tray;selected=tray?'wave':'attack';draw();uncover();
  };
  slider.oninput=()=>{
    if(!draft||drag)return;
    const r=rects[selected],s=Number(slider.value);
    const w=r.w*s/r.size,h=r.h*s/r.size;
    profile()[selected]=relative({x:r.x+(r.w-w)/2,y:r.y+(r.h-h)/2,w,h,size:s},bounds());
    draw();
  };
  slider.onchange=uncover;
  $('layoutReset').onclick=()=>{stop();draft[orientation()]={};draw();uncover();};
  $('layoutCancel').onclick=()=>close(false);
  $('layoutSave').onclick=()=>close(true);
  addEventListener('keydown',e=>{
    if(!draft)return;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(false);}
    if(e.code==='KeyP')e.stopPropagation();
  },true);
  addEventListener('resize',resize);
  addEventListener('blur',()=>{if(draft){stop();draw();}});
  new ResizeObserver(resize).observe($('layoutBounds'));
  apply();
}
