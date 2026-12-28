// node tests/saves/browser.mjs [trusted checkout]
// Disposable profiles on a random loopback origin only. The embedded account
// service below is a test double. No real user credentials or writes.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';

const root = process.argv[2] || fileURLToPath(new URL('../../',import.meta.url));
const threeRoot = dirname(fileURLToPath(import.meta.resolve('three')));
const server = createServer(async(req,res)=>{
  try {
    if (req.url==='/') {
      res.setHeader('content-type','text/html');
      return res.end('<!doctype html><title>Campaign fixture</title><script type="importmap">{"imports":{"three":"/three/three.module.js","three/addons/":"/addons/"}}</script>');
    }
    const match = req.url.match(/^\/(js|three|addons)\/((?:[\w-]+\/)*[\w.-]+\.js)$/);
    if (!match) throw Error();
    const dirs = {js:resolve(root,'js'),three:threeRoot,addons:resolve(threeRoot,'../examples/jsm')};
    const source = await readFile(resolve(dirs[match[1]],match[2]));
    res.setHeader('content-type','text/javascript');
    res.end(source);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url = 'http://127.0.0.1:'+server.address().port;
const results=[],errors=[];
let browser;
const legacy = {v:1,run:0,t:9,pts:115,earn:115,up:{},done:{c1m1:{rank:'B',score:1000}}};
async function open(context,mode='web') {
  const page = await context.newPage();
  page.on('pageerror',e=>errors.push(String(e)));
  page.setDefaultTimeout(7000);
  await page.addInitScript(mode=>{
    if (mode==='idb') Object.defineProperty(navigator,'locks',{value:undefined});
    if (mode==='blocked') Object.defineProperty(window,'localStorage',{get(){throw Error('test policy');}});
  },mode);
  await page.goto(url);
  await init(page);
  return page;
}
async function init(page) {
  await page.evaluate(async()=>{
    const {Progress,browserCampaign,cloud} = await import('/js/campaign.js');
    window.p = new Progress(browserCampaign());
    window.cloudAdapter = cloud;
    window.win = id=>p.award(id || 'c1m1',true,'B',100,1000);
    window.flush = async()=>{ while (p.saving) await p.saving; };
    window.updates = 0;
    p.onchange = ()=>{window.updates++;};
  });
}
async function reload(page) {
  await page.reload();
  await init(page);
}
async function host(page) {
  await page.evaluate(()=>{
    // Suppress only the provider retry delay in this synthetic service.
    const delay = window.setTimeout.bind(window);
    window.setTimeout = (fn,t,...args)=>delay(fn,t===2500 ? 0 : t,...args);
    window.account = 'a';
    window.docs = {};
    window.writes = [];
    window.offline = false;
    window.cached = false;
    window.pendingWrites = false;
    window.service = {
      doc:path=>({
        path,
        get:async()=>({
          metadata:{fromCache:cached,hasPendingWrites:pendingWrites},
          exists:Object.hasOwn(docs,path),data:()=>structuredClone(docs[path])
        }),
        set:async value=>{
          if (offline) throw Error('deliberate interruption');
          if (path!=='data/users/'+account+'/campaign') throw Error('wrong owner');
          docs[path]=structuredClone(value);
          writes.push({path,run:value.run});
        }
      })
    };
    window.claude = {use:async k=>k==='db' ? service : {id:async()=>account}};
    window.connect = async id=>{window.account=id; await p.join(await cloudAdapter());};
  });
}

try {
  browser = await chromium.launch({channel:'msedge',args:['--mute-audio']});
  for (const mode of ['web','idb']) {
    const context = await browser.newContext(), a = await open(context,mode);
    assert.equal(await a.evaluate(()=>!!navigator.locks), mode==='web');
    assert.equal(await a.evaluate(()=>win()),115);
    const b = await open(context,mode);
    // Both handlers can start on the same revision. Even if the purchase
    // commits first, the winning award must retain the debit.
    const [pay,bought] = await Promise.all([a.evaluate(()=>win('c1m2')),b.evaluate(()=>p.buy('hide'))]);
    assert.equal(pay,140);
    assert.equal(bought,true);
    for (const page of [a,b]) {
      await page.waitForFunction(()=>p.s.pts===175 && p.next==='c1m3' && p.level('hide')===1);
      assert.equal(await page.evaluate(()=>p.s.earn),255);
    }
    assert(await a.evaluate(()=>updates>0) || await b.evaluate(()=>updates>0));
    await reload(b);
    assert.deepEqual(await b.evaluate(()=>[p.s.earn,p.s.pts,p.next,p.level('hide')]),[255,175,'c1m3',1]);
    results.push({id:10,mode,check:'Simultaneous win and purchase, cross-tab notification and reload'});

    const ticket = await b.evaluate(()=>p.ticket());
    assert(await a.evaluate(()=>p.restart()));
    await b.waitForFunction(()=>p.s.run===1);
    assert.equal(await b.evaluate(t=>p.award('c1m3',true,'S',200,9000,t),ticket),null);
    await reload(a);
    assert.deepEqual(await a.evaluate(()=>[p.s.earn,p.next]),[0,'c1m1']);
    results.push({id:10,mode,check:'Stale mission after reset cannot revive the old run'});

    await a.evaluate(()=>win());
    await b.waitForFunction(()=>p.s.pts===115);
    const buys = await Promise.all([a.evaluate(()=>p.buy('hide')),b.evaluate(()=>p.buy('might'))]);
    assert.equal(buys.filter(Boolean).length,1);
    await reload(b);
    assert.equal(await b.evaluate(()=>p.s.pts),35);
    results.push({id:10,mode,check:'Two tabs racing for one affordable purchase'});

    await a.waitForFunction(()=>p.s.pts===35);
    const [reset,refund] = await Promise.all([a.evaluate(()=>p.restart()),b.evaluate(()=>p.refund())]);
    await reload(b);
    assert.equal(await b.evaluate(()=>p.spent),0);
    if (reset) assert.deepEqual(await b.evaluate(()=>[p.s.run,p.s.earn,p.next]),[2,0,'c1m1']);
    else {
      assert(refund);
      assert.deepEqual(await b.evaluate(()=>[p.s.run,p.s.pts,p.next]),[1,115,'c1m2']);
    }
    results.push({id:10,mode,check:'Refund versus reset stays internally consistent'});
    // Simulate an out-of-date renderer persisting its old synchronous mirror.
    // Even a fresh page must use the last committed record to make a purchase.
    const current = await b.evaluate(()=>p.s);
    await b.evaluate(old=>localStorage.setItem('ruin.camp',JSON.stringify(old)),legacy);
    await reload(b);
    await b.waitForFunction(expected=>p.s.run===expected.run && p.s.rev===expected.rev,current);
    assert.deepEqual(await b.evaluate(()=>p.s),current);
    results.push({id:10,mode,check:'A stale startup mirror cannot roll back a committed revision'});
    await context.close();
  }

  {
    const context = await browser.newContext(), a = await open(context,'blocked');
    assert(await a.evaluate(()=>p.local.temporary));
    assert.equal(await a.evaluate(()=>win()),115);
    assert.equal(await a.evaluate(()=>p.buy('hide')),true);
    assert.equal(await a.evaluate(()=>p.s.pts),35);
    results.push({id:10,check:'Storage disabled retains playable session without durable writes'});
    await context.close();
  }

  {
    const context = await browser.newContext(), a = await open(context);
    await a.evaluate(raw=>localStorage.setItem('ruin.camp',JSON.stringify(raw)),legacy);
    await reload(a);
    assert.equal(await a.evaluate(()=>p.next),'c1m2');
    await host(a);
    await a.evaluate(()=>connect('a'));
    assert.deepEqual(await a.evaluate(()=>[p.s.earn,p.canImport,writes.length]),[0,true,0]);
    await a.evaluate(async()=>{await win(); await p.buy('hide'); await flush();});
    const original = await a.evaluate(()=>docs['data/users/a/campaign']);
    assert.equal(original.pts,35);
    const ticket = await a.evaluate(()=>p.ticket());
    await a.evaluate(()=>connect('b'));
    assert.deepEqual(await a.evaluate(()=>[p.s.earn,p.level('hide'),p.next]),[0,0,'c1m1']);
    assert.equal(await a.evaluate(t=>p.award('c1m2',true,'A',100,1100,t),ticket),null);
    assert.equal(await a.evaluate(()=>Object.hasOwn(docs,'data/users/b/campaign')),false);
    await a.evaluate(async()=>{await win();await win('c1m2');await flush();});
    await a.evaluate(()=>connect('a'));
    assert.deepEqual(await a.evaluate(()=>p.s),original);
    results.push({id:16,check:'A and B on one storage partition retain separate hosted and local progress'});

    await a.evaluate(()=>connect(null));
    assert.deepEqual(await a.evaluate(()=>[p.s.pts,p.level('hide'),p.next]),[115,0,'c1m2']);
    await a.evaluate(async()=>{await win();await flush();});
    assert.deepEqual(await a.evaluate(()=>docs['data/users/a/campaign']),original);
    assert.equal(await a.evaluate(()=>docs['data/users/b/campaign'].earn),255);
    assert.deepEqual(await a.evaluate(()=>JSON.parse(localStorage.getItem('ruin.camp.migration')).local),legacy);
    await a.evaluate(()=>connect('c'));
    assert.equal(await a.evaluate(()=>p.s.earn),0);
    assert(await a.evaluate(()=>p.importGuest()));
    await a.evaluate(()=>flush());
    assert.equal(await a.evaluate(()=>docs['data/users/c/campaign'].earn),155);
    await a.evaluate(()=>connect(null));
    assert.equal(await a.evaluate(()=>p.s.earn),155);
    results.push({id:16,check:'Guest remains independent and transfers only after explicit import'});

    const other = await browser.newContext(), second = await open(other);
    await host(second);
    await second.evaluate(async saved=>{docs=saved;await connect('b');},await a.evaluate(()=>docs));
    assert.deepEqual(await second.evaluate(()=>[p.s.pts,p.next,p.level('hide')]),[255,'c1m3',0]);
    await second.evaluate(()=>connect(null));
    assert.equal(await second.evaluate(()=>p.s.earn),0);
    results.push({id:16,check:'Fresh browser profile reads B exclusively and retains a separate guest'});
    await other.close();
    await context.close();
  }

  {
    const context = await browser.newContext(), a = await open(context);
    await host(a);
    await a.evaluate(async()=>{
      await connect('a');
      await win();
      await flush();
      cached=true;
      await p.restart();
      await flush();
    });
    assert.deepEqual(await a.evaluate(()=>[p.s.run,p.s.earn,docs['data/users/a/campaign'].run]),[1,0,0]);
    const count = await a.evaluate(()=>writes.length);
    await a.evaluate(async()=>{cached=false; pendingWrites=true; await p.push();});
    assert.equal(await a.evaluate(()=>writes.length),count);
    results.push({id:9,check:'Cached and pending snapshots cannot authorize a write'});

    await a.evaluate(async()=>{pendingWrites=false;offline=true;await p.push();});
    assert.equal(await a.evaluate(()=>writes.length),count);
    const saved = await a.evaluate(()=>docs);
    await reload(a); await host(a);
    await a.evaluate(async saved=>{docs=saved;await connect('a');},saved);
    assert.deepEqual(await a.evaluate(()=>[p.s.run,p.s.earn,docs['data/users/a/campaign'].run]),[1,0,1]);
    assert.deepEqual(await a.evaluate(()=>docs['data/users/a/campaign'].done),{});
    results.push({id:9,check:'A disconnected zero-balance reset resumes after browser reload and sign-in'});

    await a.evaluate(async()=>{
      let calls=0;
      service.runTransaction = async fn=>fn({get:doc=>doc.get(),set:(doc,v)=>{calls++; return doc.set(v);}});
      await win();
      await flush();
      window.calls=calls;
    });
    assert.equal(await a.evaluate(()=>calls),1);
    assert.equal(await a.evaluate(()=>docs['data/users/a/campaign'].earn),115);
    results.push({id:9,check:'Transaction-capable account store commits against a confirmed snapshot'});
    await a.evaluate(async()=>{
      account='b';
      await p.push();
    });
    assert.equal(await a.evaluate(()=>Object.hasOwn(docs,'data/users/b/campaign')),false);
    assert(await a.evaluate(()=>p.issue.length>0));
    results.push({id:16,check:'Identity changes revoke the old adapter before a server write'});
    await context.close();
  }

  {
    const x = await browser.newContext(), y = await browser.newContext();
    const a = await open(x), b = await open(y);
    await host(a); await host(b);
    await a.evaluate(async()=>{await connect('shared'); await win(); await flush();});
    await b.evaluate(async shared=>{docs=shared;await connect('shared');},await a.evaluate(()=>docs));
    await a.evaluate(async()=>{offline=true;await win('c1m2');await flush();});
    await b.evaluate(async()=>{for(let i=0;i<4;i++)await win();await flush();});
    await a.evaluate(async shared=>{docs=shared;offline=false;await p.push();},await b.evaluate(()=>docs));
    assert.deepEqual(await a.evaluate(()=>[p.s.pts,p.next]),[415,'c1m3']);
    const saved = await a.evaluate(()=>docs);
    await b.evaluate(async shared=>{docs=shared;await p.push();await p.push();},saved);
    assert.deepEqual(await b.evaluate(()=>docs),saved);
    assert.equal(await b.evaluate(()=>p.s.earn),415);
    assert.equal(await b.evaluate(()=>p.next),'c1m3');
    results.push({id:11,check:'Two independent browser installations merge the shared win once, including all newly earned points'});
    await x.close(); await y.close();
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:results.length,results},null,2));
} finally {
  await browser?.close();
  server.close();
}
