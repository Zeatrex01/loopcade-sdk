// This page only. Never read, migrate or overwrite an older game's storage.
let best = 0;
export function readBest(): number { return best; }
export function finishScore(score: number): number {
  best = Math.max(best, score);
  return best;
}
