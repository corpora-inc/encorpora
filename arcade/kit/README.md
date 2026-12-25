# Arcade kit

The interface reward games are written against, both sides of it.

| File | Side | What it holds |
|---|---|---|
| `src/guest.ts` | game | `connect(root)`: the one call a game makes. Returns the `Arcade` client, or draws the "can't start here" card and returns `null`. |
| `src/host.ts` | host | `createSession`: one game's session, checking every message and owning the clock. `mountGame`: the sandboxed frame. `gamePolicy`: the frame's Content Security Policy. |
| `src/rooms.ts` | host | `createRoomHub`: rooms in one process, the seam a network service fills later. |
| `src/manifest.ts` | both | `parseManifest`: `game.json`, every problem listed. |
| `src/contract.ts` | both | The wire: method table, events, limits, and the guards both sides run. |
| `src/wire.ts` | host | The pack SDK's envelope (request, response, error codes, the request limit) with no import. |
| `src/career.ts` | tooling | `careerReport`: a simulated career in the one shape every game prints ([`../games`](../games/README.md#the-simulated-career)). |
| `bin/rules.ts` | tooling | The arcade's lint rules. |

A game imports the source by path (`../../../kit/src/index.ts`); there is
nothing to install.

The game's side (`guest.ts`) is built on the pack SDK's transport
(`dynawalla/packs/sdk`). The host's side (`host.ts`, `contract.ts`,
`manifest.ts`, `wire.ts`) imports nothing outside this directory, because AMP
runs it and builds from its own: `wire.ts` holds the few lines of the SDK's
envelope it needs, and `wire.test.ts` pins them to the SDK and checks that the
host's side reaches nothing else. `npm run build` writes plain JavaScript and declarations
to `dist/` for a host that does not compile TypeScript.

## A game's start-up

```ts
import { connect } from "../../../kit/src/index.ts"

const arcade = await connect(document.getElementById("app")!)
if (arcade) start(arcade)   // null: the card is drawn and the reason logged
```

## The interface

| Name | What it does |
|---|---|
| `connect(root)` | Handshake with the host. The client, or `null` after drawing "This game can't start here." A game whose stylesheet did not load never says it is ready (a build's stylesheet always has a rule in it: one with none is taken for a 404). |
| `arcade.game` | The manifest id the host started. |
| `arcade.settings` | `sound`, `reducedMotion`, `scheme` (light, dark), `locale`, `safeArea` insets, `hostClock` (the host's bar shows the time left: draw no clock of your own), `stress` and `pilot` (below). Also applied to the document: `--arcade-safe-top/right/bottom/left`, `data-arcade-scheme`, `data-arcade-motion`, `lang`, `color-scheme`. |
| `arcade.on("settings")` | Settings changed. |
| `arcade.avatar` | The child's avatar as opaque catalog ids, or `null`. |
| `arcade.clock` | `remaining` seconds (`null` when unmetered), `rate` (seconds of time per second of play, any number from 0 to 4: 1 normal, 0.5 half price, 0 free), `grace` (time ran out; the open round may finish). |
| `arcade.on("clock")` | The clock changed: each second while it runs, and on any change of rate or grace. |
| `arcade.on("warning")` | 60 and 10 seconds left, once each per crossing. |
| `arcade.on("pause")` / `("resume")` | Stop every motion and sound / carry on. The host pauses for its own problems and confirmations, when the page is hidden, when no one has touched the game for a while (it asks "Still playing?"), and when its visit ends under the game. |
| `arcade.on("time-up")` | Play is over. End any open round with its score; nothing resumes. |
| `arcade.paused`, `arcade.over` | The current state, for a game that reads rather than listens. |
| `arcade.round.begin()` / `.end(score?)` | Rounds. A round open when time runs out gets a grace (default 20 s); ending it then, or the grace running out, brings `time-up`. A round begun in the moment between is not an error: it goes no further, unless time was added after all. |
| `arcade.problems.available`, `.remaining` | Whether asking could show a problem now; how many more this session (`null`: no cap). Only an answered problem (`correct` or `incorrect`) counts: one declined or never shown leaves `remaining` as it was. `on("problems")` when either changes. |
| `arcade.problems.ask(reason)` | Reasons: `revive`, `boost`, `chest`, `between-levels`, `extend-time`, as declared. The host pauses the game and shows its own problem. Resolves `{ outcome: correct, incorrect, declined or unavailable, secondsAdded }` before `resume` arrives. Never rejects. A game must let a child retry a failed level without one. What the game shows on return: [below](#after-a-problem). |
| `arcade.wallet.balance` | Display points, or `null` when there is no child's wallet. `on("wallet")` when it changes. |
| `arcade.wallet.price(sku)` | A declared sku's price in display points. |
| `arcade.wallet.owned`, `.ownedKnown` | The game's skus the host has on record as bought, each once, and whether the host can say at all. `on("owned")` with `{ skus, known }` when it changes: after a spend, or a purchase on another device. When `ownedKnown` is false the list is empty: use the game's own save. A host from before this sends neither and reads as unknown. |
| `arcade.wallet.spend(sku)` | The host asks the child, then spends. `{ ok: true, balance }` or `{ ok: false, code: declined, insufficient or unavailable }`. On `ok`, `balance` and `owned` are already current. |
| `arcade.wallet.award(name)` | Claims a declared award: the host applies its amount and repeat rule. `{ ok: true, amount, balance }` or `{ ok: false, code: repeat, capped or unavailable }`: `repeat` when its repeat rule says it was paid, `capped` when the server's daily cap on awards is reached. A game never names an amount. |
| `arcade.saves.load()` / `.store(data, revision)` | One save per game, plain JSON up to 32 KB. A store over a stale revision is refused with the newer save. `available` is false with no child to keep it for. |
| `arcade.report(name, fields)` | A declared event: integer, number or one of a declared set of names per field, nothing else. |
| `arcade.rooms.scopes` | The room scopes the adults allow now (`solo`, `class`, `school`, `everyone`), widest last. |
| `arcade.rooms.join(scope)` | A `Room`, or `null`. Members are an opaque id, an avatar, and a label only when the host shows one. |
| `room.send(numbers)` | At most 64 finite numbers, at most 10 a second, to every other member. No text. |
| `room.onMembers` / `onState` / `onClosed`, `room.leave()` | Who is in the room; their state; the room closing. |
| `arcade.end(reason)` | `finished` or `quit`: the game is done, the host takes over. The clock stops and no round begins after it. Said once: a second call answers ok and changes nothing. |
| `arcade.loop(step)` | A frame loop that stops while paused and when time is up; `dt` in seconds, at most 0.1. A frame that throws is logged and the next one still runs. |
| `arcade.audio()` | The game's `AudioContext`, made on first use: suspended while paused, while sound is off and after time-up, started by the first touch, click or key. `null` where there is no Web Audio, or the browser refuses a context: play goes on in silence. |

Every call a manifest does not declare is refused locally with one logged
error, and again by the host.

`settings.stress` asks a game that declares `"stress": true` to start in its
heaviest representative state: the population, effects and loadout of its late
game, at once, with nothing that stops the load (death, a panel of choices)
while frames are timed. It is true only when the game declares it **and** the
session was made with `createSession({ ..., checkOnly: { stress: true } })`,
which only the acceptance check and the development host (`?stress=1`) do.
**AMP never sets `checkOnly`.** A host cannot turn stress on through
`settings` or `setSettings`. Under stress nothing the game does counts: the
session tells it there is no wallet and no saves, refuses spends, awards and
saves as `unavailable`, keeps no round score, and drops its reports.

`settings.pilot` asks a game that declares `"pilot": true` to play itself, on
the same terms as `stress`: `checkOnly: { pilot: true }`, set by the acceptance
check, the play probe and the development host (`?pilot=1`), never by AMP, and
nothing it does counts. The game leaves its title without being touched and
plays real rounds through its own rules, with its own bot at the level of a
middling child: it wins some and loses some, reads its results screen as long
as a child would, and starts again. It must

- press through the same code a child's touch reaches, so what is watched is
  the game and not a film of it;
- take a child's time (a move a second or so, never a move a frame), so its
  sound, its frames and its memory are those of play;
- end its rounds, each with a score, in about the time `roundSeconds` says: the
  check watches for two and a half of them, 90 seconds at least and six minutes
  at most;
- keep going for as long as it is left, through whatever opens as it goes;
- obey `pause`, `time-up`, sound and reduced motion as ever, and give way for
  nothing else: no choice may wait for a person.

It lets the check and an auditor look deep into a game that random taps cannot
play: a board half solved, the tenth round, the sound of a win
([`../check`](../check/README.md)). `games/hello` has one, in a few lines.

After `time-up` a game may still end its open round and report on it; once
that round has ended, the session drops any further report quietly (answered
ok, never forwarded).

## While the host is asking

From `problems.ask` or `wallet.spend` until its answer is in, no press reaches
what the game listens with, if it listens after `connect` has resolved: no
finger, no mouse, no key ([`src/hold.ts`](src/hold.ts)). The host takes a
moment to put its question up, and a "Done" pressed in that moment used to end
the round the answer was for. The focus stays where it was. A press already
going on when the game asks is still told when it ends, and one begun meanwhile
does nothing when it lifts.

It lets go with the answer, whatever that is, when time is up, and when the
host closes the game. It also lets go when play has gone on for three seconds
with no question up; while the host has the game paused, it waits. Not held: a
gamepad the game reads by itself, and a listener on the window added before
`connect`.

## After a problem

The child saw, inside the host's problem, whether the answer was right. On
return the game shows what that meant **in the game**, and never the screen it
asked from with choices on it that do nothing.

- `correct` or `incorrect`: a short moment of the game's own (about a second,
  a tap ends it, no button to press), then play goes on by itself. The chest
  bursts open and shows what it gave, or stays shut; the round goes on, or it
  ends. `secondsAdded` above 0 is shown as time (`+1:00`). A miss is never
  scolded: "The chest stays shut", not "Wrong!".
- `declined` or `unavailable`: nothing happened in the game. Back where the
  child chose, every choice on screen one that works: the offer again only
  while `problems.available` is true.
- The answer reaches the game before `resume` (the session holds the resume
  until its answer is posted; a spend's too), so change the screen when the
  answer arrives: nothing then moves on the screen asked from. Honour
  `reducedMotion` and `sound`.

DEEPSWARM's `horde/src/game/returns.ts`, Flip Canyon's results card and
`games/hello` each do this. The acceptance check cannot judge it: a game asks
only where its play leads, which a game-agnostic check cannot reach, and for
`declined` the same screen coming back is right, so "inert" needs to know
where a game's choices are. Review it, at a phone size, for each outcome
(the development host's Problems → Next one answers each at once).

## What the host owns

The host draws a bar around the game (AMP's own, and the development host's
player's page): the time left, **pause** and **sound**, and close. So a game
draws no pause button and no sound or mute button of its own, and, when
`settings.hostClock` is true, no clock of its own: two clocks is one too many.
A host that does not send `hostClock` (the development host's own page) means
false, and the game shows the time itself. It listens:
`on("pause")` / `on("resume")` for pause, `settings.sound` and
`on("settings")` for sound (`arcade.audio()` and `arcade.loop` already obey
both). A game may still pause itself inside its own play, as between levels,
but it never offers the child a second pause or mute control beside the host's.

## The wire

The pack SDK's transport, unchanged:

1. The game posts `{ event: "ready", protocol, contract: "arcade/1", input: true }`
   to its parent. `input: true` says this kit reports input (below); a game
   built before it leaves it out.
2. The host checks the message came from its own frame (origin `"null"`,
   `source` its frame's window), then transfers a `MessagePort` with
   `{ event: "connect", ... }`: contract, kit version, game id, granted
   features, settings, avatar, clock, paused, over, wallet (balance, prices,
   `owned` and `ownedKnown`) or `null`, problems, saves, room scopes, and
   `idle`: whether the host pauses a game no one is touching.
3. Requests `{ id, method, params }`; answers `{ id, ok: true, result }` or
   `{ id, ok: false, error: { code, message } }`; events `{ event, data }`.

| Method | Feature | Guest waits |
|---|---|---|
| `round.begin`, `round.end`, `game.end` | every game | 5 s |
| `input.activity` | every game | 5 s |
| `problem.ask` | `problems` | 15 min |
| `wallet.spend` | `wallet` | 5 min |
| `wallet.award` | `wallet` | 10 s |
| `save.load`, `save.store` | `saves` | 10 s |
| `event.report` | `events` | 5 s |
| `room.join` | `rooms` | 10 s |
| `room.send`, `room.leave` | `rooms` | 5 s |

Events: `settings`, `pause`, `resume`, `clock`, `warning`, `time-up`,
`wallet` (balance, `owned`, `ownedKnown`), `problems`, `room` (members,
state, closed), `dispose`. `owned` and `ownedKnown` are additive in
`arcade/1`: a guest reads their absence as "unknown", and a game that
ignores them works as before.

`input.activity` carries nothing: only that there was a touch, click, key,
wheel or gamepad press inside the frame. The kit sends it itself, to a host
whose connect said `idle`, at most every 2 seconds and once more after the
last input of a burst. A game does nothing for it.

At most 120 requests a second. Expected outcomes (a declined spend, a stale
save) are results, not errors; errors are for a game that broke the contract.

## game.json

Validated by `parseManifest`, with every problem listed. Unknown fields are
refused.

| Field | Holds |
|---|---|
| `schema` | `1` |
| `id`, `version` | The directory's name; semver. |
| `title`, `pitch.child`, `pitch.adult` | 40, 80 and 160 characters at most. |
| `play` | `rounds`, `levels`, `endless` or `idle`. |
| `categories`, `bands` | From `action racing puzzle calm building math strategy`; from `k-2 3-5 6-8 9-12`. |
| `math`, `contentNotes` | Whether it contains math; from `cartoon-combat mild-peril flashing-lights loud-sounds time-pressure`. |
| `roundSeconds` | A typical round, 5 to 3600. |
| `inputs` | `touch`, `mouse`, `keyboard`: all true, or a `reason`. |
| `saves`, `multiplayer` | Boolean; `none`, `optional` or `required`. |
| `stage` | `sample` (the template; on no shelf), `internal`, `panel`, `released` or `retired` (on no shelf; saves and purchases stay). `onShelf` says which a host's shelf carries. |
| `orientation` | `any`, `landscape` or `portrait`: how the screen must be held to play. The host reads it; a game never turns the screen. |
| `problems` | The reasons it asks with. |
| `skus` | `{ name: { price } }`, seconds, 1 to 3600. `{}` when it sells nothing. |
| `awards` | `{ name: { amount, repeat } }`, seconds 1 to 600; `once`, `daily` or `session`. `{}` when it pays none. |
| `events` | `{ name: { field: { type: integer or number, min, max } or { type: enum, values } } }`, at most 8 fields. `{}` when it reports none. |
| `media` | `image` (png, webp, jpg, svg) and an optional short `clip` (webm, mp4), inside the directory. |
| `burn` | `standard` (1), `half` (0.5) or `free` (0): how fast play time burns by default. The host may set any rate from 0 to 4. |
| `stress` | `true` when the game has a heaviest-load mode for `settings.stress` (the check's frame-rate rule then times it too), `false` when not. |
| `pilot` | Optional. `true` when the game can play itself for `settings.pilot` ([above](#the-interface)); the check's `pilot` rule then watches it. Left out: it cannot. |
| `bar` | Optional. `true` when the check's newer rules (`idle-life`, `monkey`, `sound`, `targets`, `soak`, `reload`, `held`, `pilot`, `career`) should fail this game. Left out: what they find is reported and fails nothing. |
| `music` | Optional. `true` when the game has a score that plays through its rounds. The check's `sound` rule then allows a fifth of play to be silent, and not nine tenths. |
| `smallTargets` | Optional `[{ label, reason }]`, at most 8: controls smaller than 44 px on purpose, by their words or `aria-label` (or how those begin), each with why. |
| `budget` | Optional `{ initial?, total?, reason }` in compressed bytes, above 1.5 MB and 8 MB. |
| `idleSeconds` | Optional. Seconds with no input before the host pauses the game and asks "Still playing?", when the game needs longer than the host's own: an idle builder, where watching is play. 1 to 900 (`IDLE_MAX_SECONDS`). The host's own number wins when it is longer. |
| `public` | Optional. `true` puts the game on the web for anyone to play with no account ([below](#games-on-the-web)). Left out: it is not there, whatever its stage. |

`skus`, `awards`, `events`, `stress` and `orientation` are required even when empty,
false or `any`, and a missing one is refused with what to write (`write "skus": {} if
the game sells nothing`). They are the money, the data and the checking a game
asks of the host: an empty `{}` or a `false` is a statement a reviewer reads,
where a missing field could be one nobody thought about. The optional
fields, `budget` and `idleSeconds`, only ever ask for more room; `public` left
out keeps a game off the web.

## A double tap

The kit asks the SDK's tap guard for `refuseTapThrough`. When a first tap brings
a new screen, a quick second tap in the same place (within 350 ms; tapping that
goes on, 1.2 s at most) does not click the button that came up there. A button
tapped twice takes both, and so does one drawn again: under the same words
(numbers aside), or under others in the same place on the same screen. So
"Answer 12" drawn again as "Answer 15" takes a second tap too: where that would
answer a question no one has read, the game refuses it itself. This is for
touch and for `click` only: a game that acts on `pointerdown`, or wants the same
for a mouse and for keys, does that itself (`Settle` in
[`parts/input`](../parts/README.md#input); `Shell` has it). The second click is a
script's, with `isTrusted` false: a guard that lets those by lets a double tap by.

## Why not pack capabilities

The arcade reuses the SDK's handshake, envelope, call book (`port.ts`,
extracted for this) and tap-zoom guard, and keeps its own method table:

- Dynawalla's app answers pack calls with an exhaustive switch over the SDK's
  method type. New capabilities there break that app's typecheck until it
  answers them.
- Pack `items` let a pack render and judge its own math. An arcade game must
  never see a problem.
- Pack settings (quality, text scale, haptics, soundscape) and events
  (settings, pause, resume, dispose) do not carry a play clock, warnings,
  grace or time-up.

## What a host must do

AMP's arcade page runs `createSession` and `mountGame` from this kit, so the
checks on every message and the clock are the same code there and in the
development host. What AMP supplies is `HostServices` and the session's
inputs:

1. **Serve each game** from its own directory, every response with
   `Content-Security-Policy: gamePolicy(<that directory's URL>)`,
   `Access-Control-Allow-Origin: *` and `Cross-Origin-Resource-Policy: cross-origin`
   (the frame's origin is opaque, so its module scripts are cross-origin).
   Nothing else on that path.
2. **Mount** with `mountGame` (sandbox `allow-scripts` only, `allow=""`, no referrer).
   A frame that loads and does not connect has no game in it: its page, script
   or stylesheet did not come. Mount it again, a few times, then say so.
3. **Start the session** with: the parsed manifest; settings, safe-area insets
   included (measured from the host's own chrome and the device), and
   `hostClock: true` when the host's bar shows the time left; the
   avatar's catalog ids or `null`; remaining seconds from the server or
   `null` when unmetered; the burn rate, any number from 0 to 4 (the
   manifest's class unless an adult or an experiment set another; anything
   outside 0 to 4 throws); the balance in display points or `null` with no child's
   wallet; `owned`, the game's skus the server has on record as bought, or
   `null` when it cannot say (ids the manifest does not declare are dropped,
   loudly); saves on or off; problems on or off and the session cap; the room
   scopes adults allow; the grace; `points(seconds)` when display points are
   not one a second.
4. **Pause** with `session.pause("hidden")` when the page is hidden, and resume.
   Name `idleSeconds` to have the session pause a game no one is touching
   (reason `idle`); cover it, ask, and `resume("idle")` on the child's word.
   Only a game whose `ready` said `input: true` is idled: one built before
   cannot report input, and a host cannot see input inside the sandboxed
   frame, so it is never paused as idle. When the host's visit ends under
   the game for any reason, `pause("closed")` and silence it
   (`setSettings({ sound: false })`) or `timeUp()`, and cover it with one way on.
5. **Keep the clock honest**: call `setRemaining` when the server's number
   differs (another device spent time), `setRate`, `setBalance`, `setOwned`
   (a purchase on another device), `setProblems`, `setSettings` when they
   change. Send play-time burn to the
   server from the session's state; the game is never trusted with it. The
   session charges at most one second for any one reading of its clock, so a
   stall in the page's timers (a laptop asleep, a throttled background tab)
   costs the child nothing.
6. **`askProblem`**: show an AMP problem over the paused game; resolve
   `correct`, `incorrect` or `declined` and the seconds the server added, or
   `unavailable` (adding nothing) when the host had none to show after all.
7. **`confirmSpend`**: ask the child, over the paused game, in AMP's own
   dialog. **`spend`**: the server spends the sku's declared seconds, checks
   the balance again, and records the purchase; it answers with every sku
   of this game it has on record (`owned`), or leaves that out and the
   session adds the sku to what it knew. A purchase lives on the server, so a
   failed or stale save never loses what a child paid for.
8. **`award`**: the server pays the declared amount under its repeat rule,
   once per child, and refuses with `capped` when its daily cap on awards is
   reached. Any other refusal reaches the game as `unavailable`, logged.
9. **`loadSave`** / **`storeSave`**: one save per child per game, with
   revisions; refuse a stale base with the newer save.
10. **`report`**: the declared event, already validated, for a host that
    keeps events. AMP keeps none: its adults' report reads play from its
    meter.
11. **`joinRoom`**: a `RoomLink` for the scope, or `null`. Class scope
    labels are the host's to choose; beyond it, avatar only.
12. **`ended`**: the game finished or the child quit: take the screen back.
    Called once per session, however often the game says it.
13. **After `time-up`**: take the screen back once the game has drawn its
    last frame; nothing resumes.

The development host does each of these with pretend services
([`../devhost`](../devhost/README.md)).

## The shelf

    npm run shelf -- <out dir>      or: node arcade/kit/bin/shelf.ts <games dir> <out dir>

The kit is told where the games are, as `check` and the development host
are; its `npm run shelf` names the arcade's own (`arcade/games/`). Builds
every game there that a shelf carries (`onShelf`: its
stage is `internal`, `panel` or `released`; never the sample) and writes
`<out>/<id>/<hash>/` (the built files and the manifest's media) and
`<out>/shelf.json`, listing each game's manifest, content hash and entry
(`<id>/<hash>/index.html`). A path names one build forever, so a host caches
it for good and a new build is a new path. Earlier builds stay; `shelf.json`
names the newest. A game that does not build, or whose `game.json` is not
valid, stops the command. AMP reads the shelf at start (`AMP_ARCADE_SHELF`,
`amp/docs/rewards.md`).

## Games on the web

AMP can put games on the web for anyone to play with no account
(`amp/docs/public-arcade.md`). A game is there when its `game.json` says
`"public": true` and a shelf carries it (`onPublicShelf`): the sample never
is. The frame, the files and the session are the same as in a child's
arcade; there the session has no wallet, no problems and no rooms, and saves
stay in the browser.

    npm run public                  or: node arcade/kit/bin/public.ts <games dir>

writes what AMP's pages say about each public game (title, pitch, bands,
picture) to `amp/src/public-arcade/`. Run it after changing any of those;
the kit's test fails while the two differ.

## AMP's copy

AMP's images build from `amp/` alone, so AMP cannot import this directory. It
carries a generated copy of the host's side in `amp/src/arcade-kit/`, written
by one command:

    npm run vendor      write amp/src/arcade-kit/ from src/ (host.ts and what it imports)

`bin/vendor.test.ts` builds the copy in memory and compares it with AMP's, byte
for byte: a change here without `npm run vendor` fails the kit's test. Never
edit the copy; AMP's formatter leaves it alone (`amp/.prettierignore`).

## Commands

    npm test            unit tests: manifest, session, guest and session together, rooms, lint rules
    npm run typecheck
    npm run lint        Biome and the arcade's own rules
    npm run build       dist/: JavaScript and declarations
    npm run vendor      AMP's copy of the host's side (above)
    npm run shelf       build the shelf (above)
