# Asset-first production

A scene is editable data. Keep state, input, gameplay, triggers and shaders in modules. Store art as editable source files, with stable IDs in art/assets.json, transforms in art/scene.json and output in a separate generated folder. Do not construct static artwork in gameplay code. A change to a sign should require editing a source image and rebuilding, with no JS changes. Preserve existing engines, namespaces, save keys and delivery contracts. Use an existing equivalent pipeline if the host has one.

## Start

1. Before the first playable scene, inspect existing sources and the shared library. Pick a compatible profile. The included 2d scene already has a plan and art. Change the type for an arena or world, adjust world radius and retain to 1 and 2 respectively, and adapt the renderer. Only in a fresh empty art directory use npm run content:init -- 2d, arena or world. This creates a small editable direction marker as a smoke test. It refuses to overwrite art. Replace the sample before handoff. For an existing world migrate one measured layer at a time. Never point a build at the only copy of original art.
2. Use Node 22.15 or newer. npm ci installs the pinned sharp development dependency. Run npm run content:build, npm run content:check and npm run content:test. Only the generated content folder ships. Run a production build and test actual file requests, a round trip and a cold offline restart. Rebuild the offline index on each change. The checks detect stale inputs and missing or changed compiled resources. The development audit invokes the check when the plan exists. New template jobs always require the plan. Legacy standalone audits can opt in with LOOPCADE_CONTENT=1.
3. Use 2d for a small board or flat scene and arena for a compact 3D level. Both use one cell. Use world for a large finite grid, including scrolling 2D maps via X/Z. Pick cellSize in game units from camera range, motion speed, IO latency, shadow reach and measured memory. radius loads neighbours. retain adds a hysteresis ring for already resident cells. limit caps resident cell count, parallel caps in-flight cell jobs. A high speed vehicle or teleport may require a separate loading boundary for critical collisions. Never gate physics on decorative uploads.
4. Validate the game running. Record live cell IDs, shared page references, draws, triangles, overdraw, memory and frame-time P95 on a matched route. Check far and near silhouettes, reverse direction, boundary jitter, background/resume, late or failed loads, full teardown and repeated traversal. Distinguish device data from browser simulation. Missing metrics stay unknown. This template covers cell streaming and lifetime, not automatic occlusion or a hard VRAM budget.

## Authoring

Each placement uses asset and at [x,y,z]. Optional rotation rotate is [x,y,z] in radians, YXZ order in the default adapter. Use size [width,height] for a flat mark. Default plane faces up. Use rotate [0,0,0] on a wall. Copy the sample for more art. Add a GLB with {"kind":"model","source":"models/bench.glb"} and attach by ID, optionally with scale [1,1,1]. Models must be self-contained. Author LODs, pivots, units, UVs, simple colliders and intentional silhouettes outside runtime. Skinned models require the pinned SkeletonUtils.clone and an animation owner. For a shared solid primitive, specify kind instance, shape, reason and a per-cell instances adapter. Keep simple volumetric shapes only where depth or interaction matters. No ad hoc geometry for text, decorative lines or static artwork.

A flat source is a PNG, WebP, JPEG or SVG. Convert fonts to outlines for consistent rebuilds across machines or pin the authoring fonts. Group atlas pages by material, sampler, resolution and lifetime. The compiler packs lossless WebP pages with four pixels of extruded padding and half-texel insets. Inspect mips and transparent edges. Split pages if distant bleeding or unused residency is excessive. Do not atlas repeating textures, normal maps and UI together. Cutouts use alpha test. Compare fill cost on dense foliage. Use compressed GPU textures only with compatible device decoding and a fallback.

## Runtime

For a Three.js project import openWorld from integrations/content/three.mjs. Provide its pinned THREE, scene and optional existing GLTFLoader instance. No global renderer or duplicate Three dependency. Adjust base URL for subpaths.

```js
const world = await openWorld({T: THREE, scene, loader})
world.sync(player.x, player.z)
// Repeat sync after movement. Idle calls do not scan the grid.
// On scene exit
world.close()
await world.settle()
```

Use world.stats() for QA. Only ready assets are mounted. The last lease releases the page or model. An unload cancels pending reads and drops stale completions. A failed cell retries when sync runs after the cooldown. GLB clones share data but are not automatically instanced. Batch repeated identical geometry by cell when appropriate. Never dispose shared data independently of the owner. Each static record belongs to the cell of its pivot. Split long roads, bridges and large walls or keep a coarse global shell.

For Canvas or Pixi use openContent from runtime.mjs with decode(def,url,signal), dispose(resource), mount(items,assets,catalog,key) returning a handle, and unmount(handle). Draw an atlas frame with drawFrame from planes.mjs. For one board the renderer may read catalog.frames directly. Do not impose 3D streaming on a small puzzle. If runtime asset streaming is unavailable, preload a bounded scene package and release it at scene exit.

## Review

The source audit flags likely procedural decoration, dense construction and per-object text. Investigate warnings and document deliberate exceptions near the project. Scanner results are review prompts, not proof that a mesh is wasteful. The compiler rejects decorative model IDs without a written exception in loopcade.content.json. Always review the actual asset and its cost. Never remove art by a filename match. Maintain the project’s mobile settings, lifecycle, analytics and delivery checks.
