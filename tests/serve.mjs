// node tests/serve.mjs [checkout]
// The local play server must answer 400 on a malformed percent-encoding
// instead of letting the URIError escape and kill the process, and must
// keep serving later requests afterwards.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(process.argv[2] || fileURLToPath(new URL('../../', import.meta.url)));
const port = 5178;
const wait = ms => new Promise(r => setTimeout(r, ms));

function get(p) {
  return new Promise((res, rej) => {
    const r = request({ host: '127.0.0.1', port, path: p, agent: false }, s => { s.resume(); res(s.statusCode); });
    r.on('error', e => rej(e));
    r.end();
  });
}

let busy = false;
try { busy = (await get('/')) !== undefined; } catch {}
assert(!busy, 'port 5178 already serving — kill the stale serve.mjs first');

const server = spawn(process.execPath, ['serve.mjs'], { cwd: root, stdio: 'ignore' });
try {
  let root200 = 0;
  for (let i = 0; i < 50 && !root200; i++) {
    try { root200 = await get('/'); } catch { await wait(100); }
  }
  assert.equal(root200, 200, 'server did not come up on port ' + port);
  assert.equal(await get('/%').catch(() => 0), 400, 'malformed percent-encoding must answer 400');
  assert.equal(await get('/js/main.js').catch(() => 0), 200, 'server must survive the malformed request');
} finally {
  server.kill();
}
console.log('serve.mjs: malformed URL answered 400 and the server stayed up');
