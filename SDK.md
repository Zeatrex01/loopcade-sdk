# SDK reference

[Type declarations](spec/loopcade.d.ts) · [Manifest schema](schema/loopcade.schema.json) · [Warnings](spec/warnings.json)

## Round results

Start each live round with `Loopcade.play()` and finish it once with `Loopcade.end({ score })`. Zero counts. Omit the score for an unscored game. Invalid scores close the round without a leaderboard entry. Repeating the same score in the same mode within a round does not send it twice.

For [recorded runs](spec/loopcade-run.schema.json), pass a valid recording to `Loopcade.play({ replay })`. A return value of `-1` means the replay was rejected. A replay never posts a leaderboard score.

## Site events

Use `Loopcade.on('pause', pause)` and `Loopcade.on('resume', resume)` to suspend gameplay and reset your clock. Respect `Loopcade.on('audio', handler)` if your game uses sound. Read `Loopcade.host.locale` on startup and in the `welcome` handler. Site preferences can arrive after initialization.

## Local tools

After building, install Chromium once with `npx playwright install chromium` or set `LOOPCADE_CHROME` to a local Chromium executable.

- `npm run qa -- dist` checks the first tap on the example's canvas. Add `--full` for a round that ends after a single tap. Use `dist-offline` instead of `dist` for an offline build.
- The CLI supplies local metrics. For your own game, use the optional `window.LoopcadeMetrics?.emit(name)` calls shown in [game.js](game.js) for `game_ready`, `run_start` and `run_end`. If needed, put your canvas selector, tap target and renderer in a root `loopcade.qa.json`, for example `{"canvas":"#game","tap":"#game","renderer":"2d"}`. Reports stay in `.loopcade/qa/`.
- `npm run qa:android -- dist` requires ADB and one authorized Android device with Chrome open and remote debugging available.
- `npm run shots` writes three WebP images to `public/shots/` and can update the manifest. Back up existing screenshots first. Review the images and rebuild.
