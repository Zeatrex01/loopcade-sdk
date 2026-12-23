import { sdk } from '../engine';

/** Site language: Loopcade.host.locale ("tr" or "en"), filled after the site handshake (welcome).
    Read every frame, so text switches language even if welcome arrives late. Default: Turkish. */
export const isEN = (): boolean => /^en/i.test(sdk().host?.locale || '');

/** Every game text in two languages: t('Turkish', 'English'). check:site Q09 checks this. */
export const t = (tr: string, en: string): string => (isEN() ? en : tr);

/** Fits text into maxW (no overflow on a 360 px phone; check:site Q08). */
export function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, weight: number, size: number): void {
  let s = size;
  ctx.font = `${weight} ${s}px system-ui, sans-serif`;
  while (s > 10 && ctx.measureText(text).width > maxW) { s -= 1; ctx.font = `${weight} ${s}px system-ui, sans-serif`; }
  ctx.fillText(text, x, y);
}
