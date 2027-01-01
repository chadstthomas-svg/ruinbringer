// The chain counts buildings, units, blows and groups of cars, never loose pieces.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const {Chain,TIERS}=await import(pathToFileURL(resolve(process.argv[2]||'.','js/chain.js')).href);
const c=new Chain(),R={hp:1000,maxHp:1000},t={towers:0,cars:0,kills:0,blows:0,rival:R},step=(o={},dt=.1)=>c.step(dt,Object.assign(t,o));
step();assert.equal(c.n,0);
step({towers:2});assert.equal(c.n,2);step({kills:1});assert.equal(c.n,3);step({blows:1});assert.equal(c.n,4);
step({cars:4});assert.equal(c.n,4,'four cars are not yet a link');step({cars:5});assert.equal(c.n,5);
R.hp=990;step();assert.equal(c.n,5);R.hp=950;assert.equal(step(),true,'the first tier is announced');assert.deepEqual([c.n,c.name,c.times],[7,TIERS[0][1],TIERS[0][2]]);
R.hp=900;step({blows:2});assert.equal(c.n,8,'a blow and its damage are one link');
for(let i=0;i<40;i++)step();c.hold();step();assert.equal(c.n,8,'breaking things holds the chain');
for(let i=0;i<60;i++)step();assert.deepEqual([c.n,c.times,c.best],[0,1,8]);
step({rival:null,towers:50});assert.equal(c.n,0,'a change of rival or world is not a hit');
c.add(500);assert.equal(c.times,TIERS.at(-1)[2]);
console.log('PASS chain counts, tiers, holding and running out');
