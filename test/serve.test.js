// Starts tools/serve.js on a free port with a temp data folder and checks the API + its guards.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'padel-serve-'));
const port = 18000 + Math.floor(Math.random() * 1000);
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'tools', 'serve.js'), String(port), '--data=' + dir], { stdio: ['ignore', 'pipe', 'inherit'] });

function req(method, p, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : JSON.stringify(body);
    const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: {
      'X-Padel': '1', ...(data ? { 'Content-Type': 'application/json' } : {}), ...headers } }, res => {
      let s = ''; res.on('data', c => s += c); res.on('end', () => resolve({ status: res.statusCode, body: /json/.test(res.headers['content-type'] || '') ? JSON.parse(s) : s }));
    });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}

(async () => {
  await new Promise(ok => srv.stdout.on('data', d => /Serving/.test(d) && ok()));
  const rec = { date: '2026-11-20', source: 'open', kind: 'no-show', name: 'Jan', email: 'jan@x.nl', time: '19:30', court: '3' };

  // guards
  assert.strictEqual((await req('GET', '/api/register', undefined, { 'X-Padel': '' })).status, 403);
  assert.strictEqual((await req('GET', '/api/register', undefined, { Host: 'evil.com:' + port })).status, 403);
  assert.strictEqual((await req('POST', '/api/records', rec, { Origin: 'https://evil.com' })).status, 403);
  assert.strictEqual((await req('POST', '/api/records', undefined, { 'Content-Type': 'text/plain' })).status, 415);
  assert.strictEqual((await req('GET', '/%E0%A4%A')).status, 400);              // malformed URL: no crash

  // CRUD
  assert.deepStrictEqual((await req('GET', '/api/health')).body, { ok: true });
  const add = await req('POST', '/api/records', rec);
  assert.strictEqual(add.status, 201);
  const id = add.body.record.id;
  assert.strictEqual((await req('POST', '/api/records', { ...rec, email: 'x' })).status, 400);
  assert.strictEqual((await req('PUT', '/api/records/' + id, { kind: 'late-cancel' })).body.record.kind, 'late-cancel');
  assert.strictEqual((await req('POST', '/api/people/mark', { email: 'jan@x.nl', action: 'notified', level: 3 })).status, 200);
  const reg = (await req('GET', '/api/register')).body;
  assert.strictEqual(reg.records.length, 1);
  assert.strictEqual(reg.people['jan@x.nl'].notified[0].level, 3);
  assert.deepStrictEqual(reg.managers, []);
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(reg.today));
  assert.ok(fs.readFileSync(path.join(dir, 'absences.csv'), 'utf8').includes('late-cancel'));
  assert.strictEqual((await req('DELETE', '/api/records/' + id)).status, 200);
  assert.strictEqual((await req('DELETE', '/api/records/' + id)).status, 404);
  assert.strictEqual((await req('GET', '/api/nope')).status, 404);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'server.pid'), 'utf8'), String(srv.pid));

  // static app still served
  assert.strictEqual((await req('GET', '/')).status, 200);
  console.log('serve tests passed');
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => { srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); });
