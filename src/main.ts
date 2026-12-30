import './dev-snapshot.js';
import { createAdaptiveGraphics } from '../integrations/mobile/adaptive.js';
import { loadArt } from './game/art';
import { initialLanguage, setLanguage, t } from './game/i18n';
import { settings } from './game/settings';
import { Game, sdk } from './engine';
import { MenuScene } from './game/scenes/MenuScene';
import { PlayScene } from './game/scenes/PlayScene';

const canvas = document.getElementById('game') as HTMLCanvasElement;

// Action map: game code asks for actions, not keys
const game = new Game({
  canvas,
  graphics: createAdaptiveGraphics({
    memoryGB: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    cores: navigator.hardwareConcurrency,
  }),
  input: {
    left: ['ArrowLeft', 'KeyA'],
    right: ['ArrowRight', 'KeyD'],
    tap: ['pointer', 'Space', 'Enter'],
    touch: ['pointer'],
  },
  // Run recording: 120 fixed steps per second and the recorded actions (order gives the codes: left=1, right=2)
  hz: 120,
  record: ['left', 'right'],
  // Optional: replays a recording from a local tool (the Loopcade site does not replay rounds)
  onReplay: r => new PlayScene(r),
});

// For development notes and scenarios (DEV-NOTES.md, SCENARIOS.md): the canvas has no page text, so say where the player is.
window.devNotesContext = () => ({
  scene: game.scene instanceof PlayScene ? 'play' : game.scene instanceof MenuScene ? 'menu' : 'result',
  game_time_s: Math.round(game.time),
  replaying: game.run.replaying,
  best: sdk().load('rekor', 0),
  ...(game.scene instanceof PlayScene ? game.scene.info() : {})
});

loadArt().then(()=>game.start(new MenuScene())).then(()=>settings(game)).catch(err => {
  console.error(err);
  const message = document.createElement('p');
  message.className = 'err';
  message.setAttribute('role', 'alert');
  try { setLanguage(initialLanguage()); } catch { setLanguage('en'); }
  message.textContent = t('Oyun başlatılamadı. Lütfen tekrar dene.', 'Could not start the game. Please try again.');
  document.body.append(message);
});
