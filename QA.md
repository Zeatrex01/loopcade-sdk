# Loopcade Kit QA

Start from the current game’s mechanics. Keep the official SDK and host lifecycle. Starting and building a game needs no tests or reports. The optional `npm run check` and `npm run check:offline` verify package rules and size. To try the first action, run `npm run qa -- dist` or `npm run qa -- dist-offline` separately. Install Playwright with `npm ci` and Chromium with `npx playwright install chromium`, or set LOOPCADE_CHROME to a compatible local browser. Missing tools mean the result is unknown. Use `npm run check:site -- --json` for host handshakes, Q checks and SDK compatibility.

For a supervised USB session use `npm run device`. Read DEVICE.md for live preview, touch scenarios, handoff and the local report. Both modes share the first target and start/end keys. No external shelf download runs during QA. Pre-cache exact versions before a web test or use a standalone build.

## Test this game

When the user says "test my game", run `npm run test:game`. It builds the game, then runs size, site rules, quality, first-action and asset checks plus the game’s own scenarios. Storage checks run only when explicitly configured (SCENARIOS.md). It can take several minutes. It needs no account or API key and sends nothing.

1. Read the "To do" list. Fix `error` items first. `not_run` means the test could not run. It never counts as a pass.
2. For a large package start with the files it lists. Ask before lowering visible quality. Test again with `npm run test:game -- --note "Converted 12 images to WebP"`. The note goes into the report, so keep personal data out of it.
3. Tell the user the first and latest size and FPS, what changed and what was not tested. FPS here is measured in a browser on this computer. It is not a phone result.

Open `.loopcade/test-report.json` (`loopcade-test/1`) with the report button on the Kit page. The page also reads single QA and device reports locally. `package.sha256` identifies the exact tested files. `progress` keeps the first and latest measurements. Use `--restart` to begin a new comparison. Phone testing is optional and separate (`npm run device`).

## Local insights

Read existing measurements without starting a game, rebuilding, uploading or changing any files. All inputs are optional. The default report is `.loopcade/test-report.json`. Use `--report file.json` for an archived game test. Keep reports outside the build.

```sh
npm run insights
npm run --silent perf -- dist --json > .loopcade/perf.json
npm run insights -- --perf .loopcade/perf.json
```

The last two commands assume an existing test report and the corresponding dist folder. For timing samples, supply a fresh matching frames.json as described in START.md and add `--frames` to the perf command. Package matching uses the game, version, target, file count, bytes and SHA-256. It cannot verify the origin of a frame sample. Older performance files without an exact package hash stay separate.

For a version comparison, keep a copy of an earlier test report and run `npm run insights -- --previous previous.json`. Only size changes for another version of the same game and target are compared. A desktop FPS reading never establishes a phone result. This summary gives no gameplay score or release approval. Use `npm run --silent insights -- --json` for a machine-readable summary. A successful read can describe a failed test. Check `qa`, including `incomplete` and `unavailable`. The existing `review` command uses aggregate player exports separately.

## Connected fixes

A fix often repairs the reported spot and leaves the thing tied to it broken. Before editing, follow the path the change touches and list what hangs on it. Fix the cause where it is owned, not each place it shows.

| Changed | Also check |
|---|---|
| Pose, clip or rig | Hand and foot contact, held items, the move before and after, an interrupted move, clipping from the game camera |
| Model, prop or building | Neighbours in the same place, ground contact, collider and walking route, what it now hides from the camera |
| Texture or material | Every other object that uses it, edges and transparency near and far |
| Money, score or upgrade | Every place that spends or shows it, the saved value after a reload, the next purchase |
| Screen or menu | First input, pause and return, back, the longest text in each language, the smallest screen, buttons under a panel |
| Speed, size or timing | Difficulty, collisions, sound and effect timing, a slow device |

1. Write down what must stay the same. For a visible change keep a picture of the same place before it.
2. Repeat the reported action through real input. Then check only the rows that apply, in the running game.
3. If the change broke something, repair or undo it now. Report an older unrelated fault, do not widen the work silently.
4. When a fault comes back a second time, add a scenario for it (SCENARIOS.md).
5. Finish with four lines: what changed, what was kept, which connected parts were really run, what was not checked. If a connected part is still broken, the fix is partial. Say so.

This is the maker's own work, not an extra approval step. A one-line text fix needs one look, not the table.

## Which check covers what

| Question | Check | What the game adds |
|---|---|---|
| Does it open, take the first input and start again? | `check:site`, first action, scenarios | A restart scenario |
| Does play pay the right result, once? | Scenarios | Its rules and rewards |
| Does a damaged save lose progress or break play? | Scenarios, `saves` | One real save |
| Same result at every drawing speed, after a pause? | Scenarios, `rates` and `pause` | Which values must agree, and how closely |
| Do the parts of the code stay apart? | `audit`, STRUCTURE.md | Its layers |
| Touch, small screens, both languages? | `check:site`, `check:mobile` | Turning the phone, controls under a thumb: by hand |
| Broken models, wrong clips, unknown licences? | `assets`, `content:check`, `audit` | `loopcade.assets.json` |
| Does it still look right? | Scenarios, `picture` | The moments that matter, then the table below |
| Faster or slower than before? | `perf`, `device` | One heavy moment on one device |
| Does it run elsewhere? | `npm ci` and `check` in a clean folder; `audit` reports paths of one computer | Nothing |

A tool that did not run is not a pass. The site rules are only for a web game that goes to Loopcade. No check here gives permission to publish, and none replaces the maker's own judgement of the feel.

## Look at the picture

First the maker's chosen direction, then these. Compare with the last liked version, from the real game camera. There is no general style, triangle count or FPS that is right for every game.

| Area | What the player must see | Faults to look for | How to test | Keep |
|---|---|---|---|---|
| Direction | One world: the same shapes, colours, light and amount of detail | A part from another style, a new asset that outshines the hero, flat grey areas | New part beside three liked parts in the scene | The picture before and after, whose choice it was |
| World and layout | Where to go and what matters, at a glance | Empty edges, props inside each other or in the air, things that hide the player | Walk the usual route, then a small screen, then in grey | Pictures of the same places |
| Models and parts | A clear outline that fits its neighbours | Wrong scale or pivot, gaps between parts, stretched texture, detail nobody can see | `assets` for scale and pivot, turn it at near and far distance | The report, a near and a far picture |
| Skeleton and motion | Weight, contact and intent | Sliding feet, hands beside the object, a jump between clips, broken joints | Normal speed first, then frame by frame: start, contact, end, an interrupted move | A clip at normal speed and the contact frames |
| 2D, 2.5D or 3D | The same depth rule everywhere | Wrong order in front and behind, blurred or uneven pixels, a drawing that turns visibly flat | Move past it in both directions, CONTENT.md "Model or drawing" | Pictures from both sides |
| Effects and speed | What happened, without hiding the next move | An effect that is late, covers the target, or stutters when many play | The busiest moment on a slow device | Frame times and the same moment as a picture |

Write a finding so that another person can repeat it: game, version or commit, kit version, date, who looked, and whether it was a tool, the maker of the change (self-review), a second pair of eyes or a player. Then expected, seen, steps, effect, how serious, and the file that shows it. End with passed, failed, not checked, or does not apply and why. A self-review is always named as one.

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
