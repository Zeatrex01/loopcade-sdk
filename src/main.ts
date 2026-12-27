import { readBest } from './game/best';
import './dev-snapshot.js';
import { loadArt } from './game/art';
import { settings } from './game/settings';
import { Game } from './engine';
import { MenuScene } from './game/scenes/MenuScene';
import { PlayScene } from './game/scenes/PlayScene';

const canvas = document.getElementById('game') as HTMLCanvasElement;

// Action map: game code asks for actions, not keys
const game = new Game({
  canvas,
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
  best: readBest(),
  ...(game.scene instanceof PlayScene ? game.scene.info() : {})
});

loadArt().then(()=>game.start(new MenuScene())).then(()=>settings(game)).catch(err => {
  console.error(err);
  document.body.insertAdjacentHTML('beforeend', `<p class="err">The game could not start: ${String(err.message || err)}</p>`);
});
