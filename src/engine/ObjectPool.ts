// Allocate at most "capacity" objects. A full pool returns undefined, not a new object.
export class ObjectPool<T extends object> {
  private idle: T[] = [];
  private active = new Set<T>();
  private owned = new Set<T>();
  constructor(readonly capacity: number, private create: () => T, private reset: (value: T) => void) {
    if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 4096) throw Error('Invalid pool capacity');
  }
  acquire(): T | undefined {
    let value = this.idle.pop();
    if (!value) {
      if (this.owned.size >= this.capacity) return;
      value = this.create();
      if (this.owned.has(value)) throw Error('Pool factory must return a new object');
      this.owned.add(value);
    }
    this.active.add(value);
    return value;
  }
  release(value: T): boolean {
    if (!this.active.has(value)) return false;
    this.reset(value);
    this.active.delete(value);
    this.idle.push(value);
    return true;
  }
  get inUse(): number { return this.active.size; }
  get allocated(): number { return this.owned.size; }
}
