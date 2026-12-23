# Music

The score of a game: pitch by ratio, rhythm from the world, instruments
computed from how things ring, and a conductor that follows the play. No audio
file, nothing to install, 23 KB gzipped with a score (15 KB of it
the engine).

A game writes one file of data and says what is happening:

```ts
// arcade/parts/music/scores/<id>.ts
export const SCORE = defineScore({ ... })

// the game
import { Music } from "../../../parts/music/index.ts"
import { SCORE } from "../../../parts/music/scores/<id>.ts"

const music = Music.of(arcade, SCORE, { seed })
music.start("title")                       // instruments are made while the title is read; it sounds at the first touch
music.to("play")                           // lands on a beat, a bar or a phrase; returns the seconds until then
music.set({ intensity: 0.6, danger: 0.2 }) // layers come and go, touch and tempo lean
music.sound("place", { degree: 3, weight: 0.7, pan: -0.2 })   // what the hand did: at once, in key
music.cue("win")                           // a flourish in the harmony sounding, then the state after it
music.beat()                               // { state, beat, phase, bar }: for a picture that breathes with it
music.pace(4 / 3)                          // a hand on the tempo; and one on the drums, where a score has `choices`:
music.choose("ground", "gnawa")
music.dispose()                            // for good: its memory and its place on the context. stop() keeps them
```

| To | Read |
|---|---|
| compose a score | [`COMPOSING.md`](COMPOSING.md) |
| see what is taken | [`SCORES.md`](SCORES.md) |
| hear them all | `node arcade/parts/music/bin/serve.ts`, then http://127.0.0.1:4520/ |

## A score

```ts
defineScore({
  id, title, about, tonic: 155.56, scale: tuned(ionian, JUST), pure: 7,
  meter: meter(4, 4, 4), bpm: 69, feel: { human: 7 }, space: { ... }, trim: 0,
  voices:   { tine: struck({ ... }), bed: air({ ... }) },
  motifs:   { call: "2:4 4:2 6:6 | 5:4 4:2 2:6" },               // steps of the scale, and how long
  sections: { home: { chords: "0^9 | 3^9 | -2^7 | 4sus" } },     // a chord a bar, or more
  states:   { play: { form: "home away home" }, danger: { form: "away", tempo: 9 / 8, land: "beat" } },
  layers:   { tune: { part: "line", voice: "tine", in: "play", plan: "call . ~call+2 call'", level: -14, arc: "787.8" } },
  cues:     { win: { on: "beat", parts: [{ voice: "tine", phrase: "c0 c1 c2 c3!:6", level: -10 }], next: "play" } },
  sounds:   { place: { phrase: "0", voice: "tine", on: "chord", level: -9 } },
})
```

The kinds of layer: `line` (motifs and what becomes of them), `figure` (a
pattern of any length: an ostinato, a bass, a gong cycle), `chords` (voices that
move as little as they can), `groove` (drums from the book), `drops` (now and
then), `double` (another layer's line on another instrument, or a canon). The
three small languages (phrases, chords, plans) are at the top of each part of
[`notation.ts`](notation.ts); every field is described in
[`score.ts`](score.ts). A mistake in any of them throws when the file is read,
and says where.

## How it is made

| File | What it does | Knows of sound? |
|---|---|---|
| `book/` | beatlounge's tuning math, 131 modes and 87 grooves | no |
| `tuning.ts`, `world.ts` | temperaments; systems the book lacks; chords that retune as they move | no |
| `notation.ts`, `score.ts` | the languages; the format; every check | no |
| `harmony.ts` | the harmony of a moment: any step or tone in it, in cents | no |
| `compose.ts` | the next bar, from the layers | no |
| `conductor.ts` | musical time: form, landings, cues, the hand's sounds | no |
| `voices.ts` | the instruments: arrays of numbers | no context |
| `mix.ts` | one mix: buses, a room, an echo, a limiter, a ceiling | yes |
| `index.ts` | `Music`, the live half; `Player`, notes onto a context | yes |
| `offline.ts` | the same, into memory | yes |

- **Pitch.** Cents above a tonic in hertz, all the way to the oscillator.
  With `pure`, each chord is tuned to itself in whole numbers and set down
  where most of its notes already are, so nothing beats and the key never
  drifts.
- **Never the same.** All chance is from the seed; the same seed is the same
  music. A layer never plays a bar three times running. Arcs and patterns of
  lengths with no common factor take hours to meet.
- **Coming back.** A state goes on from the section it was in, so an hour of
  play is an hour of music, not the same first minute.
- **The hand.** A sound's first note is at once (it may lean to the grid by 12
  ms, never over 20); what follows it falls on the grid. Its pitch is a rung of
  the harmony at that instant.
- **Instruments.** Each is computed once per few notes of its range, in slices
  of a few milliseconds, then played back at the exact pitch: four or five
  native nodes a note, no per-sample script in play. The frame's policy would
  allow an AudioWorklet from the game's own directory; nothing here needs one.
- **The host.** The kit owns the context. Held, nothing is written and nothing
  sounds; when it goes on, it comes up from nothing in 25 ms and there is no
  burst of what was missed. After time-up the music stops by itself. When a
  problem opens the host holds the game: `to("problem")` before asking, and the
  child comes back to the quiet, not to the chase.
- **The mix.** Below -6 dB nothing is touched. A limiter holds the rest and a
  ceiling at -1 dB lets nothing past. The music is 2.5 dB down where the hand's
  sounds are, and steps back when a sound or cue asks.

A game with sounds of its own that a score cannot say (a growl, an engine)
connects them to `music.desk()?.effects`, and to `.room` for the same air.

Where the child plays the music (`games/beatbloom`), the game conducts: it
extends `Conductor`, adds its own notes to what `advance` hands out, on the bars
and in the harmony it finds there, and gives itself to `Music.of(arcade, SCORE,
{ conductor })`.

A game that has a `Desk` from [`../audio`](../README.md#audio) can send the score
through it: `Music.of(arcade, SCORE, { into: () => desk.patch((_, into) => into)! })`.

## From beatlounge

`corpan/packs/beatlounge` is the source of truth for the tuning math, the modes
and the grooves. `bin/lift.ts` writes them into `book/`: the math byte for
byte, the corpora as one constant for each entry, so a game ships only the ones
it names. They are lifted and not imported because those files compile under
looser rules, some of their imports Node cannot follow, each corpus is one array,
and a game must build from a checkout that has only `arcade/`. `book.test.ts` fails when they differ; then run `bin/lift.ts`.

So CI's `arcade` filter must include
`corpan/packs/beatlounge/src/(music|rhythm)/`, or a change there will not be
seen here until the next change to the arcade.

Not lifted: the instruments (they are built on Tone.js), the chord and melody
corpora (songs in twelve equal steps; the idea of cells, contours and a
transition from strong to weak beats is here, as `plan` and `fit`).

`world.ts` has what beatlounge does not: slendro and pelog, near-equal fives and
sevens, the fives of China and Japan, Archytas, Ptolemy, the overtones,
Bohlen-Pierce. Each says where its numbers are from. They would be welcome
there.

## Moving a game onto it

1. Read `COMPOSING.md`; choose a system `SCORES.md` does not have; write
   `arcade/parts/music/scores/<id>.ts`.
2. `const music = Music.of(arcade, SCORE)`, and `music.start("title")` when the
   first frame is drawn. No tick: it keeps its own time.
3. `music.to(...)` where the game changes screen or a round begins and ends;
   `music.set(...)` from the play.
4. Replace each method of the old `sound.ts` with `music.sound(name, { degree,
   weight })` or `music.cue(name)`. Delete the old scale, echo and mix.
5. Before `problems.ask`, `music.to("problem")`; after, back.
6. `node arcade/parts/music/bin/hear.ts <id>` until it says good, then the
   acceptance check. Add the line to `SCORES.md`.

## Commands

    node arcade/parts/music/bin/serve.ts [--port 4520] [--host 0.0.0.0]    the listening room, from source
    node arcade/parts/music/bin/build-room.ts [--out dir]                  the same as static files
    node arcade/parts/music/bin/render.ts <score> --state play --seconds 120 --seed 1 --out file.wav
    node arcade/parts/music/bin/balance.ts <score>                         each layer and sound alone: how loud, and where
    node arcade/parts/music/bin/hear.ts [score ...]                        every score held to the bar
    node arcade/parts/music/bin/lift.ts [--check]                          the book, from beatlounge

`render`, `balance` and `hear` need `arcade/check` installed, and its Chromium.
