# Reception PC — setup and maintenance

The Americano app runs on the reception PC (HP OmniStudio, Windows, shared account **Receptie**).
A small local server (`tools/serve.js`) serves the app and keeps the absence register. It only listens on this
PC (127.0.0.1), so the personal data never goes over the club network.

| What | Where |
|---|---|
| App (from GitHub) | `C:\PadelApps\Americano` |
| Data (personal data, never in Git) | `C:\PadelData` |
| Register (source of truth) | `C:\PadelData\absences.json` (+ `absences.json.bak`, the previous version) |
| Copies for Excel | `C:\PadelData\absences.csv` (one row per absence), `C:\PadelData\people.csv` (one row per person) |
| Management e-mail addresses | `C:\PadelData\config.json` |
| Server log | `C:\PadelData\server.log` |

## 1. One-time installation
1. Log in as **Receptie**.
2. Install **Node.js LTS** (nodejs.org) and **Git for Windows** (git-scm.com), with the default options.
3. Open *Command Prompt* and run:
   `git clone https://github.com/PadelNEXT/Americano.git C:\PadelApps\Americano`
4. Double-click `C:\PadelApps\Americano\tools\windows\install.cmd`. This:
   - creates `C:\PadelData`;
   - puts **Padel Americano** and **Update Padel Americano** on the desktop;
   - starts the server now and at every log-on.
5. Open `C:\PadelData\config.json` in Notepad and fill in the managers:
   `{ "managers": ["jose@padelnext.nl", "friso@padelnext.nl"] }`
6. Make **Outlook** (club mailbox) the default mail app: *Settings > Apps > Default apps > Outlook*,
   so the "Draft e-mail" buttons open a draft there.
7. Open **Padel Americano**. Data tab → **Import old absentees-master.csv** once, if you have the old file.
   After the import, delete the old file from the shared drive.

## 2. Updates (new version from the laptop)
1. On the laptop: merge the work into `master` and push. GitHub Pages (demo) updates automatically.
2. On the PC: double-click **Update Padel Americano**. It pulls the new version and restarts the server.
   Press **F5** once in the app window. The data in `C:\PadelData` is never touched by an update.

## 3. Excel overview for management (one-time, ±2 minutes)
Excel reads the CSV copies with Power Query, which does not lock the files.
The CSV files are created with the first registered absence. Before that, register a test absence on the
Absences tab and remove it again.
1. Open an empty workbook in Excel and save it as `C:\PadelData\Overzicht.xlsx`.
2. *Data > Get Data > From File > From Text/CSV* (NL: *Gegevens > Gegevens ophalen > Uit bestand > Van tekst/CSV*).
3. Choose `C:\PadelData\people.csv`. Check: *File origin* **65001: Unicode (UTF-8)**, *Delimiter* **Semicolon**. Click **Load**.
4. Repeat steps 2–3 for `C:\PadelData\absences.csv` (it lands on a second sheet).
5. For each query: *Data > Queries & Connections*, right-click the query > *Properties* >
   tick **Refresh data when opening the file** and **Refresh every 5 minutes** (NL: *Gegevens vernieuwen bij het
   openen van het bestand* and *Elke 5 minuten vernieuwen*).
6. Save. From now on: open `Overzicht.xlsx` to see the latest numbers; while it is open it refreshes every
   5 minutes (or right away with *Data > Refresh All*). The Absences tab shows when the CSV copies were last updated.

Do **not** double-click `absences.csv` or `people.csv` to open them: Excel then locks them and the app shows a
warning until Excel is closed (nothing is lost; `absences.json` stays the source of truth).

## 4. Rules in the register
- **No-show** counts; **late**, **late cancel** and **other** (with a note) are registered and shown, but never count.
  `people.csv` has the columns `late` and `other` at the end.
- Count = no-shows in the last 12 months, Americano and open matches together. It is never reset.
- 1st no-show at an **Americano**: draft e-mail to the player (not for open matches, not for late cancels).
- 3, 4 and 5 no-shows: draft e-mail to both managers (from 4: blocking advised). Blocking is done in PadelOS.
- Absences older than 12 months are deleted automatically.

## 5. Backup and problems
- Copy `C:\PadelData` weekly to the club OneDrive (or let OneDrive back up that folder once Microsoft 365 is live).
  Never run the app on two PCs against the same synced folder.
- **"The absence register is not available"**: double-click **Padel Americano** on the desktop (starts the server).
  Still not working: look at the last lines of `C:\PadelData\server.log`.
- **Register damaged** (server does not start, log mentions `absences.json`): close the app, rename
  `absences.json.bak` to `absences.json`, start again. Only the last change is lost.
