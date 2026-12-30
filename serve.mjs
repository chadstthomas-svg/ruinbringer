// Tiny static server for playing locally:  node serve.mjs  ->  http://localhost:5178
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const root = path.dirname(fileURLToPath(import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg' };
http.createServer((q, r) => {
  let raw;
  try { raw = decodeURIComponent(q.url.split('?')[0]); } catch { r.writeHead(400); return r.end('bad request'); }
  if (raw.includes('\0')) { r.writeHead(400); return r.end('bad request'); }
  let p = path.normalize(path.join(root, raw));
  if (p !== root && !p.startsWith(root + path.sep)) { r.writeHead(403); return r.end(); }
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { r.writeHead(404); return r.end('not found'); }
  r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(p).pipe(r);
}).listen(5178, '127.0.0.1', () => console.log('Ruinbringer: http://localhost:5178'));
