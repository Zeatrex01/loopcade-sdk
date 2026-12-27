# Loopcade Kit · Android USB

## Test on your phone

1. The computer needs Node.js 22.15 or newer and Android SDK Platform-Tools. `adb version` must work. Run `npm ci` once in your game's folder. The installation needs the internet, the test itself does not.
2. On the Android phone turn on USB debugging in the developer options. Use a data cable and allow only a computer you trust. Unlock the phone and keep Chrome in front.
3. Run `npm run device` in the game's source folder. With more than one USB device choose one: `npm run device -- --serial USB_ID`. Open the private panel link that the terminal prints on the same computer. Do not share this link.
4. **Start the agent** opens a separate Chrome tab on the phone. Watch its steps in the panel. The built-in test does not know your game's rules; describe your own touches with the example below.
5. **Let me play a round** cancels the agent's waiting touches and opens a fresh round on your phone. Earlier rounds stay in the panel's list. If the SDK does not report the end of a round, press **Stop**.
6. **Download report** saves the result as a local JSON file. A new session clears the old one. For performance, turn the live view off before you start a separate session. At the end stop the session, press Ctrl+C in the terminal and remove the USB permission when you no longer need it.

The test stops about 30 seconds after the panel is closed, and at once when the tab changes or the connection drops. A session lasts at most 10 minutes. If the phone does not connect, check that `adb devices -l` lists one authorized USB phone and bring Chrome to the front again. A desktop browser or an emulator does not count as a real device.

## For the developer and coding agent

The optional local runner uses a deterministic touch plan. It never calls an AI service. Start it only with the owner present. It builds the trusted local project with Vite standalone into `.loopcade/device-dist`, leaving `dist` and `dist-offline` intact. Game dependencies must already be installed. This checks the bundled game on Android Chrome, not a signed APK, iOS or a remote web deployment. Run normal web and offline checks separately.

### Scenario

Both plan files are optional. A missing file needs no action. The terminal warns and ignores only the affected file if it is empty, invalid, linked, larger than 16 KiB or for a different game or version. A valid custom scenario still works without a profile. Without a scenario the panel offers a basic tap or swipe test. Without a profile the panel skips target lookup and profile counters. Opening the panel does not start a test or save a report.

The device panel shares the first tap target and start/end counters from `loopcade.qa.json` with the one-shot `npm run qa:android -- dist` check. On the default path the panel aims at the visible target center, falling back to a central tap for games without a matching element. A custom touch plan takes precedence. The QA flag is set before game startup and blocks provider adapters. The panel bundles libraries from installed dependencies. One-shot checks of a web build need a locally prepared shelf or a standalone bundle.

To test a specific interaction, put `device-qa.json` next to package.json, outside public/. Match the current manifest id and version. Use a stable scenario name and short action labels without personal data. Coordinates are fractions of the visible game area from the top left. Each wait is the delay in milliseconds **after** the touch. Use 1–40 steps with one tap or swipe each, values 0.01–0.99 and wait 150–5000. The first step runs after the SDK is ready.

```json
{
  "id": "pati-kac",
  "version": "0.1.0",
  "name": "lane-change",
  "steps": [
    { "label": "Start", "tap": [0.5, 0.5], "wait": 900 },
    { "label": "Left lane", "tap": [0.25, 0.65], "wait": 1200 },
    { "label": "Right lane", "tap": [0.75, 0.65], "wait": 1200 }
  ]
}
```

For a swipe game replace a step with `{"label":"Swipe","swipe":[0.2,0.6,0.8,0.6],"wait":800}`. No file selects a basic tap or swipe check using the manifest controls. Reaching the end of a plan does not prove the level was solved. Observe the actual outcome. A run message or the configured QA end event confirms the round. Pausing or opening a menu can stop gameplay without ending the round. For games without a round signal, inspect the result directly. A fresh frame separates the developer turn. No developer preview time or production scores are credited.

### Data and limits

- Only the game loopback port is mapped to the phone. The panel is a separate loopback origin. The local controller attaches to one newly opened Chrome tab. No general ADB or CDP commands are accepted over HTTP.
- The sandbox isolates saves in memory. External network access, popups and workers are disabled. Use a trusted project. Custom build scripts run with local user privileges.
- Image preview is a reduced-rate sequence of the game tab held in memory. There is no video recording. The downloadable `loopcade-device/1` report contains the model, game/version, labels, separate rounds, SDK signals, counts, frame timing and session status. It excludes images, input coordinates, serial, URL, SDK payloads and save contents.
- FPS estimates browser animation frame cadence after the first touch. p95 measures the 95th percentile frame interval in ms. Samples cover the latest 60–600 visible intervals. These metrics do not measure GPU render time. Use preview off and the same device, scene and sample size for comparisons. Missing measurements stay empty.
- The test uses no Loopcade account, server or analytics. Local results are never queued for upload.
