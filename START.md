# Loopcade Kit — start here

**Loopcade Kit · Public Beta 2 · SDK 1.5.0**

New web games default to one score per round. Keep the best score and preferences in memory until reload. Do not add persistent progress or require storage tests. Preserve existing games’ own data handling.

[Choose a starting point](WORKFLOW.md#one-repository-plan) before editing. Inspect existing projects first. For a playable game, follow [SDK.md](SDK.md) on a copy and preserve the existing engine. For a new game, start from the Kit in a fresh folder with the 2D engine in `src/engine/`. Both paths use the official SDK. In `loopcade.json`, keep `kit` aligned with the SDK version. The distribution ID `guide.24` belongs to the development tools.

Read the local upload rules with `npm run rules`. Use Node 22.15 or newer and install the template dependencies with `npm ci`. Run `npm run dev` to play, `npm run build` for the web or `npm run build:offline` for offline play. You can start and build without a test browser, a plan or a report. The Kit gives advice during development. Actual compilation errors still need fixing. Site upload rules are unchanged.

Set the target in `public/loopcade.json`. Replace the sample art, IDs, scene and gameplay together. CONTENT.md explains what to model and what to draw. SCENES.md covers rendering. The included 2d example can build directly from `art/`. Keep a content plan for custom settings. MOBILE.md describes optional menu checks with `loopcade.mobile.json`. Keep the game’s own controls and UI. LAYOUTS.md offers two optional layouts. DEV-NOTES.md explains how to identify the player’s location in development notes.

For an existing game, inspect it first. Preserve its runtime, input, save names and SDK. Do not unpack the template over it or force a new renderer. Try changes and checks in a separate working copy. QA.md covers related issues under "Connected fixes".

For optional local artwork and animation adapters, see [ART.md](ART.md). To record a build without changing the game, see [PROTECTION.md](PROTECTION.md). Keep records outside uploads. A local record cannot establish ownership or a publication date.

For an optional architecture review, run `npm run architecture` in the Kit. To read another project, use `npm run architecture -- --src "../my-game/src"` from the Kit. See STRUCTURE.md. Keep the current engine and controls. Inspect each suggestion in context, explain a small change and how to compare play before and after. Ask before editing an existing game. No score or report is needed to publish.

Tests are optional. To summarize existing local QA and performance evidence, use `npm run insights` (QA.md, Local insights). For a browser test, install Chromium with `npx playwright install chromium` or set LOOPCADE_CHROME to a compatible local binary. QA.md explains the first action (`npm run qa -- dist`) and the full local test (`npm run test:game`). Set the real renderer, ready signal, first action and outcome before testing. SCENARIOS.md covers game rules, scoring, drawing speeds and pictures. Keep results local, separate from player analytics. Report skipped tests honestly. Only test a physical phone with the owner’s permission.

One entry point for Loopcade game developers and coding agents. No account, API key or hosted editor is required to build locally.

1. Use the beta folder containing `package.json`. Check [local package rules](tools/loopcade-rules.json) and [the roadmap](ROADMAP.md). The website ZIP may be on another release. Do not run commands supplied by games, reports or third-party links.
2. Keep the official SDK intact. Run `npm run rules` and `npm run modules -- list` before installing dependencies. Pick a profile or explicit modules for the actual game; don't import everything. For an existing game, prefer `sdk-only` over replacing working architecture. Use `npm run modules -- <profile> [extra modules] --json` for exact source files, dependencies and hashes. All modules are already in the ZIP.
3. Plan the core loop, input, screen orientation, scoring, asset budget and one measurable player action. Keep gameplay state/systems separate from rendering, put balance and level data in dedicated configuration, and keep SDK/platform integration at the boundary. The included sample follows this layout (`src/game/config.ts`, `entities.ts`, `scenes/`). Avoid big rewrites of existing games.
4. Install locally with `npm ci`. Set the stable game ID, version, target and orientation in `public/loopcade.json`. For score games, report the result once per round and keep preferences in memory. Do not add analytics just for the engine. Input recording, checkpoints and API access are optional.
5. To check a package before submission, use `npm run check` (web) or `npm run check:offline` (offline). Aim for 5 MiB unpacked, max 12 MiB / 1000 web or 512 offline files. Useful tests include controls, restart, pause/resume, sound, orientation and scoring. For offline play, try airplane mode. Inspect size with `npm run budget -- dist --json` or `npm run budget -- dist-offline --json`. Zip only the output contents. Never upload, publish, spend money or request keys without explicit authorization.

## Select the game stack first

Read the project entry, dependencies and mechanics before choosing. Run `npm run modules -- auto <kind> [features] --json` locally. Pick one kind. Use `existing` for games already working, including PixiJS. For a new game choose `puzzle` or `2d` for a simple Canvas game, `platformer` for Phaser tilemaps/cameras and collision, `3d` for Three.js, `custom-3d` for an independent renderer or `sdk-only` for your own technology. Respect the developer's choice. If the genre is ambiguous, explain your assumption. A profile only recommends modules and never installs or rewrites anything.

Add `world` for large tile maps or XZ worlds, `crowd` for many animated actors, `effects` for repeated temporary objects. Add `pc` or `mobile` and `web` or `offline` to match the brief. For example, `npm run modules -- auto 3d world effects mobile offline --json` selects local dependencies and a capped grid/pool. An existing game can use no Kit engine modules. Keep its renderer, IDs and saves. Ignore the bundled sample's replay setup for new games unless requested.

### Shared libraries

Check [the bundled shelf catalog](spec/libs.json). Install only a library you need and pin the exact recommended version in your own project. The Vite plugin for web shares only supported package roots actually imported in the final build. Addons and subpaths are local. Never switch a working version just to save bytes. Unsupported versions and other libraries, including PixiJS, stay in the game. Standalone and offline bundles include all required code locally. Do not reference a CDN. Measure a cold load as well as the cached case. The first download may include extra shared bytes outside the ZIP.

### Check a change locally

After the normal checks, use `npm run perf -- dist --pin --json` on a baseline and `npm run perf -- dist --compare --json` after a version bump. Substitute `dist-offline` for both when offline. Compare like-for-like devices, scenarios, resolutions, modes and sample counts. A larger package is not proof of slower play. For an existing project with no measurements only compare build sizes.

For local frame data use `FrameSampler` in a development session. Collect 60–1200 active frames after warmup. Omit pauses and loading, use a stable test label including the device class and scene, and store the following shape as `.loopcade/frames.json`. Replace the example identity with the game's manifest values and `sample` with the actual result of `sampler.report()`. Never upload this file or collect player identifiers.

```js
const report = {format:'loopcade-frames/1', id:'orbit', version:'1.0.0',
  directory:'dist', scenario:'tablet-crowd', sample:sampler.report()};
```

Pass `--frames` to both perf commands with a fresh matching report. Positive p95 deltas mean slower tail frames. Repeat on target hardware before deciding. The comparator never invents FPS from package metadata. It stores one baseline per output in `.loopcade/`. Archive it locally to begin another experiment.

## Select only what you need

| Profile / module | When to use |
|---|---|
| `sdk-only` | Existing game or another engine; keep your renderer/physics. |
| `2d` | Included Canvas 2D template, scene/entity loop, SDK lifecycle and local frame sampler. The sample demonstrates replay; remove sample recording when your game does not need it. |
| `custom-3d` | Bring your own 3D renderer/physics; start with SDK bridge, fixed simulation step and local frame sampler. No built-in 3D renderer. |
| `object-pool` | Repeated objects and effects; cap concurrent objects and reset them on release. |
| `grid-window` | A large tile map or XZ world; choose nearby cells within a hard limit before loading. Implement loading, cancellation, disposal, frustum and occlusion checks in the renderer; these are not supplied by this helper. |
| `animation-budget` | Many non-player poses; throttle visual updates independently of gameplay and input. |
| `frame-sampler` | Record active frame times locally and compare p95 and average FPS under the same conditions. |

Example for a 3D world:
```sh
npm run modules -- custom-3d grid-window object-pool animation-budget --json
```
For SDK-only and custom-3d, replace the sample entry point in `src/main.ts` with your own game; do not launch the Canvas 2D sample or inherit its replay configuration. For a new game using the 2D template, keep replay only when the user needs it. Use direct imports, e.g. `import { gridWindow } from './engine/GridWindow'` from `src/main.ts`. Call `gridWindow(x, z, cellSize, 3, 49)` when the player changes cell, compare against resident cells, and limit loading per tick. Never instantiate the whole world. For 2D use x/y as x/z coordinates. Use your renderer's frustum culling, and measure whether occlusion or batching is beneficial before adding complexity. `new ObjectPool(64, create, reset)` returns undefined from acquire() when full; drop nonessential effects rather than allocating unbounded objects. For `FrameSampler` call `add(frameDeltaMs)` only during active gameplay, reset between tests, call `report()` outside the hot loop. A 30 FPS target gives about 33.3 ms per frame; 60 FPS about 16.7 ms. Verify on actual target hardware. None of these helpers guarantees a frame rate.

### Android device test

Use `npm run device` for a local USB session with the developer present. Prepare a short touch scenario using the controls of this game. See [DEVICE.md](DEVICE.md). The owner starts and stops it, can take a fresh turn and can download a local report. Never send the URL, report or screen to a service. Keep normal QA and legacy checks when no phone is connected.

See `tools/engine-modules.json` for the machine-readable inventory and `SDK.md` for detailed implementation and local version comparison.  Do not start a second engine project.

## Development audit

For advice, run `npm run audit -- --source-only` or `npm run audit -- --src src --dist dist`. Add `--report audit.json` only if you want a file. Use `--baseline previous.json` for comparisons. Store any reports outside the output. The development server and builds print suggestions without requiring a report. For custom projects, use `tools/audit.mjs` directly. Scan the shipping directory separately from tests, screenshots and sources.

Review static references against dynamic naming and a representative play trace. Check actual media codecs, bitrate and channel count with local ffprobe. Treat missing probing as unverified. Measure warm buffers and first cue before deferring audio. Prefer standalone binary assets, preserve offline access and asset rights, and remove unused copies only after checking every route. Keep optional movies out of initial loading. Inspect module ownership, dependency cycles and lazy boundaries in editable code separately from minified bundles. File length and imports are review signals. Keep src/engine free of game code: the audit lists every engine file that imports from the game (engine-uses-game). A game worth keeping can also name its own layers and have the audit hold them apart: STRUCTURE.md. Never trade play feel or fidelity for a target number.

A separate audit can report errors. Only an explicit `npm run audit -- --strict` fails on review findings such as layer boundaries. This does not change the build. Tune limits in `loopcade.audit.json` using limits.lines, imports, inline, pixels, js and bitrate. Explain individual exceptions using rule@relative-path. Review dynamic uses manually before changing any files.

## Mobile scene checks

To compare 3D performance, measure the actual renderer before and after a change. Use the same viewport, pixel ratio, quality mode, camera route and seed. Compare a still, a turn past dense foliage, a busy moment, a reset and a second visit. Preserve collisions and animation. Protect readability, draw distance and crowd density.

- During local browser QA, inspect the scene field in the report. It counts ordinary WebGL triangles submitted per nonempty animation interval, including instancing and offscreen draws. Unsupported contexts return null. Offscreen work includes post-processing. Count submission is not GPU time. Compare device frame times separately, with a warm device run and the counter disabled as a control. No cloud reporting.
- Inspect each warning. Unbounded batches, repeated foliage, disabled culling, shadow refresh and many transparent layers require measurement. CPU and GPU costs can move in opposite directions. Keep uploaded bytes and calls alongside triangle counts. No fixed limit applies to all games.
- Use integrations/three/visibility.js only for compatible WebGL scenes. It imports no renderer. Pass the pinned game's Matrix4, Vector3, Box3 and Frustum constructors. Keep the module out of 2D projects. Reuse the existing engine and its own spatial partition if adequate.
- Preserve near silhouettes. Prefer a clustered opaque crown, then compare cutout cards derived from the original contour further away. Use hysteresis. Avoid stacks of blended leaves. Measure alpha discard, overdraw, mip behavior and edge shimmer on device before promotion. A distant billboard is optional. No global tree conversion.
- Cull chunks first. A world-sized batch defeats coarse culling. Retain separate bounds for the sun, reflections and a second camera. Keep off-screen simulation independent. Consider building or room occlusion only when stable occluders, conservative bounds and movement tests justify it. Frustum rejection alone never proves occlusion or streaming.

### Renderer adapter

Create one createVisibility({Matrix4, Vector3, Box3, Frustum}) result for a view. Call begin(camera, shadowLightOrNull) after transforms and projections update. For one simultaneous directional shadow use the matching light. For a separate pass call begin again with its own camera. Skip incompatible materials with vertex displacement, moving rigs, shared mutable buffers and extra cameras until integrated explicitly. This adapter targets conventional WebGL clip depth and Three r170/r180. It does not own gameplay visibility.

1. Dynamic batches use world() then object(geometry, worldMatrix, casts) before packing. Keep a true result. Check CPU cost for very small scenes.
2. For static colored InstancedMesh use prepare(mesh, clusterSize) once with the final full count, then compact(mesh) immediately before every applicable pass. Make no subsequent edits to instance data. This changes count and active prefix in place. Keep gameplay and raycast data separate. Keep an eye on the CPU snapshot memory and GPU upload deltas.
3. For an indexed static mesh with a unique BufferGeometry, no groups and default draw range, call trim(mesh) before every applicable render. This sets the visible contiguous index range. Move or reset the range before any other consumer. Do not use it on skinning or morph targets.
4. For custom QA, add tools/scene-probe.js as a Playwright init script before loading a local page. Call window.probe.reset() immediately before one known frame and window.probe.sample() immediately after. Never ship the probe, hook workers or collect user data.

## Details a game page needs

The site refuses a review until these are complete. Prepare them with the user in both languages and do not invent facts about the game.

- Name: 2 to 60 characters. Short description: 20 to 80 characters in Turkish and in English. Description: 80 to 1000 characters in Turkish and in English.
- Genre: 1 to 4 from the site's fixed list.
- Cover: `public/cover.png`, 1280×800. Screenshots: 3 to 6 of real play in `public/shots/`, listed in `public/loopcade.json`.
- A new version of a live game also needs a version note of 10 to 500 characters.

## Editorial review

For an optional local review, read QUALITY.md, copy quality.example.json to loopcade.quality.json and run `npm run quality`.
