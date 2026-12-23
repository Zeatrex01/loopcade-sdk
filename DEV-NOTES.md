# Development notes

On Loopcade a developer can leave a note while playing a development build. `src/dev-snapshot.js` adds the place in the game, the frame rate, the device and recent errors to that note. The note button and its storage belong to the site.

It works only when the site turns development mode on. In a normal play session it measures nothing. When a player writes feedback, the site may ask it once for the place: the screen name and `devNotesContext`, nothing else. It needs SDK 1.3.0 or newer and does not change the SDK.

## Setup

The template already imports it in `src/main.ts`. For an existing game copy `src/dev-snapshot.js` and load it once, after the SDK:

```html
<script src="./loopcade/sdk-1.5.0.js"></script>
<script src="./dev-snapshot.js"></script>
```

## Tell it where the player is

Texts on the page are read automatically. Text drawn on a canvas is not, so describe the place yourself:

```js
window.devNotesContext = () => ({ scene: 'play', level: 3, wave: 2 })
```

Return a flat object with at most 20 numbers, booleans or short texts. It runs when a note or a player's feedback is opened and while you record.

Players' feedback carries these values too (the first 8, texts up to 40 characters). Never return a name the player typed or other personal data. Put the most useful values first.

## Record a round

The developer can also record their own play. The site shows the start and stop buttons; nothing is recorded before start, and nothing is sent unless the developer sends it. While recording, the module keeps:

- touches and drags as a share of the screen, and whether the phone cancelled one,
- game keys by their position on the keyboard (`KeyA`, `ArrowLeft`), never what is typed into a text field,
- when a round started and ended, with its seed (`Loopcade.play()`),
- the values of `devNotesContext` when they change, at most every 2 seconds.

No picture or sound is recorded. Paused and hidden time is left out. A recording stops by itself after 10 minutes or 200 KB. Start it before the round: a round that is already running has no known start. SCENARIOS.md shows how to turn the file into test scenarios.

## Limits

The frame rate covers the last 600 frames and the session since the site connected. Paused and hidden time is left out. A game that draws fewer frames than the screen does will still show the screen's rate. No picture is taken. The whole answer stays under 12 KB.
