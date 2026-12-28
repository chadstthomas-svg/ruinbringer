// Run with Node 26.15, three@0.186.1 and jolt-physics@1.0.0.
// node prop-gate.mjs <trusted checkout with street assets> [--record]
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import * as T from 'three';
import {toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';

const root=process.argv[2],dir=dirname(fileURLToPath(import.meta.url));
if (!root) throw Error('Provide a trusted game checkout');
const file=(...parts)=>pathToFileURL(resolve(...parts)).href;
const jolt=file(process.env.RUIN_JOLT_FILE||resolve(dir,'node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js'));
const three=import.meta.resolve('three');
registerHooks({resolve(s,c,n){
  const url=s==='three'?three:s.startsWith('three/addons/')?new URL('../examples/jsm/'+s.slice(13),three).href:
    s.startsWith('https://cdn.jsdelivr.net/npm/jolt-physics@1.0.0/')?jolt:null;
  return url?{url,shortCircuit:true}:n(s,c);
}});
globalThis.location={search:''};
const load=name=>import(file(root,'js',name+'.js'));
const {World}=await load('destruct'),{Under}=await load('underground'),{rng}=await load('util');
const {loadJolt,joltInfo}=await load('physics'),model=await load('models'),{KIT}=await load('real');
assert(await loadJolt());
Math.random=rng(743);
const q={debris:450,slabs:60,phys:130}, v=(...a)=>new T.Vector3(...a);
const world=()=>{const w=new World(new T.Scene(),q);w.kind='city';return w};
const rows=[], check=(name,pass,metrics={})=>rows.push({name,pass:!!pass,...metrics});
const tick=(w,n)=>{for(let i=0;i<n;i++)w.update(1/60)};
const near=(a,b)=>Math.abs(a-b)<.001;
const mock=w=>{
  const data={dust:[],boom:[],smoke:[],sparks:[],bits:[]};
  w.fx={add(...a){data.bits.push(a)},dust(p){data.dust.push(p.toArray())},
    boom(p){data.boom.push(p.toArray())},smoke(p){data.smoke.push(p.toArray())},sparks(p){data.sparks.push(p.toArray())}};
  return data;
};
const specs={
  tree:[()=>model.treeGeo(rng(42)),1.1,5,1.1,.35],
  lamp:[model.lampGeo,.3,8,.3,.3], signal:[model.signalGeo,.3,6,.3,.4],
  hydrant:[model.hydrantGeo,.5,1.2,.5,.2], bench:[model.benchGeo,1.8,.9,.5,.1],
  rock:[()=>model.rockGeo(0x9a8468),2.2,1.6,2.2,6],
  shard:[()=>model.shardGeo(0x14806f,.3),1.6,4,1.6,2]
};
function stock(w,key,x=6,z=2) {
  const [geo,width,h,l,m]=specs[key];
  w.propSet(key,geo(),[{x,z}],{body:{k:'box',w:width,h,l,m},mat:{glow:key==='lamp'||key==='signal'}});
  return w.props.at(-1);
}
const run=(rigid,w)=>{if(rigid)w.startPhysics()};
const speed=p=>p.h?.b.GetLinearVelocity().GetY() ?? p.v?.[1] ?? 0;
for (const rigid of [false,true]) {
  const solver=rigid?'Jolt':'fallback';
  for(const y of [-10,0,20,46])for(const r of [4,6,8]){
    const w=world();
    w.paint(0,0,100,(o,d,i)=>{w.gd[o]=y+(i-161)*.05});
    const p=stock(w,'bench'),fx=mock(w);
    run(rigid,w);
    const drawn=p.mesh.M[13], initial=p.y;
    w.hitProps(v(6,drawn+2,2),r,null,80);
    const launched=speed(p);
    tick(w,4);
    check('hillside launch',near(drawn,y)&&near(initial,drawn)&&launched>0&&
      p.y>drawn&&near(p.y,p.mesh.M[13])&&near(fx.dust[0]?.[1],drawn+.1),
      {solver,y,r,drawn,initial,launched,actual:p.y,dust:fx.dust[0]?.[1]});
    w.dispose();
  }
  for (const key of Object.keys(specs)){
    const w=world(),p=stock(w,key),fx=mock(w),metrics={key,solver};
    run(rigid,w);
    const rooted=!['bench','rock'].includes(key);
    w.hitProps(v(0,2,2),12,null,1);
    tick(w,5);
    if (rooted) {
      check('graze leaves root planted',near(p.y,0)&&near(p.x,6)&&!p.struck&&!p.released&&!w.killedProps&&
        (!p.h||!p.h.b.IsActive()),metrics);
      if (['lamp','signal','tree'].includes(key)) {
        const bend=p.mesh.M[4];
        tick(w,55);
        check('sways then settles',bend>.005&&near(p.mesh.M[4],0),{...metrics,bend});
      }
    }
    w.hitProps(v(0,2,2),12,null,80);
    const launch=speed(p), start=p.mesh.M[13];
    tick(w,8);
    check('heavy release',p.released&&w.killedProps===1&&launch>0&&
      (p.x>6||p.y>start)&&near(p.y,p.mesh.M[13]),{...metrics,launch,y:p.y});
    if(key==='tree'){
      check('leaves follow impulse',fx.bits.length>=8&&fx.bits.every(x=>x[4]>0),{...metrics,bits:fx.bits.length});
      const trunk=specs.tree[2],g=p.mesh.geo;
      g.computeBoundingBox();
      check('decorative canopy extends above trunk',g.boundingBox.max.y>trunk&&
        (!p.h||p.h.half===trunk/2),{...metrics,trunk,canopy:g.boundingBox.max.y});
    }
    if (key==='lamp'||key==='signal')
      check('cable snapped and bent post',fx.sparks.length===1&&p.mesh.dents?.[3]<0&&p.mesh.C?.[0]<.2,metrics);
    if (key==='rock'||key==='shard')
      check('rolling and chipping',launch<3&&fx.bits.length>0&&Math.abs(p.v[5])>1,{...metrics,launch,bits:fx.bits.length});
    if (key==='bench') {
      tick(w,100);
      check('first scrape',fx.dust.length>=2,{...metrics,bursts:fx.dust.length});
    }
    const prior=w.killedProps, particles=fx.sparks.length;
    w.hitProps(v(p.x,p.y,p.z),5,null,80);
    check('repeat contact pays once',prior===1&&w.killedProps===1&&fx.sparks.length===particles,metrics);
    if (['lamp','signal','hydrant','tree'].includes(key))
      check('one base remains at original site',w.bases?.mesh.count===1&&w.bases.slots[0].x===6,metrics);
    w.dispose();
  }
  {
    const w=world();
    w.paint(0,0,80,(o,d,i)=>{w.gd[o]=(161-i)*.18});
    const p=stock(w,'hydrant');
    w.under=new Under(w,{},rng(32),q); run(rigid,w);
    w.hitProps(v(0,2,2),12,null,1);const weak=w.under.leaks.length;
    w.hitProps(v(0,2,2),12,null,80);w.hitProps(v(0,2,2),12,null,80);
    tick(w,60);
    const f=w.under.flow, leak=w.under.leaks[0], centre=f.cell(6,2);
    check('one leak at the broken hydrant',!weak&&w.under.leaks.length===1&&leak.x===6&&leak.z===2&&
      Math.hypot(p.x-6,p.y,p.z-2)>1,{solver,weak,count:w.under.leaks.length,volume:f.vol});
    check('wet street drains downhill',f.vol>12&&f.d[centre+1]>f.d[centre-1]&&f.px[centre*4+3]>0,
      {solver,up:f.d[centre-1],down:f.d[centre+1]});
    w.dispose();
  }
  {
    const w=world();
    w.propSet('manhole',model.coverGeo(),[{x:6,z:2}],{body:{k:'tube',h:.16,r:.76,m:.12}});
    const p=w.props[0]; w.under=new Under(w,{},rng(45),q); run(rigid,w);
    w.hitProps(v(0,2,2),12,null,1);
    const weak=speed(p);
    w.under.blowCovers(0,2,10,1);w.under.blowCovers(0,2,10,1);
    tick(w,20);
    check('pressure lifts a single lid',weak===0 && p.y>1&&w.under.leaks.length===1,
      {solver,weak,lift:p.y,leaks:w.under.leaks.length});
    w.dispose();
  }
  {
    const w=world(),p=stock(w,'tree');
    run(rigid,w);
    w.crater(6,2,8,.4);tick(w,3);
    const nearRoot=p.y,bed=w.height(6,2);
    w.crater(6,2,10,4);tick(w,4);
    check('shallow support moves then deep cut uproots',near(nearRoot,bed)&&bed<-.18&&p.released&&!w.killedProps,
      {solver,nearRoot,bed,newHeight:w.height(6,2)});
    w.dispose();
  }
}

// Decode the same quantized meshes as real.street(). GPU draw tests are
// separate. Here, verify each bucket's compacted buffer for two copies.
const kit=JSON.parse(readFileSync(resolve(root,'street/props.json'),'utf8'));
const buffer=Uint8Array.from(atob(kit.data),c=>c.charCodeAt(0)).buffer;
const atlas=new T.Texture();
function decode(k) {
  const [o,n,ni,scale,dimensions]=kit.parts[k];
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(Float32Array.from(new Int16Array(buffer,o,n*3),v=>v/32000*scale),3));
  geo.setAttribute('uv',new T.BufferAttribute(Float32Array.from(new Uint16Array(buffer,o+n*6,n*2),v=>v/65535),2));
  geo.setIndex(new T.BufferAttribute(new Uint16Array(buffer,o+n*10,ni),1));
  return {geo:toCreasedNormals(geo,.7),body:{k:'box',w:dimensions[0],h:dimensions[1],l:dimensions[2],m:KIT[k].m}};
}
for (const k of ['food_truck_79769044','motorcycle_13771fe5','barrel_or_bucket_c43874da','sedan']){
  const {geo,body}=k==='sedan'?{geo:model.CARS.sedan.geo(),body:model.carBody('sedan')}:decode(k);
  function pair(){
    const w=world();
    const mat=k==='sedan'?{glow:true,car:true}:{map:atlas,vertexColors:false};
    w.propSet(k,geo,[{x:6,z:2},{x:-12,z:2}],{body,mat,boom:true});
    w.startPhysics();
    return w;
  }
  for(const pass of [1,2]){
    const w=pair(),p=w.props[0],mesh=p.mesh,fx=mock(w);
    check('fresh finish',p.h&&mesh.C?.every(x=>x===1)&&mesh.dents?.every(x=>!x)&&!p.burnt,{k,pass});
    if(pass===2){w.dispose();continue}
    w.hitProps(v(6,body.h*.5,2+body.l*.42),5,null,18);
    check('local crease before ignition',!p.burnt&&mesh.dents?.[3]>0&&mesh.dents?.[2]>0&&near(mesh.dents?.[7],0),{k});
    w.hitProps(v(6,body.h*.5,2+body.l*.42),5,null,80);
    check('single burned instance',p.burnt&&!w.props[1].burnt&&fx.boom.length===1&&
      mesh.C?.[0]<.05&&mesh.C?.[3]===1&&atlas.version===0,{k});
    for (const [stage,frames] of [['launch',0],['moving',8],['late',720]]){
      tick(w,frames);
      const camera={x:p.x,y:p.y,z:p.z,sees:()=>true,hides:()=>false};
      const d=mesh.geo.boundingSphere.radius;
      let ok=true,visited=0;
      for (const [i,level] of mesh.levels.entries()){
        camera.z=p.z+[5,48,100][i]*d;
        mesh.cull(camera);
        const c=level.mesh.instanceColor, a=level.mesh.geometry.getAttribute('aDent');
        ok=ok&&level.k>0&&c?.array[0]<.05&&a?.array[3]>0;
        if(level.k>0)visited++;
        camera.sees=x=>x===w.props[1].x;
        mesh.cull(camera);
        for (const l of mesh.levels) if (l.k>0) {
          ok=ok&&l.mesh.instanceColor?.array[0]===1&&l.mesh.geometry.getAttribute('aDent')?.array[3]===0;
        }
        camera.sees=()=>true;
      }
      check('cull repacks the correct tint and dent',ok&&visited===mesh.levels.length&&near(p.y,mesh.M[13]),
        {k,stage,visited,levels:mesh.levels.length,y:p.y});
    }
    check('smoke moves with shell',fx.smoke.length>=3&&v(...fx.smoke[0]).distanceTo(v(...fx.smoke.at(-1)))>1,
      {k,smoke:fx.smoke.length});
    w.dispose();
  }
}
{
  const w=world();
  w.propSet('lamp',model.lampGeo(),Array.from({length:50},(_,i)=>({x:1+i,z:2})),
    {mat:{glow:true},body:{k:'box',w:.3,h:8,l:.3,m:.3}});
  w.hitProps(v(25,1,2),60,null,100);
  check('residue capped per 64 m block',w.bases?.slots.length===8&&w.killedProps===50,
    {slots:w.bases?.slots.length,credit:w.killedProps});
  w.dispose();
}
{
  const w=world(),p=stock(w,'bench');
  w.startPhysics();
  w.hitProps(v(3,.1,2),6,null,15);
  w.sight.p.set(440,4,2);
  tick(w,720);
  const fixed=!!p.h.pinned && p.h.on && !p.h.b.IsActive();
  w.hitProps(v(p.x,p.y,p.z),5,null,80);
  check('distant static body wakes on a new hit',fixed&&!p.h.pinned&&p.h.on&&speed(p)>0,
    {fixed,vy:speed(p)});
  w.dispose();
}
check('Jolt disposal',joltInfo().bodies===0,{live:joltInfo().bodies});
const passed=rows.filter(x=>x.pass).length;
console.log(JSON.stringify({passed,total:rows.length,rows},null,2));
if(!process.argv.includes('--record'))assert.equal(passed,rows.length);
