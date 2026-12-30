import { Entity } from './Entity';
import type { Game } from './Game';

/**
 * Scene: holds the entities of one screen (menu, level, game over).
 * Godot: .tscn sahnesi · Unity: Scene
 */
export abstract class Scene {
  game!: Game;
  readonly entities: Entity[] = [];
  /** Background colour (not cleared if empty). */
  background = '#0d0f15';

  /** When the scene opens. Create entities here. */
  abstract enter(): void;
  exit(): void {}
  /** Called before entities: scene logic (score, spawning...). */
  update(_dt: number): void {}
  /** Optional full-canvas presentation in CSS pixels. Return true to skip world drawing.
   * Input and simulation always use world coordinates. */
  drawViewport?(ctx: CanvasRenderingContext2D, width: number, height: number): boolean;
  /** UI drawn after entities (score text etc.). */
  drawUI(_ctx: CanvasRenderingContext2D): void {}

  spawn<T extends Entity>(e: T): T { e.scene = this; this.entities.push(e); return e; }
  find(tag: string): Entity[] { return this.entities.filter(e => e.tags.has(tag) && !e.destroyed); }

  /** @internal */
  _update(dt: number): void {
    this.update(dt);
    for (const e of this.entities) e._update(dt);
    for (let i = this.entities.length - 1; i >= 0; i--) {
      if (this.entities[i].destroyed) { this.entities[i]._remove(); this.entities.splice(i, 1); }
    }
  }
  /** @internal */
  _draw(ctx: CanvasRenderingContext2D): void {
    for (const e of [...this.entities].sort((a, b) => a.z - b.z)) e._draw(ctx);
    this.drawUI(ctx);
  }
}
