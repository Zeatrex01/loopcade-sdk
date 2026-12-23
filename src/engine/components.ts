import { Component } from './Component';

/** Draws a rectangle. Godot: ColorRect · Unity: SpriteRenderer (solid colour) */
export class Rect extends Component {
  constructor(public w: number, public h: number, public color = '#fff', public radius = 0) { super(); }
  draw(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.roundRect(-this.w / 2, -this.h / 2, this.w, this.h, this.radius);
    ctx.fill();
  }
}

/** Draws an image (centred). Godot: Sprite2D · Unity: SpriteRenderer */
export class Sprite extends Component {
  constructor(public image: HTMLImageElement, public w = image.width, public h = image.height) { super(); }
  draw(ctx: CanvasRenderingContext2D): void { ctx.drawImage(this.image, -this.w / 2, -this.h / 2, this.w, this.h); }
}

/** Text. Godot: Label · Unity: TextMeshPro */
export class Text extends Component {
  constructor(public text: string, public size = 32, public color = '#fff', public align: CanvasTextAlign = 'center', public weight = 700) { super(); }
  draw(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = this.color;
    ctx.font = `${this.weight} ${this.size}px system-ui, sans-serif`;
    ctx.textAlign = this.align; ctx.textBaseline = 'middle';
    ctx.fillText(this.text, 0, 0);
  }
}

/** Constant velocity. Godot: CharacterBody2D.velocity · Unity: Rigidbody2D.velocity (no physics) */
export class Velocity extends Component {
  constructor(public vx = 0, public vy = 0) { super(); }
  update(dt: number): void { this.entity.x += this.vx * dt; this.entity.y += this.vy * dt; }
}

/** Rectangular collision box. Godot: CollisionShape2D · Unity: BoxCollider2D */
export class Box extends Component {
  constructor(public w: number, public h: number) { super(); }
  hits(other: Box): boolean {
    const a = this.entity, b = other.entity;
    return Math.abs(a.worldX() - b.worldX()) * 2 < this.w + other.w && Math.abs(a.worldY() - b.worldY()) * 2 < this.h + other.h;
  }
}
