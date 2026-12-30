// node tests/saves/progress.mjs [trusted checkout]
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const root = process.argv[2] || fileURLToPath(new URL('../../',import.meta.url));
const {Progress,fresh,further,MISSIONS} = await import(pathToFileURL(resolve(root,'js/campaign.js')));
const results = [];
async function test(id,name,fn) {
  await fn();
  results.push({id,name});
}
function store(seed=null) {
  let value = structuredClone(seed);
  return {
    get:()=>structuredClone(value),
    set:v=>{value=structuredClone(v);},
    backups:[], backup(...args) { this.backups.push(structuredClone(args)); }
  };
}
const win = (p,id='c1m1',rank='B',score=1000)=>p.award(id,true,rank,100,score);
const legacy = {v:1,run:0,t:9,pts:115,earn:115,up:{},done:{c1m1:{rank:'B',score:1000}}};

await test(10,'Stale tab buys only against the latest campaign',()=>{
  const local = store(), a = new Progress(local);
  assert.equal(win(a),115);
  const b = new Progress(local);
  assert.equal(win(a,'c1m2'),140);
  assert.equal(b.buy('hide'),true);
  const reload = new Progress(local);
  assert.equal(reload.next,'c1m3');
  assert.equal(reload.level('hide'),1);
  assert.equal(reload.s.earn,255);
  assert.equal(reload.s.pts,175);
});

await test(10,'Two stale buyers cannot spend the same 80 twice',()=>{
  const local = store(legacy), a = new Progress(local), b = new Progress(local);
  assert(a.buy('hide'));
  assert(!b.buy('might'));
  assert.deepEqual(a.s,b.s);
  assert.equal(b.s.pts,35);
});

await test(10,'A stale quote cannot buy a more expensive level',()=>{
  const local = store(), a = new Progress(local);
  win(a); win(a,'c1m2');
  const b = new Progress(local);
  assert(a.buy('hide'));
  assert(!b.buy('hide'));
  assert.equal(b.s.pts,175);
});

await test(10,'Refund, reset, purchase and late mission results cannot revive a retired run',()=>{
  const local = store(legacy), a = new Progress(local);
  a.buy('hide');
  const late = new Progress(local), old = late.ticket();
  assert(a.restart());
  assert(!late.refund());
  assert.equal(late.award('c1m1',true,'S',100,9999,old),null);
  assert(!late.restart(old));
  assert(!late.buy('might'));
  assert.deepEqual(local.get(),a.s);
  assert.equal(late.s.run,1);
});

await test(10,'A stale reset confirmation cannot erase a new achievement',()=>{
  const local = store(legacy), a = new Progress(local), b = new Progress(local);
  const ticket = b.ticket();
  win(a,'c1m2');
  assert(!b.restart(ticket));
  assert.equal(b.next,'c1m3');
  assert.deepEqual(a.s,b.s);
});

await test(10,'Corrupt and unsupported saves are preserved on read or mutation',async()=>{
  for (const broken of [{...legacy,v:20},{...legacy,pts:125},{...legacy,run:-1},{...legacy,up:{hide:7}},
    {...legacy,done:{c1m1:{score:100,rank:'X'}}},{...fresh(),income:{bad:'100'}}]) {
    const local = store(broken), a = new Progress(local);
    assert(a.issue);
    assert.equal(win(a),null);
    assert.deepEqual(local.get(),broken);
    const remote = store(legacy);
    await a.join(remote);
    assert.deepEqual(remote.get(),legacy);
    assert.deepEqual(local.get(),broken);
  }
});

await test(6,'A save from a newer version is kept, reported and never merged down',async()=>{
  const future = {...legacy,v:3,extra:{kept:true}};
  const local = store(future), a = new Progress(local);
  assert.match(a.issue,/newer version/i);
  assert.equal(win(a),null);
  assert.match(a.issue,/newer version/i);
  assert.deepEqual(local.get(),future);
  const remote = store(legacy);
  await a.join(remote);
  assert.match(a.issue,/newer version/i);
  assert.deepEqual(remote.get(),legacy);
  assert.deepEqual(local.get(),future);
  const other = store(legacy), b = new Progress(other), futureRemote = store(future);
  await b.join(futureRemote);
  assert.match(b.issue,/newer version/i);
  assert.deepEqual(other.get(),legacy);
  assert.deepEqual(futureRemote.get(),future);
  assert.throws(()=>further(future,a.s),/newer version/i);
  assert.throws(()=>further(a.s,future),/newer version/i);
});

await test(6,'A v1 save still migrates to v2 on write and keeps the original',()=>{
  const local = store(legacy), a = new Progress(local);
  assert.equal(win(a),40);
  const saved = local.get();
  assert.equal(saved.v,2);
  assert.equal(saved.base,115);
  assert.equal(saved.earn,155);
  assert.equal(saved.pts,155);
  assert.deepEqual(saved.done,{c1m1:{rank:'B',score:1000}});
  assert.deepEqual(local.backups[0],[legacy,null]);
  assert.deepEqual(new Progress(store(saved)).s,saved);
  const plain = store(fresh()), b = new Progress(plain);
  assert.equal(win(b),115);
  assert.equal(plain.backups.length,0);
});

await test(9,'A zero-earnings reset replaces the old remote copy on delayed join',async()=>{
  const local = store(legacy), remote = store(legacy), a = new Progress(local);
  a.restart();
  assert.equal(a.s.earn,0);
  await a.join(remote);
  assert.deepEqual(remote.get(),a.s);
  const b = new Progress(store(legacy));
  await b.join(remote);
  assert.equal(b.s.run,1);
  assert.equal(b.next,'c1m1');
  assert.deepEqual(b.s.done,{});
});

await test(9,'An interrupted reset persists locally and retries when the server returns',async()=>{
  const local = store(legacy), remote = store(legacy), a = new Progress(local);
  a.restart();
  await a.join({...remote,set:async()=>{throw Error('offline');}});
  assert(a.issue.length>0);
  assert.deepEqual(remote.get(),legacy);
  const recovered = new Progress(local);
  await recovered.join(remote);
  assert.equal(remote.get().run,1);
  assert.equal(remote.get().earn,0);
});

await test(9,'A higher confirmed run always defeats an older, richer campaign',async()=>{
  const local = store(legacy), remote = store(fresh(4)), a = new Progress(local);
  await a.join(remote);
  assert.equal(a.s.run,4);
  assert.equal(a.s.earn,0);
  assert.deepEqual(remote.get(),fresh(4));
});

await test(9,'A local reset committed while the first remote read is pending still wins',async()=>{
  const local = store(legacy), remote = store(legacy), a = new Progress(local);
  let unblock;
  const waiting = new Promise(r=>{unblock=r;});
  const join = a.join({...remote, get:async()=>{await waiting; return remote.get();}});
  a.restart();
  unblock();
  await join;
  assert.deepEqual(remote.get(),a.s);
  assert.equal(remote.get().run,1);
});

await test(9,'Conflict on compare-and-set retries against the newest server generation',async()=>{
  const local = store(legacy), remote = store(legacy), a = new Progress(local);
  a.restart();
  let conflicts = 0;
  await a.join({...remote,set:async()=>{
    conflicts++;
    remote.set(fresh(3));
    return false;
  }});
  assert.equal(conflicts,1);
  assert.equal(a.s.run,3);
  assert.deepEqual(local.get(),remote.get());
});

await test(11,'Independent offline progress merges once in either order',async()=>{
  const head = new Progress(store());
  win(head);
  const a = new Progress(store(head.s)), b = new Progress(store(head.s));
  win(a,'c1m2');
  for (let i=0;i<4;i++) win(b);
  assert.equal(a.s.earn,255);
  assert.equal(b.s.earn,275);
  for (const [left,right] of [[a,b],[b,a]]) {
    const local = store(left.s), remote = store(right.s), p = new Progress(local);
    await p.join(remote);
    assert.equal(p.s.earn,415);
    assert.equal(p.s.pts,415);
    assert.equal(p.next,'c1m3');
    assert.deepEqual(local.backups[0],[left.s,right.s]);
    assert.deepEqual(p.s,further(a.s,b.s));
    const result = local.get();
    for (let i=0;i<3;i++) await p.join(remote);
    assert.deepEqual(p.s,result);
    assert.deepEqual(remote.get(),result);
    assert.deepEqual(further(right.s,p.s),result);
    assert.deepEqual(further(p.s,left.s),result);
  }
});

await test(11,'Best rank and score survive independently without duplicate first-clear premiums',()=>{
  const a = new Progress(store()), b = new Progress(store());
  win(a,'c1m1','S',900);
  win(b,'c1m1','B',2000);
  const c = further(a.s,b.s);
  assert.deepEqual(c.done.c1m1,{rank:'S',score:2000});
  assert.equal(c.earn,190);
  assert.deepEqual(c,further(b.s,a.s));
});

await test(11,'Simultaneous spending retains one complete plan and a refund supersedes it',()=>{
  const h = new Progress(store());
  win(h);
  const a = new Progress(store(h.s)), b = new Progress(store(h.s));
  a.buy('hide'); b.buy('might');
  const c = further(a.s,b.s);
  assert.equal(c.pts,35);
  assert.equal(Object.keys(c.up).length,1);
  assert.deepEqual(c,further(b.s,a.s));
  assert.deepEqual(c,further(c,a.s));
  assert.deepEqual(c,further(c,b.s));
  const d = new Progress(store(c));
  d.refund();
  assert.equal(further(d.s,b.s).pts,115);
  assert.deepEqual(further(d.s,a.s).up,{});
});

await test(11,'Legacy balances have no shared receipts, so migrate conservatively and keep both originals',async()=>{
  const l = {...legacy,earn:255,pts:255,done:{...legacy.done,c1m2:{score:12,rank:'A'}}};
  const r = {...legacy,earn:275,pts:195,up:{hide:1},t:11};
  const local=store(l),remote=store(r),p=new Progress(local);
  await p.join(remote);
  assert.deepEqual(local.backups[0],[l,r]);
  assert.equal(p.next,'c1m3');
  assert.equal(p.s.pts,195);
  assert.equal(p.s.earn,275);
  assert.deepEqual(local.get(),remote.get());
});

await test(11,'All sixteen mission awards retain integer payout, bests and full access after reload',()=>{
  const local = store(),p = new Progress(local);
  for (const m of MISSIONS) {
    assert(p.open(m.id));
    const award = win(p,m.id,'S',5432);
    assert.equal(award,Math.round((m.pay*1.5+1)/5)*5);
  }
  const reload = new Progress(local);
  assert(reload.complete);
  assert.deepEqual(reload.s,p.s);
});
console.log(JSON.stringify({passed:results.length,results},null,2));
