import '../metrics.js';
import type { AdaptiveGraphics } from '../../integrations/mobile/adaptive.js';
import { Input, type Bindings } from './Input';
import { Assets } from './Assets';
import { Audio } from './Audio';
import type { Scene } from './Scene';
import { FixedStep } from './FixedStep';
import { RunRecorder, onReplay } from './RunRecorder';
import { sdk, type LoopcadeManifest, type LoopcadeReplay } from './types';

export interface GameOptions {
  canvas: HTMLCanvasElement;
  /** New templates opt in. Omit to retain the original rendering policy. */
  graphics?: AdaptiveGraphics;
  /** Action map, e.g. { jump: ['Space', 'pointer'] } */
  input: Bindings;
  /** Fixed steps per second (default 60). In games that record runs, changing it breaks old recordings. */
  hz?: number;
  /** Actions to record, e.g. ['left', 'right']. Their order gives the codes in the recording. */
  record?: string[];
  /** Optional: scene to open when a recording is sent for replay; the Loopcade site does not send one (e.g. r => new PlayScene(r)). */
  onReplay?: (r: LoopcadeReplay) => Scene;
}

/**
 * The heart of the game: handshakes with the SDK, fits the screen, runs the fixed-step loop and manages scenes.
 * Logic updates on a fixed step (default 60 per second); drawing follows the screen refresh.
 * Run recording and replay are ready through `game.run` (RunRecorder).
 * Godot: SceneTree + _physics_process · Unity: Time.fixedDeltaTime + SceneManager
 */
export class Game {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly assets = new Assets();
  readonly audio: Audio;
  input!: Input;
  manifest!: LoopcadeManifest;
  /** Size of the game world (loopcade.json → resolution). Everything draws in these coordinates. */
  width = 540; height = 960;
  scene: Scene | null = null;
  onScene?:(scene:Scene)=>void;
  onInterrupt?:()=>void;
  private menuHold=false;
  private hostHold=false;
  private hostMute=false;
  private sound=true;
  private profile='auto';
  private autoLow=false;
  private renderWindow=0;
  private renderCount=0;
  private adaptResolution(dt:number):void {
    if(this.profile!=='auto'||this.lowPerf()||document.hidden||dt<=0||dt>0.2){
      this.renderWindow=this.renderCount=0;
      return;
    }
    this.renderWindow+=dt;
    this.renderCount++;
    // Downshift quickly. Recover only after several stable seconds.
    if(this.renderWindow<(this.autoLow?6:1))return;
    const fps=this.renderCount/this.renderWindow;
    this.renderWindow=this.renderCount=0;
    if(this.autoLow?fps>57:fps<46){
      this.autoLow=!this.autoLow;
      this.resize();
    }
  }
  holdMenu(p:boolean):void{
    this.menuHold=p;
    this.input.clear();
    this.setPaused(p||this.hostHold);
  }
  preferences(profile:string,audio:boolean):void{
    if(this.profile!==profile)this.renderWindow=this.renderCount=0;
    this.profile=profile;
    this.opts.graphics?.setMode(profile);
    this.sound=audio;
    this.audio.muted=this.hostMute||!audio;
    this.resize();
  }
  private _paused = false;
  /** Is the game paused? Assigning it is the same as setPaused(). */
  get paused(): boolean { return this._paused; }
  set paused(p: boolean) { this.setPaused(!!p); }
  /** Total game time (seconds, pauses excluded). */
  time = 0;

  /** Fixed-step loop. `loop.dt` is the duration of one step. */
  readonly loop: FixedStep;
  /** Run recording / replay. */
  readonly run: RunRecorder;
  private last = 0;
  private raf = 0;
  private viewWidth = 0; private viewHeight = 0;
  private scale = 1; private offX = 0; private offY = 0;

  constructor(private opts: GameOptions) {
    this.canvas = opts.canvas;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Could not open a 2D canvas.');
    this.ctx = ctx;
    this.audio = new Audio(this.assets);
    this.loop = new FixedStep(opts.hz ?? 60);
    this.run = new RunRecorder(this.loop.hz, opts.record ?? []);
  }

  /** SDK handshake + screen setup + loop. Start with the first scene. */
  async start(first: Scene): Promise<void> {
    sdk().loadingStart?.();
    this.manifest = await sdk().init({ canvas: this.canvas });
    this.opts.graphics?.setPerf(this.lowPerf()?'low':'normal');
    this.width = this.manifest.resolution.width;
    this.height = this.manifest.resolution.height;
    this.input = new Input(this.canvas, this.opts.input, (cx, cy) => ({ x: (cx * this.dpr() - this.offX) / this.scale, y: (cy * this.dpr() - this.offY) / this.scale }));
    // On pause the loop and audio clock stop (no battery or CPU use); the last frame stays on screen
    sdk().on('pause', () => {this.hostHold=true;this.onInterrupt?.();this.setPaused(true)});
    sdk().on('resume', () => {this.hostHold=false;this.setPaused(this.menuHold)});
    sdk().on('mute', m => { this.hostMute=!!m; this.audio.muted=this.hostMute||!this.sound; });
    sdk().on('welcome', host => {this.hostMute=!!host.muted;this.audio.muted=this.hostMute||!this.sound;
      this.opts.graphics?.setPerf(this.lowPerf()?'low':'normal');this.resize()});   // the device hint (perf) arrives with the welcome
    this.hostMute=!!sdk().host?.muted;
    const replay = this.opts.onReplay;
    if (replay) onReplay(r => {
      if (!this.run.canReplay(r)) { sdk().reportError?.(new Error(`Recording is ${r.hz} Hz, game is ${this.loop.hz} Hz; cannot replay.`)); return; }
      this.setPaused(false);
      this.go(replay(r));
    });
    addEventListener('resize', () => this.resize());
    this.resize();
    this.go(first);
    window.LoopcadeMetrics.emit('game_ready');
    if (sdk().loadingStop) sdk().loadingStop!(); else sdk().loading?.(1);
    this.last = performance.now();
    this.raf = requestAnimationFrame(t => this.frame(t));
  }

  /** Pause / resume the game. The site calls this too (when the tab is hidden or a menu opens). */
  setPaused(p: boolean): void {
    if (this._paused === p) return;
    this.renderWindow=this.renderCount=0;
    this._paused = p;
    this.opts.graphics?.pause();
    window.LoopcadeMetrics.pause(p);
    this.audio._setPaused(p);
    if (p) { cancelAnimationFrame(this.raf); this.raf = 0; this.draw(); return; }
    this.last = performance.now();
    if (!this.raf) this.raf = requestAnimationFrame(t => this.frame(t));
  }

  /** Change scene. */
  go(scene: Scene): void {
    this.opts.graphics?.pause();
    this.scene?.exit();
    scene.game = this;
    this.scene = scene;
    scene.enter();
    this.onScene?.(scene);
  }

  private dpr():number {
    const graphics=this.opts.graphics;
    if(graphics){
      const ratio=graphics.pixelRatio(this.canvas.clientWidth,this.canvas.clientHeight,devicePixelRatio);
      // Battery saver still reduces work on a device already at the lowest automatic tier.
      return graphics.mode==='eco'?ratio*0.85:ratio;
    }
    const native=Math.min(devicePixelRatio||1,1.5,Math.sqrt(720000/(this.canvas.clientWidth*this.canvas.clientHeight||1)));
    const mode=this.profile==='auto'?((this.lowPerf()||this.autoLow)?'eco':'balanced'):this.profile;
    if(mode==='eco')return native*0.7;
    return mode==='high'?Math.min(2,Math.max(native*1.25,devicePixelRatio||1)):native;
  }
  /** The site's device hint (welcome perf: 'low' | 'normal'). Games can use it too, e.g. for fewer particles. */
  lowPerf(): boolean { return sdk().host?.get?.<string>('perf', 'normal') === 'low'; }

  private resize(): void {
    const dpr = this.dpr();
    this.viewWidth = this.canvas.clientWidth;
    this.viewHeight = this.canvas.clientHeight;
    const w = this.viewWidth * dpr, h = this.viewHeight * dpr;
    this.canvas.width = w; this.canvas.height = h;
    // Fit the game world to the screen; the edges fill with the background colour (letterbox)
    this.scale = Math.min(w / this.width, h / this.height);
    this.offX = (w - this.width * this.scale) / 2;
    this.offY = (h - this.height * this.scale) / 2;
    if(this.paused)this.draw();
  }

  private frame(now: number): void {
    if (this.paused) { this.raf = 0; return; }
    this.raf = requestAnimationFrame(t => this.frame(t));
    const graphics = this.opts.graphics;
    if (!graphics) window.LoopcadeMetrics.frame(now);
    const dt = (now - this.last) / 1000;
    this.last = now;
    if (!graphics) this.adaptResolution(dt);
    if (!this.paused && this.scene) {
      this.loop.advance(dt, step => {
        this.run._begin();
        this.scene!._update(step);
        this.run._end();
        this.time += step;
        this.input._endFrame();
      });
    }
    if (graphics) {
      // Only drawing is paced. Every input and fixed simulation step runs above.
      if (!graphics.shouldRender(now, !this.paused && !document.hidden)) return;
      const before = graphics.profile;
      graphics.frame(now, this.run.active && !this.run.replaying);
      if (before !== graphics.profile) this.resize();
      window.LoopcadeMetrics.frame(now);
    }
    this.draw();
  }

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.scene) return;
    if (this.scene.drawViewport && this.viewWidth && this.viewHeight) {
      ctx.save();
      ctx.scale(this.canvas.width / this.viewWidth, this.canvas.height / this.viewHeight);
      const handled = this.scene.drawViewport(ctx, this.viewWidth, this.viewHeight);
      ctx.restore();
      if (handled) return;
    }
    ctx.setTransform(this.scale, 0, 0, this.scale, this.offX, this.offY);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, this.width, this.height); ctx.clip();
    if (this.scene.background) { ctx.fillStyle = this.scene.background; ctx.fillRect(0, 0, this.width, this.height); }
    this.scene._draw(ctx);
    ctx.restore();
  }
}
