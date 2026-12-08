'use strict';
// Local server for the reception PC (Node built-ins only): serves dist/site and the absence register API.
// Usage: node tools/serve.js [port] [--data=<dir>]   (data dir also via env PADEL_DATA; default C:\\PadelData)
// Service workers need http://localhost (or https), not file://. Listens on 127.0.0.1 only.
const http = require('http');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'dist', 'site');
const store = require('./store.js');
const args = process.argv.slice(2);
const port = +args.find(a => /^\d+$/.test(a)) || 8080;
const dataArg = args.find(a => a.startsWith('--data='));
const dataDir = dataArg ? dataArg.slice('--data='.length) : process.env.PADEL_DATA || store.defaultDir();
const db = store.open(dataDir);

const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const send = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};
const readJson = req => new Promise((resolve, reject) => {
  let size = 0; const chunks = [];
  req.on('data', c => { size += c.length; if (size > 100 * 1024) { reject(Object.assign(new Error('Too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
  req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch (e) { reject(new Error('Invalid JSON')); } });
  req.on('error', reject);
});

// API guards: local Host only (DNS rebinding), same Origin, custom header + JSON body (forces a CORS
// preflight that is never answered, so other websites in the browser cannot read or write the register).
async function api(req, res, pathname) {
  const host = (req.headers.host || '').replace(/:\d+$/, '');
  if (!['localhost', '127.0.0.1'].includes(host)) return send(res, 403, { error: 'Forbidden' });
  if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) return send(res, 403, { error: 'Forbidden' });
  if (req.headers['x-padel'] !== '1') return send(res, 403, { error: 'Forbidden' });
  if (req.method !== 'GET' && req.method !== 'DELETE' && !/^application\/json/i.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'JSON required' });
  const now = new Date().toISOString();
  const id = (pathname.match(/^\/api\/records\/([\w-]{1,64})$/) || [])[1];
  const write = (r, status = 200, extra = {}) => { const warning = db.save(r.data, today()); send(res, status, { ...extra, warning }); };
  if (req.method === 'GET' && pathname === '/api/health') return send(res, 200, { ok: true });
  if (req.method === 'GET' && pathname === '/api/register') {
    const d = db.get();
    return send(res, 200, { today: today(), records: d.records, people: d.people, managers: db.config().managers, csv: db.csv() });
  }
  if (req.method === 'POST' && pathname === '/api/records') { const r = store.addRecord(db.get(), await readJson(req), now); return write(r, 201, { record: r.record }); }
  if (req.method === 'PUT' && id) { const r = store.updateRecord(db.get(), id, await readJson(req), now); return write(r, 200, { record: r.record }); }
  if (req.method === 'DELETE' && id) return write(store.deleteRecord(db.get(), id));
  if (req.method === 'POST' && pathname === '/api/people/mark') {
    const b = await readJson(req);
    const r = store.markPerson(db.get(), b.email, b.action, b.level, now);
    return write(r, 200, { person: r.person });
  }
  send(res, 404, { error: 'Not found' });
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://x').pathname;
  if (pathname.startsWith('/api/')) {
    return api(req, res, pathname).catch(e => send(res, e.status || 400, { error: e.message }));
  }
  let rel;
  try { rel = decodeURIComponent(pathname).replace(/\/$/, '/index.html'); } catch (e) { res.writeHead(400); return res.end('Bad request'); }
  const file = path.join(root, path.normalize(rel));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(file).pipe(res);
});
// Already running (second start from the shortcut): exit quietly.
server.on('error', e => { if (e.code === 'EADDRINUSE') { console.log(`Already running on port ${port}`); process.exit(0); } throw e; });
server.listen(port, '127.0.0.1', () => {
  try { fs.writeFileSync(path.join(dataDir, 'server.pid'), String(process.pid)); } catch (e) { /* ignore */ }
  console.log(`Serving dist/site on http://localhost:${port}/ (data: ${dataDir})`);
});
