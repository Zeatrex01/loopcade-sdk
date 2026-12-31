# Screen layouts

Optional. Use them when the game has no screens of its own. An existing game keeps its own screens.

A layout only fixes where things go and how large they are. Two games on the same layout must not look alike, so the kit ships no title, no picture and no theme. Draw them for this game.

## Choose

- `center`: title on top, hero in the middle, main button below, panels in the center.
- `low`: large hero on the right, title and main button at the bottom left, panels rise from the bottom.

Same slots in both. Compare both with the real art, then keep one.

## Slots

| Screen | Slots |
| --- | --- |
| opening, loading | title, hero, then progress bar and one tip |
| home | settings button, profile, title, hero, main button, up to two `extra` buttons |
| play | pause button, score, status (lives, time) |
| pause | sound switches, resume, settings, home |
| settings | graphics, language, audio and other switches, reset, done |
| result | heading, award, score, best, again, home |

## Use

Load `layout.css` instead of `menu.css`. Read the adapter rules in MOBILE.md first.

```js
import {mountMenu} from '../../integrations/mobile/menu.js'
import {withLayout, mountIntro} from '../../integrations/mobile/layout.js'
import '../../integrations/mobile/layout.css'

const art = {layout: 'center', title: titleNode, hero: heroNode}   // drawn for this game
const intro = mountIntro(root, {...art, name: 'Game name'})
await intro.opening(({title, hero, calm}) => playOpening(title, hero, calm))   // optional
intro.loading({tip: 'One short, useful tip'})
await load(done => intro.progress(done))   // 0 to 1, real progress only
intro.done()

const menu = mountMenu(root, withLayout(adapter, {...art, score: scoreNode, status: livesNode}))
menu.finish({title: 'So close!', score: 35, best: 84, art: awardNode})   // once, when the round ends
```

- `root` is an empty element with class `lc-menu` above the canvas. Update your own `scoreNode` and `livesNode` during play.
- Start with the English labels. For a bilingual game set `adapter.languages = [{id:'en',label:'English'},{id:'tr',label:'Türkçe'}]`. Render the game's own text in `apply` using `language`. Set `lang` on `mountIntro` for explicit Turkish. Call `menu.setLanguage(id)` when a late explicit welcome arrives. It preserves the current route and calls no save. See `src/game/settings.ts` and QUALITY.md for precedence.
- Use the same control order throughout the game. Start with Graphics and Language, then audio and any game-specific controls. Keep secondary settings behind one disclosure when needed. Leave the primary Return or Resume action reachable at the bottom. Show the score or objective and Pause during play. Open secondary controls off the playfield.
- Keep the same settings in the home and pause menus. The two graphics choices are Standard (`auto`) and Battery saver (`eco`), localized as Standart and Pil tasarrufu. Store the choice per game. Keep renderer details out of the menu.
- `mountMenu` also accepts `finish`, `languages` and a `labels` function without a layout.
- `profile` is reserved for the player's Loopcade profile. Leave it out for now. Never build a sign-in form in a game.
- Keep loading honest. Skip the opening on a tap, and shorten it to a soft fade when `calm` is true.

## Make it yours

Set `--menu-font`, `--menu-ink`, `--menu-primary`, `--menu-on-primary`, `--menu-button`, `--menu-bg`, `--menu-shade`, `--menu-radius`, `--menu-off`, `--menu-knob` and `--menu-focus`, then style these parts in the game's own CSS:

- `.lc-primary`: the shape of the main button (pill, blade, ticket, sign).
- `.lc-panel`: the material of the panel (paper, stone, scoreboard).
- `.lc-icon`, `.lc-progress`, `.lc-marker`, `.lc-score`: same material as the rest. Pass `icons` to replace the line icons.
- Words: write every label in the game's voice. "Back to the pitch" beats "Resume" in a football game.

The title is `--menu-title` units high (default 20). Lower it until the longest word fits.

Changing only the colors is not enough. Before delivery, put the home screen beside another game on the same layout. If the button and panel shapes match, redraw them.

## Check

View every screen at 390×844, 360×640, 844×390 and 1280×720 in each language. Text must not be cut and buttons stay at least 48 px high.

The home screen covers the canvas, so the first tap is the main button. Set `"tap": "#lc-play"` in `loopcade.qa.json` and `"play": "#lc-play"` under `routes` in `loopcade.mobile.json`. Then run `npm run check`.
