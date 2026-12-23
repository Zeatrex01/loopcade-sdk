---
name: test-my-game
description: Test a web game before it goes to Loopcade. Use when the user says "test my game", "oyunumu test et", asks for a smaller or faster game, or wants a test report for an upload.
---

# Test my game

Runs on the user's computer. No account, no API key, nothing is sent.

## 1. Test

- Loopcade Kit project (`tools/test.mjs` exists): run `npm ci` once, then `npm run test:game`.
- Any other game: leave its files in place. Unzip https://loopcade.games/kit/loopcade-kit.zip into a new folder outside the game, run `npm ci` there, copy the game's build output into that folder's `dist/`, set the game's canvas and first action in `loopcade.qa.json` (see `QA.md`), then run `node tools/test.mjs dist`. Copy the new build again before each test. The game needs the Loopcade SDK first: read `START.md`.
- Scenarios test this game's own rules. If `loopcade.scenarios.json` is missing or still belongs to the sample game, offer to write 5 to 10 (`SCENARIOS.md`).
- `not run` never means passed. If the test browser is missing, run the install command the report shows.

## 2. Fix and test again

- Fix `error` items in the "To do" list first, then the largest files.
- Ask before lowering visible quality, removing content or changing gameplay.
- Test again and say what changed: add `--note "Converted 12 images to WebP"`. No personal data in notes.
- With npm: `npm run test:game -- --note "..."`.

## 3. Phone (optional)

Ask first. `DEVICE.md` explains the USB test on an Android phone. FPS from step 1 is a computer result. Never call it a phone result.

## 4. Tell the user

Say from where to where: first and latest size and FPS, what changed, what was not tested. The report is `.loopcade/test-report.json`. Never write or edit it by hand.

## 5. Upload (only when the user asks)

Upload the exact files that were tested. With a Loopcade agent key, send the report object as `test_report` in the `build/{build_id}/finish` call. It is optional. The site runs its own check either way.
