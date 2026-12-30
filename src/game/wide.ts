import { sprite } from './art';
import { CONFIG } from './config';
import { fitText, t } from './i18n';

// Present the title or result across a short landscape screen. Gameplay keeps
// its original world, collision geometry and tap targets in every orientation.
export function wideScreen(ctx: CanvasRenderingContext2D, w: number, h: number,
  best: number, showAction: boolean, score?: number, locked = false): boolean {
  if (w < 420 || w <= h || h > 540) return false;
  const result = score !== undefined;
  const scale = Math.min(1.5, (w - 20) / 500, h / 300);
  ctx.fillStyle = CONFIG.colors.bg;
  ctx.fillRect(0, 0, w, h);
  ctx.translate(w / 2, h / 2);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Keep the top right corner free for Settings, including the Turkish label.
  const left = -151, right = 98;
  ctx.fillStyle = '#242d45';
  ctx.beginPath(); ctx.arc(left, -34, 65, 0, Math.PI * 2); ctx.fill();
  sprite(ctx, 'cat', left - 36, -76, 72, 84);
  sprite(ctx, 'fish', left + 39, -93, 40, 22);
  ctx.fillStyle = CONFIG.colors.text;
  fitText(ctx, result ? t('Yakalandın!', 'Caught!') : 'Pati Kaç', left, 69, 190, 850, 38);
  if (best || result) {
    ctx.fillStyle = CONFIG.colors.cat;
    fitText(ctx, `${t('Rekor', 'Best')}: ${best}`, left, 107, 184, 700, 18);
  }
  ctx.fillStyle = CONFIG.colors.text;
  if (result) {
    fitText(ctx, `${t('Skor', 'Score')}: ${score}`, right, -36, 264, 750, 32);
  } else {
    fitText(ctx, t('Şerit değiştir. Balıkları topla.', 'Switch lanes. Catch the fish.'), right, -46, 280, 700, 18);
    ctx.fillStyle = '#bac5df';
    fitText(ctx, t('Sola veya sağa dokun · ← →', 'Tap left or right · ← →'), right, -17, 280, 500, 15);
  }
  if (showAction) {
    const y = 43;
    if (locked) ctx.globalAlpha = 0.35;
    ctx.fillStyle = CONFIG.colors.cat;
    ctx.beginPath();
    ctx.arc(right - 97, y, 27, Math.PI / 2, 1.5 * Math.PI);
    ctx.arc(right + 97, y, 27, -Math.PI / 2, Math.PI / 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = CONFIG.colors.bg;
    fitText(ctx, result ? t('Tekrar için dokun', 'Tap to play again') : t('Başlamak için dokun', 'Tap to start'),
      right, y, 220, 750, 19);
  }
  return true;
}
