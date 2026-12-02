# SPEC v3 — Reception PC + absence register (Americano + Open matches)

Context: from now on the app runs ONLY on the reception PC (HP OmniStudio, Windows, one shared
"Receptie" account). No iPads. Lan develops on his laptop and pushes to GitHub; the PC pulls updates.
GitHub Pages stays online as a demo; there the register features are hidden (no local server).
UI text stays English (CLAUDE.md).

## A. Local server (PC)
- `tools/serve.js` serves dist/site AND a small JSON API. Node built-ins only.
- Listens on 127.0.0.1 only (personal data never on the LAN).
- Protection: API requires header `X-Padel: 1` + JSON body (forces CORS preflight, which is not
  answered); Host header must be localhost/127.0.0.1; foreign Origin rejected.
- Data folder OUTSIDE the repo: default `C:\PadelData` (Windows), `~/PadelData` elsewhere,
  override with `--data=<dir>` or env `PADEL_DATA`. App updates never touch it.
- Source of truth: `absences.json` (atomic write: temp file + rename, keeps `absences.json.bak`).
- After every write also `absences.csv` (Excel/Power Query). If Excel has it locked: skip, warn,
  retry on the next write. Never read back from the CSV.
- `config.json` in the data folder: `{ "managers": ["jose@padelnext.nl", "friso@padelnext.nl"] }`.
  Not in Git (repo is public).
- Windows helpers in `tools/windows/`: install (startup task + desktop shortcut + data folder),
  start server hidden, `Update.cmd` (git pull; dist/ is committed, no build on the PC).

## B. Record model (one row per incident)
`{ id, date (YYYY-MM-DD), time, court, source: americano|open, kind: no-show|late-cancel,
   name, email, note, host, tournamentId, createdAt, updatedAt }`
- Email is required (open matches: typed by the host from PadelOS). Person identity = lowercase email.
- Retention: records older than 12 months are removed on write.
- Per person state: `{ firstMailAt, notified: [{ level, at }] }`.

## C. Counting and actions
- ONLY no-shows count (late cancels are registered and shown, never counted).
- Count = no-shows in the last 12 months, Americano + Open combined. Counter is never reset.
- Americano, 1st no-show: "Draft e-mail" (mailto: → Outlook, club mailbox); host presses Send.
  Not for late cancels, not for open matches. Marked as mailed after the click.
- 3 no-shows: banner "Inform management" → one mail draft to both managers with name, e-mail and
  all dates/types. Person marked notified for level 3.
- 4 / 5: ASSUMPTION — same management mail again at 4 and at 5 ("block advised"). Blocking itself
  is done by staff in PadelOS, not by this app.

## D. Host flow (no files, no Load/Save)
- Americano check-in gets status "Late cancel". Absent / Late cancel are written to the register
  immediately; setting the player back removes that record (by tournamentId + email).
- Remove "Load master" / "Save absentees". One-time import of the old absentees-master.csv.
- New tab "Absences": entry form for open matches (date default today, time, court, kind, name with
  suggestions from known people, e-mail, note, host initials), list of recent entries with
  edit/delete, overview per person (no-shows 12 m, late cancels, Americano/Open split, status),
  filters.
- Excel `Overzicht.xlsx`: Power Query on absences.csv, "Refresh" for management.

## Milestones
- M13 Local server + data store + API + Windows scripts (no UI changes).
- M14 Americano writes to the register automatically; Late cancel status; Load/Save removed; import old master.
- M15 Absences tab: open-match form, entry list, per-person overview.
- M16 Mail actions: first-no-show draft, management mail at 3 (and 4/5).
- M17 Overzicht.xlsx + PC install guide / host guide update.
