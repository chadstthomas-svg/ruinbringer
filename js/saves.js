// All local read/validate/write operations for the campaign run under one
// origin-wide lock. A notification is only a UI refresh, never the lock.
let db;
function transaction(key,fn) {
  db ??= new Promise((resolve,reject)=>{
    const req = indexedDB.open('ruin.campaign.lock',1);
    req.onupgradeneeded = ()=>req.result.createObjectStore('writes');
    req.onsuccess = ()=>resolve(req.result);
    req.onerror = ()=>reject(req.error);
  });
  return db.then(database=>new Promise((resolve,reject)=>{
    // IndexedDB schedules overlapping readwrite transactions serially, even
    // in different tabs. The callback must be synchronous here.
    const tx = database.transaction('writes','readwrite');
    let result;
    const store = tx.objectStore('writes'), read = store.get(key);
    read.onsuccess = ()=>{
      try { result = fn(read.result,v=>store.put(v,key)); } catch (e) { reject(e); tx.abort(); }
    };
    tx.oncomplete = ()=>resolve(result);
    tx.onabort = ()=>reject(tx.error);
  }));
}

export function newId() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
}

export function browserCampaign() {
  let cache, temporary = false;
  try {
    cache = window.localStorage;
    cache.getItem('ruin.camp');
    if (!window.indexedDB) throw Error('No shared writer');
  } catch {
    // Storage disabled. Keep play available and never overwrite durable data.
    const memory = new Map();
    cache = {getItem:k=>memory.get(k) ?? null,setItem:(k,v)=>memory.set(k,v)};
    temporary = true;
  }
  function scope(owner = null) {
    const key = owner ? 'ruin.camp.user.' + owner.length + '-' + encodeURIComponent(owner) : 'ruin.camp';
    let active;
    const store = {
      owner, temporary, scope,
      // localStorage is a synchronous startup mirror. A second renderer
      // can observe a stale mirror even inside a Web Lock, so use the
      // transactional record for the authoritative read on each mutation.
      get:()=>active?.record ?? JSON.parse(cache.getItem(key)),
      set(v) {
        if (active) { active.put(v); active.record = v; }
        cache.setItem(key,JSON.stringify(v));
      },
      writer() {
        // Reuse one counter per local installation and account. Called only
        // inside a locked commit, never read from a remote save.
        const id = cache.getItem(key+'.writer');
        if (id && /^[a-f0-9]{32}$/.test(id)) return id;
        const fresh = newId();
        cache.setItem(key+'.writer',fresh);
        return fresh;
      },
      backup(local,remote) {
        // Keep the original migration pair, and the most recent divergence.
        const legacy = local?.v===1 || remote?.v===1;
        const suffix = legacy && !cache.getItem(key+'.migration') ? '.migration' : '.backup';
        cache.setItem(key+suffix,JSON.stringify({local,remote}));
      },
      atomic(fn) {
        if (temporary) return fn();
        const run = ()=>transaction(key,(record,put)=>{
          active = {record,put};
          try { return fn(); } finally { active = null; }
        });
        return navigator.locks ? navigator.locks.request('ruin.camp.write',run) : run();
      },
      watch(fn) {
        const refresh = event=>{
          if (event?.key && event.key!==key) return;
          if (temporary) return;
          store.atomic(fn).catch(()=>fn());
        };
        window.addEventListener('storage',refresh);
        refresh();
        return ()=>window.removeEventListener('storage',refresh);
      }
    };
    return store;
  }
  return scope();
}

// GitHub Pages uses the guest store. Embedded hosts can supply a private
// document and a confirmed account ID. Never infer identity from a save.
export async function cloud() {
  const c = window.claude;
  if (!c?.use) return null;
  const [db,user] = await Promise.all([c.use('db'),c.use('user')]);
  if (!db || !user) return null;
  const id = await user.id();
  if (!id) return null;
  const doc = db.doc('data/users/'+id+'/campaign');
  async function checkUser() {
    if (await user.id()!==id) throw Error('Account changed');
  }
  async function get() {
    for (let i=0; i<4; i++) {
      await checkUser();
      const snap = await doc.get();
      await checkUser();
      if (snap.metadata?.fromCache===false && !snap.metadata.hasPendingWrites) {
        return snap.exists ? snap.data() : null;
      }
      if (i<3) await new Promise(r=>setTimeout(r,2500));
    }
    throw Error('Campaign server has not confirmed this save');
  }
  return {
    owner:String(id), get,
    async set(value,expected) {
      await checkUser();
      if (typeof db.runTransaction==='function') {
        return db.runTransaction(async tx=>{
          const snap = await tx.get(doc);
          if (snap.metadata?.fromCache || snap.metadata?.hasPendingWrites) return false;
          const prior = snap.exists ? snap.data() : null;
          if (JSON.stringify(prior)!==JSON.stringify(expected)) return false;
          await checkUser();
          tx.set(doc,value);
          return true;
        });
      }
      // Original embedded host exposes get/set only. Re-confirm just before
      // writing and re-merge if the server changed while the lock was pending.
      if (JSON.stringify(await get())!==JSON.stringify(expected)) return false;
      await checkUser();
      await doc.set(value);
      return true;
    },
    serialize(fn) {
      return navigator.locks ? navigator.locks.request('ruin.camp.sync.'+id,fn) : fn();
    }
  };
}
