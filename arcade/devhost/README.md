# Arcade development host

A game mounted exactly as AMP mounts it: the kit's own `createSession` and
`mountGame`, a sandboxed frame with an opaque origin, and the game's files
served under the same policy AMP uses, so the frame reaches nothing but its
own directory. Around it, a panel for every dial AMP and its server would
set, AMP's overlays played by pretend ones, and a log of every message.

    node arcade/devhost/bin/devhost.ts <game dir> [--watch] [--port 4400] [--play] [--host 0.0.0.0]

From a game's directory, `npm run dev` is the same with `--watch`: the game
rebuilds on every change and the page reloads after each build. The host
serves the built game (`dist/`), never a dev server: a dev server's live
reload needs a network connection the frame does not have.

| Flag | Does |
|---|---|
| `--watch` | Rebuild on change and reload the page. |
| `--port 4400` | The port. |
| `--play` | The player's page is the default: `/` opens `/?play=1`. The developer's page stays at `/?play=0`. |
| `--host <address>` | The address to listen on. The default, `127.0.0.1`, is this machine only. `0.0.0.0` is every network the machine is on, so a phone on the same Wi-Fi can open the game; the host prints the address to open. Anyone on that network can then play it. |

## The player's page

`?play=1` shows only the game, full screen, under a slim bar that stands in
for the bar AMP will draw, so a person can judge a game on a phone or a laptop
without the panel:

    cd arcade/games/<game> && npm run dev -- --play --host 0.0.0.0

The bar has the time left (minutes and seconds), Pause, Sound and Close. The
game is told so (`settings.hostClock`), as AMP tells it, and draws no clock of
its own; the developer's page has no bar, and there the game draws its own.
Close ends the visit: the game is taken down and a card says it was played,
with Play again. Time running out ends it the same way, a few seconds after the
game's own last card. The bar is the host's, so a game draws no pause or sound
button of its own ([`../kit`](../kit/README.md#what-the-host-owns)).

It starts from what a child at home would have: 10 metered minutes, a wallet
of 3,000 points, problems on (the sample problems), saves on, the whole
window. The panel's stored dials are not used; any dial can still be set from
the address (`?play=1&remaining=90`). The save is the panel's own (below), so
progress survives a reload.

The bar sits in the device's top safe area (the page is `viewport-fit=cover`
and reads `env(safe-area-inset-*)`, which a host page may). The game gets the
whole area under the bar, and the device's left, right and bottom insets as
its `settings.safeArea`, updated when the device turns.

## The panel

| Section | Dials |
|---|---|
| Now | Connected, clock, why paused, over, rounds and last score, balance, problems asked and left, room. Reload. |
| Clock | Metered or not, seconds left, burn rate (any number from 0 to 4, with the game's own, 1×, ½× and free a click away), grace seconds. Pause, Resume, Warn 60, Warn 10, Time up. |
| Wallet | Wallet or none, points, how a spend is answered (ask, always yes, always no), the server's daily award cap reached (every award refused as `capped`), forget awards already paid, forget purchases (the game hears it owns nothing). |
| Problems | Available or not, a session cap, how the next one resolves (show a sample problem, correct, incorrect, declined, or unavailable: the host had none to show after all), seconds added for a right answer (60). |
| Settings | Sound, reduced motion, light or dark, locale, avatar or none; for a game that declares `"pilot": true`, whether it plays itself. |
| Screen | Viewport (320×568, 390×844, 768×1024, 1280×800, 1366×768, each with its safe-area insets, or fill the stage); a slow device (2×, 4×, 6×). |
| Saves | Saves on or off, how long the host takes to answer a load (`loadDelay`, in milliseconds), the save kept for this game, "another device saved" (one revision newer), clear. |
| Rooms | The scopes allowed; how many bots join. |

Dials the session takes live change at once. The others (wallet, saves,
rooms, bots, avatar, slow device, plays itself) restart the game. The panel is kept in the
page's storage, and so are saves, awards paid and skus bought, keyed by the
game's id: a reload is a child coming back, owning what they bought.

## Where a game's save is kept

In the page's `localStorage`, under `arcade-devhost:save:<game id>`, as
`{ "data": <the game's save>, "revision": <n> }`. The panel's page and the
player's page share it, on the same address and port. A different address (a
phone opening this machine's network address) is a different origin with
its own storage.

- See it: Saves in the panel, or `devhost.save()` in the browser's console.
- Clear it: Clear save in the panel, or `devhost.clearSave()`, then Reload.
- Seed one: `devhost.seedSave({ ... })` puts the data in place, one revision
  newer than the save kept, and restarts the game so it loads it. A game's
  own test data can be pasted straight in.

The pretend problem is simple arithmetic, graded. A spend asks the child in a
pretend dialog. Bots are labelled "Bot 1", "Bot 2" in class scope and
unlabelled beyond it; each replays the player's own room messages a second
later than the last, since a host cannot play a game whose state it does not
understand.

The slow device is a shim the host adds to the game's page: after each
animation frame it waits as long again as the frame took, times the factor.
It is an approximation. The acceptance check slows the CPU itself.

### Offers

A button that asks for a problem says so first (`markOffer`, in
[`../parts`](../parts/README.md#offer)). The host puts a small script in the
game's frame, ahead of its code, that watches presses; when the game asks for a
problem that came of no press, or of one on a button without the mark or the
words, it logs an error there. AMP serves no such script.

## From a script

Any dial can be set from the address, as `?remaining=30&sound=0&next=correct`.
`?layout=frame` shows only the game, filling the window, for scripts and
screenshots; `?play=1` is the player's page, above. `?stress=1` turns on the
heaviest representative load (`settings.stress`) of a game that declares it,
through the session's `checkOnly` option, as the acceptance
check's frame-rate rule does; `?pilot=1` has a game that declares it play
itself, the same way. The page also has
`window.devhost`:

| Call | Does |
|---|---|
| `connected()` | A promise that resolves when the game has connected. |
| `state()` | The session's state: clock, paused reasons, over, rounds, balance, problems, room. |
| `log()` | Every message both ways and every host note, oldest first. |
| `logSince(count)` | The entries after the first `count` ever logged, and the new count: to follow a run longer than the log keeps (2,000 entries). |
| `config()`, `defaults()` | The dials now; their defaults. |
| `set({ ... })` | Change dials. |
| `pause()`, `resume()`, `warn(60 or 10)`, `timeUp()` | As the panel's buttons. |
| `save()`, `anotherDeviceSaved()`, `clearSave()` | The kept save. |
| `seedSave(data)` | Put a save in place and restart the game. |
| `reload()` | Restart the game. |
| `frame()` | The game's iframe element. |

The acceptance check drives the host this way ([`../check`](../check/README.md)).

## Commands

    npm test            unit tests: dials from an address, pretend wallet, saves, bots
    npm run typecheck
    npm run lint
    npm run build       dist/: the page and its modules as static files, types stripped
