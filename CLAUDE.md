# HELLBOUND — notes for Claude

## Versioning (requested by the owner — always follow)
- Version lives in `src/version.js` (`VERSION`, `VERSION_DATE`) and is shown in-game (main menu, pause screen).
- Format `X.YY.ZZ`:
  - small / medium updates and hotfixes → bump **0.00.XX**
  - big / major updates → bump **0.XX.00** and reset patch to 00
  - new full releases → bump **X.00.00** and reset the rest to 00
- Every update that ships (artifact publish or push) gets a bump plus an entry at the top of `CHANGELOG.md`.
- `package.json` carries the same numbers without padding (0.06.01 → 0.6.1).
- Start every commit message with its version (`vX.YY.ZZ: ...`). Cloud sessions cannot push git tags (the GitHub proxy refuses them), so the version-prefixed commits are how versions are found in history.

## Build and ship
- `npm install` then `node build.mjs` → single self-contained `dist/index.html`.
- The playable build is published as a claude.ai artifact (slug `acb5faf7-8d5f-4d62-9653-76dd068600af`); republish `dist/index.html` to it.
- Repository: github.com/CheddrCheezJr/hellbound (private). The owner has authorized committing and pushing after every update without asking first.
- Headless test hooks live on `window.__HB` (teleport, god, warp, manual/step, perf...).
