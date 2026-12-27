# Scenarios

Scenarios are optional. Each one plays a short situation and checks its outcome. Give every scenario a unique `id`. Run them with `npm run scenarios -- dist` or as part of `npm run test:game`. Everything stays on this computer.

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
| `tap`, `swipe`, `key` | `[x, y]` or `[x, y, toX, toY]` as a share of the screen, or a key such as `"ArrowLeft"`. A tap can also name a button: `"#play"` or `"[data-action=continue]"`. The first visible match receives a real tap at its center, including on an icon inside it. If the center is off screen or another element receives the tap, the scenario explains why it skipped the tap. |
| `at`, `times`, `every`, `hold` | With an input: ms since the round started, how often, ms between presses, ms held. |
| `wait` | Game time in ms. |
| `until` | Waits for the values, at most `within` ms (10000). |
| `expect` | Checks the values now. |
| `see` | A text on the page. Not for canvas text. |
| `remember` | Keeps the current values under a name. |
| `pause`, `resume` | What the site sends when the player leaves and returns. |
| `reload` | Opens the game again with the saves it wrote. |
| `picture` | Takes a picture under a short name and compares it with the trusted one (see below). |

A value is a number, a text, `true` or `false`, `{ "min": 1, "max": 5 }`, or `{ "as": "before", "plus": 10 }` for a remembered value. The kit adds `kit.rounds`, `kit.scores` (results sent), `kit.score` (the last one) and `kit.paused`. An error in the game always fails the scenario.

A reported value that is `NaN` fails it too.

`start.save` sets `Loopcade.save` values before the game opens. `start.storage` sets `localStorage` keys, for a game that writes them itself. Strings in `storage` are used verbatim. For example, `"storage": {"lang": "tr"}` gives the game the two letters `tr`. Objects and numbers are encoded as JSON. The same encoding applies to healthy and damaged runs. `start.seed` makes `Loopcade.random()` and `Math.random()` repeat. `start.locale` is `tr` or `en`.

The test moves the game's clock itself. It runs faster than normal play and gives the same result each time. CSS animations, video and sound do not follow that clock. If the game waits for them, add `"clock": "real"` to the file. Then it runs at normal speed.

## Damaged saves

Provide a fictional save with the same shape as the game uses. The Kit tests isolated copies with truncated data, empty values, missing keys, missing fields, changed types, blocked storage and full storage. It supports objects and JSON text stored inside a save. For JSON text, use an escaped string such as `"{\"level\":4}"`. Never use private player data.

```json
"saves": {
  "start": { "seed": 7, "save": { "progress": { "level": 4, "coins": 120, "owned": ["hat"] } } },
  "steps": [{ "do": "start" }, { "until": { "scene": "play" } }, { "wait": 1000 }],
  "expect": { "coins": 120 }
}
```

- `steps` must reach the place that uses the save, not only the title screen. `expect` is checked with the good save only.
- With damage the game must still play the steps, without an error or `NaN`. It must not lose good values silently: it repairs the save and keeps the other values, or refuses it and keeps the old text under another key.
- `Loopcade.load` returns the fallback for text it cannot read, and the next `Loopcade.save` writes over it. For progress that matters keep a second save, for example `progress_before`, written before the main one, and read it when the main one does not fit.
- When testing damage to one key, the Kit also checks the other keys that survive normal play. For example, losing progress after a settings reset deserves attention.
- List fields that may be anything in `ignore`, for example `"ignore": ["progress:lastTip"]`. This excludes each named field and its children from both damage generation and loss or type checks.
- If the test cannot compare meaningful progress, for example when every other value changes during play and the remaining values differ from the healthy run, it reports the result as unverified. A preserved copy of the damaged data or the original progress avoids a loss warning. The test never repairs the player’s data. Up to 60 damaged saves run per test. The report says how many were left out.

Play only these with `npm run scenarios -- dist --only saves`. An older version of the save is a normal scenario with that save in `start`.

## Same result at every drawing speed

Choose two to four different drawing speeds in `rates.hz`. The simulation advances the test clock with the same seed and timed inputs. In three seconds, 30, 60 and 120 Hz schedule 90, 180 and 360 draws respectively. This measures simulated behavior only. `same` names the values to compare at the end and the allowed difference.

```json
"rates": { "hz": [30, 60, 120], "same": { "score": 0, "game_time_s": 0.1 } }
```

## Pictures: before and after

A `{ "picture": "bridge" }` step takes the same moment every time: same screen, seed, language and step. When comparing drawing speeds, the first rate in `rates.hz` is the one used for pictures and any second run to detect motion. Changing this rate makes the pictures incomparable. The other rates still check gameplay. `npm run scenarios -- dist --keep-pictures` makes the current pictures the trusted ones in `loopcade.pictures/`. Do this with a version whose look is liked, before the change. Later tests compare with them and write both next to each other, with the changed places marked. `npm run pictures -- before.png after.png sheet.png` compares any two pictures.

A difference never fails the test. It asks someone to look. The trusted pictures never change by themselves. Things that move by themselves, such as smoke and water, are played twice and left out, and the report says so: a change right there is not seen. QA.md, "Look at the picture", says what to look for.

## Learn from a person

Scripted taps do not hesitate or panic. Play a round on Loopcade as its developer and use "Download last round" ("Son turu indir"), or record it by hand (DEV-NOTES.md). Then run:

```sh
npm run scenarios -- --from round.json
```

It lists the moments worth testing (a long hesitation, a rush, the last press before the end) and prints drafts: the round as played, and the same press earlier, later and twice. Nothing is saved. A press that was a near miss can turn out differently when replayed, so check the score of the full copy first. For each draft you keep, add what must be true after the press. Keep the short scenario, not the recording: a recording stops fitting when the game changes.

This needs a game that reports its presses with `Loopcade.run.input`. Otherwise a downloaded round has only the result and the events. A recording also has the touches and keys, so it works without them: the drafts then use `tap`, `swipe` and `key`, and only need a `start` action. Use your own rounds, or ask before you use someone else's.

## Limits

Passing scenarios do not show that the game is fun, that every path works or that a phone is fast enough.
