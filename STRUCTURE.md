# Structure

## First look at any game

From the Kit folder after `npm ci`, choose the editable source directory. A game does not need to use this template. Keep its engine, file names, input scheme and save keys.

```sh
npm run architecture
npm run architecture -- --src "../other-game/src"
npm run --silent architecture -- --src "../other-game/src" --json
```

The default folder is src. This reads JS and TS with the existing TypeScript parser. It never imports a game, changes files, sends data or starts a test. All feedback is optional. It has no effect on development, building, upload or approval.

Start with the first relevant suggestion. Each has a location, a reason, a possible change and a check on a copy. Ignore irrelevant suggestions. A single file is fine if its parts can change independently. For a small puzzle, separating the function that makes a move from the function that draws the board may be enough.

For example, a saved language may be present but unsupported. A fallback like `settings.lang || 'en'` still accepts an unknown language. Choose a supported key before looking up text. Keep the other settings and any older save intact.

```js
const lang = typeof settings?.lang === 'string' && Object.hasOwn(translations, settings.lang)
  ? settings.lang : 'en';
```

Use an actual default from your translation table. In a copy, try a known key, an unknown string and a number. See QA.md for optional play checks.

## What stays unknown

The local report (`loopcade-architecture/1`) lists files and observed roles, suggestions and gaps. It recognizes some direct SDK, storage, drawing, input and frame calls. Wrappers, runtime checks and imports can hide relationships. Inspect the source before changing it. A quiet report gives no play verdict.

For HTML-only games, compiled engines or bundles, inspect the original project manually. The scan skips links, dependencies, large or minified files and limits work to 300 parsed files, 8 MiB of input, 512 KiB per file, 12 directory levels and 5000 entries. Narrow the source folder if needed.

Before publishing, consider whether one round can start, pause and resume without losing audio settings, whether an older save still opens, and whether the same inputs produce the same game outcome at different drawing speeds. Compare one change at a time. Keep skipped checks visible. Never infer device performance from this scan.

## Optional layer rules

An optional check that keeps a game's parts apart, so rules can be tested without drawing and one part can move to another game. It runs inside `npm run audit` and only for a game that names its layers.

## When

Not in the first rough version: much of that code is thrown away. Name the layers once the game is worth keeping, before adding levels, art and content. In an existing game write down the layers it already has. Do not move files only to satisfy this check.

## Name the layers

Add this to `loopcade.audit.json`. Paths start at the source folder. `rules/` is a folder, `balance.js` is one file.

```json
{
  "layers": {
    "rules": { "files": ["rules/", "balance.js"], "ban": ["three"] },
    "art": { "files": ["art/"], "uses": ["rules"] },
    "screen": { "files": ["screen/"], "uses": ["rules", "art"] }
  },
  "entry": { "main.js": 200 },
  "owners": [{ "write": "\\bstate\\.money\\s*[-+]?=(?!=)", "only": ["rules/ledger.js"] }]
}
```

- `files`: every source file belongs to exactly one layer or is an entry. `vendor/`, `lib/` and `.d.ts` files are skipped.
- `uses`: the other layers this one may import. Leave it out for none.
- `ban`: packages or folders this layer may not import, for example the renderer in the rules.
- `entry`: files that only connect the parts, with a line limit. No layer may import them.
- `owners`: a pattern for writing shared state, and the only files that may do it.

Three to five layers are enough. A usual split is rules (no drawing, no page), art (never writes the save), content (levels and texts) and screen (ties them together).

## Findings

The audit lists `layer`, `layer-unknown`, `layer-empty`, `entry-lines` and `owner` as suggestions. The game still starts and builds. Only an explicit `npm run audit -- --strict` fails the audit on these findings. You can document an accepted exception with a reason.

```json
{ "exceptions": { "layer@rules/shop.js": "Opens the shop screen itself. Moves out with the next shop change." } }
```

## Tidy without changing play

1. Run the game's tests and keep pictures of the same places as "before".
2. Name the layers and run `npm run audit -- --source-only`.
3. Fix one finding per commit. Keep a bug fix out of a move.
4. Test again and compare the same places. Break one rule on purpose and see the audit fail.

The check reads text. A write through a renamed variable is not seen.
