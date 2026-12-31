# Loopcade SDK

[Download SDK 1.5.1](https://raw.githubusercontent.com/Zeatrex01/loopcade-sdk/v1.5.1/public/loopcade/sdk-1.5.1.js) · [Round results](SDK.md#round-results) · [MIT license](LICENSE)

## Add the SDK to a game you already have

Keep your engine and controls. Copy [the SDK](public/loopcade/sdk-1.5.1.js) unchanged into `loopcade/` beside your built `index.html`. Copy [loopcade.json](public/loopcade.json) next to the HTML and set your own ID, title, version, controls, resolution, orientation and asset paths. Keep `kit` at `1.5.1`.

Load the SDK before your game. Initialize once when your canvas exists.

```html
<script src="./loopcade/sdk-1.5.1.js"></script>
<script type="module">
  await window.Loopcade.init({ canvas: document.querySelector('canvas') })
  // Start your input handlers here.
</script>
```

Call `Loopcade.play()` when a round starts and `Loopcade.end({ score })` when it ends. Use `Loopcade.end()` for an unscored round. See [game.js](game.js) for pause, resume and language handling.

## Five-minute start

Use Node.js 22.15 or newer. In the extracted source folder run:

```sh
npm ci
npm run dev
```

Open the printed URL. Tap or press Space to start a three-second round. Each tap adds one point. Tap again after the timer expires to retry. English is the default. The example follows the site's Turkish language selection.

## Make it your game

Replace the example in `game.js` and edit `public/loopcade.json`. Keep the SDK filename and version aligned. For an existing game, keep its current ID. Use your own title and media.

## Commands

- `npm run build` creates `dist/`. No browser or report is required.
- `npm run build:standalone` bundles shared libraries for other hosts.
- `npm run build:offline` creates `dist-offline/` for the Loopcade device library.
- `npm run verify` checks an existing web build. `npm run check` rebuilds and checks file sizes and packaging. `npm run check:offline` checks the offline build.
- `npm run rules` prints package limits. `npm run budget -- dist --json` reports file sizes.
- Optional [QA and screenshot commands](SDK.md#local-tools) run on your computer.

## Publish on Loopcade

The example omits store media. Cover and screenshot warnings are expected. Add a 1280×800 cover and at least three gameplay screenshots before submitting your game. Set `cover` and `screenshots` in the manifest and rebuild. Zip the **contents** of `dist/` with `index.html` at the root. Upload through [Loopcade](https://loopcade.games/). Building never uploads anything.
