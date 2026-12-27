# Optional art tools

Run these commands from the Kit folder with Node 22.15 or newer. None runs during a game build. Use trusted local checkouts only. Artbench, Keyframe and Toolbox commands execute code from the folders you supply. Never accept tool paths from uploaded game data.

## Artbench

Use a local [Artbench](https://github.com/Zeatrex01/Artbench) installation and an already configured project. Set `LOOPCADE_PYTHON` if Python is outside your PATH. Artbench may refresh its own inventory cache.

```sh
node tools/art.mjs search --root ../Artbench --project demo --query chest --kind texture
node tools/art.mjs search --catalog ../catalog.json --usage used --limit 25 --offset 0
```

Replace `demo` with a registered project ID. A snapshot is a JSON object with an `assets` array. Each entry needs a relative `path` or an Artbench `engine:` ID and a `kind`. Include usage and license information when available. Searches return metadata only. Check rights before using any file. Unknown rights do not grant permission. Keep local catalogs outside the upload folder.

## Keyframe and frame strips

Run `npm ci` first. Build an optional local module from a trusted [Keyframe](https://github.com/Zeatrex01/keyframe) source checkout. The output must be a new file in an existing directory. Keep the MIT notice with any distributed code.

```sh
node tools/art.mjs keyframe --root ../keyframe --out src/keyframe-local.mjs
```

In a JavaScript module under `src/`, pass parsed skeleton JSON, the atlas text and a Map of decoded images keyed by their exact atlas filenames.

```js
import * as engine from './keyframe-local.mjs'
import { keyframeActor, sheetActor } from '../integrations/animation.mjs'

export function character(skeleton, atlas, pages, fallbackImage) {
  try {
    return keyframeActor(engine, { skeleton, atlas, pages, clip: 'idle' })
  } catch (error) {
    console.warn(error.message)
    return sheetActor(fallbackImage, {
      frames: 3, durations: [80, 90, 80], anchor: [24, 60]
    })
  }
}
```

Call `actor.update(dt)` with seconds from the game’s fixed step. Call `actor.draw(ctx, x, y, scale)` during drawing. Use the game clock so pausing stops playback. For a skeleton, `actor.play(name, loop)` returns false for an unknown clip. A strip uses equal-width frames in one row and an anchor in frame pixels. For a strip-only game, import just `sheetActor` and skip the Keyframe setup.

- Supply a decoded image. A 103-pixel strip with five frames uses a source width of 20.6 pixels. Keep that fraction when drawing. A strip needs at least one pixel per frame. Give one positive duration in milliseconds per frame.
- Use `loop: false` to hold the last frame. Zero, invalid or negative deltas do not advance the actor. Use the optional `onEvent` callback on a skeleton for authored markers. Keep hit detection in the fixed game update.
- For a timing check, place a marker at 0.25 seconds in a one-second clip. Expect the first event on step 15 at 60 Hz and step 30 at 120 Hz. Pause, resume, then check that each loop emits it once. Drawing the same pose again must never trigger a hit.
- If a skeleton or strip is incomplete, keep the game's own fallback available. The example assumes a valid fallback image. An invalid actor configuration throws during setup so the caller can select another renderer.

## Local Spine Toolbox

Use a trusted local Toolbox folder containing `site/core/spinecheck.js` and, for comparisons, `site/core/skeldiff.js`. These optional tools are not included in the Kit.

```sh
node tools/art.mjs rig --root ../toolbox --file ../hero.json --before ../previous.json
```

Omit `--before` to inspect a single skeleton. Review reported findings, removed bones and changed clips. Keep source rigs outside the game build. This check does not certify compatibility with any editor or runtime.

## For agents

Read the JSON status. `unavailable` means the operation did not run successfully. `review` flags findings or rig changes for a human. Never count missing evidence as a pass. Continue developing without optional tools. Run the local adapter tests with `npm run test:art`.
