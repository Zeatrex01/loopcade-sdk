import type { Audio } from './Audio';

interface Rule { priority?: number; copies?: number; cooldownMs?: number }
interface Voice { name: string; priority: number; source: AudioBufferSourceNode }

/** Opt-in sound effects only. Leave music on the ordinary Audio path. */
export class Effects {
  private active = new Set<Voice>();
  private last = new Map<string, number>();

  constructor(private audio: Audio, private limit: number, private rules: Record<string, Rule> = {}) {
    if (!Number.isSafeInteger(limit) || limit < 1) throw Error('Expected a positive voice limit');
  }

  play(name: string, volume = 1): void {
    const { priority = 0, copies = this.limit, cooldownMs = 0 } = this.rules[name] ?? {};
    this.audio.play(name, volume, now => {
      if (now - (this.last.get(name) ?? -Infinity) < cooldownMs / 1000) return null;
      let count = 0, lowest: Voice | undefined;
      for (const voice of this.active) {
        if (voice.name === name) count++;
        if (!lowest || voice.priority < lowest.priority) lowest = voice;
      }
      if (count >= copies) return null;
      const victim = this.active.size >= this.limit ? lowest : undefined;
      if (victim && victim.priority >= priority) return null;
      return source => {
        if (victim) {
          victim.source.stop();
          this.active.delete(victim);
        }
        const voice = { name, priority, source };
        this.active.add(voice);
        if (cooldownMs > 0) this.last.set(name, now);
        source.onended = () => this.active.delete(voice);
      };
    });
  }
}
