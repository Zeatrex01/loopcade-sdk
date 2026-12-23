// Pure advice. The agent describes the game. This never rewrites a project or installs anything.
const kinds = {
  existing: ['sdk-only', null, 'Keep the current engine, renderer, game ID and save format.'],
  puzzle: ['2d', null, 'Use Canvas 2D for a board or simple puzzle.'],
  '2d': ['2d', null, 'Use the Canvas template for simple sprites and UI.'],
  platformer: ['sdk-only', 'phaser', 'Use Phaser for tilemaps, cameras and platform collisions. Skip the Canvas sample loop.'],
  '3d': ['custom-3d', 'three', 'Use a single Three.js renderer and a fixed simulation step.'],
  'custom-3d': ['custom-3d', null, 'Keep your renderer. Do not start the Canvas sample.'],
  'sdk-only': ['sdk-only', null, 'Use only the SDK with your own code.']
};
const extras = {world:'grid-window', effects:'object-pool', crowd:'animation-budget'};
const features = new Set([...Object.keys(extras),'mobile','pc','offline','web']);
export function recommend(args, shelf, installed = {}) {
  const [kind,...options] = args;
  if (!Object.hasOwn(kinds,kind) || options.some(o=>!features.has(o)) ||
      (options.includes('pc') && options.includes('mobile')) || (options.includes('web') && options.includes('offline')))
    throw Error('auto requires one kind: existing, puzzle, 2d, platformer, 3d, custom-3d or sdk-only. Optional: world effects crowd mobile|pc web|offline.');
  const [profile, preferred, why] = kinds[kind];
  const offline = options.includes('offline');
  const target = options.includes('pc') ? 'pc' : 'mobile';
  const modules = [profile];
  if (kind !== 'sdk-only') for (const flag of Object.keys(extras)) if (options.includes(flag)) modules.push(extras[flag]);
  const libraries = [];
  for (const name of new Set(shelf.libs.map(lib=>lib.name))) {
    const version = installed[name];
    if (kind === 'existing' ? !version : name !== preferred) continue;
    const items = shelf.libs.filter(lib=>lib.name===name).sort((a,b)=>b.version.localeCompare(a.version,'en',{numeric:true}));
    // Keep pinned versions, including mismatches. A new project may choose the latest shelf version.
    const exact = version ? items.find(lib=>lib.version===version) : items[0];
    libraries.push({name,version:version || exact.version,source:offline || !exact ? 'bundle' : 'shelf',
      reason:offline ? 'Offline requires local dependencies.' : !exact ? 'Keep the installed version. No exact shelf match.' :
        'For the web build, use the Kit shelf plugin with the root package import.'});
  }
  return {kind, profile, modules, target, output:offline?'dist-offline':'dist', libraries, why,
    checks:[target==='mobile'?'Test touch, safe areas and orientation.':'Test keyboard and pointer.',
      offline?'Verify airplane mode with all dependencies bundled.':'Check shared imports and the first uncached load.',
      'Measure p95 on the target device. Never infer FPS from file size.'],
    command: offline ? 'npm run check:offline' : 'npm run check'};
}
