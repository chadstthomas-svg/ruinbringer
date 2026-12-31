// The street-light map is rebaked only around what fell. It has to match a full
// bake byte for byte, and the full bake has to match the original formula.
//   node tests/lighting-bake.mjs <checkout>
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root=process.argv[2]||'.', src=readFileSync(resolve(root,'js/lighting.js'),'utf8');
const body=src.slice(src.indexOf('const N = 128')).replaceAll('export class','class');
const THREE={DataTexture:class{dispose(){}},LinearFilter:1};
const StreetLight=new Function('THREE','U',body+'\nreturn StreetLight;')(THREE,{});

const N=128,HALF=640,STEP=10,DIRS=Array.from({length:12},(_,i)=>[Math.cos(i*Math.PI/6+.13),Math.sin(i*Math.PI/6+.13)]);
function original(h) {
  const d=new Uint8Array(N*N*4);
  for(let z=0;z<N;z++)for(let x=0;x<N;x++){
    let open=0,tall=0,w=0;
    for(const [cx,cz] of DIRS){let m=0,top=0;for(let s=1;s<10;s++){const i=Math.round(x+cx*s),k=Math.round(z+cz*s);if(i<0||k<0||i>=N||k>=N)break;const q=h[k*N+i],e=q/(s*STEP);if(e>m){m=e;top=q;}}const c=1/(1+m*m);open+=c;tall+=top*(1-c);w+=1-c;}
    const o=(z*N+x)*4;d[o]=open/DIRS.length*255;d[o+1]=Math.min(255,w>0?tall/w:0);d[o+3]=255;
  }
  return d;
}
let seed=9;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
const buildings=Array.from({length:240},()=>({down:false,vols:[{alive:10,n0:10,x:(rnd()-.5)*1300,z:(rnd()-.5)*1300,W:15+rnd()*50,D:15+rnd()*50,y:0,H:10+rnd()*140}]}));
const W={kind:'city',buildings,levelled:0}, L=new StreetLight(W);
assert.deepEqual(L.d,original(L.h),'the first bake differs from the original formula');
let frames=0,cells=0;const bake=L.bake;L.bake=function(a,b,xa,xb){cells+=(b-a)*(xb-xa);return bake.call(this,a,b,xa,xb);};
for(let n=0;n<40;n++){
  const fall=1+(n%3);for(let i=0;i<fall;i++){buildings[n*5+i].down=true;W.levelled++;}
  if(n%7===0){L.step();L.step();buildings[200+n%30].down=true;W.levelled++;} // one more falls mid-bake
  for(let i=0;i<40;i++){L.step();frames++;}
  assert.deepEqual(L.d,original(L.h),'collapse '+n+' left a stale patch');
}
assert(cells<40*N*N*.6,'a collapse still rebakes most of the map: '+cells);
console.log(`PASS street light: 40 collapses identical to a full bake, ${(cells/(40*N*N)*100).toFixed(0)}% of the cells`);
