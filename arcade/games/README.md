# Arcade games

One directory per game. A directory with a valid `game.json` is a game:
nothing else registers it.

## Start a game

1. From the repository's root, `node arcade/parts/bin/new-game.ts <id> "<Title>"`.
   The id is lower-case words joined by hyphens. It makes `games/<id>/`: a small
   whole game on the [shared parts](../parts/README.md), which already waits
   for the child's save, keeps a win as it is shown and takes one press as one
   act. Then `npm ci` there.
2. In `game.json`, set the id, title, both pitches, kind of play, categories,
   grade bands, `stage` (`internal`: the sample's `sample` keeps a game off
   every shelf), `orientation`, and everything the game uses: its problem reasons, skus,
   awards, events, saves and rooms. What it does not declare, it cannot use.
3. Replace it piece by piece: its README says in what order.

[`hello/`](hello) is the sample of the bare [kit](../kit/README.md), every call
to the host in one file. Read it; do not copy it.

## Commands

From the game's directory (`npm install` once):

| Command | What it does |
|---|---|
| `npm run dev` | Builds on every change and serves the development host at http://127.0.0.1:4400/, reloading after each build. |
| `npm run dev -- --play --host 0.0.0.0` | The player's page: only the game, under a slim host bar, open to a phone on the same network at the address it prints ([`../devhost`](../devhost/README.md#the-players-page)). |
| `npm run accept` | The acceptance check: every rule, screenshots and a short capture in `.check/`. Exits 1 if any rule fails. |
| `npm run accept -- --only pause,time-up` | Only those rules. |
| `npm test` | The game's own unit tests. |
| `npm run lint` | Biome, plus the arcade's rules: a valid `game.json`, no browser dialogs, every catch logs, no `env(safe-area-inset-*)`. |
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

- **idle-life**: something on the title moves with no one touching it.
- **monkey**: a minute of random taps, drags and keys, with pauses and a turn
  of the screen: no error, no blank frame, no scrolling, no dead end.
- **sound**: something sounds during play, nothing clips, and it is neither
  too quiet nor too loud.
- **targets**: nothing to touch is smaller than 44 px either way, at 390×844
  and 320×568. A game can excuse a control in `game.json` (`smallTargets`)
  with a reason.
- **soak**: memory is steady over that minute.
- **reload**: a save loaded and stored again loses nothing, and neither does one
  that loads slowly under a child who taps Play at once.
- **held**: a key held down on the title is one press, not many.
- **pilot**: a game that says it plays itself does
  ([below](#a-game-that-plays-itself)).
- **career**: a game that prints its simulated career has something new at
  least every ten sessions up to the fiftieth ([below](#the-simulated-career)).

These last nine fail a game whose `game.json` says `"bar": true`, as a new
game's should; for any other they report what they found and fail nothing.
The limits and how each is tried: [`../check`](../check/README.md). To play a
game without a screen, and hear and see what it does:
[the play probe](../check/README.md#playing-a-game-without-a-screen).

And these, which no check can see:

- Never name an amount of time or points: the host owns them. Spend on a
  declared sku; claim a declared award. Showing what the host said (a
  problem's `secondsAdded` as `+1:00`, a price from `wallet.price`) is fine.
- No free text anywhere: not in events, not in room messages, no chat.
- Retrying a failed level never requires a problem. Problems are offers,
  and the button of one wears the mark that says so ([`markOffer`](../parts/README.md#offer)).
- No `window.alert`, `confirm` or `prompt`: the host draws every dialog.
- No pause button and no sound or mute button: the host's bar has them
  ([`../kit`](../kit/README.md#what-the-host-owns)). Listen for `pause` and
  read `settings.sound`.
  No clock of your own while `settings.hostClock` is true: the bar shows the
  time left.
- After a problem, show what it meant in the game, never the screen you asked
  from with choices that do nothing
  ([`../kit`](../kit/README.md#after-a-problem)).

## A game that plays itself

Random taps cannot play a card game or win at checkers. A game declares
`"pilot": true` in `game.json` and, when `arcade.settings.pilot` is true, plays
real rounds by itself, at the level of a middling child, losing some and trying
again. What it must do is in [`../kit`](../kit/README.md#the-interface);
`hello/src/pilot.ts` is one in a few lines. No real host ever sets it, and
nothing it does counts.

    node ../../check/bin/play.ts . --mode pilot       watch it: stills, sound, messages
    npm run dev, then ?pilot=1                         the same, live

## A full save

The check starts a game again from a save and looks for anything lost
(`reload`). What random play happens to choose is little, so a game prints a
save of its own with every field away from what a new child has: a coat bought
and worn, a level reached, a streak, a run half played. `package.json` has
`"full-save": "node tools/full-save.ts"`, and the tool prints only this:

```ts
import { emptySave } from "../src/save.ts"

const save = { ...emptySave(), coat: "oak", own: ["oak", "ash"], runs: 12, best: 340 }
console.log(JSON.stringify({ save, mayChange: ["resume", "daily.date"] }))
```

`mayChange` names what one short visit may alter in any way: a game in progress,
a day, a seed. A name covers everything inside it. Any other number may only
grow, a list may only gain, and the rest must come back as it was. A field left
as a new child has it is named in the report, since losing it would not show.

To try the two rules about saves and held keys on one game:

    node ../../check/bin/check.ts . --only reload,held

## The simulated career

Something new must keep coming ([the bar](../QUALITY.md), line 6). A game shows
it with a simulated child who plays a session a day, with no points and no
problems, through the game's real save and rules. Every game prints it in one
shape, so one command can read them all:

    npm run --silent career

`package.json` has `"career": "node tools/career.ts"`, and the tool prints what
[`careerReport`](../kit/src/career.ts) returns, and nothing else:

```ts
import { careerReport } from "../../../kit/src/career.ts"

const news: { session: number; what: string }[] = []
for (let session = 1; session <= 100; session++) {
  for (const what of playSession(save)) news.push({ session, what })   // the game's own simulation
}
console.log(JSON.stringify(careerReport({ game: "my-game", session: "ten minutes, about four rounds", sessions: 100, news }), null, 2))
```

[`parts/career`](../parts/README.md#career) runs the hundred sessions, works out
what each one brought and prints this for you.

New is a way to play, an opponent, a place, a look or a goal, by name. A higher
score is not, and neither is a thing seen before: the same name twice counts
once. The report has `news` (names by session), `marks` (how many by sessions
1, 5, 10, 20, 50 and 100, and which came since the mark before) and
`longestGap`. The check runs it every time and gives it five
minutes on a busy machine: aim for seconds, and keep win rates that take long to
measure in a table. Simulate a middling child; hold the careless and the careful one
in the game's own tests.
