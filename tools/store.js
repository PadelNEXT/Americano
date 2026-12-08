'use strict';
// Absence register store for the reception PC (Node built-ins only). Personal data: lives in the data
// folder OUTSIDE the repo. Source of truth absences.json; absences.csv is a write-only copy for Excel.
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const Register = require('../src/register.js');

const SOURCES = ['americano', 'open'];
const KINDS = ['no-show', 'late', 'late-cancel', 'other'];   // only no-show counts
const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

const defaultDir = () => process.platform === 'win32' ? 'C:\\PadelData' : path.join(os.homedir(), 'PadelData');
const emptyData = () => ({ version: 1, records: [], people: {} });

function validDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
}
const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max);

// Returns a clean record (unknown fields dropped) or throws Error with a user-facing message.
function cleanRecord(input) {
  const r = input || {};
  const out = {
    date: str(r.date, 10), time: str(r.time, 5), court: str(r.court, 20),
    source: str(r.source, 20), kind: str(r.kind, 20),
    name: str(r.name, 100), email: str(r.email, 254).toLowerCase(),
    note: str(r.note, 500), host: str(r.host, 20), tournamentId: str(r.tournamentId, 64),
  };
  if (r.manual === true) out.manual = true;   // edited by hand: automatic Americano sync leaves it alone
  if (!validDate(out.date)) throw new Error('Invalid date');
  if (out.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(out.time)) throw new Error('Invalid time');
  if (!SOURCES.includes(out.source)) throw new Error('Invalid source');
  if (!KINDS.includes(out.kind)) throw new Error('Invalid kind');
  if (!out.name) throw new Error('Name is required');
  if (out.kind === 'other' && !out.note) throw new Error('A note is required for Other');
  if (!EMAIL.test(out.email)) throw new Error('Valid e-mail is required');
  return out;
}

// 12-month retention: drop records dated before (today - 12 months); drop person state without records.
function cutoffISO(todayISO) {
  const d = new Date(todayISO + 'T00:00:00Z');
  d.setUTCFullYear(d.getUTCFullYear() - 1);
  return d.toISOString().slice(0, 10);
}
function prune(data, todayISO) {
  const cut = cutoffISO(todayISO);
  const records = data.records.filter(r => r.date >= cut);
  const live = new Set(records.map(r => r.email));
  const people = {};
  for (const [e, p] of Object.entries(data.people)) if (live.has(e)) people[e] = p;
  return { ...data, records, people };
}

// Operations (pure: return new data). `now` = ISO timestamp.
function addRecord(data, input, now, id) {
  const rec = { id: id || crypto.randomUUID(), ...cleanRecord(input), createdAt: now, updatedAt: now };
  return { data: { ...data, records: data.records.concat([rec]) }, record: rec };
}
function updateRecord(data, id, input, now) {
  const old = data.records.find(r => r.id === id);
  if (!old) throw Object.assign(new Error('Not found'), { status: 404 });
  const rec = { ...old, ...cleanRecord({ ...old, ...input }), updatedAt: now };
  return { data: { ...data, records: data.records.map(r => r.id === id ? rec : r) }, record: rec };
}
function deleteRecord(data, id) {
  if (!data.records.some(r => r.id === id)) throw Object.assign(new Error('Not found'), { status: 404 });
  return { data: { ...data, records: data.records.filter(r => r.id !== id) } };
}
// Person state: action 'mailed' (first no-show mail) or 'notified' (management, with level).
function markPerson(data, email, action, level, now) {
  const e = str(email, 254).toLowerCase();
  if (!data.records.some(r => r.email === e)) throw Object.assign(new Error('Not found'), { status: 404 });
  const p = { firstMailAt: null, notified: [], ...(data.people[e] || {}) };
  if (action === 'mailed') p.firstMailAt = now;
  else if (action === 'notified' && Number.isInteger(level) && level > 0) {
    p.notified = p.notified.filter(n => n.level !== level).concat([{ level, at: now }]);
  } else throw new Error('Invalid action');
  return { data: { ...data, people: { ...data.people, [e]: p } }, person: p };
}

// CSV for Excel (NL locale): ';' separator, UTF-8 BOM, formula-injection guard.
const CSV_HEAD = ['date', 'time', 'court', 'source', 'kind', 'name', 'email', 'note', 'host', 'id', 'createdAt'];
function cell(v) {
  let s = String(v == null ? '' : v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
const csvText = (head, rows) => '\ufeff' + [head.join(';')].concat(rows.map(r => r.map(cell).join(';'))).join('\r\n') + '\r\n';
function toCsv(data) {
  const rows = data.records.slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return csvText(CSV_HEAD, rows.map(r => CSV_HEAD.map(k => r[k])));
}
// One row per person (last 12 months, only no-shows count) for the management overview in Excel.
const PEOPLE_HEAD = ['name', 'email', 'noShows', 'lateCancels', 'americano', 'open', 'last', 'status', 'firstMailAt', 'managementNotified', 'late', 'other'];   // new columns at the end: existing Excel queries keep working
const STATUS_TEXT = { ok: '', first: 'no-show', management: '3 no-shows: management', block: '4+: block advised' };
function peopleCsv(data, todayISO) {
  return csvText(PEOPLE_HEAD, Register.summarize(data.records, data.people, todayISO).map(p => [
    p.name, p.email, p.noShows, p.lateCancels, p.americano, p.open, p.last, STATUS_TEXT[Register.status(p)],
    (p.firstMailAt || '').slice(0, 10), p.notified.map(n => n.level + ' (' + n.at.slice(0, 10) + ')').join(', '), p.late, p.other]));
}

// ---- File IO ----
function open(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'absences.json');
  const cfgFile = path.join(dir, 'config.json');
  if (!fs.existsSync(cfgFile)) fs.writeFileSync(cfgFile, JSON.stringify({ managers: [] }, null, 2) + '\n');
  let data = emptyData();
  if (fs.existsSync(file)) {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));   // corrupt file: throw, never overwrite silently
    if (!Array.isArray(data.records) || typeof data.people !== 'object') throw new Error(`Unexpected format: ${file}`);
  }
  const config = () => {
    try {
      const c = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
      return { managers: Array.isArray(c.managers) ? c.managers.filter(m => EMAIL.test(m)) : [] };
    } catch (e) { return { managers: [] }; }
  };
  // Excel copies: time of the last complete write and the files Excel had locked at the last attempt.
  const csv = { at: null, locked: [] };
  try { csv.at = fs.statSync(path.join(dir, 'absences.csv')).mtime.toISOString(); } catch (e) { /* not written yet */ }
  // Write: prune, backup previous JSON, atomic replace, then the CSV copy (may be locked by Excel).
  function save(next, todayISO) {
    const pruned = prune(next, todayISO);
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(pruned, null, 2));
    if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak');
    fs.renameSync(tmp, file);
    data = pruned;                      // only after the file is safely written
    const locked = [];
    for (const [name, text] of [['absences.csv', toCsv(data)], ['people.csv', peopleCsv(data, todayISO)]]) {
      try { fs.writeFileSync(path.join(dir, name), text); } catch (e) { locked.push(name); }
    }
    csv.locked = locked;
    if (!locked.length) csv.at = new Date().toISOString();
    return locked.length ? `${locked.join(' and ')} is open in another program (Excel?); it will be updated on the next change.` : null;
  }
  return { dir, get: () => data, save, config, csv: () => ({ at: csv.at, locked: csv.locked.slice() }) };
}

module.exports = { SOURCES, KINDS, defaultDir, emptyData, cleanRecord, cutoffISO, prune,
  addRecord, updateRecord, deleteRecord, markPerson, toCsv, peopleCsv, open };
