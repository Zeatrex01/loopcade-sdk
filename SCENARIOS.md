# Scenarios

A scenario plays a short, known situation of this game and checks the result. `npm run test:game` plays all of them on every test. Everything stays on this computer.

The scenarios are in `loopcade.scenarios.json`, next to `package.json`. The file belongs to the project and never goes into `dist/`. The sample file tests the sample game. Replace it together with the game.

## Write them

1. Read the rules of the game. Write 5 to 10 short scenarios: win, lose, pause, open with an older save, fast taps. Leave out what the game does not have.
2. Tell the test what happens in the game. Text on a canvas cannot be read, so report it as flat values:

```js
window.devNotesContext = () => ({ scene: 'play', score: 12, coins: 40 })
```

3. Run `npm run build`, then `npm run scenarios -- dist`.
4. Break the rule on purpose once and check that the scenario fails. A scenario that cannot fail tests nothing.

```json
{
  "format": "loopcade-scenarios/1",
  "id": "my-game",
  "actions": { "start": { "tap": [0.5, 0.5] }, "jump": { "tap": [0.5, 0.8] } },
  "scenarios": [
    {
      "id": "reward-once",
      "title": "Winning pays the reward once",
      "start": { "seed": 7, "save": { "coins": 100 } },
      "steps": [
        { "do": "start" },
        { "until": { "scene": "play" } },
        { "remember": "before" },
        { "do": "jump", "at": 1200 },
        { "until": { "scene": "won" }, "within": 20000 },
        { "expect": { "coins": { "as": "before", "plus": 50 } } }
      ]
    }
  ]
}
```

## Steps

One step does one thing.

| Step | Meaning |
|---|---|
| `do` | An action from `actions`. |
| `tap`, `swipe`, `key` | `[x, y]` or `[x, y, toX, toY]` as a share of the screen, or a key such as `"ArrowLeft"`. A tap can also name a button: `"#play"` or `"[data-action=continue]"`. |
| `at`, `times`, `every`, `hold` | With an input: ms since the round started, how often, ms between presses, ms held. |
| `wait` | Game time in ms. |
| `until` | Waits for the values, at most `within` ms (10000). |
| `expect` | Checks the values now. |
| `see` | A text on the page. Not for canvas text. |
| `remember` | Keeps the current values under a name. |
| `pause`, `resume` | What the site sends when the player leaves and returns. |
| `reload` | Opens the game again with the saves it wrote. |

A value is a number, a text, `true` or `false`, `{ "min": 1, "max": 5 }`, or `{ "as": "before", "plus": 10 }` for a remembered value. The kit adds `kit.rounds`, `kit.scores` (results sent), `kit.score` (the last one) and `kit.paused`. An error in the game always fails the scenario.

`start.save` sets `Loopcade.save` values before the game opens. `start.seed` makes `Loopcade.random()` and `Math.random()` repeat. `start.locale` is `tr` or `en`.

The test moves the game's clock itself. It runs faster than normal play and gives the same result each time. CSS animations, video and sound do not follow that clock. If the game waits for them, add `"clock": "real"` to the file. Then it runs at normal speed.

## Learn from a person

Scripted taps do not hesitate or panic. Play a round on Loopcade as its developer and use "Download last round" ("Son turu indir"), or record it by hand (DEV-NOTES.md). Then run:

```sh
npm run scenarios -- --from round.json
```

It lists the moments worth testing (a long hesitation, a rush, the last press before the end) and prints drafts: the round as played, and the same press earlier, later and twice. Nothing is saved. A press that was a near miss can turn out differently when replayed, so check the score of the full copy first. For each draft you keep, add what must be true after the press. Keep the short scenario, not the recording: a recording stops fitting when the game changes.

This needs a game that reports its presses with `Loopcade.run.input`. Otherwise a downloaded round has only the result and the events. A recording also has the touches and keys, so it works without them: the drafts then use `tap`, `swipe` and `key`, and only need a `start` action. Use your own rounds, or ask before you use someone else's.

## Limits

Passing scenarios do not show that the game is fun, that every path works or that a phone is fast enough.
