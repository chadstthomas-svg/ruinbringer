// node tests/saves/watch.mjs [trusted checkout]
// refresh is an arrow inside watch, so it must reach atomic through the store
// itself. A loose this survives only while watch keeps its object as receiver.
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const root = process.argv[2] || fileURLToPath(new URL('../../',import.meta.url));
const results = [];
async function test(id,name,fn) {
  await fn();
  results.push({id,name});
}

// Enough browser surface for browserCampaign to stay on durable storage, so
// refresh takes the real atomic/transaction path instead of the early return.
const mirror = new Map(), records = new Map(), listeners = [];
const shared = {
  open() {
    const req = {};
    queueMicrotask(()=>{
      req.result = {
        createObjectStore(){},
        transaction() {
          const tx = {
            error:null, aborted:false,
            abort() { tx.aborted = true; },
            objectStore() {
              return {
                get(key) {
                  const read = {result:records.get(key)};
                  queueMicrotask(()=>{
                    read.onsuccess?.();
                    if (!tx.aborted) tx.oncomplete?.();
                  });
                  return read;
                },
                put(value,key) { records.set(key,structuredClone(value)); }
              };
            }
          };
          return tx;
        }
      };
      req.onsuccess?.();
    });
    return req;
  }
};
globalThis.indexedDB = shared;
globalThis.window = {
  indexedDB:shared,
  localStorage:{getItem:k=>mirror.get(k) ?? null,setItem:(k,v)=>mirror.set(k,String(v))},
  addEventListener:(type,fn)=>{ if (type==='storage') listeners.push(fn); },
  removeEventListener:(type,fn)=>{ const i=listeners.indexOf(fn); if (i>=0) listeners.splice(i,1); }
};
const {browserCampaign} = await import(pathToFileURL(resolve(root,'js/saves.js')));
// Node's lock manager settles off the microtask queue, so poll rather than
// assume one turn is enough.
async function settle(want) {
  const until = Date.now()+5000;
  while (!want() && Date.now()<until) await new Promise(r=>setTimeout(r,5));
  return want();
}

await test(9,'Storage notifications refresh the watcher and ignore foreign keys',async()=>{
  const store = browserCampaign();
  let calls = 0, atomics = 0;
  const atomic = store.atomic.bind(store);
  store.atomic = fn=>{ atomics++; return atomic(fn); };
  const unwatch = store.watch(()=>{calls++;});
  assert(await settle(()=>calls===1),'startup refresh never ran');
  assert.equal(atomics,1);
  // refresh decides synchronously, so a foreign key must not reach atomic.
  listeners[0]({key:'ruin.camp.user.4-x'});
  assert.equal(atomics,1,'a foreign key must not reach atomic');
  listeners[0]({key:'ruin.camp'});
  assert(await settle(()=>calls===2),'storage refresh never ran');
  assert.equal(atomics,2);
  unwatch();
  assert.equal(listeners.length,0);
});

await test(9,'Refresh still reaches atomic when watch is called without its object',async()=>{
  const store = browserCampaign();
  let calls = 0;
  const {watch} = store;
  const unwatch = watch(()=>{calls++;});
  assert(await settle(()=>calls===1),'unbound startup refresh never ran');
  listeners[0]({key:'ruin.camp'});
  assert(await settle(()=>calls===2),'unbound storage refresh never ran');
  unwatch();
  assert.equal(listeners.length,0);
});
console.log(JSON.stringify({passed:results.length,results},null,2));
