// Node 26.15 with three@0.186.1. Point to a trusted patched game checkout.
// node "Check leak budgets.mjs" "/path/to/game" > leak-tests.json
// Actual underground update and flood solver. Stubs count renderer/force requests.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {registerHooks} from 'node:module';
import * as T from 'three';
import {createHash} from 'node:crypto';
if(!process.argv[2])throw Error('Game path required');
const mod=n=>import(pathToFileURL(resolve(process.argv[2],'js',n+'.js')).href);
const t=import.meta.resolve('three'),u=import.meta.resolve('three/addons/utils/BufferGeometryUtils.js');
registerHooks({resolve(s,c,n){return s==='three'?{url:t,shortCircuit:true}:s==='three/addons/utils/BufferGeometryUtils.js'?{url:u,shortCircuit:true}:n(s,c)}});
globalThis.location={search:''};
const {World}=await mod('destruct'),{Under}=await mod('underground'),{rng}=await mod('util');
const round=v=>+v.toFixed(5),hash=d=>createHash('sha256').update(d).digest('hex');
function setup(phys){
 Math.random=rng(37);
 const q={phys,debris:450,slabs:60},w=new World(new T.Scene(),q);w.kind='city';
 const pipes=w.under=new Under(w,{},rng(11),q),a={w,pipes,calls:0,kicks:0};
 pipes.cam={x:0,z:0};
 a.render=w.fx={add(){a.calls++},smoke(){},flash(){},heat(){},sparks(){}};
 w.phys={kick(){a.kicks++},dispose(){}};
 a.leak=(k,x)=>{const l={k,x,z:0,y:-3,dx:1,dz:0,rate:{water:190,hydrant:22,sewer:60,geyser:75}[k]||0,r:.95,life:55};pipes.leak(l);return l};
 return a
}
function one(phys,camera){
 const a=setup(phys),u=a.pipes;u.cam.x=camera;
 const main=a.leak('water',210);for(let i=0;i<9;i++)a.leak('steam',10*i);
 let maximum=0;for(let i=0;i<300;i++){u.update(1/60);maximum=Math.max(maximum,u.emitters.length)}
 assert.equal(u.leaks.filter(l=>l.rate).length,1);assert.equal(maximum,phys===130?9:10);
 const volume=round(u.flow.vol),jetCalls=a.kicks,depthHash=hash(u.flow.d),shownBefore=main.show;
 assert(volume>900);assert(jetCalls>0);
 u.cam.x=210;u.update(1/60);assert(main.show);assert(main.f<=.035);a.w.dispose();
 return{phys,camera,maximum,volume,jetCalls,shownBefore,depthHash}
}
const controls=[130,260,420].flatMap(phys=>[one(phys,0),one(phys,210)]);
for(let key of ['volume','jetCalls','depthHash'])assert.equal(new Set(controls.map(a=>a[key])).size,1);
function debt(kind,hz,why){
 const a=setup(130),u=a.pipes,l=a.leak(kind,0);if(why==='distance')u.cam.x=580;else a.w.fx=null;
 for(let i=0;i<5*hz;i++)u.update(1/hz);
 assert.equal(a.calls,0);assert.equal(l.f,0);assert.equal(u.emitters.length,0);
 u.cam.x=0;a.w.fx=a.render;u.update(1/hz);assert.equal(a.calls,0);
 for(let i=0;i<hz;i++)u.update(1/hz);
 assert(a.calls>0&&a.calls<=60);
 const perSecond=a.calls;a.calls=0;u.update(.4);const longFrame=a.calls;assert(longFrame<=4);
 l.life=l.t;u.update(1/hz);assert.equal(u.leaks.length,0);assert.equal(u.emitters.length,0);
 a.w.dispose();return{kind,hz,why,first:0,perSecond,longFrame};
}
const onReturn=['water','gas','steam','sewer','geyser','hydrant'].flatMap(k=>[30,60,120].flatMap(hz=>['distance','noFX'].map(why=>debt(k,hz,why))));
function stress(phys,camera){
 const a=setup(phys),u=a.pipes;u.cam.x=camera;
 for(let i=0;i<18;i++)a.leak('water',i*10);
 for(let i=0;i<23;i++)a.leak('steam',i*5);
 for(let i=0;i<120;i++)u.update(1/60);
 const water=u.leaks.filter(l=>l.rate),dry=u.leaks.filter(l=>!l.rate),hidden=u.leaks.filter(l=>!l.show);
 assert.equal(water.length,14);assert.equal(dry.length,14);assert.equal(u.emitters.length,phys===130?9:14);
 assert(hidden.every(l=>!l.f));assert.equal(water[0].x,40);
 const sample={phys,camera,flowing:water.length,dry:dry.length,shown:u.emitters.length,depthHash:hash(u.flow.d),jetCalls:a.kicks,volume:round(u.flow.vol)};
 a.w.dispose();return sample;
}
const overflow=[130,260,420].flatMap(n=>[stress(n,0),stress(n,220)]);
for(let key of ['volume','jetCalls','depthHash'])assert.equal(new Set(overflow.map(a=>a[key])).size,1);
console.log(JSON.stringify({notes:['60 Hz controlled cuts use 1 water jet and 9 steam vents for 5 s. Cameras at x0 and x210. Rendering and jet kicks are counted with stubs.','Return cases hide by distance or omit the effects object for 5 s, return for 1 frame plus 1 s, then inject a 0.4 s hitch and force expiration. Sources have extended test life.','Overflow adds 18 water and 23 steam sources, with 14 active in each group. At each rate the force counter and SHA-256 of the entire flood depth grid are compared.'],controls,onReturn,overflow},null,2));
