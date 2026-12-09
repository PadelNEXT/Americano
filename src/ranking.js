/* Padel Americano ranking — pure function, no DOM. */
(function (root) {
  'use strict';

  const isScore = v => Number.isInteger(v) && v >= 0;
  const hasScore = m => isScore(m.scoreA) && isScore(m.scoreB);
  const CARRY_KEYS = ['played', 'rested', 'won', 'lost', 'w', 'd', 'l'];
  const rankCmp = (a, b) => b.won - a.won || b.diff - a.diff || b.w - a.w || b.d - a.d || a.l - b.l;

  // Ranked units of a group: players, or teams (both names) in teams mode.
  function units(state, groupId) {
    if (state.mode === 'teams') {
      return state.teams.filter(t => t.groupId === groupId).map(t => ({ id: t.id, members: t.playerIds }));
    }
    return state.players.filter(p => p.groupId === groupId).map(p => ({ id: p.id, members: [p.id] }));
  }

  // One row per unit of the given group (null = all groups).
  // Only matches with both scores entered count; equal scores = draw. Rests count in rounds
  // that are confirmed or have at least one scored match. Ties on all keys share a rank (1, 1, 3).
  function computeRankings(state, groupId) {
    const pm = new Map(state.players.map(p => [p.id, p]));
    const rows = [];
    const rowOf = new Map();
    for (const g of state.groups) {
      if (groupId != null && g.id !== groupId) continue;
      for (const u of units(state, g.id)) {
        const row = {
          id: u.id, name: u.members.map(id => (pm.get(id) || { name: '?' }).name).join(' / '),
          groupId: g.id, group: g.name,
          played: 0, rested: 0, won: 0, lost: 0, diff: 0, w: 0, d: 0, l: 0, avg: 0, rank: 0,
        };
        rows.push(row);
        u.members.forEach(id => rowOf.set(id, row));
      }
    }
    const rowsFor = ids => [...new Set(ids.map(id => rowOf.get(id)).filter(Boolean))];
    for (const r of state.rounds || []) {
      if (r.status !== 'confirmed' && !r.matches.some(hasScore)) continue;
      for (const row of rowsFor(r.resting)) row.rested++;
      for (const m of r.matches) {
        if (m.pending || !hasScore(m)) continue; // no scores count while a court is pending
        for (const [ids, gf, ga] of [[m.teamA, m.scoreA, m.scoreB], [m.teamB, m.scoreB, m.scoreA]]) {
          for (const row of rowsFor(ids)) {
            row.played++; row.won += gf; row.lost += ga;
            if (gf > ga) row.w++; else if (gf < ga) row.l++; else row.d++;
          }
        }
      }
    }
    // Standings kept from before a restart (state.carry.totals per unit id) are added in.
    const carry = (state.carry && state.carry.totals) || {};
    for (const row of rows) {
      const c = carry[row.id];
      if (c) for (const k of CARRY_KEYS) row[k] += c[k] || 0;
    }
    for (const row of rows) {
      row.diff = row.won - row.lost;
      row.avg = row.played ? row.won / row.played : 0;
    }
    rows.sort((a, b) => rankCmp(a, b) || a.name.localeCompare(b.name));
    rows.forEach((row, i) => { row.rank = i && rankCmp(rows[i - 1], row) === 0 ? rows[i - 1].rank : i + 1; });
    return rows;
  }

  // ---- Round helpers for the UI (pure) ----
  // Match result once both scores are in: 'A' | 'B' | 'draw'; null otherwise (pending never counts).
  function matchResult(m) {
    if (!m || m.pending || !hasScore(m)) return null;
    return m.scoreA > m.scoreB ? 'A' : m.scoreA < m.scoreB ? 'B' : 'draw';
  }
  // Winner highlight per team row: more games 'win' (bold), other 'lose' (lighter), draw both 'win'.
  function resultClass(m, key) {
    const r = matchResult(m);
    if (!r) return '';
    if (r === 'draw') return 'win';
    return (r === 'A') === (key === 'scoreA') ? 'win' : 'lose';
  }
  // One dot per round for a player: kind 'played' | 'rested' | 'absent'; suggested = draft round.
  // Late players waiting (round.late) count as absent for that round (no rest credit).
  function roundDots(rounds, pid) {
    return (rounds || []).map(r => {
      const played = r.matches.some(m => m.teamA.includes(pid) || m.teamB.includes(pid));
      const kind = played ? 'played' : r.resting.includes(pid) ? 'rested' : 'absent';
      return { kind, suggested: r.status !== 'confirmed' };
    });
  }
  // Score field order: court by court, team A then team B.
  function scoreOrder(matches) {
    return (matches || []).filter(m => !m.pending).slice().sort((a, b) => a.court - b.court)
      .flatMap(m => [{ court: m.court, key: 'scoreA' }, { court: m.court, key: 'scoreB' }]);
  }
  // Auto-advance after a valid entry: "0", 4–9, or two digits. 1–3 wait: they may start 10–39.
  const autoAdvance = raw => /^(0|[4-9]|[1-9]\d)$/.test(String(raw).trim());

  // Restart with standings kept: snapshot of the current totals per unit (includes an earlier carry).
  // rounds = how many rounds these totals cover (confirmed or scored rounds, plus earlier carried rounds).
  function carrySnapshot(state) {
    const counted = (state.rounds || []).filter(r => r.status === 'confirmed' || r.matches.some(hasScore)).length;
    const rounds = counted + ((state.carry && state.carry.rounds) || 0);
    const totals = {};
    for (const row of computeRankings(state, null)) {
      if (CARRY_KEYS.some(k => row[k])) totals[row.id] = Object.fromEntries(CARRY_KEYS.map(k => [k, row[k]]));
    }
    return { rounds, totals };
  }

  // Podium reveal on the projector: per group a title step (nothing shown), then 3rd, 2nd, 1st place.
  // groups: [{ id, rows }] with rows from computeRankings. A step { groupId, upTo } shows places >= upTo
  // (upTo null = title only). Places nobody holds (ties: 1, 1, 3) are skipped; empty groups too.
  // The last step { final: true } is the full standings.
  function revealSteps(groups) {
    const steps = [];
    for (const g of groups || []) {
      const places = [3, 2, 1].filter(p => g.rows.some(r => r.rank === p));
      if (!places.length) continue;
      steps.push({ groupId: g.id, upTo: null });
      for (const p of places) steps.push({ groupId: g.id, upTo: p });
    }
    steps.push({ final: true });
    return steps;
  }

  const api = { computeRankings, hasScore, matchResult, resultClass, roundDots, scoreOrder, autoAdvance, revealSteps, carrySnapshot };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Ranking = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
