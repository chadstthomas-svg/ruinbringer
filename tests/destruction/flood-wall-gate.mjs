// Ticket 79. Node 26.15 and three@0.186.1.
// node flood-wall-gate.mjs <trusted game checkout> [--record]
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as T from 'three';
if (!process.argv[2]) throw Error('Pass a trusted game checkout');
const game = name => import(pathToFileURL(resolve(process.argv[2], 'js', name + '.js')).href);
const three = import.meta.resolve('three');
registerHooks({resolve(s,c,next){
  const url = s === 'three' ? three : s.startsWith('three/addons/') ? new URL('../examples/jsm/'+s.slice(13),three).href : null;
  return url ? {url,shortCircuit:true} : next(s,c);
}});
globalThis.location = {search:''};
const {World,Volume} = await game('destruct'), {Under} = await game('underground');
const {GN,HALF,STYLE} = await game('materials'), {rng} = await game('util');
const pitch = 2*HALF/GN, area = pitch**2;
const rows = [];
const close = (a,b) => Math.abs(a-b) < .001;

function trial(axis, hz, kind, test) {
  Math.random = rng(37);
  const q = {phys:130,debris:64,slabs:12}, w = new World(new T.Scene(),q);
  w.kind = 'city';
  const u = w.under = new Under(w,{},rng(11),q), f = u.flow;
  u.calm = true;
  // Local X follows the flow. Reverse trials cross the 64 m spatial
  // partition in both axes, at a bay centred on (62,62).
  const alongX = axis.endsWith('X'), direction = axis.startsWith('-') ? -1 : 1;
  const origin = direction < 0 ? 68 : 0;
  const xy = (x,z=2) => {
    x = origin+direction*x;
    if (direction<0) z += 60;
    return alongX ? [x,z] : [z,x];
  };
  const cell = (x,z) => f.cell(...xy(x,z));
  const face = alongX ? f.qx : f.qz;
  const inflow = () => direction*face[cell(direction>0 ? 2 : 6)];
  const barrier = (x,span=41,stories=3,z=2) => {
    const [cx,cz] = xy(x,z);
    return w.add([new Volume(cx,0,cz,alongX ? 1 : span,stories,alongX ? span : 1,STYLE.STONE,.6,true)]);
  };
  const hit = (x,y=2) => {
    const [cx,cz] = xy(x);
    return w.damage(new T.Vector3(cx,y,cz),1,500);
  };
  const solid = (x,y=2,z=2) => {
    const [cx,cz] = xy(x,z);
    return w.solid(cx,y,cz);
  };
  const tick = n => {for (let i=0; i<n; i++) w.update(1/hz)};
  const check = (name,pass,data={}) => rows.push({name,axis,hz,kind,pass:!!pass,...data});
  // Read the entire grid, independently of the solver's active region and budgets.
  function volume(lo=-Infinity,hi=Infinity) {
    let m = 0;
    for (let o=0; o<f.d.length; o++) {
      const x = direction*(((alongX ? o%GN : Math.floor(o/GN))+.5)*pitch-HALF-origin);
      if (x>=lo && x<hi) m += f.d[o]*area;
    }
    return m;
  }
  const balance = (name,input) => {
    const t = f.totals ?? {}, actual = volume();
    check(name, close(t.injected,input) && close(t.retained,actual) && close(f.vol,actual)
      && close(actual+t.drained+t.evaporated,input) && t.rejected===0 && t.drained>=0 && t.evaporated>=0
      && f.d.every(d=>d>=0 && Number.isFinite(d)), {input,actual,...t});
  };
  try {test({w,f,xy,cell,inflow,direction,alongX,barrier,hit,solid,tick,check,volume,balance,hz})}
  finally {w.dispose()}
}

// At x=6 a single five-metre stone bay covers one flood column. An upper
// story hit leaves the ground seal intact. A second hit opens just that bay.
function cycle({w,f,xy,cell,inflow,direction,alongX,barrier,hit,solid,tick,check,volume,balance,hz}) {
  const opening = cell(6), step = hz/30;
  barrier(6);
  f.add(...xy(2),96);
  const first = hit(6,6);
  tick(hz/5);
  const sealed = volume(6);
  check('upper hole leaves the foundation dry',first===1 && !solid(6,6) && solid(6)
    && sealed===0 && !w.waterAt(...xy(6)) && f.px[opening*4]===0 && volume()>90,{sealed});
  // No source runs while the bay is open. Only transport can wet the other side.
  const second = hit(6);
  tick(step);
  check('ground opening conducts on first flow step',second===1 && !solid(6) && solid(6,2,-2)
    && solid(6,2,6) && !f.wall[opening] && inflow()>0,{flux:inflow()});
  tick(hz-step);
  const water = w.waterAt(...xy(6)), q = water && direction*(alongX ? water.vx : water.vz);
  const before = volume(), captured = f.d[opening]*area, beyond = volume(10);
  check('breach carries a current through the opening',beyond>.05 && q>0 && close(water.d*area,captured)
    && close(volume(6,10),captured),{captured,beyond,speed:q});
  balance('open mass balance',96);
  const displaced = f.totals?.displaced ?? 0;
  barrier(6,1,1);
  tick(step);
  const moved = (f.totals?.displaced ?? 0)-displaced, after = volume();
  check('new plug displaces occupied volume',captured>0 && close(moved,captured)
    && after<=before+.001 && after>before-.25,{before,captured,moved,after});
  const crossing = [f.qx[opening-1],f.qx[opening],f.qz[opening-GN],f.qz[opening]];
  const pixel = Array.from(f.px.slice(opening*4,opening*4+3));
  check('plug clears depth, current and render channels',solid(6) && f.wall[opening] && !w.waterAt(...xy(6))
    && f.d[opening]===0 && crossing.every(x=>x===0) && pixel.every(x=>x===0),{crossing,pixel});
  const downstream = volume(10);
  f.add(...xy(2),96);
  tick(hz/2);
  check('second pulse stays behind the plug',volume(6,10)===0 && volume(10)<=downstream+.001,
    {downstream,afterPulse:volume(10)});
  balance('reclosed mass balance',192);
  const third = hit(6);
  tick(step);
  check('same bay reopens',third===1 && !solid(6) && !f.wall[opening] && inflow()>0,{flux:inflow()});
}
for (const axis of ['X','Z']) for (const hz of [30,60,120]) trial(axis,hz,'cycle',cycle);
for (const axis of ['-X','-Z']) trial(axis,60,'cycle',cycle);

for (const axis of ['X','Z']) {
  trial(axis,60,'jet',({w,f,xy,alongX,barrier,hit,tick,check,volume})=>{
    barrier(6);
    const [x,z] = xy(2);
    // A 3 m jet points from an open square to the occupied centre of the next.
    w.under.leak({k:'water',x,z,y:.2,dx:+alongX,dz:+!alongX,r:.95,rate:190,life:55});
    tick(60);
    const before = volume(), sealed = volume(6);
    check('blocked jet pools at its mouth',before>150 && sealed===0 && f.totals?.rejected===0,{before,sealed});
    hit(6);
    tick(60);
    check('live jet feeds an opened bay',volume(10)>5 && volume(6,10)>0,{beyond:volume(10)});
    const t = f.totals;
    check('live jet mass balance',t && t.injected>360 && t.injected<=380 &&
      close(volume()+t.evaporated+t.drained,t.injected),{actual:volume(),...t});
  });
  // At x=4 a one-bay wall straddles the x=2 and x=6 sample centres.
  trial(axis,60,'offset',({f,xy,cell,barrier,hit,solid,tick,check,volume,balance})=>{
    barrier(4);
    f.add(...xy(-2),96);
    tick(30);
    check('offset wall keeps both columns dry',solid(2) && solid(6) && volume(2)===0,{sealed:volume(2)});
    const n = hit(4);
    tick(2);
    check('both columns respond to a single cut',n===1 && !solid(2) && !solid(6)
      && !f.wall[cell(2)] && !f.wall[cell(6)]);
    f.add(...xy(-2),96);
    tick(90);
    check('water travels through both cleared columns',volume(10)>.05,{beyond:volume(10)});
    balance('offset mass balance',192);
  });
  // A separate four-story pier between standing walls loses its footing.
  // The shallow cut keeps city pipes intact, making this a transport test.
  trial(axis,60,'collapse',({w,f,xy,cell,barrier,solid,tick,check,volume,balance})=>{
    barrier(6,20,3,2-52.5);
    barrier(6,20,3,2+52.5);
    const pier = barrier(6,1,4);
    f.add(...xy(2),96);
    tick(30);
    const prior = volume(6);
    w.crater(...xy(6),3,1.1);
    tick(2);
    check('loss of footing detaches only the pier',pier.down && !pier.left && w.bodies.some(b=>b.b===pier)
      && !solid(6) && solid(6,2,-2) && solid(6,2,6),{left:pier.left,sections:w.bodies.length});
    check('detachment frees the dry foundation cell',prior===0 && !f.wall[cell(6)] && f.d[cell(6)]>0,
      {prior,depth:f.d[cell(6)]});
    balance('detachment mass balance',96);
  });
  trial(axis,60,'rubble',({w,f,xy,cell,barrier,hit,solid,tick,check,volume,balance})=>{
    // Fix just the scatter of the rubble strike at the cell centre. A crest
    // no higher than two metres leaves the road on both sides unchanged.
    const crest = () => {
      const random = Math.random;
      try {
        Math.random = () => .5;
        w.rubble(...xy(6),2-w.height(...xy(6)));
      } finally {Math.random = random}
    };
    barrier(6);
    hit(6);
    tick(2);
    crest();
    f.add(...xy(2),16);
    tick(24);
    check('low source cannot splash through a high rubble crest',
      !solid(6) && close(w.height(...xy(6)),2) && volume(6)===0 && volume()>14,{onOrBeyond:volume(6)});
    w.crater(...xy(6),2,3);
    tick(2);
    f.add(...xy(2),48);
    tick(30);
    const captured = f.d[cell(6)]*area;
    check('cutting the crest refills the opening',w.height(...xy(6))<0 && captured>1,{captured});
    crest();
    tick(2);
    const downstream = volume(10);
    const priorHead = f.d[cell(2)], priorCrest = f.d[cell(6)];
    f.add(...xy(2),8);
    tick(30);
    check('new rubble closes the wet opening',priorHead+8/area<2 && priorCrest===0
      && close(w.height(...xy(6)),2) && volume(6,10)===0
      && volume(10)<=downstream+.001,{priorHead,priorCrest,onCrest:volume(6,10),downstream,afterPulse:volume(10)});
    balance('rubble mass balance',72);
  });
  trial(axis,60,'raised street',({w,f,xy,cell,barrier,solid,tick,check,volume,balance})=>{
    // A 4 m wall still projects 50 cm above the street. The incoming
    // 6 m³ could cover a single 16 m² cell to at most 37.5 cm.
    barrier(6,41,1);
    w.paint(...xy(6),40,o=>{w.gd[o]=3.5});
    f.add(...xy(2),6);
    tick(30);
    check('partially buried wall retains shallow water',solid(6,3.6) && !solid(6,4.5)
      && f.wall[cell(6)] && volume(6)===0 && volume()>5,{sealed:volume(6)});
    balance('shallow street mass balance',6);
  });
}

const passed = rows.filter(r=>r.pass).length;
console.log(JSON.stringify({notes:[
  'Seeded city World with real stone volumes, Under, World.damage, World.crater and World.update. No renderer or Jolt.',
  'Volumes in cubic metres, speed in metres per second and flux in cubic metres per second. Mass checks sum all water cells.'
],passed,total:rows.length,rows},null,2));
if (!process.argv.includes('--record')) assert.deepEqual(rows.filter(r=>!r.pass).map(r=>r.kind+' '+r.axis+' '+r.hz+' '+r.name),[]);
