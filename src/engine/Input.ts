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
  private contacts = new Map<number, { x: number; y: number }>();
  private primary: number | null = null;

  /** Active contacts by browser pointerId, in game coordinates. */
  get pointers(): ReadonlyMap<number, Readonly<{ x: number; y: number }>> { return this.contacts; }

  /** First held contact, or the last position when no contact is held. */
  pointer = { x: 0, y: 0, down: false };

  constructor(private canvas: HTMLCanvasElement, private bindings: Bindings, private toGame: (cx: number, cy: number) => { x: number; y: number }) {
    addEventListener('keydown', e => {
      if(e.target instanceof HTMLElement && e.target.closest('input,button,select,textarea'))return;
      if (this.isBound(e.code)) e.preventDefault();
      if (!e.repeat) this.press(e.code);
    });
    addEventListener('keyup', e => this.release(e.code));
    canvas.addEventListener('pointerdown', e => {
      const point = this.position(e);
      this.contacts.set(e.pointerId, point);
      if (this.primary === null) {
        this.primary = e.pointerId;
        Object.assign(this.pointer, point);
        this.pointer.down = true;
        this.press('pointer');
      }
    });
    canvas.addEventListener('pointermove', e => {
      const contact = this.contacts.get(e.pointerId);
      if (!contact && this.primary !== null) return;
      const point = this.position(e);
      if (contact) Object.assign(contact, point);
      if (this.primary === null || this.primary === e.pointerId) Object.assign(this.pointer, point);
    });
    addEventListener('pointerup', e => this.endPointer(e.pointerId, false), true);
    addEventListener('pointercancel', e => this.endPointer(e.pointerId, true), true);
    addEventListener('blur', () => this.clear());
  }

  private endPointer(id: number, cancelled: boolean): void {
    if (!this.contacts.delete(id) || this.primary !== id) return;
    if (cancelled) this.pressedNow.delete('pointer');
    const next = this.contacts.entries().next();
    if (!next.done) {
      this.primary = next.value[0];
      Object.assign(this.pointer, next.value[1]);
      return;
    }
    this.primary = null;
    this.pointer.down = false;
    this.release('pointer');
  }

  clear(): void {
    this.contacts.clear();
    this.primary = null;
    this.pointer.down = false;
    this.held.clear();
    this._endFrame();
  }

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
  private position(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    return this.toGame(e.clientX - r.left, e.clientY - r.top);
  }
}
