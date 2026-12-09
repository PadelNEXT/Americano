# SPEC v4: events, restarts and absence fixes (changes since SPEC v3)

Context: the first weeks on the reception PC led to fixes in the absence register, and real events
raised new needs: finish an event with a report for the company, reveal the winners on the projector,
courts booked for part of the event, and restarts during an event.
SPEC v3 still holds unless a point below changes it. UI text stays English.

## A. Absence register (changes to SPEC v3 B, C and D)
- **Kinds:** `no-show | late | late-cancel`.
  - The open-match form offers No-show and Late. Late means the player arrived late.
  - `late-cancel` remains only for older records.
  - Still only no-shows count.
- **Check-in statuses:** Not checked in, Present, Late, Absent. The Late cancel chip is removed.
  A saved tournament that still has `latecancel` shows it read-only until the host picks another status.
- **CSV import (Setup):**
  - E-mail and name columns are recognised in more header variants (NL/EN).
  - After import, a notice shows "N players, M with e-mail". It lists the columns found when there is no e-mail column.
  - At check-in, ✉ marks a known e-mail. **+ e-mail** adds a missing address (compact **+ ✉** in teams mode).
- **Edit:** Edit opens the row itself as a full-width form with labelled fields. Save is on Enter, Cancel on Esc.
- **Hand-edited records:** a record edited by hand gets `manual: true`. The automatic check-in sync never updates or deletes it.
- **Excel copies:**
  - `GET /api/register` returns `csv: { at, locked }`.
  - The Absences tab shows when `absences.csv` and `people.csv` were last written. It shows a red line when Excel locks a file.
  - `people.csv` has a new `late` column, added at the end.
  - Power Query refreshes on open and every 5 minutes (docs/PC-setup.md).
- **Overview per person:** columns No-shows, Late, Late cancels, Americano and Open match. Numbers are centred under their headers.

## B. Finish tournament and PDF report
- **Event name:** Setup has an optional **Event** field (`state.eventName`), e.g. the company name.
- **Finish tournament (Rankings):**
  - Sets `state.finished` and `state.finishedAt`, and locks setup and rounds (inert).
  - **Reopen** undoes the lock.
- **PDF report:** made through `window.print()`, where the host picks Save as PDF.
  - Layout: A4, one page per group. Each page has the logo, club name, event name, date, a podium, the full ranking with all stats, and a footer with the club website (theme `website`).
  - File name: the page title, `<title> - <event> - <date>`.
- **Per group / All:** the report follows this switch on Rankings, giving one page per group or one combined page with a group column.

## C. Podium reveal (projector)
- **Final standings** starts the reveal: per group, the group title, then 3rd → 2nd → 1st place, then the full standings.
- With the switch on **All**, the reveal shows one podium over all groups.
- **Ties:** players who share a rank appear together on that place. Places nobody holds are skipped.
- **Controls:** Space, → or PageDown goes forward. ← or PageUp goes back. Esc closes. "Skip to standings" jumps to the end.
- **Confetti:** for 1st place only, made with CSS. Turned off under `prefers-reduced-motion`.
- **Step list:** the pure function `Ranking.revealSteps(groups)` builds the steps.

## D. Courts booked for a shorter time
- **Setting:** `state.courtUntil = { [court]: lastRound }`. Each court in use can have an optional "until round" (1-based). Empty means all rounds.
- **Which group:** a court belongs to one group, so choosing the court decides which group loses it.
- **Scheduler:** gets the available courts per round (`courtsAt`). The rest planner spreads the extra rests fairly, with a spread of at most 1 per group where possible.
- **During a tournament:** the setting can be changed via Edit setup, but not to a round that is already confirmed. Suggested rounds are regenerated, and confirmed rounds stay unchanged.
- **Display:**
  - Setup floorplan: an "until R3" badge.
  - Rounds view: a striped "Not available" court, and an "8 of 9 courts" badge.
  - Setup: a warning when a group has no courts left in some rounds.

## E. Restart with standings and a saved round
**Restart dialog.** It offers two independent options.
1. **Keep the standings so far.**
   - `Ranking.carrySnapshot(state)` gives `state.carry = { rounds, totals: { unitId: { played, rested, won, lost, w, d, l } } }`.
   - `computeRankings` adds the totals, then recomputes diff, avg and rank.
   - It covers confirmed or scored rounds plus any earlier carry, so it adds up over more restarts.
   - New units start at 0, and removed units drop out.
   - Rankings, final standings and the PDF show "Includes N round(s) played before the restart". It can be removed on Rankings.
2. **Save a round as template.**
   - `Scheduler.makeTemplate(state, idx)` gives `state.template = { round, matches: [{ court, groupId, groupName, teamA, teamB }], names }`.

**Using the template at Start.**
- With "Use saved round N as round 1" ticked, `Scheduler.templateRound` keeps every match that still fits: all players Present, same group, court still with that group, and in teams mode the pairs still teams.
- All other players are scheduled normally on the remaining courts. Later rounds continue from round 1 (`keepUntil = 1`).
- The notice lists dropped matches with the reason: missing, notPresent, group, court, team or taken.
- **New tournament** keeps the template, and players and groups are then matched by name.
- Known limit: round 1 is a suggested round. Changing the setup before confirming it regenerates round 1.

## F. Layout
- In check-in, the e-mail marks have their own grid column and the status chips do not wrap, so rows align in teams mode.
- Teams group cards are wider.
- Selects are styled like inputs.
- On Rankings, the rank header sits above its numbers.
- At 1366 px, the absence form fits on one row.

## Milestones
- M18: absence fixes (CSV e-mails, alignment, Excel status, inline edit, manual records), Finish tournament with PDF, podium reveal, Per group / All. M18b/c: readable edit form, Late kind (Other removed).
- M19: Late cancel chip removed, teams check-in alignment, layout pass.
- M20: courts booked for a shorter time.
- M21: restart with standings kept and a saved round as round 1.
