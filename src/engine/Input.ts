/**
 * Action-based input: the game asks for "jump"; the map decides which key or tap triggers it.
 * Godot: InputMap + Input.is_action_pressed · Unity: Input System Actions
 * Sources: keyboard codes ('Space', 'ArrowLeft', 'KeyA'), 'pointer' (tap/click).
 */
export type Bindings = Record<string, string[]>;

export class Input {
  private held = new Set<string>();
  private pressedNow = new Set<string>();
  private releasedNow = new Set<string>();
  /** Last pointer position in game coordinates. */
  pointer = { x: 0, y: 0, down: false };

  constructor(private canvas: HTMLCanvasElement, private bindings: Bindings, private toGame: (cx: number, cy: number) => { x: number; y: number }) {
    addEventListener('keydown', e => {
      if(e.target instanceof HTMLElement && e.target.closest('input,button,select,textarea'))return;
      if (this.isBound(e.code)) e.preventDefault();
      if (!e.repeat) this.press(e.code);
    });
    addEventListener('keyup', e => this.release(e.code));
    canvas.addEventListener('pointerdown', e => { this.movePointer(e); this.pointer.down = true; this.press('pointer'); });
    canvas.addEventListener('pointermove', e => this.movePointer(e));
    addEventListener('pointerup', () => { this.pointer.down = false; this.release('pointer'); });
    addEventListener('blur', () => { this.clear(); });
  }

  clear():void {this.held.clear(); this._endFrame(); this.pointer.down=false;}

  /** Is the action held down? */
  down(action: string): boolean { return this.sources(action).some(s => this.held.has(s)); }
  /** Was it pressed this frame? */
  pressed(action: string): boolean { return this.sources(action).some(s => this.pressedNow.has(s)); }
  /** Was it released this frame? */
  released(action: string): boolean { return this.sources(action).some(s => this.releasedNow.has(s)); }

  /** @internal Called at the end of every fixed step. */
  _endFrame(): void { this.pressedNow.clear(); this.releasedNow.clear(); }

  private sources(action: string): string[] { return this.bindings[action] || []; }
  private isBound(code: string): boolean { return Object.values(this.bindings).some(list => list.includes(code)); }
  private press(s: string): void { if (!this.held.has(s)) this.pressedNow.add(s); this.held.add(s); }
  private release(s: string): void { if (this.held.has(s)) this.releasedNow.add(s); this.held.delete(s); }
  private movePointer(e: PointerEvent): void {
    const r = this.canvas.getBoundingClientRect();
    const p = this.toGame(e.clientX - r.left, e.clientY - r.top);
    this.pointer.x = p.x; this.pointer.y = p.y;
  }
}
