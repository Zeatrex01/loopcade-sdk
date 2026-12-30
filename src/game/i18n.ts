import { sdk } from '../engine';

type Language = 'en' | 'tr';
let current: Language = 'en';

export function language(value: unknown): Language | undefined {
  if (typeof value !== 'string') return;
  const code = value.toLowerCase().split('-')[0];
  if (code === 'en' || code === 'tr') return code;
}

/** Resolve explicit choices only. Host.language can reflect the device language. */
export function initialLanguage(saved?: string): Language {
  const host = sdk().host;
  const link = window.parent === window ? language(new URLSearchParams(location.search).get('lang')) : undefined;
  const site = language(host?.locale);
  const explicit = host?.get?.<boolean>('localeExplicit');
  return link || (explicit === true ? site : undefined) || language(saved)
    || (explicit === undefined ? site : undefined) || 'en';
}

export function setLanguage(value?: string): void {
  current = language(value) || 'en';
  document.documentElement.lang = current;
}

export const isEN = (): boolean => current === 'en';

/** Every game text in two languages: t('Turkish', 'English'). check:site Q09 checks this. */
export const t = (tr: string, en: string): string => (isEN() ? en : tr);

/** Fits text into maxW (no overflow on a 360 px phone; check:site Q08). */
export function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, weight: number, size: number): void {
  let s = size;
  ctx.font = `${weight} ${s}px system-ui, sans-serif`;
  while (s > 10 && ctx.measureText(text).width > maxW) { s -= 1; ctx.font = `${weight} ${s}px system-ui, sans-serif`; }
  ctx.fillText(text, x, y);
}
