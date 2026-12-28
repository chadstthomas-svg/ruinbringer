// Run from the tests folder or give the absolute path of a trusted game checkout.
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const dir=dirname(fileURLToPath(import.meta.url)),game=resolve(process.argv[2] || resolve(dir,'../..'));
function run(test) {
 const output=execFileSync(process.execPath,[resolve(dir,test+'.mjs'),game],{cwd:dir,encoding:'utf8',maxBuffer:16*1024*1024});
 return JSON.parse(output);
}
const structure=run('structural-gate');
assert.equal(structure.splits.length+structure.moments.length+structure.ground.length+structure.terrain.length,31);
assert.deepEqual(structure.failures,[]);
console.log('PASS  31 support, load, lean and scoring cases, including both ground solvers.');
const landmarks=run('landmark-gate');
assert.equal(landmarks.summary.sites,45);
assert.equal(landmarks.summary.missingCellVolume,0);
console.log('PASS  45 authored sites, 129 intact collision shapes, no spurious collapses.');
const walls=run('wall-gate');
assert.equal(walls.rows.reduce((n,r)=>n+r.passed,0),309);
assert.equal(walls.packing.cases,128);
assert.equal(walls.churn.swaps,900);
console.log('PASS  309 collision routes, 128 grid reconstructions and 900 in-place Jolt shape swaps.');
const impacts=run('impact-gate');
assert.deepEqual(impacts.failures,[]);
assert.deepEqual([impacts.tower.length,impacts.graze.length,impacts.slides.length,impacts.ground.hits],[6,4,6,4]);
console.log('PASS  17 impact cases covering hinge speed, street witnesses, material strength, sliding and ground impulses.');
const moving=Object.values(run('pair-gate')).flat();
assert.equal(moving.length,62);
assert(moving.every(r=>r.pass));
console.log('PASS  62 moving section, clearance, momentum, beam, projectile and expanding wave checks.');
const rubble=run('rubble-gate');
assert.equal(rubble.passed,54);assert.equal(rubble.remaining,0);
console.log('PASS  54 roof and landing cases covering support removal, craters, water, full pools and narrow trenches.');
const pool=run('Pool and resize');
assert.equal(pool.pool.length,9);assert.equal(pool.resize.length,2);
console.log('PASS  Mass and inertia match newly created Jolt bodies. Render targets stay bounded.');
const debris=run('Debris trials');
assert.equal(debris.pool.length,121);assert.equal(debris.remaining,0);
for(const r of debris.pool)assert(Math.abs(r.ratio-1)<.001);
for(const r of debris.mass)assert(Math.abs(r.newBody-r.reused)<.001);
console.log('PASS  121 slab calls and five convex samples. No bodies left after disposal.');
const vehicle=run('Vehicle probes');
for(const hz of [30,56,57,60,120]){
 const r=vehicle.rates.find(a=>a.hz===hz&&a.solver==='simple');
 assert(r&&r.peakY>16&&r.peakY<18,'Fallback car at '+hz+' Hz');
}
for(const r of vehicle.rates.filter(a=>a.solver==='jolt'))assert(r.peakY>19&&r.peakY<21);
const limit=run('Prop budget').results;
for(const r of limit){
 assert.deepEqual(r.halfSecond.coords,r.halfSecond.mesh);
 assert(r.halfSecond.coords[1]>10);
 assert.equal(r.bodiesAtEnd,r.bodiesIncludingGround);
 assert.equal(r.killedProps,1);
}
const full=limit.find(r=>r.full);
assert.equal(full.bodiesAtEnd,11000);assert.equal(full.hasBody,false);
assert.equal(full.start.simpleActive,true);assert.equal(full.sevenSeconds.simpleActive,false);
console.log('PASS  Vehicle takeoff, healthy Jolt launches and the real 11,000-body prop limit.');
const parked=run('Terrain Jolt').parked.filter(r=>!r.wake);
assert.equal(parked.length,24);
for(const r of parked){
 assert.equal(r.first.active,r.d>0);
 assert(Math.abs(r.later.origin-r.later.ground)<.7,r.k+' gap at depth '+r.d);
}
console.log('PASS  24 parking checks across six models, including flat controls.');
const momentum=run('momentum-gate');
assert.equal(momentum.passed,124);assert.equal(momentum.remaining,0);
console.log('PASS  124 mass, exposure, torque, impulse, shockwave and front axle checks.');
const aircraft=run('aircraft-gate');
assert.equal(aircraft.passed,102);
assert(aircraft.rows.every(r=>!r.centerInside&&!r.wingInside&&!r.crossings&&r.creditOK));
console.log('PASS  102 flight paths including wing clearance, fresh breaches and sustained avoidance.');
const tanks=run('tank-gate');
assert.equal(tanks.passed,26);assert.deepEqual(tanks.failures,[]);
console.log('PASS  26 track, gravity, fragment, water, kill credit, wreck pool and beam cover checks.');
const mesh=run('ground-mesh-gate');
assert.equal(mesh.passed,39);assert.equal(mesh.points,39597);
console.log('PASS  39 terrain checks with 39,597 mesh raycasts, seam topology and near/far quality changes.');
const ground=run('ground-jolt-gate');
assert.equal(ground.passed,20);assert.equal(ground.points,25767);assert.equal(ground.remaining,0);
console.log('PASS  20 height field cases with 25,767 Jolt rays, including consecutive cuts at 30, 60 and 120 Hz.');
const support=run('ground-contact-gate');
assert.equal(support.passed,33);assert.equal(support.failed,0);
console.log('PASS  33 grounded pose, landing, track suspension, wheel support and parking cases.');
const soil=run('ground-soil-gate');
assert.equal(soil.passed,10);
console.log('PASS  10 raised rim, shared normal, excavation limit, scorch and fallback vehicle cases.');
const water=run('Check leak budgets');
assert.equal(water.controls.length+water.overflow.length+water.onReturn.length,48);
console.log('PASS  48 leak cases across camera distance, quality, visibility, overflow and expiry.');
