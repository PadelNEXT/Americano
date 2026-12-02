# Padel Americano Organizer

**Build:** `node build.js --theme=padelnext` writes `dist/padel.html` (one standalone file) and `dist/site/` (installable offline app).
**Try locally:** `node tools/serve.js` then open http://localhost:8080/ (offline works after the first load).

**Deploy:** push to `master`. `.github/workflows/pages.yml` runs the tests, builds and publishes `dist/site` to GitHub Pages.
One-time setup: repo Settings > Pages > Source: "GitHub Actions". A new build gets a new service-worker version,
so devices pick up the update on the next visit (reload once to see it).

**Install on iPad:** open the Pages URL in Safari > Share > Add to Home Screen. It then starts full screen and works offline.

**Your data:** tournaments are stored only in the browser's localStorage on each device. They are not synced between
devices and are lost if Safari website data is cleared. Use Data > Export (JSON) as the backup, and Import to move a
tournament to another device.

## Absentees (no-show follow-up)
Contains personal data (name, e-mail). The app has no backend and sends nothing anywhere.
Counts accumulate in ONE master file, `absentees-master.csv`, on the hosts' shared drive (access for hosts only, version history on).
1. Import the PadelOS CSV in Setup. Last names are hidden on screen by default; full name and e-mail stay in this browser only (separate storage, not in the JSON export).
2. Data tab → **Load master** (pick several files if the drive made "conflicted copies"; they are merged).
3. Run the tournament, mark no-shows **Absent**.
4. Data tab → **Save absentees** → replace `absentees-master.csv` on the shared drive. Counts are sets of dates per person, so merging is safe and never double-counts. Saving without loading the master asks for confirmation.
5. First absence: **Send inquiry** opens a mail draft. 3+ absences: flagged for staff to review (no automatic blocking). Entries older than 12 months are removed on save.
6. **Never commit the master or any CSV** (`.gitignore` blocks `*.csv`). Clear personal data, New tournament and Reset wipe the stored names/e-mails.
