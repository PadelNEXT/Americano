# Padel Americano Organizer
Requirements: SPEC.md, SPEC_v2.md, SPEC_v3.md (reception PC + absence register), SPEC_v4.md (latest: events, restarts, absence fixes). A later spec overrides an earlier one where they differ. Read only the sections named in the prompt. Work on a branch per milestone.

## Rules
- Vanilla JS/HTML/CSS. No frameworks, no CDN, no npm dependencies (Node built-ins only).
- src/scheduler.js and src/ranking.js: pure functions, no DOM, seeded RNG only.
- Source in src/, output via `node build.js --theme=padelnext`: dist/padel.html (one self-contained file) and dist/site/ (served on the reception PC by tools/serve.js). dist/ is committed (the PC does not build).
- tools/ (serve.js, store.js): Node built-ins only. Personal data lives in the data folder outside the repo (C:\PadelData, ~/PadelData); never commit it.
- Targeted edits only. Never rewrite whole files. Only read files relevant to the task.
- Do not add features that are not in SPEC.md or the current prompt. Unclear? Ask or state your assumption.
- Do not do more than the current milestone asks.
- UI text English only.
- Verify with every test file (`for t in test/*.test.js; do node $t; done`) and `node build.js --theme=padelnext` only.
- NO headless-browser screenshots or smoke scripts unless I ask.
- If a command is interrupted, rerun only that command.
- Layout: player names never wrap inside a word (nowrap + fluid font). Projector-first.
- Commit after each milestone with message "M<n>: <summary>", then stop and wait.
- Replies max 8 lines: what changed, how I verify, open questions.

## Commands
- node build.js --theme=padelnext
- for t in test/*.test.js; do node $t; done   (scheduler, ranking, fuzz, names, register, store, serve, absentees, png)
- node tools/serve.js 8080 --data=$HOME/PadelData-test   (Mac preview at http://127.0.0.1:8080/, test data only)