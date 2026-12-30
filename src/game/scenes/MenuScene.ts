import { readBest } from '../best';
import { Scene, sdk } from '../../engine';
import { CONFIG } from '../config';
import { PlayScene } from './PlayScene';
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
  private t = 0;
  enter(): void {
    this.best = readBest();
    if (!hooked) {
      hooked = true;
      const go = () => { startRequested = true; };
      if (sdk().supports?.('self_start')) sdk().on?.('start', go);
      else sdk().on?.('host', m => { if (m.type === 'start') go(); });
    }
  }
  update(dt: number): void {
    this.t += dt;
    if (startRequested) { startRequested = false; this.game.go(new PlayScene()); return; }
    if (this.game.input.pressed('tap') || this.game.input.pressed('left') || this.game.input.pressed('right')) this.game.go(new PlayScene());
  }
  drawUI(ctx: CanvasRenderingContext2D): void {
    const { width: w, height: h } = this.game;
    ctx.fillStyle = CONFIG.colors.text; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const maxW = w - 48;
    fitText(ctx, 'Pati Kaç', w / 2, h * 0.36, maxW, 800, 72);
    if (!siteGate()) {   // the site shows its own start prompt
      ctx.globalAlpha = 0.6 + Math.sin(this.t * 4) * 0.4;
      fitText(ctx, t('Başlamak için dokun', 'Tap to start'), w / 2, h * 0.52, maxW, 500, 26); ctx.globalAlpha = 1;
    }
    ctx.fillStyle = '#9aa0b4';
    fitText(ctx, t('Sola/sağa dokun ya da ← → ile şerit değiştir', 'Tap left/right or use ← → to switch lanes'), w / 2, h * 0.6, maxW, 500, 22);
    if (this.best) fitText(ctx, `${t('Oturum rekoru', 'Session best')}: ${this.best}`, w / 2, h * 0.68, maxW, 500, 22);
  }
}
