import { sdk } from '../engine';

// Storage may hold valid JSON with the wrong shape. Never coerce an object
// into text or a number. Keep decimal scores from older saves readable.
export function readBest(): number {
  const raw = sdk().load<unknown>('rekor', 0);
  const value = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : raw;
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}
