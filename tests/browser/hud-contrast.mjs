// Text on the fight display must read over the brightest thing behind it: pure white.
import {session} from './session.mjs';
import assert from 'node:assert/strict';
await session(async p=>{
  const rows=await p.evaluate(()=>{
    document.getElementById('hud').hidden=false;document.getElementById('menu').hidden=true;
    const $=id=>document.getElementById(id);for(const id of ['combo','rush','cue','toast'])$(id).classList.add('on');
    $('clock').textContent='0:20';$('cue').textContent='T';$('rivalbar').hidden=false;$('toast').innerHTML='<b>A</b><span>b</span>';$('ascend').classList.add('ready');
    const nums=c=>c.match(/[\d.]+/g).map(Number),lum=c=>{const [r,g,b]=c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b};
    const out=[];
    const add=(name,text,box,large)=>{const [r,g,b,a=1]=nums(getComputedStyle(box).backgroundColor),bg=[r,g,b].map(v=>v*a+255*(1-a)),x=lum(nums(getComputedStyle(text).color)),y=lum(bg);out.push([name,+((Math.max(x,y)+.05)/(Math.min(x,y)+.05)).toFixed(2),large?3:4.5])};
    add('goal',$('obj'),document.querySelector('.goal'));add('money',$('dmg'),document.querySelector('.goal'));add('clock',$('clock'),$('clock'),true);
    $('clock').classList.add('low');add('clock low',$('clock'),$('clock'),true);add('rival',$('rname'),$('rivalbar'));
    add('fighter',$('who'),document.querySelector('.me'));add('power',$('pl'),document.querySelector('.me'));add('ascend',$('rgt'),document.querySelector('.me'));
    add('chain',$('combon'),$('combo'),true);add('chain label',$('combo').lastElementChild,$('combo'));add('rush',$('rusht'),$('rush'));add('cue',$('cue'),$('cue'),true);
    add('toast',$('toast').firstElementChild,$('toast').firstElementChild,true);add('toast line',$('toast').lastElementChild,$('toast').lastElementChild);
    return out;
  });
  for(const [name,ratio,need] of rows)assert(ratio>=need,`${name} ${ratio}:1, needs ${need}`);
  console.log('PASS display text over white',JSON.stringify(rows));
});
