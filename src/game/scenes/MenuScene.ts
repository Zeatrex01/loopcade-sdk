import { Scene, sdk } from '../../engine';
import { sprite } from '../art';
import { CONFIG } from '../config';
import { PlayScene } from './PlayScene';
import { wideScreen } from '../wide';
import { t, fitText } from '../i18n';

/* The game starts itself: one tap on this title screen starts a run with the default choice (Q13).
   The SDK tells the site so ('self_start'); the site then only loads the game and adds no tap layer of its own.
   An older site may still hold the game behind its own "tap to start" layer (host.gate). Then the game hides its own
   prompt and starts at once when that tap arrives (on('start'); SDK 1.3.x sends it as on('host') type 'start'). */
let startRequested = false, hooked = false;
const siteGate = () => { const h = sdk().host; return h?.gate ?? !!h?.get?.('gate', false); };

export class MenuScene extends Scene {
  background = CONFIG.colors.bg;
  private best = 0;
  enter(): void {
    this.best = sdk().load('rekor', 0);
    if (!hooked) {
      hooked = true;
      const go = () => { startRequested = true; };
      if (sdk().supports?.('self_start')) sdk().on?.('start', go);
      else sdk().on?.('host', m => { if (m.type === 'start') go(); });
    }
  }
  update(): void {
    if (startRequested) { startRequested = false; this.game.go(new PlayScene()); return; }
    if (this.game.input.pressed('tap') || this.game.input.pressed('left') || this.game.input.pressed('right')) this.game.go(new PlayScene());
  }
  drawViewport(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
    return wideScreen(ctx, w, h, this.best, !siteGate());
  }
  drawUI(ctx: CanvasRenderingContext2D): void {
    const { width: w, height: h } = this.game;
    const x = w / 2, maxW = w - 48;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Reuse the game's atlas. The first tap anywhere still starts the run.
    ctx.fillStyle = '#242d45';
    ctx.beginPath(); ctx.arc(x, h * 0.26, 99, 0, Math.PI * 2); ctx.fill();
    sprite(ctx, 'cat', x - 54, h * 0.26 - 63, 108, 126);
    sprite(ctx, 'fish', x + 60, h * 0.26 - 91, 56, 30);
    ctx.fillStyle = CONFIG.colors.text;
    fitText(ctx, 'Pati Kaç', x, h * 0.43, maxW, 850, 76);
    if (!siteGate()) {
      const y = h * 0.57;
      ctx.fillStyle = CONFIG.colors.cat;
      ctx.beginPath();
      ctx.arc(x - 128, y, 43, Math.PI / 2, 1.5 * Math.PI);
      ctx.arc(x + 128, y, 43, -Math.PI / 2, Math.PI / 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = CONFIG.colors.bg;
      fitText(ctx, t('Başlamak için dokun', 'Tap to start'), x, y, 316, 750, 32);
    }
    ctx.fillStyle = '#bac5df';
    fitText(ctx, t('Şerit değiştir. Balıkları topla.', 'Switch lanes. Catch the fish.'), x, h * 0.68, maxW, 600, 27);
    fitText(ctx, t('Sağa veya sola dokun ya da ← → kullan', 'Tap left or right, or use ← →'), x, h * 0.73, maxW, 500, 23);
    if (this.best) {
      ctx.fillStyle = CONFIG.colors.cat;
      fitText(ctx, `${t('Rekor', 'Best')}: ${this.best}`, x, h * 0.81, maxW, 700, 26);
    }
  }
}
