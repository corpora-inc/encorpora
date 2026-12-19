# Arcade games

One directory per game. A directory with a valid `game.json` is a game:
nothing else registers it.

## Start a game

1. Copy [`hello/`](hello) to `games/<id>/`. The id is lower-case words joined
   by hyphens, and `game.json`'s `id` must be the same.
2. In `game.json`, set the id, title, both pitches, kind of play, categories,
   grade bands, `stage` (`internal`: the sample's `sample` keeps a game off
   every shelf), `orientation`, and everything the game uses: its problem reasons, skus,
   awards, events, saves and rooms. What it does not declare, it cannot use.
3. In `package.json` and `project.json`, change the name.
4. Write the game. `src/main.ts` connects and starts it; `src/game.ts` shows
   every part of the kit in use.

## Commands

From the game's directory (`npm install` once):

| Command | What it does |
|---|---|
| `npm run dev` | Builds on every change and serves the development host at http://127.0.0.1:4400/, reloading after each build. |
| `npm run dev -- --play --host 0.0.0.0` | The player's page: only the game, under a slim host bar, open to a phone on the same network at the address it prints ([`../devhost`](../devhost/README.md#the-players-page)). |
| `npm run accept` | The acceptance check: every rule, screenshots and a short capture in `.check/`. Exits 1 if any rule fails. |
| `npm run accept -- --only pause,time-up` | Only those rules. |
| `npm test` | The game's own unit tests. |
| `npm run lint` | Biome, plus the arcade's rules: no browser dialogs, every catch logs, no `env(safe-area-inset-*)`. |
| `npm run typecheck` | TypeScript. |
| `npm run build` | The game in `dist/`, as the host serves it. |

The check needs Playwright's Chromium once per machine:
`cd arcade/check && npm install && npx playwright install --only-shell chromium`.

## Rules every game meets

The check tries each one.

- **manifest**: `game.json` is valid, its id is the directory, its media exist.
- **size**: what loads before the first frame is at most 1.5 MB compressed;
  everything shipped at most 8 MB. A game can raise either in `game.json`
  with a reason.
- **network**: nothing outside the game's own directory. The frame's policy
  blocks it; the check also fails a peer connection, which no policy blocks.
- **first-frame**: something drawn within 5 seconds.
- **pause**: on `pause`, nothing on screen changes and no sound plays.
  `arcade.loop` and `arcade.audio()` do this for you.
- **time-up**: after `time-up` nothing moves or sounds, and the game has
  ended its round with `arcade.round.end(score)`. When the clock reports
  `grace`, finish the round soon.
- **sound-off**, **reduced-motion**: the game plays with either setting.
- **viewports**: at 320×568, 390×844, 768×1024, 1280×800 and 1366×768, no
  text off screen, no control outside the safe area, no scrolling.
- **inputs**: a tap, a click, and Space or Enter can each start play (a
  `round.begin`). A tap and a click land in the middle of the screen. A game
  that cannot offer an input says so in `game.json` with a reason.
- **frame-rate**: on a CPU four times slower, in the first seconds of play
  and, for a game that declares `"stress": true`, under its heaviest
  representative load (`settings.stress`): script of at most 8.3 baseline
  loops a frame (about 8 ms on a fast laptop), on every machine; and at least
  30 frames a second with drawing, judged only where the machine draws fast
  enough (a cloud runner without a GPU often does not, and says so as
  `part`). Run `npm run accept` on a real machine and put its frame-rate line
  in the pull request ([how it is measured](../check/README.md#what-the-frame-rate-rule-measures-and-what-it-does-not)).
- **safe-area**: never `env(safe-area-inset-*)`: it is zero in a frame. Use
  `var(--arcade-safe-top)` (and right, bottom, left) or `arcade.settings.safeArea`.

And these, which no check can see:

- Never name an amount of time or points: the host owns them. Spend on a
  declared sku; claim a declared award. Showing what the host said (a
  problem's `secondsAdded` as `+1:00`, a price from `wallet.price`) is fine.
- No free text anywhere: not in events, not in room messages, no chat.
- Retrying a failed level never requires a problem. Problems are offers.
- No `window.alert`, `confirm` or `prompt`: the host draws every dialog.
- No pause button and no sound or mute button: the host's bar has them
  ([`../kit`](../kit/README.md#what-the-host-owns)). Listen for `pause` and
  read `settings.sound`.
  No clock of your own while `settings.hostClock` is true: the bar shows the
  time left.
- After a problem, show what it meant in the game, never the screen you asked
  from with choices that do nothing
  ([`../kit`](../kit/README.md#after-a-problem)).
