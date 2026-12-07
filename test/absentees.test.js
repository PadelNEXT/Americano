const assert = require('assert');
const A = require('../src/absentees.js');
const N = require('../src/names.js');

// CSV: quotes, delimiter in field, NL headers, hide last names
const csv = 'Voornaam;Achternaam;E-mail\nJan;"de Vries";JAN@x.nl\n"Piet";"O;Brien";p@x.nl\n';
const rows = N.importContacts(csv);
assert.deepStrictEqual(rows.map(r => r.name), ['Jan de V.', 'Piet O.']);
assert.strictEqual(rows[0].email, 'jan@x.nl');
assert.strictEqual(rows[0].fullName, 'Jan de Vries');
assert.strictEqual(N.importContacts(csv, { hideLast: false })[1].name, 'Piet O;Brien');
assert.deepStrictEqual(N.importContacts('Name,Level\nAnna Bos,3\n')[0], { name: 'Anna B.', fullName: 'Anna Bos', email: '', level: '3' });

// register
const p = { fullName: 'Jan de Vries', email: 'jan@x.nl' };
let reg = A.addAbsences([], [p], '2026-11-01');
assert.strictEqual(A.flag(reg[0]), 'inquiry');
reg = A.addAbsences(reg, [p], '2026-11-01');           // idempotent per date
assert.strictEqual(A.count(reg[0]), 1);
reg = A.addAbsences(reg, [p], '2026-11-08');
assert.strictEqual(A.flag(reg[0]), null);
reg = A.addAbsences(reg, [{ ...p, email: 'JAN@x.nl' }], '2026-11-15');
assert.strictEqual(A.flag(reg[0]), 'review');

// merge between hosts: stale copy + new one → union, idempotent
const other = A.addAbsences([], [p, { fullName: 'Kim', email: '' }], '2026-11-22');
const m = A.merge(reg, other);
assert.strictEqual(m.length, 2);
assert.strictEqual(A.count(m[0]), 4);
assert.deepStrictEqual(A.merge(m, other), m);

// round-trip incl. quotes
const back = A.parse(A.serialize(m));
assert.deepStrictEqual(back, m);
assert.throws(() => A.parse('a,b\n1,2\n'));

// prune
assert.strictEqual(A.prune(m, '2026-11-20').length, 2);
assert.strictEqual(A.prune(m, '2026-11-23').length, 0);
assert.strictEqual(A.prune(m, '2027-01-01').length, 0);

assert.ok(A.mailto('a@b.nl', 'Hi & you', 'x y').startsWith('mailto:a@b.nl?subject=Hi%20%26%20you&body=x%20y'));
// stale copy never loses dates; 3-file merge is order-independent
const A1 = A.addAbsences([], [p], '2026-01-01'), A2 = A.addAbsences(A1, [p], '2026-02-01'), A3 = A.addAbsences([], [{ fullName: 'Kim', email: '' }], '2026-03-01');
assert.deepStrictEqual(A.merge(A.merge(A1, A2), A3).map(r => [r.key, r.dates]).sort(), A.merge(A.merge(A3, A2), A1).map(r => [r.key, r.dates]).sort());
assert.strictEqual(A.count(A.merge(A1, A2)[0]), 2);
// prune boundary: last absence exactly on cut-off is kept
assert.strictEqual(A.prune(A1, '2026-01-01').length, 1);
assert.strictEqual(A.prune(A1, '2026-01-02').length, 0);
console.log('absentees tests passed');
