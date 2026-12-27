## Canvas 2D input and scene ownership

- For a single tap use the existing `pointer` binding. The first active contact supplies `input.pointer`. Lifting a second finger keeps the first held. The aggregate binding releases when the last contact ends.
- For simultaneous controls, read `game.input.pointers` each fixed step. Assign each pointer ID to a control when it first appears and drop that assignment when its ID disappears. Coordinates are in game units. Cancellation removes the affected ID. Blur and pause clear held input.
- A scene owns its spawned entities. `game.go(next)` runs the old scene's `exit()` and then removes its entities and descendants. Release scene listeners in `exit()` and component listeners or sounds in `onRemove()`. Keep persistent data outside the scene and create fresh entities in `enter()`.
- Optional browser checks run with `npm run test:engine` after installing Chromium with `npx playwright install chromium` or setting `LOOPCADE_CHROME` to a local Chrome executable.

## Mobile scene checks

For every 3D game, measure the actual renderer before editing geometry and after representative changes. Use the same viewport, pixel ratio, quality mode, camera route and seed. Compare a still, a turn past dense foliage, a busy moment, a reset and a second visit. Preserve collisions and animation. Do not trade off readability, draw distance or crowd density without evidence.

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
