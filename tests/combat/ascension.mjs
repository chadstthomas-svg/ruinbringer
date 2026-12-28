// Run node tests/combat/ascension.mjs .  Uses the production skeleton and combat update.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as T from 'three';
const root=process.argv[2]||'.', game=k=>import(pathToFileURL(resolve(root,'js',k+'.js')).href);
globalThis.matchMedia=()=>({matches:true});
globalThis.location={search:''};
const {Fighter,Combat}=await game('combat'),{FORMS}=await game('creature'),{rng}=await game('util');
const {loadCast}=await game('cast'),{dropOrb}=await game('rays');
Math.random=rng(1841);
const noop=()=>{},p=(...v)=>new T.Vector3(...v),proxy=o=>new Proxy(o,{get:(o,k)=>o[k]??noop});
const fx=proxy({scene:new T.Group(),orb(){
  const orb=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({uniforms:{uCol:{value:new T.Color()}}}));
  this.scene.add(orb);return orb;
},beam:()=>proxy({o:p(),d:p()})});
function fighter(key,t){
  const world={height:()=>0,sea:()=>false,waterAt:()=>false,damage:()=>0,chunk:noop,crater:noop,slab:noop,scorch:noop,hitProps:noop,rayKind:0,trace:(o,d,l)=>l};
  const G={...Combat,world,scene:new T.Group(),fx,audio:proxy({}),onDown:noop,shake:noop,toast:noop,
    call:noop,shots:[],quakes:[],jobs:[],plumes:[],domes:[],camera:{position:p()},army:{units:[],line:noop},sc:{},
    time:0,slowT:0,stopT:0,armor:1,mash:0,impC:new T.Color(),rushC:new T.Color(),state:'play',flash:0,white:0,impact:noop};
  const f=new Fighter(G,key,{}), F=FORMS[key][t];
  f.form=t;f.size(F.sc);f.body.setForm(t);f.hp0=f.maxHp;f.maxHp=f.hp=f.hp0*(F.hp||1);
  f.spawn(p(),0);G.player=f;G.fighters=[f];
  return f;
}
function advance(f,hz,input) {
  f.G.time+=1/hz;
  f.update(1/hz,{mx:0,mz:0,aim:p(0,36,700),...input});
}
let morphs=0, beams=0, maxGap=0, charge=0, live=0, disposed=0, flights=[];
const keys=Object.keys(FORMS), oldFetch=globalThis.fetch;
for(const key of keys) {
  globalThis.fetch=async url=>new Response(await readFile(url));
  await loadCast(key,'high');
  globalThis.fetch=oldFetch;
  for(let n=1;n<=3;n++)for(const energy of [0,25,50,100])for(const power of [true,false])for(const cooldown of [0,10]){
    const f=fighter(key,n-1);
    f.sinceHit=0; f.hp=100; f.energy=energy; f.surgeCd=cooldown;
    let novas=0; f.nova=()=>novas++; f.transform(n);
    const hz=[30,60,120][(n+energy)%3];
    while(f.morph && f.G.time<4) advance(f,hz,{power});
    assert.ok(f.G.time>=3.3-1e-6&&f.G.time<=3.3+1/hz+1e-6);
    assert.equal(f.form,n);assert.equal(f.energy,100);assert.equal(f.surge,0);
    assert.equal(f.surgeW,0);assert.equal(novas,1);assert.ok(Math.abs(f.hp-(100+.45*f.maxHp))<.01);
    for(let i=0;i<hz;i++)advance(f,hz,{power});
    assert.equal(f.surge>0,power&&cooldown===0);
    let released=0;
    for(const resource of [f.orb.geometry,f.orb.material,...f.body.extras.map(e=>e.customDepthMaterial)])
      resource.addEventListener('dispose',()=>released++);
    f.dispose();dropOrb(f.orb);
    assert.equal(released,2+n);disposed+=released;morphs++;
  }
  for(let tier=0;tier<4;tier++)for(const hz of [30,60,120]){
    const f=fighter(key,tier);
    f.energy=100;
    for(let i=0;i<Math.round(hz*1.15);i++){
      advance(f,hz,{fire:true});
      if(f.charge>0){charge++;maxGap=Math.max(maxGap,f.emit(p()).distanceTo(f.orb.position))}
    }
    assert.ok(f.charge>0);
    for(let i=0;i<hz*.6;i++){
      advance(f,hz,{fire:false,aim:p(i*5,35,700)});
      assert.ok(f.beam);live++;maxGap=Math.max(maxGap,f.emit(p()).distanceTo(f.bm.o));
    }
    f.dispose();beams++;
  }
}
for(const [boss,gmax] of [['city',15],['ridge',207],['fortress',27]])for(const hz of [30,60,120]){
  const f=fighter('astral',1);f.G.world.gmax=gmax;f.G.sc.boss=boss;
  const top=Math.max(boss==='fortress'?280:220,gmax+100);
  f.G.world.height=()=>gmax;
  f.pos.y=gmax;
  for(let i=0;i<60*hz;i++)advance(f,hz,{up:true});
  assert.ok(Math.abs(f.pos.y-top)<.1,[boss,hz,top,f.pos.y].join());
  const y=f.pos.y;advance(f,hz,{down:true});assert.ok(f.pos.y<y);
  for(let i=1;i<hz;i++)advance(f,hz,{down:true});
  flights.push({boss,hz,y:Math.round(y),dive:+(y-f.pos.y).toFixed(1)});
  f.dispose();
}
assert.equal(fx.scene.children.length,0);assert.ok(maxGap<.5,maxGap);
console.log(JSON.stringify({morphs,disposed,beams,maxGap,charge,live,flights}));
