const assert = require('assert');
const R = require('../src/register.js');

let n = 0;
const rec = (o) => ({ id: 'r' + (++n), time: '', court: '', note: '', host: '', tournamentId: '', name: 'Jan', email: 'jan@x.nl',
  source: 'open', kind: 'no-show', date: '2026-11-01', ...o });
const today = '2026-12-07';

// counting: only no-shows, 12-month window, americano + open combined
const recs = [
  rec({ date: '2025-12-06' }),                                   // outside window
  rec({ date: '2026-01-10', source: 'americano' }),
  rec({ date: '2026-03-10', kind: 'late-cancel' }),
  rec({ date: '2026-05-10' }),
  rec({ email: 'kim@x.nl', name: 'Kim', date: '2026-06-01' }),
];
let s = R.summarize(recs, {}, today);
const jan = s.find(p => p.email === 'jan@x.nl');
assert.strictEqual(jan.noShows, 2);
assert.strictEqual(jan.lateCancels, 1);
const mix = R.summarize([rec({ kind: 'late' }), rec({ kind: 'other' }), rec({ kind: 'no-show' })], {}, today)[0];
assert.deepStrictEqual([mix.noShows, mix.late, mix.other, mix.lateCancels], [1, 1, 1, 0]);
assert.strictEqual(jan.americano, 1);
assert.strictEqual(jan.open, 2);
assert.strictEqual(jan.needsMail, true);                         // first no-show was an Americano
assert.deepStrictEqual(jan.notify, []);
assert.strictEqual(R.status(jan), 'first');
assert.strictEqual(s[0].email, 'jan@x.nl');                      // sorted by no-shows
const kim = s.find(p => p.email === 'kim@x.nl');
assert.strictEqual(kim.needsMail, false);                        // open match: no mail
assert.strictEqual(R.summarize(recs, { 'jan@x.nl': { firstMailAt: 'x' } }, today)[0].needsMail, false);
// late cancel alone: no mail, no count
assert.strictEqual(R.summarize([rec({ email: 'a@x.nl', kind: 'late-cancel', source: 'americano' })], {}, today)[0].needsMail, false);

// management levels 3, 4, 5
const many = [1, 2, 3, 4].map(i => rec({ email: 'm@x.nl', date: `2026-0${i}-01` }));
s = R.summarize(many, {}, today)[0];
assert.deepStrictEqual(s.notify, [3, 4]);
assert.strictEqual(R.status(s), 'block');
s = R.summarize(many, { 'm@x.nl': { notified: [{ level: 3, at: 'x' }] } }, today)[0];
assert.deepStrictEqual(s.notify, [4]);
assert.strictEqual(R.status(R.summarize(many.slice(0, 3), {}, today)[0]), 'management');

// sync plan for one tournament
const reg = [
  rec({ id: 'a1', source: 'americano', tournamentId: 't1', email: 'a@x.nl', name: 'A', kind: 'no-show' }),
  rec({ id: 'b1', source: 'americano', tournamentId: 't1', email: 'b@x.nl', name: 'B', kind: 'no-show' }),
  rec({ id: 'o1', source: 'americano', tournamentId: 't0', email: 'c@x.nl' }),     // other tournament: untouched
];
const ops = R.syncPlan(reg, 't1', [{ email: 'A@x.nl', name: 'A', kind: 'late-cancel' }, { email: 'c@x.nl', name: 'C', kind: 'no-show' }, { email: '', name: 'X', kind: 'no-show' }], ['a@x.nl', 'b@x.nl', 'c@x.nl'], '2026-12-07');
assert.deepStrictEqual(ops, [
  { op: 'update', id: 'a1', patch: { kind: 'late-cancel', name: 'A' } },
  { op: 'delete', id: 'b1' },
  { op: 'add', record: { date: '2026-12-07', source: 'americano', kind: 'no-show', name: 'C', email: 'c@x.nl', tournamentId: 't1' } },
]);
assert.deepStrictEqual(R.syncPlan(reg, 't1', [{ email: 'a@x.nl', name: 'A', kind: 'no-show' }, { email: 'b@x.nl', name: 'B', kind: 'no-show' }], ['a@x.nl'], 'x'), []);
assert.deepStrictEqual(R.syncPlan(reg, 't1', [], [], 'x'), []);                  // contacts cleared: nothing deleted
// hand-edited record: no update, no delete, no duplicate add
const man = [rec({ id: 'm1', source: 'americano', tournamentId: 't1', email: 'a@x.nl', name: 'Anna', kind: 'late-cancel', manual: true })];
assert.deepStrictEqual(R.syncPlan(man, 't1', [{ email: 'a@x.nl', name: 'A', kind: 'no-show' }], ['a@x.nl'], 'x'), []);
assert.deepStrictEqual(R.syncPlan(man, 't1', [], ['a@x.nl'], 'x'), []);

// legacy import: one record per date, dedupe, skip without e-mail
const leg = R.fromLegacy([{ fullName: 'Jan', email: 'jan@x.nl', dates: ['2026-11-01', '2026-11-08'] }, { fullName: 'Kim', email: '', dates: ['2026-11-01'] }],
  [rec({ email: 'jan@x.nl', date: '2026-11-01' })]);
assert.strictEqual(leg.records.length, 1);
assert.strictEqual(leg.records[0].date, '2026-11-08');
assert.strictEqual(leg.skipped, 1);

// known people + mailto
assert.deepStrictEqual(R.knownPeople([rec({ name: 'Jan old', date: '2026-01-01' }), rec({ name: 'Jan de Vries' })], [{ name: 'Kim', email: 'KIM@x.nl' }, { name: 'X', email: '' }]),
  [{ name: 'Jan de Vries', email: 'jan@x.nl' }, { name: 'Kim', email: 'kim@x.nl' }]);
assert.strictEqual(R.mailto(['a@x.nl', 'b@x.nl'], 'S 1', 'B'), 'mailto:a@x.nl,b@x.nl?subject=S%201&body=B');

console.log('register tests passed');
