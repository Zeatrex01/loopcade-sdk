# Loopcade SDK

**1.5.1 candidate.** Use the [stable release](https://github.com/Zeatrex01/loopcade-sdk/releases/latest) for live uploads until the host accepts this build. [Score and replay rules](SDK.md#round-results).

Everything you need to put a browser game on [Loopcade](https://loopcade.games), in one download:

- **The SDK**: one file that connects your game to the site. Add it to a game you already have.
- **Loopcade Kit**: a small working game to start from, and tests that run on your own computer.

You need no account and no key until you want to upload.

<img src="public/shots/1.webp" width="200" alt="The sample game: a cat runs in three lanes, catches fish and avoids boxes">

## Five-minute start

You need [Node.js](https://nodejs.org) 22.15 or newer.

1. Download [loopcade-kit.zip](https://loopcade.games/kit/loopcade-kit.zip), unzip it and open a terminal in the folder.
2. Install the tools and the test browser. You do this once.

   ```bash
   npm ci
   npx playwright install chromium
   ```

3. Play the sample game. Open the address that the terminal prints.

   ```bash
   npm run dev
   ```

   To open it on a phone in the same network, run `npm run dev -- --host` and use the network address.

4. Test it. This takes about a minute, stays on your computer and ends with a "To do" list.

   ```bash
   npm run test:game
   ```

Do you work with a coding agent? Open the folder in it, tell it your game idea, and later say "test my game". It finds its own instructions in [AGENTS.md](AGENTS.md) and [llms.txt](llms.txt).

## Make it your game

1. In `public/loopcade.json` set `id`, `title`, `target` (`mobile` or `pc`), `orientation` and `resolution`. Keep the `id` once players have the game.
2. Replace `src/game/` with your game. Leave `src/engine/` and `public/loopcade/` as they are.
3. Replace the sample art in `art/` and list it in `loopcade.content.json` ([CONTENT.md](CONTENT.md)).
4. Set the first tap and the events of your game in `loopcade.qa.json` ([QA.md](QA.md)) and write a few tests of its rules ([SCENARIOS.md](SCENARIOS.md)).
5. Run `npm run test:game` again.

You can use another engine. Phaser, PixiJS, Three.js and your own code all work, because the site needs only the SDK file and `loopcade.json`.

## Add the SDK to a game you already have

You do not need the template. In the folder that holds your built game's `index.html`:

1. Copy `public/loopcade/sdk-1.5.1.js` from this kit to `loopcade/sdk-1.5.1.js`. Do not change the file: the site checks it.
2. Load it before your own code:

   ```html
   <script src="./loopcade/sdk-1.5.1.js"></script>
   ```

3. Put a `loopcade.json` next to `index.html`:

   ```json
   {
     "kit": "1.5.1",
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

5. Check it with the kit: copy your built game into the kit's `dist/` folder and run `npm run check:site`. The report names each problem and its fix.

All calls, saving, recording and downloads: [SDK.md](SDK.md).

## Publish on Loopcade

1. Raise `version` in `public/loopcade.json` and run `npm run check`. For a game that players can also download, run `npm run check:offline`.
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

A build can be at most 12 MB unpacked. At 5 MB or less it gets the Fast Open badge.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Opens the game while you work on it |
| `npm run test:game` | Size, site rules, quality, first tap and your own scenarios in one report |
| `npm run check` | Builds `dist/` for the web and checks it |
| `npm run check:offline` | Builds `dist-offline/`, which also works without a connection, and checks it |
| `npm run check:site` | Plays the build the way the site does |
| `npm run shots` | Takes three screenshots for the game page |
| `npm run device` | Tests the game on an Android phone over USB ([DEVICE.md](DEVICE.md)) |

Vite prints "can't be bundled without type=module" for the SDK line. That is expected: the file has to stay as it is.

## More

- [SDK.md](SDK.md): every SDK call, saving, run recording, offline packages and file limits
- [MOBILE.md](MOBILE.md), [LAYOUTS.md](LAYOUTS.md), [SCENES.md](SCENES.md): phone menus, screen layouts and large scenes
- [DEV-NOTES.md](DEV-NOTES.md): lets a tester's note carry the place in the game
- [CHANGELOG.md](CHANGELOG.md): what changed in each version

## License

The code is [MIT](LICENSE). The Loopcade name and logo are not covered by the license.
