import assert from 'node:assert/strict';
import {Pad,ACTIONS,bindings} from '../../js/pad.js';
const def=Object.fromEntries(ACTIONS.map(([key,,b])=>[key,b]));
const legacy=Object.fromEntries(Object.entries(def).slice(0,13));
const p={index:0,id:'Standard',connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false}))};
let active=[p];
Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>active});
for(const [id,key] of [['melee',14],['fire',15]]) {
  let saved={v:2,map:{...legacy,[id]:key},names:'sony',rumble:false};
  for(let round=0;round<2;round++){
    const pad=new Pad(saved,v=>saved=v);
    pad.poll(.02);
    assert.equal(saved.v,3);
    assert.equal(pad.map[id],key);
    assert.equal(pad.style,'sony');
    assert(!pad.rumbleOn);
    assert.equal(new Set(Object.values(pad.map)).size,15);
    for(const [action,b] of Object.entries(pad.map)) {
      p.buttons[b].pressed=true;
      pad.poll(.02);
      assert.deepEqual(Object.keys(pad.hit).filter(k=>pad.hit[k]),[action]);
      pad.releaseFirst();
      pad.poll(.02);
      assert(!pad.held[action]);
      p.buttons[b].pressed=false;
      pad.poll(.02);
    }
    pad.wait='fire';active=[];pad.poll(.02);
    assert(pad.lost&&!pad.wait&&!pad.b);
    active=[p];pad.poll(.02);
    assert.equal(pad.map[id],key);
    if(round===1){pad.reset();assert.deepEqual(pad.map,def)}
  }
}
const short=Object.values(bindings(def,10));
assert.equal(short.filter(x=>x<0).length,5);
assert.equal(new Set(short).size,11);
console.log('PASS 60 distinct actions, reconnect, migration, reset and short pads');
