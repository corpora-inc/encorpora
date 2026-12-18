# Arcade development host

A game mounted exactly as AMP mounts it: the kit's own `createSession` and
`mountGame`, a sandboxed frame with an opaque origin, and the game's files
served under the same policy AMP uses, so the frame reaches nothing but its
own directory. Around it, a panel for every dial AMP and its server would
set, AMP's overlays played by pretend ones, and a log of every message.

    node arcade/devhost/bin/devhost.ts <game dir> [--watch] [--port 4400]

From a game's directory, `npm run dev` is the same with `--watch`: the game
rebuilds on every change and the page reloads after each build. The host
serves the built game (`dist/`), never a dev server: a dev server's live
reload needs a network connection the frame does not have.

## The panel

| Section | Dials |
|---|---|
| Now | Connected, clock, why paused, over, rounds and last score, balance, problems asked and left, room. Reload. |
| Clock | Metered or not, seconds left, burn rate (any number from 0 to 4, with the game's own, 1×, ½× and free a click away), grace seconds. Pause, Resume, Warn 60, Warn 10, Time up. |
| Wallet | Wallet or none, points, how a spend is answered (ask, always yes, always no), the server's daily award cap reached (every award refused as `capped`), forget awards already paid. |
| Problems | Available or not, a session cap, how the next one resolves (show a sample problem, correct, incorrect, declined), seconds added for a right answer (60). |
| Settings | Sound, reduced motion, light or dark, locale, avatar or none. |
| Screen | Viewport (320×568, 390×844, 768×1024, 1280×800, 1366×768, each with its safe-area insets, or fill the stage); a slow device (2×, 4×, 6×). |
| Saves | Saves on or off, the save kept for this game, "another device saved" (one revision newer), clear. |
| Rooms | The scopes allowed; how many bots join. |

Dials the session takes live change at once. The others (wallet, saves,
rooms, bots, avatar, slow device) restart the game. The panel is kept in the
page's storage, and so are saves and awards paid, keyed by the game's id.

The pretend problem is simple arithmetic, graded. A spend asks the child in a
pretend dialog. Bots are labelled "Bot 1", "Bot 2" in class scope and
unlabelled beyond it; each replays the player's own room messages a second
later than the last, since a host cannot play a game whose state it does not
understand.

The slow device is a shim the host adds to the game's page: after each
animation frame it waits as long again as the frame took, times the factor.
It is an approximation. The acceptance check slows the CPU itself.

## From a script

Any dial can be set from the address, as `?remaining=30&sound=0&next=correct`.
`?layout=frame` shows only the game, filling the window. The page also has
`window.devhost`:

| Call | Does |
|---|---|
| `connected()` | A promise that resolves when the game has connected. |
| `state()` | The session's state: clock, paused reasons, over, rounds, balance, problems, room. |
| `log()` | Every message both ways and every host note, oldest first. |
| `config()`, `defaults()` | The dials now; their defaults. |
| `set({ ... })` | Change dials. |
| `pause()`, `resume()`, `warn(60 or 10)`, `timeUp()` | As the panel's buttons. |
| `save()`, `anotherDeviceSaved()`, `clearSave()` | The kept save. |
| `reload()` | Restart the game. |
| `frame()` | The game's iframe element. |

The acceptance check drives the host this way ([`../check`](../check/README.md)).

## Commands

    npm test            unit tests: dials from an address, pretend wallet, saves, bots
    npm run typecheck
    npm run lint
    npm run build       dist/: the page and its modules as static files, types stripped
