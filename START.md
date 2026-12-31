# Start with Loopcade

For a new game, use the [Kit and Engine quick start](README.md#five-minute-start). Install Node 22.15 or newer, run `npm ci`, then `npm run dev`. Build with `npm run build`. No browser installation or report is required.

- Change the [game rules](src/game/config.ts) and [scenes](src/game/scenes/). Keep reusable code in [the engine](src/engine/).
- Run `npm run modules -- list` to see available modules. Add only what your game uses.
- See [art](ART.md), [content](CONTENT.md), [mobile controls](MOBILE.md) and [packaging](README.md#prepare-a-game-for-submission).

For an existing game, [connect the SDK](README.md#add-the-sdk-to-a-game-you-already-have) without replacing the engine, game ID or input handling. Keep the SDK version in your manifest aligned with the script you ship.
