# SDK reference

The SDK is the bridge between your game and the Loopcade site. The shortest way to add it to a game is in [README.md](README.md). Types: [spec/loopcade.d.ts](spec/loopcade.d.ts).

## Calls

`index.html` must have this line, and the file must be unchanged:

```html
<script src="./loopcade/sdk-1.5.1.js"></script>
```

With another engine use the global `Loopcade`, for example `Loopcade.play()`. The kit's engine calls `Loopcade.init()` itself inside `Game.start()` and offers the same object as `sdk()`:

| Call | What it does |
| --- | --- |
| `sdk().play?.()` / `sdk().end?.({ score })` | Run started / ended: one call does gameplay, flow, recording and score together. With the kit's engine, `game.run.start()` / `game.run.end()` call these |
| `sdk().gameplayStart()` / `gameplayStop()` | Gameplay started / stopped (the old way; not needed if you use `play`/`end`) |
| `sdk().loadingStart?.()` / `loadingStop?.()` | Loading started / finished (same names as Poki and CrazyGames); the engine calls both |
| `sdk().request?.('type', data)` | Request to the site, returns a Promise; errors come with `err.code` |
| `sdk().host?.connected` | Has the site completed the handshake; also `on('welcome', fn)` |
| `sdk().reportError?.(err)` | Report an error you caught; uncaught errors are reported on their own |
| `sdk().run?.start({ hz })` … `end({ steps, score, check })` | Run recording for online play. The site keeps the duration, score and moments, not the player's inputs. Outside the site, `run.download()` saves it as a file (format in spec/loopcade-run.schema.json). With the kit's engine use `game.run` instead (below) |
| `sdk().random?.()` | A number 0–1 from the run's seed |
| `sdk().run?.hash([...])` | Folds the final state into one number, for `end({ check })` |
| `sdk().on('replay', fn)` | Optional, for your own tools: a page that sends a recording can replay it. The Loopcade site does not replay rounds |
| `sdk().score?.(n)` | Send a score (integer; `submitScore` is the old name). Not needed with `end({ score })` |
| `sdk().save(k, v)` / `load(k, default)` | Small JSON values in the current browser profile. Give load a safe fallback. |
| `sdk().mark?.('name', {...})` | A moment in the run, written to the run recording (`event` is the old name) |
| `sdk().on('pause' \| 'resume' \| 'mute' \| 'audio', fn)` | Requests from the site (`audio`: sound on/off) |

The site asks for screenshots and the SDK takes them from the canvas; you do not need to do anything.

## Round results

Call `Loopcade.play()` once at the start and `Loopcade.end({ score })` once at the end. Zero is a valid result. If a round has no score, omit the field. The SDK closes gameplay even when the input is invalid. Its run summary then uses `null`, and no leaderboard message is sent. For compatibility, finite numeric strings are accepted and fractions are rounded down. Blank strings, booleans, objects and non-finite values are rejected.

Within a live round, `score`, `submitScore` and `end` share a set of normalized mode and integer pairs. Different modes and updated values pass independently. A synchronous echo of the final pair immediately after `end` is ignored until the next microtask or new round. Outside that boundary standalone submissions remain independent. This is local duplicate prevention. Delivery retries and cross-device reconciliation belong to the host.

Only pass a replay when you have a recording. Invalid replay data (including explicit null) returns `-1` from `play` or `run.start`, without starting or replacing a round. An omitted or undefined replay selects live play. Check `seed === -1` since zero is valid. A replay issues only a replay result, even if gameplay calls `score`. The lower-level `run.end` only closes the recording.

## Player progress

Choose a stable game `id` in `public/loopcade.json`. Keep it and the save keys across releases. After SDK initialization, restore a checkpoint, then save at a meaningful boundary.

```js
const checkpoint = Loopcade.load('checkpoint', 1);
// After completing a level, outside replay
Loopcade.save('checkpoint', checkpoint + 1);
```

- Validate loaded values. A save can be missing, old or edited. Keep the game playable without it. Never use it as evidence of a score or reward.
- Allow at most 64 keys and 32 KiB of serialized data per game, including keys and JSON overhead. Leave headroom. Direct browser storage can be temporary or blocked in the sandbox (W101). A successful SDK call cannot confirm a durable write or cloud upload.
- Guests and members have separate local saves. Members choose when to transfer guest progress, upload a backup or restore it in My account. Clearing browser data can erase local copies. Previews, replays, archived versions and playtests do not update player progress.

## Downloadable games

`npm run check:offline` type-checks the template, bundles its JavaScript as one classic script and validates `dist-offline/`. It leaves `dist/` unchanged. The normal Vite output and `build:standalone` can contain module scripts. The offline player rejects module scripts, import maps and custom base tags.

- Include all assets and libraries in the package. Use local relative paths. Network access is blocked in the offline player. Check any custom loader on the target device.
- Use the kit's SDK file, a numeric x.y.z version, at most 512 files and at most 12 MiB unpacked. Keep the manifest id and save format compatible within a major version. Changes of major version and downgrades cannot replace a downloaded copy in place.
- For phone play, target `mobile` and verify orientation, touch controls, backgrounding and resume. In the developer editor use **Game file → Check without uploading**. Then test a real downloaded copy in airplane mode, including a restart. The checker cannot exercise network-dependent game logic.
- Players download published, eligible games and their updates manually. Offline runs are not sent to analytics. Removing a downloaded game keeps its local progress.

## Run check (check:site)

After `npm run build`, `npm run check:site` opens the game in a fake Loopcade page and checks: handshake, heartbeat, starting the game (tap, Space, Enter), pausing, errors, SDK warnings and outside requests. Then it plays the game on a 360 px phone with the site in Turkish and in English and checks the Loopcade game standard: the game waits for the first tap (Q02), the result screen is not skipped by a quick tap (Q03), no text goes off screen (Q08), the game speaks both languages (Q09), and it has a cover (Q10; it also warns about fewer than 3 screenshots, W105). Any of these failing makes the check fail. It also warns, without failing, about the recommended standard in [spec/quality.json](spec/quality.json): smoothness on a normal and a 4× slower CPU (Q11), a slow start (Q12), more than one start tap (Q13), canvas pixel ratio (Q14), taps with no visible response (Q15), a first run that ends in seconds (Q16), no short how-to text (Q17) and text under 12 px (Q18). This takes about 60 seconds; `--no-quality` skips it. For AI, `node tools/check.mjs dist --json` gives a machine-readable report (`loopcade-check/1`, a `fix` for each failed check). It needs the test browser: `npx playwright install chromium`. Entry file for agents: [llms.txt](llms.txt); SDK types: [spec/loopcade.d.ts](spec/loopcade.d.ts).

Wrong use is never silent: the SDK writes a warning once to the console as `LOOPCADE_W00x: ... Fix: ...`. All codes and fixes: [spec/warnings.json](spec/warnings.json).

## Run recording and replay

A recording is game data, not video: the seed, the step rate and which action happened at which step. The Loopcade site does not replay rounds and does not store inputs, so a game needs neither. Recorded inputs stay useful on your own computer: `run.download()` saves a round, and [SCENARIOS.md](SCENARIOS.md) turns it into tests. For that, record the inputs and use deterministic simulation. The engine provides this (`src/engine/FixedStep.ts`, `src/engine/RunRecorder.ts`); Pati Kaç example:

```ts
// src/main.ts
const game = new Game({
  canvas, input: { ... },
  hz: 120,                       // fixed step rate
  record: ['left', 'right'],     // actions in the recording (their order is the code in the file; do not change it)
  onReplay: r => new PlayScene(r),
});

// PlayScene
enter()  { this.game.run.start(this.replay); /* then create entities */ }
update() {
  if (this.game.run.action('left', input.pressed('left'))) ...   // records live, reads the recording on replay
  const lane = Math.floor(this.game.run.random() * 3);            // randomness from the run's seed
}
lose()   { this.game.run.end(score, [cat.x, speed, ...]); }       // summary of the final state
```

Rules: everything that affects the result happens in `update(dt)` and uses `run.random()` (`Math.random` only for visual decoration); start the run before creating entities; during replay (`game.run.replaying`) do not send score, saves, sound or events. Outside the site, `sdk().run?.download()` downloads the last run as JSON.

## Size and file limits

- three.js and Phaser come from the Loopcade shelf ([spec/libs.json](spec/libs.json)): for exact web version matches, `npm run build` leaves the library out of the build (an import map points at the shared copy, which players download once for all games). `npm run build:standalone` bundles it for other hosts. A copied shelf library warns `LOOPCADE_W108`.
- Size: at most **12 MiB** unpacked (mobile and PC). A build of at most **5 MiB** gets the site's **⚡ Fast Open** badge; `npm run verify` and `check:site` (C12) tell you whether it qualifies.
- Web files only: html, js, css, json, wasm, images, sound, video, fonts and common game data formats. exe, zip and similar are refused.
- `index.html` and `loopcade.json` must be at the root.
- A cover is required before review: `public/cover.png` (1280×800, 16:10, at most 1 MB) with `"cover": "cover.png"` in `loopcade.json`. The site uses it as the game's cover; without it the check warns `LOOPCADE_W103` and the site does not let the game go to review.
- Do not upload source maps (`.map`); they expose the source code.
- PNG, WAV and MP3 over 1 MB get a warning (not refused): use webp for images and ogg/m4a for sounds.
- Scripts, `fetch`, WebSocket or `import` from an outside address get a warning: the site's player blocks outside requests. Install libraries with npm and let Vite bundle them.

## Moving a game from an older SDK

Games built with SDK 1.4.0 or older use other file and call names. They keep running on Loopcade and you can still update them as they are. To move one to this SDK:

1. Remove the old SDK folder and add `loopcade/sdk-1.5.1.js` with its `<script>` tag.
2. Rename the game's manifest to `loopcade.json` and set `"kit": "1.5.1"`. Keep the same `id`.
3. Call the same functions on `Loopcade`. Their names, arguments and results are the same as in 1.4.0.

Players keep their saves on Loopcade when the `id` and the save keys stay the same. Outside Loopcade, on your own page, a save made with an older SDK is not read.
