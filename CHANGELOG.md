# Changelog

## Beta 2 RC2 · unreleased

- Report one score per round. The sample keeps its best score and preferences in memory only. No storage adapter is required for the menu. Existing games retain their SDK APIs.
- Ignore early replay taps even when released late. Keep simulation ticks stable at 144 Hz.
- Include metrics dependencies in the 2D selection. [Effect limits](EFFECTS.md) are optional.
- SDK 1.5.0 and guide.24 remain compatible. The Converter and experimental recovery module are excluded.

## Beta 2 RC1 · earlier candidate

- SDK 1.5.0 and the `guide.24` compatibility ID stay unchanged. The original Beta 1 ZIP is still available.
- The 2D engine tracks fingers separately and releases removed children and scene listeners.
- [Optional art tools](ART.md) support local asset search, rig comparisons and Canvas playback. Resized strips can have fractional frame widths. Clip events and poses follow the game clock across loops.
- [Local game protection records](PROTECTION.md) list package and file digests with optional prior records and a developer statement. They never run as part of a game build.

## guide.24 · public-beta.1

- Standalone Loopcade Kit with SDK 1.5.0. Web, offline and standalone game builds run independently of reports and browser tests.
- The Pati Kaç sample artwork is MIT licensed. The asset checker recognises its exact file contents.
- Added a Turkish quick start and a bilingual roadmap. Website features have their own rollout.
- Pati Kaç now ignores malformed best scores and reads numeric scores saved as text. Two scenarios test these cases.
- The audit omits type-only declarations from runtime cycles. Source boundary checks still see them. The sample restarts without a circular scene import.
- For existing projects, work on a copy and follow [SDK.md](SDK.md). Keep game IDs and save keys stable.

## 1.5.0
- Kit guide.23 can open a dedicated Android Chrome USB test tab when the new-tab HTTP request fails with status 500. A pause alone no longer confirms a completed round. SDK 1.5.0 and upload rules are unchanged.
- Kit guide.22 adds a read-only architecture review for existing games. No change to the SDK, build or upload rules.
- Kit guide.21 adds optional local insights and package matching for performance reports. An unfinished manifest target gives advice during local development. Upload checks still validate it.
- The USB panel opens without test plans. It warns about invalid plans and keeps any other valid plan.
- The SDK, its file names and its calls now have one name: `Loopcade.*`, `loopcade.json`, `loopcade/sdk-1.5.0.js` and `LOOPCADE_W...` warnings. The functions work as in 1.4.0. Games on an older SDK keep running; [SDK.md](SDK.md) has the three steps to move one.
- `npm run check:site` plays the build the way the site does. `npm run shots` takes the screenshots.
- `npm run dev`, `npm run build` and `npm run build:offline` work without test plans or reports. Audits offer advice. Upload rules stay the same.
- Optional `npm run test:game` checks size, site rules, the first action, scenarios and assets. It detects overwritten JSON saves and short model buffers. Its local report opens on the Kit page.
- Save checks preserve raw localStorage text, respect ignored fields, flag losses across keys and report uncertain comparisons. Picture checks use the first drawing speed consistently.
- Named taps in optional scenarios check the button center inside the game frame. This avoids false warnings about covered buttons. Switching to keyboard input keeps the focused game active.
- Asset checks cover all supported media extensions and check animation samplers and target paths. Frame timing reports the median of the latest samples, averaging the middle pair for even counts.
- Universal call names, close to Poki, CrazyGames and YouTube Playables, so another portal's SDK fits next to each call.
- Round recording as game data: seed, inputs, moments and one frame-rate summary, at most 64 KB of timeline.
- Saves for guests and members with `Loopcade.save()` and `Loopcade.load()`.
- three.js and Phaser from the shared Loopcade shelf, or bundled with `npm run build:standalone`.
- Offline packages with `npm run check:offline`, and tests on an Android phone over USB with `npm run device`.
- A template game in Turkish and English, with optional phone menus, screen layouts and engine modules.
