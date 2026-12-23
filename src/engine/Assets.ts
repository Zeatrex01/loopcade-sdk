/**
 * Asset loader: images and sounds load before the game starts.
 * Godot: preload()/ResourceLoader · Unity: Resources/Addressables
 * Put files under public/assets/ and pass paths as 'assets/...'.
 */
export class Assets {
  readonly images = new Map<string, HTMLImageElement>();
  readonly sounds = new Map<string, AudioBuffer>();
  private audio: AudioContext | null = null;

  async load(list: { images?: Record<string, string>; sounds?: Record<string, string> }, onProgress?: (p: number) => void): Promise<void> {
    const jobs: Promise<void>[] = [];
    let done = 0;
    const tick = () => { done++; onProgress?.(done / Math.max(1, jobs.length)); };
    for (const [name, src] of Object.entries(list.images || {})) {
      jobs.push(new Promise<void>((ok, fail) => {
        const img = new Image();
        img.onload = () => { this.images.set(name, img); tick(); ok(); };
        img.onerror = () => fail(new Error('Image failed to load: ' + src));
        img.src = src;
      }));
    }
    for (const [name, src] of Object.entries(list.sounds || {})) {
      jobs.push(fetch(src).then(r => r.arrayBuffer()).then(b => this.ctx().decodeAudioData(b)).then(buf => { this.sounds.set(name, buf); tick(); }));
    }
    await Promise.all(jobs);
  }
  image(name: string): HTMLImageElement {
    const i = this.images.get(name);
    if (!i) throw new Error('Image not loaded: ' + name);
    return i;
  }
  /** @internal Returns the audio context if one exists, otherwise null (does not create one). */
  peek(): AudioContext | null { return this.audio; }
  /** @internal */
  ctx(): AudioContext {
    if (!this.audio) this.audio = new AudioContext();
    return this.audio;
  }
}
