// Fractions of available travel keep controls at the same edge when browser
// bars, safe areas or the screen size change. No device pixels are stored.
export const mainKeys=['pause','eye','more','attack','special','cue','vitals','goal','timer','lift','dive'];
export const powerKeys=['wave','power','bomb','earth','transform','ascend','refill'];
export const keys=[...mainKeys,...powerKeys];
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
export const orientation=()=>innerWidth<=innerHeight?'portrait':'landscape';

export function readLayout(raw) {
  const clean={version:1,portrait:{},landscape:{}};
  let value;
  try { value=JSON.parse(raw); } catch {return clean;}
  if(value?.version!==1)return clean;
  for(const dir of ['portrait','landscape'])for(const key of keys){
    const v=value[dir]?.[key];
    if(!v || ![v.u,v.v,v.size].every(Number.isFinite))continue;
    clean[dir][key]={u:clamp(v.u,0,1),v:clamp(v.v,0,1),size:clamp(Math.round(v.size/5)*5,75,160)};
  }
  return clean;
}

function defaults(W,H) {
  const stats=Math.min(178,innerWidth*.32);
  const move=Math.max(44,Math.min(232,W-stats-55)/2-2);
  const goal=Math.min(orientation()==='portrait'?220:innerWidth*.26,W-152);
  // [left, top, width, height] inside the safe rectangle.
  const boxes={
    pause:[W-44,0,44,44],eye:[W-90,0,44,44],more:[W-44,H-44,44,44],
    attack:[W-52-2*move,H-44,move,44],special:[W-48-move,H-44,move,44],
    lift:[W-52,H-98,52,48],dive:[W-108,H-98,52,48],
    cue:[W-220,H-96,106,44],vitals:[0,H-44,stats,44],
    // The timer is 44 tall like every other target, and shares the top edge with
    // pause and eye: starting at y 4 would put it into the rival bar below.
    goal:[0,4,goal,39],timer:[W-150,0,54,44]
  };
  const width=Math.min(90,(W-18)/3);
  powerKeys.forEach((name,i)=>{
    boxes[name]=[W-5-3*width-8+i%3*(width+4),H-199+Math.floor(i/3)*48,width,44];
  });
  return boxes;
}

export function relative(r,safe){
  return {u:clamp((r.x-safe.x)/Math.max(1,safe.width-r.w),0,1),
    v:clamp((r.y-safe.y)/Math.max(1,safe.height-r.h),0,1),size:r.size};
}

export function move(r,safe,x,y) {
  return {...r,x:clamp(x,safe.left,safe.right-r.w),y:clamp(y,safe.top,safe.bottom-r.h)};
}

const free=(r,used)=>used.every(b=>r.x+r.w+1.5<=b.x||b.x+b.w+1.5<=r.x||r.y+r.h+1.5<=b.y||b.y+b.h+1.5<=r.y);
function nearest(r,safe,used) {
  if(free(r,used))return r;
  const xs=[r.x,safe.left,safe.right-r.w], ys=[r.y,safe.top,safe.bottom-r.h];
  for(const b of used){
    xs.push(b.x-r.w-2,b.x+b.w+2);
    ys.push(b.y-r.h-2,b.y+b.h+2);
  }
  let best=null,dist=Infinity;
  for(const x of xs)for(const y of ys){
    if(x<safe.left||x+r.w>safe.right||y<safe.top||y+r.h>safe.bottom)continue;
    const d=(x-r.x)**2+(y-r.y)**2;
    if(d<dist && free({...r,x,y},used)){best={...r,x,y};dist=d;}
  }
  return best;
}

export function arrange(profile,safe) {
  const base=defaults(safe.width,safe.height), result={};
  function place(group,used,maxSize) {
    // Prioritise customised positions. On an exceptionally crowded screen,
    // locally reduce a control before allowing two targets to share a spot.
    const order=group.slice().sort((a,b)=>Number(!!profile[b])-Number(!!profile[a]));
    for(const key of order){
      const [x,y,width,height]=base[key],pref=profile[key];
      const u=pref?.u??x/Math.max(1,safe.width-width),v=pref?.v??y/Math.max(1,safe.height-height);
      for(let size=Math.min(maxSize,pref?.size??100);size>=75;size-=5){
        const w=width*size/100,h=height*size/100;
        const r=move({w,h,size},safe,safe.x+(safe.width-w)*u,safe.y+(safe.height-h)*v);
        const spot=nearest(r,safe,used);
        if(spot){result[key]=spot;used.push(spot);break;}
        if(size===75)return false;
      }
    }
    return true;
  }
  // The tray replaces the action prompt, leaving pause, close and moves free.
  for(const limit of [160,110,85,75]){
    if(place(mainKeys,[],limit) && place(powerKeys,mainKeys.filter(k=>k!=='cue').map(k=>result[k]),limit))return result;
  }
  // A very short window can lack space even at minimum size. Keep the
  // built-in controls reachable and leave the user's stored positions intact.
  return null;
}
