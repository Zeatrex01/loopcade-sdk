# Changelog

## 1.5.1 · unreleased

- Reject malformed replay requests before changing the active run. An invalid replay returns -1 and warns once (W013).
- Preserve zero and legacy numeric strings. Empty and nonnumeric values no longer submit a score.
- Deduplicate identical scores by mode and round. The low-level recording API still does not submit scores.
- Deploy host support for the exact SDK file before distributing new builds. Existing 1.5.0 games can keep their SDK.

## 1.5.0
- The SDK, its file names and its calls now have one name: `Loopcade.*`, `loopcade.json`, `loopcade/sdk-1.5.0.js` and `LOOPCADE_W...` warnings. The functions work as in 1.4.0. Games on an older SDK keep running; [SDK.md](SDK.md) has the three steps to move one.
- `npm run check:site` plays the build the way the site does. `npm run shots` takes the screenshots.
- `npm run test:game` runs the size, site, first-action and scenario checks and writes one local report.
- Universal call names, close to Poki, CrazyGames and YouTube Playables, so another portal's SDK fits next to each call.
- Round recording as game data: seed, inputs, moments and one frame-rate summary, at most 64 KB of timeline.
- Saves for guests and members with `Loopcade.save()` and `Loopcade.load()`.
- three.js and Phaser from the shared Loopcade shelf, or bundled with `npm run build:standalone`.
- Offline packages with `npm run check:offline`, and tests on an Android phone over USB with `npm run device`.
- A template game in Turkish and English, with optional phone menus, screen layouts and engine modules.
