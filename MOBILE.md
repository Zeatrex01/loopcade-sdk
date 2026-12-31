# Mobile game baseline

Guide.11 includes a working mobile plan. With the standard menu and probe menu-v1, the web and offline checks exercise the local build and save separate .loopcade/mobile-dist.json and .loopcade/mobile-dist-offline.json reports. Viewport bounds and a simulated pagehide are browser checks. Test notches, thermal load, OS backgrounding and real touch latency on hardware separately. Adapt tools/mobile-probe.mjs for a new scene. With a custom interface, remove the probe field and provide a measured report matching the current output as described below. A PC target skips mobile checks unless explicitly requested.

Use one navigation model and stable preference IDs across games. Keep each game's own art, controls, locale, progression and renderer. A title screen with the primary action already visible counts as home. Never add a second splash screen. This step does not authorize a port, store submission, paid SDK or publishing.

1. During development decide what needs depth. For marks, labels, eyes, bolts, fixed windows, far silhouettes and leaves compare atlas, decals, sprite, baked shading or an opaque cluster. Keep a mesh when parallax, silhouette, animation or interaction justifies it. Use a separate simple collider. Review repeated geometry, chunk boundaries, shadows, depth sorting and transparency overdraw on representative cameras. Do not convert every leaf to a transparent quad. For 2D check texture memory, layers and update frequency. See SCENES.md.
2. On a mobile target verify the compatible Kit first. Create loopcade.mobile.json in the project root before building. Run the source check during edits. Exercise home → play/continue → pause → settings → resume and confirmed return to home. Settings must also be reachable before play. Provide audio and graphics separately. Expose music, effects, vibration, motion reduction, controls and language where supported. Pause and release inputs on background. Resume explicitly, save preferences separately from progression through the existing host and preserve legacy saves. Check interruption, back, touch layout, safe areas and text wrapping.
3. Use casualGraphics from integrations/mobile/graphics.js and set modeSet to casual-v1. Offer Standard (auto) and Battery saver (eco). Translate both labels. Only a player action changes the saved setting. Older balanced and high choices open as Standard. Existing four-profile plans without modeSet still use the legacy checker. Standard adapts to measured load or device class. Implement cost changes in the actual renderer. Possible choices include internal resolution, shadow passes, particles, texture pages and decorative animation rate. Maintain readable UI, time, hits, physics and gameplay content. Test fallback renderers. Never infer FPS from pixels or browser emulation.
4. For new DOM games load integrations/mobile/menu.css, create a .lc-menu container above the canvas and call mountMenu(root, adapter) from integrations/mobile/menu.js. Supply synchronous read() returning preferences, save(prefs) returning false on failure, apply(prefs) setting real renderer and mixer, releaseInput(), pause(), start(), resume(), home(), title and optional hasSave(), lang, labels and defaults. Only set defaults.music, effects, haptic or calm when supported. Pause the simulation before initial start. Ignore play inputs outside the play route and events from menu controls. Wire the platform back button to the returned back(), dispose with destroy(). Style via --menu-bg, --menu-button, --menu-primary and --menu-font. Existing UIs can keep native screens and bind the same routes.
5. Example plan structure below. Replace all descriptions and selectors with the actual game. The agent records the visual decisions, never the player.

```json
{
 "renderer":"3d","modeSet":"casual-v1","output":"dist","report":".loopcade/mobile.json",
 "routes":{"home":"[data-route=home]","play":"[data-action=play]","pause":"[data-action=pause]","resume":"[data-action=continue]","returnHome":"[data-action=menu] then confirm","settingsHome":"[data-route=home] [data-action=settings]","settingsPaused":"[data-route=pause] [data-action=settings]","audio":"[name=audio]","graphics":"[name=graphics]"},
 "profiles":{"auto":"adapt pixel budget and draw up to 60 fps","eco":"conservative detail and a 30 fps drawing cap"},
 "visuals":[{"asset":"shop sign","method":"atlas","reason":"flat lettering with no silhouette change"}]
}
```

Run node tools/mobile-check.mjs --source-only. For mesh, lod or batch decisions also supply alternative describing a cheaper method considered. For the candidate, use npm run check:mobile -- --digest to print the built tree hash (or use node tools/mobile-check.mjs --digest). Keep evidence outside the build. Gather actual observations from game QA. Store build (digest), environment, scenario, checks (each of home, play, pause, resume, returnHome, settingsHome, settingsPaused, audio, restore, background, safeArea, input and visuals must be tested and true), selected and restored (same non-auto ID after restart), autoEvidence (observed condition and result), metric and samples (numeric values keyed by each profile). Compare matched views at the same display DPR. Choose pixels, triangles, drawCalls, particles, textureBytes, updatesPerSecond or frameCap. For casual-v1 measure a lower cost for eco than auto on a capable device and verify eco survives reload. Legacy plans still need eco below balanced and balanced at most high. If a device caps both profiles equally, measure a workload or device where they differ. Never fill unknowns with success. Keep supporting screenshots and traces for review.

npm run check:mobile validates the plan and supplied report. It does not drive the game. npm run check and check:offline run it automatically for marked projects after normal QA. Set LOOPCADE_MOBILE=1 for mobile-only jobs to catch a missing plan. For other build systems call the same tool in their local checks. The source plan runs with the development audit. Recheck each distinct build with --dist and --report as needed. Report physical device FPS, P95 and thermal results separately as unknown until measured. Missing checks mean an incomplete candidate.

## Short phones and the host frame

Loopcade's public phone player and offline library reserve room for the exit control. For a verified portrait game using SDK 1.5.1, the frame gives the game a minimum layout height of 480 CSS pixels. On a shorter display the parent scales both axes together. An older SDK may still receive a 640-pixel layout. Do not assume the phone's screen size is the size of your game. Measure the frame, update drawing buffers only if their size changes and remap input on resize. Keep the current round and any open panel.

- Test at 320 × 480, 390 × 844 and 568 × 320 in both languages. On a short phone, dismiss the rotation hint once and rotate back with Settings open. Test the desktop frame and installed package too.
- At 320 × 480, a 48-pixel toolbar can leave a 432-pixel slot. A 480-pixel frame then scales to 90%. For a visible 44-pixel touch target allow at least 49 pixels inside the frame. Aim for 44 visible CSS pixels per essential action, leave space between adjacent actions and keep short text legible. If needed, use a scrolling panel with the primary action reachable.
- Check the final hit rectangles from the outer page and tap them there. Verify that the first tap after closing a panel cannot trigger the action behind it.

## Adaptive rendering for custom games

Import [adaptive.js](integrations/mobile/adaptive.js) into your game source and bundle it for offline play. Keep the official SDK script separate. Use one controller per renderer. It reads no browser state and creates no timers, additional loops or network requests. The controller suggests a budget. Your adapter must apply it before the first large GPU allocation and after changes.

```js
import { createAdaptiveGraphics } from './integrations/mobile/adaptive.js';

const budget = createAdaptiveGraphics({
  mobile: true,
  cores: navigator.hardwareConcurrency,
  memoryGB: navigator.deviceMemory,
  mode: savedPreferences.graphics,
  perf: Loopcade.host?.get?.('perf', 'normal'),
  software: usingSoftwareFallback,
  onChange: applyBudget
});
function applyBudget(profile) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const ratio = budget.pixelRatio(w, h, devicePixelRatio);
  // These functions belong to your renderer. Allocate only when size changes.
  resizeDrawingBuffer(Math.floor(w * ratio), Math.floor(h * ratio));
  configureDecorations(profile.detail, profile.shadows);
}
applyBudget(budget.profile);
Loopcade.on('welcome', host => budget.setPerf(host.get('perf', 'normal')));

function tick(now) {
  // Tick runs inside the game's existing animation loop.
  if (paused || document.hidden || contextUnavailable) {
    budget.pause();
    return;
  }
  stepFixedSimulation(now);
  if (!budget.shouldRender(now)) return;
  draw();
  budget.frame(now, playing);
}
```

- Call applyBudget again on resize and orientation changes. Keep the HUD readable and update input transforms to match the drawing buffer. In Three.js avoid applying the pixel ratio twice. Use bounded texture pages, visible chunks, pooled effects and disposal on scene changes. Even a small canvas can exhaust memory with large textures.
- Save the selected ID and call budget.setMode(id) from the menu adapter. Read budget.mode for that setting. The internal budget.profile.id can change independently. Standard caps draws at 60 per second and Battery saver at 30. A software fallback or prior context loss caps both at 30. Keep input, time and fixed simulation steps independent from drawing.
- Unknown mobile hardware starts with low detail, no shadows and at most 512,000 pixels. A low host hint, at most 2 GB of reported memory or two CPU cores keeps that ceiling. Capable hardware starts at balanced. Missing mobile hints or modest hardware permit at most balanced. Balanced allows up to 921,600 pixels. High allows up to 2,073,600 pixels. Treat these limits as starting points and measure the busiest scene.
- Supply monotonic animation timestamps in milliseconds only when a frame was drawn. Pass false as the second frame argument during menus or loading. Call pause() on interruptions even when animation callbacks stop. On explicit resume, rebase the game's clock. Call restart() for a new run. Reuse the controller to retain a lower safety ceiling.
- Call `shouldRender` once per animation callback. A 2 ms tolerance handles timestamp jitter around 29.97 or 59.94 Hz. After a missed deadline, one draw can move up by half a period. Longer stalls reset the deadline. Never loop to make up skipped frames. A tab receiving 20 callbacks per second can draw at most 20 FPS. Report measured draws and check for callback gaps separately.
- In two-second windows, two slow samples (average below 29 FPS or p95 above 42 ms), or a single severe one (below 20 FPS or p95 above 80 ms), drop one tier. A promotion requires 20 seconds at 50 FPS or higher with p95 at most 25 ms. After a drop there is a further cooldown. A 30 Hz phone cannot trigger a promotion by staying at 30.
- A WebGL context can exist yet take hundreds of milliseconds per frame. At the lowest detail, five or more consecutive active gaps of 110 ms or longer, with 900 ms total counted at up to 250 ms per gap, raise `budget.needsFallback`. A complete two-second lowest-detail window can also raise the hint below 12 FPS with ten or more intervals, a median of at least 75 ms and p95 of at least 100 ms. A draw within 42 ms clears that window hint. To catch stalls interleaved with quick callbacks, three gaps of 300 ms or more with at most one shorter interval between each at minimum detail also raise the hint. Two consecutive shorter intervals clear the short stall history. If a tested software renderer exists, prepare it once without blocking the current scene. Recheck the hint, tab, controls and context before swapping. Call `budget.useSoftware()` after success. Keep all saves, input, simulation and the player's mode. The 30 FPS software cap lasts for this session. A failed preparation must leave the original renderer usable. This hint never triggers an automatic reload.
- On webglcontextlost, prevent the default if restoration is supported, call contextLost(), stop drawing and release inputs. After webglcontextrestored rebuild resources using budget.profile, then call contextRestored(). It re-applies the safe budget through onChange. Offer an explicit resume or exit. Keep a working exit visible if restoration fails. A killed browser process cannot dispatch these callbacks. Save progress at meaningful checkpoints.
- Run `node tools/adaptive.test.mjs` for synthetic schedules. Inspect budget.report() outside the frame loop for active intervals, average FPS, hitches above 100 ms, context loss count and recent p95. The last completed window identifies the tier that produced it. Before that, recent describes a partial window if available. These are local diagnostics. Test hardware separately before drawing conclusions.

## 2D reference template

`src/main.ts` passes a controller through the optional `GameOptions.graphics` field. The engine always advances input and fixed simulation steps, then checks whether to draw. It counts only rendered active frames. Without this option the original engine policy stays in place. The sample caps Battery saver drawing at 30 FPS and scales its low-tier pixel ratio by 0.85. Standard aims for at least 30 FPS and may draw up to 60 on capable hardware. Actual results depend on the device and scene. The casual menu probe checks the visible IDs and writes `checks.twoModes` alongside the measured pixel counts. Provide that observation with a custom casual report too.

### Short landscape displays in the 2D sample

`MenuScene` and `OverScene` share the cat and fish atlas in `src/game/wide.ts`. They use two columns on landscape displays at least 420 CSS pixels wide and up to 540 pixels high. No rotation lock is needed. The optional `Scene.drawViewport(ctx, width, height)` draws in CSS pixels before the world clip. Return true only for a complete replacement view. Return false to keep world rendering. Scene input remains in world coordinates, so the sample still starts on a single tap anywhere outside Settings. The running game's lanes, hitboxes and recording remain unchanged.

After building, run `node tools/casual-wide.mjs dist` or `node tools/casual-wide.mjs dist-offline`. It checks the actual English and Turkish canvas text at 568 × 320, turns the viewport, and exercises the restart delay, retry and a host with its own start gate. The browser test does not establish physical device performance.

## Interrupted first frame in a custom 3D game

Use [startup.js](integrations/mobile/startup.js) once after the SDK welcome and before expensive resources. It is optional, independent of saves and inert on earlier hosts. Keep the standard SDK loading lifecycle. A game that needs no alternate renderer can skip this adapter.

```js
import { beginRenderer } from './integrations/mobile/startup.js';
const launch = await beginRenderer(sdk, { capture: () => currentSceneJpeg() });
try {
  // These are your game's functions. Offer a fallback only after testing it.
  const view = await buildRenderer({ conservative: launch.safeStart });
  await showFirstFrame(view);
  launch.presented();
} catch (error) {
  launch.failed();
  showCloseAndReopenMessage(error);
} finally {
  sdk.loadingStop();
}
```

- The site offers a local hint if the same build started 1.5–120 seconds earlier without presenting a frame or closing normally. This may be another tab. Treat it as a reason to start smaller, never as proof of a crash. The player’s graphics mode stays intact.
- An actionable recovery screen must be reachable. If WebGL is lost before the street or first scene appears, call loadingStop once to reveal the recovery UI. Call presented only when the scene actually appears. Do not reload an embedded frame: the initial files and saves may be delivered only once. Fatal startup uses failed and a parent-owned retry button.
- Omit capture unless your renderer can change canvas. On a supporting host return a JPEG or PNG data URL for the currently visible view, or null. Capture only when requested. This hook does not request, store or upload screenshots on its own.
- Test a cold start, an interrupted launch with the same build, a different build, GL loss before and during play, a rejected file read and an offline retry. Confirm that the original local save, language, graphics choice and first input still work.
