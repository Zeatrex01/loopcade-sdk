// Pure renderer-independent tile/chunk planner. Call on cell changes, not every frame.
// Inspired by the shared game library's metadata-first grid streaming.
export interface Cell { x: number; z: number; }
export function gridWindow(x: number, z: number, cellSize: number, radius: number, maxCells = 81): Cell[] {
  if (![x, z, cellSize].every(Number.isFinite) || cellSize <= 0 ||
      !Number.isInteger(radius) || radius < 0 || radius > 8 ||
      !Number.isInteger(maxCells) || maxCells < 1 || maxCells > 289) throw Error('Invalid grid budget');
  const cx = Math.floor(x / cellSize), cz = Math.floor(z / cellSize);
  if (![cx - radius, cx + radius, cz - radius, cz + radius].every(Number.isSafeInteger)) throw Error('Grid coordinate out of range');
  const cells: Cell[] = [];
  for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) cells.push({ x: cx + dx, z: cz + dz });
  const distance = (c: Cell) => (c.x - cx) ** 2 + (c.z - cz) ** 2;
  return cells.sort((a, b) => distance(a) - distance(b) || a.x - b.x || a.z - b.z).slice(0, maxCells);
}
