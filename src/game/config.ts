/** Game settings in one place. */
export const CONFIG = {
  lanes: 3,
  laneWidth: 150,
  catY: 800,
  startSpeed: 420,
  speedUp: 14,        // speed increase per second
  spawnEvery: 0.85,   // seconds
  fishChance: 0.35,
  safeSeconds: 4,     // only fish fall at first, so a new player cannot lose in the first seconds (Q16)
  colors: { bg: '#141826', lane: '#1d2335', cat: '#ffb547', box: '#e5484d', fish: '#4cc2ff', text: '#edeef2' },
};
export const laneX = (lane: number) => 540 / 2 + (lane - 1) * CONFIG.laneWidth;
