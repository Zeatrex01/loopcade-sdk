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

For a swipe game replace a step with `{"label":"Swipe","swipe":[0.2,0.6,0.8,0.6],"wait":800}`. No file selects a basic tap or swipe check using the manifest controls. Reaching the end of a plan does not prove the level was solved. Observe the actual outcome. A run message or gameplay stop after gameplay start ends sampling. A fresh frame separates the developer turn. No developer preview time or production scores are credited.

### Data and limits

- Only the game loopback port is mapped to the phone. The panel is a separate loopback origin. The local controller attaches to one newly opened Chrome tab. No general ADB or CDP commands are accepted over HTTP.
- The sandbox isolates saves in memory. External network access, popups and workers are disabled. Use a trusted project. Custom build scripts run with local user privileges.
- Image preview is a reduced-rate sequence of the game tab held in memory. There is no video recording. The downloadable `loopcade-device/1` report contains the model, game/version, labels, separate rounds, SDK signals, counts, frame timing and session status. It excludes images, input coordinates, serial, URL, SDK payloads and save contents.
- The local host starts in English on a first visit and sends the same low/normal performance hint as the mobile player. Try Turkish via the game settings.
- Draw FPS counts visible animation frames with a draw to the largest tracked canvas after the first real touch. Use `data-loopcade-surface` on the main canvas when layers overlap. Move the marker to the new canvas on a renderer switch. An unmarked, equally sized replacement can take over after 1.5 seconds without a draw on the previous surface. Switching surfaces starts a new measurement window. No draws means no FPS value. The `callbacks` field separately reports browser animation callbacks per second. A 30 FPS game on a 60 Hz display can report about 30 and 60 respectively.
- The local probe samples 2D, WebGL and bitmap drawing calls. It cannot see worker, CSS or DOM animation, GPU completion, actual display swaps, energy use or memory. It ignores hidden documents, host pauses and intervals spanning those transitions. A sample has at least one second and four gaps, up to the last 600. After 1.5 s without an observed draw, the live value clears. p95 measures the 95th percentile interval in ms. `stalls` counts gaps over 100 ms. Turn live preview off for comparisons. Use the same device, scene and sample duration.
- Only reports with `round.frameSource === 'canvas'` separate canvas draw intervals from browser callbacks. Earlier `loopcade-device/1` reports measured only browser cadence. Use `round.ended` for the completion signal. Neither number proves gameplay quality.
- The test uses no Loopcade account, server or analytics. Local results are never queued for upload.
