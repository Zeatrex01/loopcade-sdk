# Loopcade Kit QA

Start from the current game's recorded mechanics. Keep the official SDK and its host lifecycle. A normal web or offline check now runs the first-action smoke automatically as an npm postcheck. Use a local Playwright installation with Chromium. The template pins Playwright. Run npm ci and npx playwright install chromium, or point LOOPCADE_CHROME at a compatible local browser. A missing runtime is blocked, never a pass. Run the existing `npm run check:site -- --json` mock-host suite separately for host handshakes, Q checks and SDK compatibility.

For a supervised USB session use `npm run device`. Read DEVICE.md for live preview, touch scenarios, handoff and the local report. Both modes share the first target and start/end keys. No external shelf download runs during QA. Pre-cache exact versions before a web test or use a standalone build.

## Test this game

When the user says "test my game", run `npm run test:game`. It builds the game, then runs the size, site rules, quality and first-action checks and the game's own scenarios (SCENARIOS.md) in one go. It takes about a minute. It needs no account or API key and sends nothing.

1. Read the "To do" list. Fix `error` items first. `not_run` means the test could not run. It never counts as a pass.
2. For a large package start with the files it lists. Ask before lowering visible quality. Test again with `npm run test:game -- --note "Converted 12 images to WebP"`. The note goes into the report, so keep personal data out of it.
3. Tell the user the first and latest size and FPS, what changed and what was not tested. FPS here is measured in a browser on this computer. It is not a phone result.

The report is `.loopcade/test-report.json` (`loopcade-test/1`). `package.sha256` identifies the exact tested files. `progress` keeps the first and latest measurements. Use `--restart` to begin a new comparison. The phone test is optional and separate: `npm run device`.

## Profiles

- The kit sample uses #game and 2d. Adjust `loopcade.qa.json` to your real canvas, first action and expected events. Only simple id selectors. Manifest id/version are read automatically. Adapt the smoke to the game's actual input before accepting results. For a standalone game supply its id/version in the profile. Never include tools or profiles in dist.
- For custom renderers load src/metrics.js once before startup. Call LoopcadeMetrics.emit('game_ready') after initialization, emit('run_start') once on accepted input and emit('run_end',{score}) on real resolution. Use emit('run_quit') on abandonment. Call frame(timestampMs) on rendered active frames only. Call pause(true/false) on transitions. No frames from menus, loading or background. Ignore replays. The sample engine already does this. For SDK-only games keep the existing play/end and checkpoint calls. No new replay dependency.
- Run `npm run qa -- dist --tablet` or `npm run qa -- dist-offline`. Add --full for an unattended round that can reach the declared end. Add --software for local SwiftShader diagnostics only. Use the default browser for non-touch desktop scenarios after adapting the action. No test of one tap proves the rest of the game.
- Android: use a dedicated, authorized test handset with Chrome open and USB debugging granted to the machine running the command. Only after the owner requests a device test run `npm run qa:android -- dist` with one device (or ANDROID_SERIAL). ADB forwards temporary ports, opens only a new tab on a random loopback origin and removes both forwards. Keep the device unlocked. Never expose ADB to the network. Android Chrome results are not APK results. No device means unmeasured. Test WebView, background recovery, interrupted ads, installs, heat and OS memory separately before mobile release.
- Each attempt writes a private .loopcade/qa subdirectory. Check report.json and qa-events/1 events.jsonl. Synthetic tests do not send production events. Inspect the observed canvas, start and result, one event per action, runtime errors and visible overflow. Never share unredacted player data. Report simulation, software GL, browser and hardware separately. If at least 60 active frame intervals are available, copy the matching frames.json into .loopcade/frames.json to use the existing perf comparison on the same build, scene and device. No FPS from software runs. Browser timings include scheduling overhead.
- Keep local counts and the normal Loopcade playtest/release evidence separate. Do not count retries as new players. Use the existing review command on the real developer report, not a synthetic file. A host may explicitly enable a consented native event sink with LoopcadeMetrics.connect(fn,true). Disconnect with connect(null). No backlog or player identifiers. No SDK keys are needed for these checks.

## Optional Firebase host

Import connectFirebase and remoteTuning from integrations/providers.mjs in the mobile host, outside the offline game ZIP. Pass the existing verified native Firebase Analytics logEvent and Crashlytics recordException functions, bound to the intended app. Call connectFirebase(window.LoopcadeMetrics,{consent:true,logEvent,recordException}) only after consent, and disconnect immediately on withdrawal. Keep SDK collection disabled on the host before consent. Use one transport per build, with no automatic player identifiers added by this module. Keep WebView origin and parameter checks on the native receiver. Use DebugView on a separate test project before release. QA mode suppresses emission to the provider. Local reports cannot establish consent or store readiness.

For Remote Config, activate cached remote values outside play. Supply remoteTuning with a reader returning undefined for missing keys, local defaults, a numeric allowlist of ranges, and {enabled:true}. Keep the returned snapshot fixed per round. In a QA host also set qa:true. No SDK initialization, credentials or server access is bundled. Use the signed Loopcade web SDK for site runs; avoid sending its events to Firebase a second time.

## Mobile baseline

For the sample, run `node tools/casual-browser.mjs dist` after `npm run check` and repeat with `dist-offline` after `npm run check:offline`. Inspect the images under `.loopcade/casual-*`. Adapt these selectors to the actual game. The test covers a new Turkish browser, an explicit language, preference reload, legacy graphics IDs, pause and resume, and small display layouts. This is a local Chromium simulation.

Run `npm run check:site` with quality enabled. Q09 compares the English-first menu on a Turkish browser, a delayed Turkish welcome, and two localized runs. Canvas and DOM sampling cannot read artwork. Inspect screens manually, including the tutorial, results, rewards and error messages. Missing language or active draw evidence yields an incomplete local check.

Use `npm run check:site -- --sustained` for matched, repeatable synthetic tap sequences over at least two 10-second windows of active draw time. The default smoke test can finish earlier and leaves its sustained assessment incomplete. Neither replaces ten minutes on the target phone.

Q11 observes active canvas draw intervals on a normal and a CPU-throttled browser. Review frame count, sample duration, average FPS, p95, hitches over 100 ms and 10-second windows. The 30 FPS floor is distinct from the existing smoothness advice. A short run cannot establish sustained performance. For a physical comparison log the model, browser, package, scene, graphics choice, elapsed minutes and first input. Repeat three cold loads, ten minutes of active play, three restarts and a background return. Repeated dips under 30, context loss, closure and progress loss need review. Software or simulated results do not establish phone readiness.

`npm run perf` reports command status separately from `measurement.status`. With `--frames`, match the build and scenario and include the non-identifying `environment` label from QA. A valid package alone supplies no FPS evidence. Two legacy reports without environment labels still show their numeric difference with an incomplete measurement status. The 5 MB goal means 5,000,000 unpacked bytes. The Fast Open badge and upload rules are independent. Keep ZIP size, network transfer, storage and runtime memory separate.
