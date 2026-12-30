// node tests/seed-roundtrip.mjs [trusted checkout]
// One seed range everywhere: a stored seed survives store -> world code ->
// parse -> the same value, and every code fromCode yields is re-accepted.
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const root = process.argv[2] || fileURLToPath(new URL('../',import.meta.url));
const {toCode,fromCode,newSeed} = await import(pathToFileURL(resolve(root,'js/worlds.js')));
const {settings} = await import(pathToFileURL(resolve(root,'js/options.js')));
const base = { roster:{titan:{}}, quality:{low:{},medium:{},high:{}}, scenes:[{id:'free'}], missions:[], cities:{}, newSeed:()=>7 };
const stored = seed => settings({seed},{},base).opt.seed;
const results = [];
async function test(id,name,fn) {
  await fn();
  results.push({id,name});
}

await test(5,'The top of the accepted range survives encode and decode unchanged',()=>{
  const top = 0x7ffffffe;
  assert.equal(stored(top),top);
  assert.equal(fromCode(toCode(top)),top);
  assert.equal(stored(fromCode(toCode(top))),top);
});

await test(5,'A code fromCode produces is re-accepted by the options validator',()=>{
  for (const code of ['000000','ZZZZZZ','2ZZZZZZ','7FFFFFF']) {
    const n = fromCode(code);
    assert.equal(stored(n),n,code);
    assert.equal(fromCode(toCode(n)),n,code);
  }
});

await test(5,'newSeed stays inside the accepted range',()=>{
  for (let i = 0; i < 256; i++) {
    const s = newSeed();
    assert.ok(Number.isInteger(s) && s >= 0 && s < 0x7fffffff);
    assert.equal(stored(s),s);
  }
});

await test(5,'A seed above the range is replaced instead of round-tripping to a different value',()=>{
  assert.equal(stored(0xffffffff),7);
  assert.notEqual(fromCode(toCode(0x80000000)),0x80000000);
});
console.log(JSON.stringify({passed:results.length,results},null,2));
