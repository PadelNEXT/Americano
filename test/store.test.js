const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const S = require('../tools/store.js');

const base = { date: '2026-11-20', source: 'open', kind: 'no-show', name: 'Jan de Vries', email: ' JAN@x.nl ' };
const now = '2026-12-02T10:00:00.000Z';

// validation: required fields, enums, dates, unknown fields dropped
assert.strictEqual(S.cleanRecord(base).email, 'jan@x.nl');
assert.strictEqual(S.cleanRecord({ ...base, evil: 1 }).evil, undefined);
for (const bad of [{ date: '2026-02-30' }, { date: '20-11-2026' }, { time: '24:00' }, { source: 'x' }, { kind: 'late-arrival' },
  { name: ' ' }, { email: '' }, { email: 'jan@x' }, { email: 'a;b@x.nl' }]) {
  assert.throws(() => S.cleanRecord({ ...base, ...bad }), JSON.stringify(bad));
}
assert.strictEqual(S.cleanRecord({ ...base, time: '19:30' }).time, '19:30');
assert.strictEqual(S.cleanRecord({ ...base, kind: 'late' }).kind, 'late');
assert.throws(() => S.cleanRecord({ ...base, kind: 'other' }), /note/);
assert.strictEqual(S.cleanRecord({ ...base, kind: 'other', note: 'racket thrown' }).kind, 'other');
// manual flag: only literal true passes; kept on later updates
assert.strictEqual(S.cleanRecord({ ...base, manual: true }).manual, true);
assert.strictEqual(S.cleanRecord({ ...base, manual: 'yes' }).manual, undefined);

// add / update / delete / mark
let { data, record } = S.addRecord(S.emptyData(), base, now, 'r1');
assert.strictEqual(data.records.length, 1);
assert.strictEqual(record.createdAt, now);
({ data, record } = S.updateRecord(data, 'r1', { kind: 'late-cancel', note: 'called at 18:00' }, now));
assert.strictEqual(record.kind, 'late-cancel');
assert.strictEqual(record.email, 'jan@x.nl');
assert.throws(() => S.updateRecord(data, 'r1', { email: 'nope' }, now));
assert.throws(() => S.updateRecord(data, 'zz', {}, now), /Not found/);
assert.strictEqual(S.updateRecord(S.updateRecord(data, 'r1', { manual: true }, now).data, 'r1', { note: 'x' }, now).record.manual, true);
({ data } = S.markPerson(data, 'JAN@x.nl', 'notified', 3, now));
({ data } = S.markPerson(data, 'jan@x.nl', 'notified', 3, now));     // same level once
({ data } = S.markPerson(data, 'jan@x.nl', 'mailed', null, now));
assert.strictEqual(data.people['jan@x.nl'].notified.length, 1);
assert.strictEqual(data.people['jan@x.nl'].firstMailAt, now);
assert.throws(() => S.markPerson(data, 'kim@x.nl', 'mailed', null, now), /Not found/);
assert.throws(() => S.markPerson(data, 'jan@x.nl', 'blocked', null, now));
assert.strictEqual(S.deleteRecord(data, 'r1').data.records.length, 0);

// retention: 12 months, person state follows
assert.strictEqual(S.cutoffISO('2026-12-02'), '2025-12-02');
let old = S.addRecord(data, { ...base, date: '2025-12-01', email: 'old@x.nl' }, now, 'r2').data;
old = S.markPerson(old, 'old@x.nl', 'mailed', null, now).data;
const pr = S.prune(old, '2026-12-02');
assert.deepStrictEqual(pr.records.map(r => r.id), ['r1']);
assert.deepStrictEqual(Object.keys(pr.people), ['jan@x.nl']);
assert.strictEqual(S.prune(S.addRecord(data, { ...base, date: '2025-12-02' }, now, 'r3').data, '2026-12-02').records.length, 2);

// CSV: BOM, ';', quoting, formula guard
const csv = S.toCsv(S.addRecord(data, { ...base, name: '=HYPERLINK("x")', note: 'a;b' }, now, 'r4').data);
assert.ok(csv.startsWith('﻿date;time;court;source;kind;name;email'));
assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
assert.ok(csv.includes('"a;b"'));

// files: config template, atomic JSON + backup + CSV, reload, corrupt file not overwritten
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'padel-store-'));
const db = S.open(dir);
assert.deepStrictEqual(db.csv(), { at: null, locked: [] });
assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8')), { managers: [] });
fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ managers: ['a@x.nl', 'bad'] }));
assert.deepStrictEqual(db.config().managers, ['a@x.nl']);
assert.strictEqual(db.save(S.addRecord(db.get(), base, now, 'f1').data, '2026-12-02'), null);
db.save(S.addRecord(db.get(), base, now, 'f2').data, '2026-12-02');
assert.strictEqual(S.open(dir).get().records.length, 2);
assert.strictEqual(JSON.parse(fs.readFileSync(path.join(dir, 'absences.json.bak'), 'utf8')).records.length, 1);
assert.ok(fs.readFileSync(path.join(dir, 'absences.csv'), 'utf8').includes('f2'));
const pc = fs.readFileSync(path.join(dir, 'people.csv'), 'utf8').split('\r\n');
assert.strictEqual(pc[0], '\ufeffname;email;noShows;lateCancels;americano;open;last;status;firstMailAt;managementNotified;late;other');
assert.strictEqual(pc[1], 'Jan de Vries;jan@x.nl;2;0;0;2;2026-11-20;no-show;;;0;0');
// CSV status: time of last complete write; a locked file is reported and keeps the old time
const at = db.csv().at;
assert.ok(at);
assert.ok(S.open(dir).csv().at, 'time from file after restart');
fs.rmSync(path.join(dir, 'people.csv')); fs.mkdirSync(path.join(dir, 'people.csv'));   // unwritable, like an Excel lock
assert.ok(/people\.csv/.test(db.save(db.get(), '2026-12-02')));
assert.deepStrictEqual(db.csv(), { at, locked: ['people.csv'] });
fs.rmdirSync(path.join(dir, 'people.csv'));
assert.strictEqual(db.save(db.get(), '2026-12-02'), null);
assert.deepStrictEqual(db.csv().locked, []);
fs.writeFileSync(path.join(dir, 'absences.json'), '{broken');
assert.throws(() => S.open(dir));
fs.rmSync(dir, { recursive: true, force: true });

console.log('store tests passed');
