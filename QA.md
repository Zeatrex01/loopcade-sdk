# Optional local tools

Build with `npm run build`. To try the first tap, install Chromium once with `npx playwright install chromium` or set `LOOPCADE_CHROME` to a local Chromium executable. Run `npm run qa -- dist`. Add `--tablet` for a tablet viewport or `--full` for a round that ends after one tap. For an offline build use `npm run build:offline` and `npm run qa -- dist-offline`.

The default profile uses a 2D canvas with ID `game`. To override it, create `loopcade.qa.json` next to `package.json` and specify `canvas`, `tap` (element ID selectors) and `renderer` (2d, webgl or webgl2). Keep the engine's game_ready, run_start and run_end signals. Custom engines can use [local metrics](src/metrics.js). Reports stay in `.loopcade/qa/`. No report is needed to play or build.

Use [Android USB](DEVICE.md) for your own device. A simulated viewport cannot establish device performance. Run `npm run verify` to inspect an existing web package.
