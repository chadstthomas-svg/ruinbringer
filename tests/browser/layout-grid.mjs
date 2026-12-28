// Fast geometry checks. The browser test covers the real DOM and input.
import assert from 'node:assert/strict';
import {keys,powerKeys,arrange,readLayout} from '../../js/layout-grid.js';

for(const bad of ['',null,'{}','{"version":2}','{"version":1,"portrait":{"attack":null,"bomb":{"u":false,"v":1,"size":100}}}']){
  assert.deepEqual(readLayout(bad),{version:1,portrait:{},landscape:{}});
}
let seed=13,count=0;
function rand(){seed=seed*16807%2147483647;return seed/2147483647;}
for(const [w,h] of [[915,375],[412,846],[780,320],[360,740],[640,300],[320,690]]){
  Object.assign(globalThis,{innerWidth:w,innerHeight:h});
  const safe={x:10,y:7,left:10,top:7,right:w-10,bottom:h-9,width:w-20,height:h-16};
  for(let i=0;i<=480;i++){
    const profile=Object.fromEntries(keys.filter(()=>rand()<i/480).map(key=>
      [key,{u:rand(),v:rand(),size:75+Math.round(rand()*17)*5}]));
    const boxes=arrange(profile,safe);
    for(const k of keys){
      const a=boxes[k];
      assert.ok(a.x>9.99 && a.y>6.99 && a.x+a.w<w-9.99 && a.y+a.h<h-8.99,k+' outside safe area');
      for(const j of keys.slice(0,keys.indexOf(k))){
        if(j==='cue'&&powerKeys.includes(k))continue; // hidden while the tray is open
        const b=boxes[j];
        assert.ok(a.x+a.w<=b.x+.1||a.y+a.h<=b.y+.1||b.x+b.w<=a.x+.1||b.y+b.h<=a.y+.1,k+' overlaps '+j);
      }
    }
    count++;
  }
}
console.log('PASS malformed storage and',count,'mobile layouts');
