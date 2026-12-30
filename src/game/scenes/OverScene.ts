import { Scene } from '../../engine';
import { CONFIG } from '../config';
import { PlayScene } from './PlayScene';
import { wideScreen } from '../wide';
import { t, fitText } from '../i18n';

export class OverScene extends Scene {
  background = CONFIG.colors.bg;
  private wait = 0.6; // prevent an accidental instant restart
  constructor(private score: number, private best: number) { super(); }
  enter(): void {}
  update(dt: number): void {
    this.wait -= dt;
    if (this.wait <= 0 && this.game.input.pressed('tap')) this.game.go(new PlayScene());
  }
  drawViewport(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
    return wideScreen(ctx, w, h, this.best, true, this.score, this.wait > 0);
  }
  drawUI(ctx: CanvasRenderingContext2D): void {
    const { width: w, height: h } = this.game;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = CONFIG.colors.text;
    const maxW = w - 48;
    fitText(ctx, t('Yakalandın!', 'Caught!'), w / 2, h * 0.36, maxW, 800, 60);
    fitText(ctx, `${t('Skor', 'Score')}: ${this.score}`, w / 2, h * 0.47, maxW, 700, 40);
    ctx.fillStyle = '#9aa0b4';
    fitText(ctx, `${t('Rekor', 'Best')}: ${this.best}`, w / 2, h * 0.54, maxW, 500, 26);
    // Faded until the lock ends so the player sees the result (check:site Q03)
    ctx.globalAlpha = this.wait > 0 ? 0.35 : 1;
    fitText(ctx, t('Tekrar için dokun', 'Tap to play again'), w / 2, h * 0.64, maxW, 500, 26);
    ctx.globalAlpha = 1;
  }
}
