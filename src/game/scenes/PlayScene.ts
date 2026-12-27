import { readBest } from '../best';
import { Scene, Box, Entity, sdk, type LoopcadeReplay } from '../../engine';
import { CONFIG } from '../config';
import { CatMove, makeCat, makeFalling } from '../entities';
import { OverScene } from './OverScene';
import { t } from '../i18n';

export class PlayScene extends Scene {
  background = CONFIG.colors.bg;
  private cat!: Entity;
  private speed = CONFIG.startSpeed;
  private spawnT = 0;
  private score = 0;
  private alive = 0;

  /** replay: the recording when a local tool replays this run; the Loopcade site does not. */
  constructor(private replay?: LoopcadeReplay) { super(); }

  enter(): void {
    // Run (seed) first, then setup: all randomness that affects play must come from the run's seed
    // run.start: Loopcade.play() (gameplayStart + flow('play') + recording in one call)
    this.game.run.start(this.replay);
    this.cat = this.spawn(makeCat());
  }

  update(dt: number): void {
    const { input, run } = this.game;
    const move = this.cat.get(CatMove)!;
    // Tap on a half of the screen moves that way: the recording stores the decision (left/right), not the key
    const touch = input.pressed('touch');
    const left = input.pressed('left') || (touch && input.pointer.x < this.game.width / 2);
    const right = input.pressed('right') || (touch && input.pointer.x >= this.game.width / 2);
    if (run.action('left', left)) move.move(-1);
    if (run.action('right', right)) move.move(1);

    this.alive += dt;
    this.speed += CONFIG.speedUp * dt;
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = CONFIG.spawnEvery * (CONFIG.startSpeed / this.speed);
      const lane = Math.floor(run.random() * CONFIG.lanes);
      const fish = run.random() < CONFIG.fishChance || this.alive < CONFIG.safeSeconds;
      this.spawn(makeFalling(fish ? 'fish' : 'box', lane, this.speed));
    }

    const catBox = this.cat.get(Box)!;
    for (const e of this.entities) {
      if (e === this.cat || e.destroyed) continue;
      if (e.y > this.game.height + 80) { e.destroy(); if (e.tags.has('box')) this.score += 1; continue; }
      if (!catBox.hits(e.get(Box)!)) continue;
      if (e.tags.has('fish')) {
        e.destroy(); this.score += 5;
        if (!run.replaying) { this.game.audio.beep(880); sdk().mark?.('fish_collected'); }
      }
      else return this.lose();
    }
  }

  /** What a tester needs to know: read by development notes and by scenarios (window.devNotesContext). */
  info() { return { score: this.score, lane: this.cat.get(CatMove)!.lane }; }

  /** Summary of the final state: a replay must produce the same value. */
  private snapshot(): number[] {
    const move = this.cat.get(CatMove)!;
    const live = this.entities.filter(e => e !== this.cat && !e.destroyed);
    return [this.cat.x, move.lane, this.speed, this.spawnT, this.score, this.alive, live.length,
      ...live.flatMap(e => [e.x, e.y, e.tags.has('fish') ? 1 : 0])];
  }

  private lose(): void {
    const run = this.game.run;
    const replaying = run.replaying;
    // run.end: Loopcade.end() (recording + score + flow('results') + gameplayStop)
    run.end(this.score, this.snapshot());
    if (replaying) { this.game.go(new OverScene(this.score, readBest(), () => new PlayScene())); return; }
    this.game.audio.beep(160, 0.25, 0.12);
    sdk().mark?.('game_over', { score: this.score, time: Math.round(this.alive) });
    const best = readBest();
    if (this.score > best) sdk().save('rekor', this.score);
    this.game.go(new OverScene(this.score, Math.max(best, this.score), () => new PlayScene()));
  }

  drawUI(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = CONFIG.colors.text; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.fillText(String(this.score), 28, 28);
    if (this.game.run.replaying) { ctx.textAlign = 'right'; ctx.font = '600 24px system-ui, sans-serif'; ctx.fillText(t('Tekrar', 'Replay'), this.game.width - 28, 36); }
  }

  // Draw lanes behind the entities
  _draw(ctx: CanvasRenderingContext2D): void {
    const selected=this.cat.get(CatMove)!.lane;
    for (let i = 0; i < CONFIG.lanes; i++) {
      ctx.fillStyle = i===selected?'#303957':CONFIG.colors.lane;
      const x = this.game.width / 2 + (i - 1) * CONFIG.laneWidth;
      ctx.fillRect(x - CONFIG.laneWidth / 2 + 6, 0, CONFIG.laneWidth - 12, this.game.height);
    }
    super._draw(ctx);
  }
}
