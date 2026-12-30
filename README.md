# Loopcade Kit

**Beta 2 RC2 · SDK 1.5.0**

New web games default to one score per round. Keep the best score and preferences in memory until reload. Do not add persistent progress or require storage tests. Preserve existing games’ own data handling.

[Existing game → SDK](#add-the-sdk-to-a-game-you-already-have) · [New game → Kit + 2D Engine](#five-minute-start) · [Agent and branch workflow](WORKFLOW.md#one-repository-plan)

[Türkçe başlangıç](BASLA.md) · [Roadmap / Yol haritası](ROADMAP.md) · [Offline roadmap](roadmap.html#en)

Choose a starting point. Use the 2D sample for a new idea, or [add the SDK to an existing game](#add-the-sdk-to-a-game-you-already-have) while keeping your engine, controls and save keys. Work on a copy. For a read-only review, run `npm run architecture -- --src "../my-game/src"` in the installed Kit.

This is a local release candidate. Public Beta 1 remains available from the [original download](WORKFLOW.md#compatibility). Website access, hosted stress tests and publishing permissions are separate. The website download can still be an earlier release. For compatibility checks, this release uses `guide.24` in `package.json` under `loopcade.distribution`.

Choose [Artbench, Keyframe or rig checks](ART.md) for art production. To keep a private record of a finished build, see [Game protection](PROTECTION.md). Both work independently of game builds.

## Local by default

Play or build a game without connecting an editor. Use tests, mobile plans and reports only when you want them. A missing or unreadable report does not prevent a build. A skipped test has no result.

Keep the source repository separate from your game upload. Send only the web build you chose. Keep private logs, saves, device session URLs, API keys and inspection invitations out of game files, public issues and screenshots. The Kit does not install an editor connection. A read-only panel visit cannot upload or publish a game.

<img src="public/shots/1.webp" width="200" alt="The sample game: a cat runs in three lanes, catches fish and avoids boxes">

## Five-minute start

You need [Node.js](https://nodejs.org) 22.15 or newer.

1. Extract this beta into a new folder and open a terminal next to `package.json`.
2. Install the tools once. You can play and build without a browser test, mobile plan or report.

   ```bash
   npm ci
   npm run build
   ```

3. Play the sample game. Open the address that the terminal prints.

   ```bash
   npm run dev
   ```

   To open it on a phone in the same network, run `npm run dev -- --host` and use the network address.

   Tap to start. Tap left or right to change lanes and catch fish. Try changing `startSpeed` in `src/game/config.ts` and start another round.

4. If you want to test it, install the test browser once and run the local test.

   ```bash
   npx playwright install chromium
   npm run test:game
   ```

Do you work with a coding agent? Open the folder in it, tell it your game idea, and later say "test my game". It finds its own instructions in [AGENTS.md](AGENTS.md) and [llms.txt](llms.txt).

## Make it your game

1. In `public/loopcade.json` set `id`, `title`, `target` (`mobile` or `pc`), `orientation` and `resolution`. Keep the `id` once players have the game.
2. Replace `src/game/` with your game. Leave `src/engine/` and `public/loopcade/` as they are.
3. Replace the sample art in `art/`. Adjust `loopcade.content.json` for custom settings ([CONTENT.md](CONTENT.md)).
4. For optional tests, set the first tap and events in `loopcade.qa.json` ([QA.md](QA.md)) and add scenarios ([SCENARIOS.md](SCENARIOS.md)).
5. Build with `npm run build` or `npm run build:offline`. To test again, run `npm run test:game`.

You can use another engine. Phaser, PixiJS, Three.js and your own code all work, because the site needs only the SDK file and `loopcade.json`.

## Add the SDK to a game you already have

You do not need the template. In the folder that holds your built game's `index.html`:

1. Copy `public/loopcade/sdk-1.5.0.js` from this kit to `loopcade/sdk-1.5.0.js`. Do not change the file: the site checks it.
2. Load it before your own code:

   ```html
   <script src="./loopcade/sdk-1.5.0.js"></script>
   ```

3. Put a `loopcade.json` next to `index.html`:

   ```json
   {
     "kit": "1.5.0",
     "id": "my-game",
     "title": "My Game",
     "version": "1.0.0",
     "target": "mobile",
     "orientation": "portrait",
     "resolution": { "width": 540, "height": 960 },
     "cover": "cover.png"
   }
   ```

4. Call the SDK in four places. `startLoop`, `stopLoop` and `canvas` stand for your own code:

   ```js
   await Loopcade.init({ canvas });       // once, when the game opens
   Loopcade.on('pause', stopLoop);        // the site asks the game to stop
   Loopcade.on('resume', startLoop);

   Loopcade.play();                       // a round starts
   Loopcade.end({ score });               // the round ends
   ```

5. To check an existing build, put a copy in a separate kit’s `dist/` folder and run `npm run check:site`.

All calls, saving, recording and downloads: [SDK.md](SDK.md).

## Prepare a game for submission

The beta does not grant publishing access. If you have developer access, the following steps apply.

1. Raise `version` in `public/loopcade.json`. You can check web packages with `npm run check` and downloadable ones with `npm run check:offline`.
2. Zip the contents of `dist/` (or `dist-offline/`). `index.html` must be at the root of the ZIP.
3. Upload the ZIP on the [developer page](https://loopcade.games/gelistirici.html), play the preview and send it for review.

A game page needs these details before review:

| Detail | Needed |
| --- | --- |
| Name | 2 to 60 characters |
| Short description, in Turkish and in English | 20 to 80 characters each |
| Description, in Turkish and in English | 80 to 1000 characters each |
| Genre | 1 to 4 from the site's list |
| Cover | 1 image, 1280×800 |
| Screenshots | 3 to 6. `npm run shots` takes them from your build |

A build can be at most 12 MiB unpacked. At 5 MiB or less it gets the Fast Open badge.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Opens the game while you work on it |
| `npm run test:game` | Size, site rules, quality, first tap and your own scenarios in one report |
| `npm run architecture` | Inspect editable JS or TS without executing it. See [Structure](STRUCTURE.md) for other layouts. |
| `npm run insights` | Read local QA results, performance and missing measurements ([QA.md](QA.md#local-insights)) |
| `npm run check` | Builds `dist/` for the web and checks it |
| `npm run check:offline` | Builds `dist-offline/`, which also works without a connection, and checks it |
| `npm run check:site` | Plays the build the way the site does |
| `npm run shots` | Takes three screenshots for the game page |
| `npm run device` | Tests the game on an Android phone over USB ([DEVICE.md](DEVICE.md)) |

Vite prints "can't be bundled without type=module" for the SDK line. That is expected: the file has to stay as it is.

## More

- [Optional art tools](ART.md) for Artbench catalog search, Keyframe playback and local rig checks.

- [SDK.md](SDK.md): every SDK call, saving, run recording, offline packages and file limits
- [MOBILE.md](MOBILE.md), [LAYOUTS.md](LAYOUTS.md), [SCENES.md](SCENES.md): phone menus, screen layouts and large scenes
- [DEV-NOTES.md](DEV-NOTES.md): lets a tester's note carry the place in the game
- [CHANGELOG.md](CHANGELOG.md): what changed in each version

## Beta feedback

Include the guide number, device, Node version and the smallest steps that reproduce the issue. A report is optional. Keep saves, screenshots with personal information, access codes and device URLs private. See [security reporting](SECURITY.md) for sensitive issues.

For maintainers, `npm run test:kit` checks the template, release records and docs. Use `npm run test:art` for animation and catalog tests, and `npm run test:engine` for browser input and scene tests. Edit [roadmap.json](roadmap.json) and run `npm run roadmap` to regenerate both language versions in Markdown and standalone HTML. These commands are separate from game builds.

## License

The Kit code and [Pati Kaç sample artwork](MEDIA.md) are available under the [MIT license](LICENSE). Retain the copyright and license notice. The Loopcade name and logo remain outside this grant. Use your own game’s cover and screenshots for a submission. Document replacement assets in [CONTENT.md](CONTENT.md).
