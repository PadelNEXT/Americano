/* Padel Americano — absence register logic (pure, no DOM, no storage). Used by the app and tools/store.js.
   Record: {id, date, time, court, source: americano|open, kind: no-show|late|late-cancel|other, name, email, note, host,
   tournamentId}. Only no-shows count (late, late cancel and other are tracked, never counted); window = last 12 months; counter is never reset. */
(function (root) {
  'use strict';
  const LEVELS = [3, 4, 5];                     // management is informed at each of these counts

  function cutoffISO(todayISO) {
    const d = new Date(todayISO + 'T00:00:00Z');
    d.setUTCFullYear(d.getUTCFullYear() - 1);
    return d.toISOString().slice(0, 10);
  }
  const byDate = (a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''));

  // Per person (by e-mail): counts and pending actions. people = server person state {email: {firstMailAt, notified}}.
  function summarize(records, people, todayISO) {
    const cut = cutoffISO(todayISO);
    const map = new Map();
    for (const r of records.filter(x => x.date >= cut).slice().sort(byDate)) {
      let p = map.get(r.email);
      if (!p) { p = { email: r.email, name: r.name, records: [], noShows: 0, late: 0, lateCancels: 0, other: 0, americano: 0, open: 0 }; map.set(r.email, p); }
      p.name = r.name;                          // latest name wins
      p.records.push(r);
      if (r.kind === 'no-show') p.noShows++;
      else if (r.kind === 'late') p.late++;
      else if (r.kind === 'other') p.other++;
      else p.lateCancels++;
      if (r.source === 'americano') p.americano++; else p.open++;
    }
    return Array.from(map.values()).map(p => {
      const st = (people || {})[p.email] || {};
      const notified = new Set((st.notified || []).map(n => n.level));
      const first = p.records.find(r => r.kind === 'no-show');
      // First-no-show mail: only when the first no-show was an Americano, and not yet mailed.
      const needsMail = p.noShows >= 1 && !!first && first.source === 'americano' && !st.firstMailAt;
      const notify = LEVELS.filter(l => p.noShows >= l && !notified.has(l));
      return { ...p, firstMailAt: st.firstMailAt || null, notified: st.notified || [], needsMail, notify,
        last: p.records[p.records.length - 1].date };
    }).sort((a, b) => b.noShows - a.noShows || b.last.localeCompare(a.last) || a.name.localeCompare(b.name));
  }

  // Status key for a person: 'block' (≥4: block advised), 'management' (≥3), 'mail' (1st), 'ok'.
  const status = p => p.noShows >= 4 ? 'block' : p.noShows >= 3 ? 'management' : p.noShows >= 1 ? 'first' : 'ok';

  // Americano sync: desired = [{email, name, kind}] for this tournament → ops against the register.
  // known = e-mails of the tournament's players we still know; only those records may be removed (so clearing
  // personal data or removing a player never deletes history).
  function syncPlan(records, tournamentId, desired, known, dateISO) {
    const knownSet = new Set((known || []).map(e => e.toLowerCase()));
    const mine = records.filter(r => r.source === 'americano' && r.tournamentId === tournamentId);
    const want = new Map();
    for (const d of desired) if (d.email) want.set(d.email.toLowerCase(), d);
    const ops = [];
    for (const r of mine) {
      if (r.manual) { want.delete(r.email); continue; }   // edited by hand on the Absences tab: never overwritten
      const d = want.get(r.email);
      if (!d) { if (knownSet.has(r.email)) ops.push({ op: 'delete', id: r.id }); }
      else if (d.kind !== r.kind || d.name !== r.name) ops.push({ op: 'update', id: r.id, patch: { kind: d.kind, name: d.name } });
      want.delete(r.email);
    }
    for (const [email, d] of want) {
      ops.push({ op: 'add', record: { date: dateISO, source: 'americano', kind: d.kind, name: d.name, email, tournamentId } });
    }
    return ops;
  }

  // Old absentees-master.csv register ({fullName, email, dates}) → records. Entries without e-mail are skipped.
  function fromLegacy(reg, existing) {
    const have = new Set((existing || []).map(r => r.email + '|' + r.date));
    const out = []; let skipped = 0;
    for (const p of reg) {
      if (!p.email) { skipped++; continue; }
      for (const date of p.dates) {
        if (have.has(p.email + '|' + date)) continue;
        have.add(p.email + '|' + date);
        out.push({ date, source: 'americano', kind: 'no-show', name: p.fullName || p.email, email: p.email, note: 'Imported from absentees-master.csv' });
      }
    }
    return { records: out, skipped };
  }

  // Known people for the name field: latest name per e-mail, plus extra [{name, email}] (e.g. tournament contacts).
  function knownPeople(records, extra) {
    const m = new Map();
    for (const r of records.slice().sort(byDate)) m.set(r.email, { name: r.name, email: r.email });
    for (const x of extra || []) if (x.email && !m.has(x.email.toLowerCase())) m.set(x.email.toLowerCase(), { name: x.name, email: x.email.toLowerCase() });
    return Array.from(m.values()).sort((a, b) => a.name.localeCompare(b.name));
  }

  // mailto: with several recipients (comma separated; '@' kept readable).
  const mailto = (to, subject, body) => 'mailto:' + [].concat(to).map(e => encodeURIComponent(e).replace(/%40/g, '@')).join(',') +
    '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);

  const api = { LEVELS, cutoffISO, summarize, status, syncPlan, fromLegacy, knownPeople, mailto };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Register = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
