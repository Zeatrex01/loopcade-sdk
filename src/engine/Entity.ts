import type { Component } from './Component';
import type { Scene } from './Scene';

type Ctor<T> = abstract new (...args: never[]) => T;

/**
 * Entity: a scene item with a position, children and components.
 * Godot: Node2D · Unity: GameObject + Transform
 */
export class Entity {
  name: string;
  x = 0; y = 0; rotation = 0; scaleX = 1; scaleY = 1;
  visible = true;
  active = true;
  /** Higher numbers draw in front. */
  z = 0;
  tags = new Set<string>();
  parent: Entity | null = null;
  scene: Scene | null = null;
  readonly children: Entity[] = [];
  private readonly components: Component[] = [];
  private dead = false;
  private removed = false;

  constructor(name = 'Entity', x = 0, y = 0) { this.name = name; this.x = x; this.y = y; }

  add<T extends Component>(c: T): T {
    c.entity = this;
    this.components.push(c);
    c.onAdd();
    return c;
  }
  get<T extends Component>(type: Ctor<T>): T | undefined {
    return this.components.find(c => c instanceof type) as T | undefined;
  }
  addChild(e: Entity): Entity { e.parent = this; e.scene = this.scene; this.children.push(e); return e; }

  /** Removed from the scene on the next frame. */
  destroy(): void { this.dead = true; }
  get destroyed(): boolean { return this.dead; }

  /** World position (parents' positions added). Rotation and scale are ignored for simplicity. */
  worldX(): number { return this.x + (this.parent ? this.parent.worldX() : 0); }
  worldY(): number { return this.y + (this.parent ? this.parent.worldY() : 0); }

  /** @internal */
  _update(dt: number, parentActive = true): void {
    if (this.dead) return;
    const active = parentActive && this.active;
    if (active) {
      for (const c of this.components) {
        if (c.enabled) c.update(dt);
        if (this.dead) return;
      }
    }
    // Destruction still takes effect in a paused subtree.
    for (const ch of this.children) ch._update(dt, active);
    for (let i = this.children.length - 1; i >= 0; i--) {
      const child = this.children[i];
      if (child.dead) {
        this.children.splice(i, 1);
        child._remove();
      }
    }
  }
  /** @internal */
  _draw(ctx: CanvasRenderingContext2D): void {
    if (this.dead || !this.visible || !this.active) return;
    ctx.save();
    ctx.translate(this.x, this.y);
    if (this.rotation) ctx.rotate(this.rotation);
    if (this.scaleX !== 1 || this.scaleY !== 1) ctx.scale(this.scaleX, this.scaleY);
    for (const c of this.components) if (c.enabled) c.draw(ctx);
    for (const ch of [...this.children].sort((a, b) => a.z - b.z)) ch._draw(ctx);
    ctx.restore();
  }
  /** @internal */
  _remove(): void {
    if (this.removed) return;
    this.removed = this.dead = true;
    for (const c of this.components) c.onRemove();
    for (const ch of this.children) ch._remove();
    this.children.length = 0;
    this.parent = null;
    this.scene = null;
  }
}
