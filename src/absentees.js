/* Padel Americano — absentee register (pure, no DOM, no storage). Personal data: keep files OUT of Git. */
(function (root) {
  'use strict';
  const Names = typeof require !== 'undefined' && typeof module !== 'undefined' ? require('./names.js') : root.Names;
  const HEAD = ['email', 'name', 'count', 'dates'];

  // Identity: e-mail if known, else normalised name.
  const keyOf = p => (p.email || '').trim().toLowerCase() || 'name:' + Names.key(p.fullName || p.name || '');

  // Register = array of {key, fullName, email, dates:[ISO]}; count = dates.length (one absence per tournament date).
  function addAbsences(reg, people, dateISO) {
    const out = reg.map(r => ({ ...r, dates: r.dates.slice() }));
    for (const p of people) {
      const k = keyOf(p);
      let r = out.find(x => x.key === k);
      if (!r) { r = { key: k, fullName: p.fullName || p.name || '', email: (p.email || '').toLowerCase(), dates: [] }; out.push(r); }
      if (!r.email && p.email) r.email = p.email.toLowerCase();
      if (!r.dates.includes(dateISO)) r.dates.push(dateISO);
      r.dates.sort();
    }
    return out;
  }

  // Union by key; dates are unioned, so counts agree between hosts and re-merging is idempotent.
  function merge(a, b) {
    return b.reduce((acc, r) => {
      const hit = acc.find(x => x.key === r.key);
      if (!hit) return acc.concat([{ ...r, dates: r.dates.slice() }]);
      return acc.map(x => x !== hit ? x : { ...x, email: x.email || r.email, fullName: x.fullName || r.fullName,
        dates: Array.from(new Set(x.dates.concat(r.dates))).sort() });
    }, a.map(r => ({ ...r, dates: r.dates.slice() })));
  }

  const count = r => r.dates.length;
  // 'inquiry' on the 1st absence, 'review' from the 3rd (staff decide on blocking manually), else null.
  const flag = r => count(r) >= 3 ? 'review' : count(r) === 1 ? 'inquiry' : null;
  // Data minimisation: drop people whose last absence is older than the cut-off.
  const prune = (reg, cutoffISO) => reg.filter(r => r.dates.length && r.dates[r.dates.length - 1] >= cutoffISO);

  const esc = v => /[",;\n\r]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
  function serialize(reg) {
    return [HEAD.join(',')].concat(reg.map(r => [r.email, r.fullName, count(r), r.dates.join('|')].map(esc).join(','))).join('\n') + '\n';
  }
  function parse(text) {
    const rows = Names.parseCsv(text);
    if (!rows.length) return [];
    const h = rows[0].map(x => x.toLowerCase());
    if (!HEAD.every(x => h.includes(x))) throw new Error('Not an absentee register file');
    const i = x => h.indexOf(x);
    return rows.slice(1).map(r => {
      const dates = (r[i('dates')] || '').split('|').filter(Boolean).sort();
      const p = { email: (r[i('email')] || '').toLowerCase(), fullName: r[i('name')] || '' };
      return { key: keyOf(p), fullName: p.fullName, email: p.email, dates };
    }).filter(r => r.dates.length);
  }

  // mailto: link for the first-absence inquiry. subject/body come from strings (templated by the caller).
  const mailto = (email, subject, body) => 'mailto:' + encodeURIComponent(email).replace(/%40/g, '@') +
    '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);

  const api = { keyOf, addAbsences, merge, count, flag, prune, serialize, parse, mailto };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Absentees = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
