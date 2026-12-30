# Composing a game's score

For whoever builds a game, person or agent. You can write a score that is a
work of its own without hearing it, if you make the choices below on purpose
and read what the machine tells you. A score is one file of data,
`arcade/parts/music/scores/<id>.ts`, that exports `SCORE`. Every game has one
there; read the one nearest your game first.

## 1. Say what the music is, in one sentence

Before a note: the world, and one idea a listener could tell a friend.

- *Low Water*: a slow three, as a wave has; the key sinks a pure third into deep water and comes back.
- *Bell Road*: one bell never stops and everything crosses it; in danger the floor tilts by a third of a tone.
- *Stone Garden*: time is a circle a gong closes; tension fills the space between notes in place of raising its voice.

If the sentence would do for another game, it is not yet yours.

## 2. Choose a system no one has

Look in [`SCORES.md`](SCORES.md) first. Then:

| The world is | Try |
|---|---|
| warm, gentle, at home | `tuned(ionian \| lydian \| mixolydian, JUST)`, `pure: 5` or `7` |
| bold, open, a march, a sail | `tuned(dorian \| mixolydian, PYTHAGOREAN)`, `pure: false`: fifths and fourths, few thirds |
| old, courtly, a toy theater | `MEANTONE` or `WERCKMEISTER`, keys that differ in color |
| fast, dark, hot | `septimal`, `archytas`, `pure: 7` |
| space, deep sea, dream | `overtone`, `bohlenPierce`, `harmonics(n)` |
| bronze, stone, patience | `slendro`, `pelog`, `pelogBem`: `pure: false` |
| wood, dance, sun | `fiveEqual`, `sevenEqual`, `mbira` |
| paper, snow, ink, a garden | `hirajoshi`, `miyakoBushi`, `yo`, `ryukyu`, `wusheng` and its turns |
| desert, market, night | `asWritten(maqamRast \| maqamBayati \| persianShur \| turkishHicaz ...)` |
| dawn, a river, a long story | `inShruti(thaatBhairav \| thaatKalyan ...)`, or a melakarta by number |

A temperament (`JUST`, `MEANTONE`...) tunes a mode whose steps are semitones.
A maqam, makam or dastgah already has its own cents: `asWritten`.

**`pure`.** A number tunes every chord to itself, and moves the chord so that
its notes stay where the scale has them. That is for music that is made of
chords. `false` leaves every note where the scale has it: for traditions whose
beauty is in the melody and the scale. A maqam or a gamelan harmonized in
triads is neither.

**Respect.** Take the principle, not somebody's piece: how a cycle closes, how
parts interlock, which tone is home. Name the system and what you took in the
score's first comment. Leave sacred repertoire alone. No copy of a known tune,
in any system.

**The tonic is any number of hertz.** Not A 440 and its twelve: pick one
between two piano keys and no other game will share it. Voices sit about an
octave either side of it; `octave` on a layer moves them.

## 3. Meter, tempo, groove

- `meter(4, 4, 4, 4)` is four beats of four steps; `meter(3, 3, 3, 3)` is 12/8;
  `meter(2, 2, 3)` is an aksak seven; `meter(3, 2, 2, 3)` a ten. The first
  group is a beat for `bpm`.
- 54 to 76 to think, 80 to 108 to play, 110 to 140 to run. Faster is not more
  exciting; a cross-rhythm is.
- The grooves (`book/grooves.ts`, 87 of them): a groove's cells must fill the
  bar or divide into it. Map its roles to your drums; give each a `from`, the
  intensity it comes in at. The one marked `key` is what the rest is built on:
  let it play first and alone.
- Tune the drums. A drum near the tonic or the fifth is part of the harmony; one
  beside them is mud.
- A figure may be any length. Ten steps against twelve, seven against sixteen:
  it comes round against the bar and never settles. That is polymeter, and it
  is the cheapest long form there is.
- `feel`: `human` 4 to 6 ms for a band that is tight, 7 to 10 for hands alone.
  `swing` 0.5 straight, 0.55 a lilt, 2/3 a shuffle. `push` leans a layer: a
  bass 6 ms late is lazy, a shaker 4 ms early is eager.

## 4. Write motifs

A motif is one or two bars, singable, with one thing in it to remember: a
leap, a turn, a rest in an odd place. Write three or four, no more:

- **the call**: leaps, then steps home the other way
- **the other**: steps, where the call leaps
- **the reply**: ends on the tonic, or on the chord's root
- **the glint**: three notes, for far away and high up

Then say what becomes of them, in the layer's `plan`. This is where it stops
being a loop:

    call .. call+2|call? . other reply' .. | ~call . other+1 call%+4|glint ... | call*2 .. reply'

Say it; rest; say it higher, or with ornaments; let the other answer; come
home. Turn it over; break off its head. Say it slowly, as if remembering.
**Rest as much as you play.** A tune that is always there is wallpaper; a
tune that comes back is a friend.

A note on a beat that would grate on the chord moves to its nearest tone by
itself (`fit`); a sixth or a ninth, which is color, stays. So a motif works over
any harmony and keeps its shape. Turn that off (`"free"`) for a flute over a drone.

Steps are of *your* scale: in a scale of five, 5 is the octave.

One line can be many: a `double` layer plays another layer's notes on a second
instrument, an octave away (a band in heterophony), `after` a bar (a canon), or
`twice` (the small fast metallophone that leads a gamelan).

## 5. Sections and form

A section is a line of chords. Three or four of them, 4 to 8 bars, that want
each other: home; away; the deep place (`shift` it by a ratio: 4/5, 3/2, 9/8,
7/6). A state's `form` strings them. In a scale of five write chords as steps,
`[0,2,3]`: the first is the root the bass takes.

Do not end every section on the tonic. A `4sus` that opens onto the next
section is what makes an hour bearable.

**Arcs** are the long form. A layer's `arc` is a digit for each four bars, `.`
for silence. Give layers arcs of 5, 7 and 11 digits: they come round together
after hours. Each should be silent somewhere.

## 6. Map the game to states

| The game | The state | How |
|---|---|---|
| title | the idea, bare: tune, bed, no drums | first in `states` |
| play | the long form; most of an hour is this | second in `states` |
| nearly lost, nearly won, chased | quicker by a ratio (9/8, 16/15), darker, thinner in the middle | `land: "beat"` if it is sudden |
| the child is thinking (a problem open, a hint, a long turn) | the bed and little else; tempo a little under | fade 2 s or more |
| shop, shelf, map | the home section, played on something lighter | |
| win | once: 2 to 4 bars, home, wide | `next: "play"`; reached by the cue |
| loss | once: slower, soft, never a joke at the child | `next: "title"` |

Call the state for a problem `problem`; if the game has another word for it, say
which it is with `problem: "asking"` beside `id`. It is held to being calmer than
play. A file that holds several scores (an orchard each) exports them as `ALL`,
and each is tested.

In the game:

```ts
music.start("title")                       // when the first frame is drawn
music.to("play")                           // a round begins
music.set({ intensity: fill, danger, progress })   // each frame, or when they change
music.cue("win")                           // the flourish, and the state after it
```

`intensity` is how much is going on; `danger` how close the end is; `progress`
how far through. Take them from the play itself (how full the board is, how
fast, how near), smooth, 0 to 1. Bring layers in with `over`, a few at a time,
between 0.2 and 0.7, so that every change of play is heard and none is noticed.
The whole band also leans with `intensity` by itself, 3.5 dB from none to full, so
set it from something that really moves.

**A change should be felt before it is understood.** One thing at a time: the
bass moves first, then the drum, then the key.

## 7. The sounds of the hand

This is what makes a game feel made. For each action:

- `phrase: "0"` one note; `"0:1 2:3"` a note at once and another on the grid.
  The first is always immediate.
- `on`: `"chord"` never clashes and is best for what comes often; `"smooth"`
  has more rungs; `"scale"` for a scale of five; `"drum"` for no pitch.
- `body`: what it is made of (wood, stone, water), struck with the note. The
  body says *I touched it*; the note says *it belongs*.
- `degree` from the game must mean something: the row it landed in, the length
  of the chain, the card's rank. Up is more, better, higher.
- `weight`: how hard, how big.
- The hand's voices should be the brightest in the score, 4 to 8 dB over the
  layers. Give them an instrument the music uses, so that the child is playing
  in the band.
- `gap` for what comes in crowds. `duck` 2 to 4 dB only for what matters.

One sound is the game's signature, which a child would know with eyes shut.
Write it down in `SCORES.md`.

## 8. Instruments

Eight to thirteen voices. Choose for the hole each leaves: a bass (add `drive`:
a tablet has no bass, and hears the harmonics), a bed (`air`), a plucked or
struck thing that carries the tune, another that fills, drums, the hand's, one
strange thing used rarely. All of them are in `voices.ts` with what each number
means. Change at least the partials, the sustain and the beater of anything you
take from another score; a borrowed instrument is a borrowed voice.

Keep one thing low, one high and leave the middle (500 Hz to 2 kHz) for the
hand. `pair` makes metal shimmer: keep it under 4 Hz. `rattle`, `buzz` and
`breath` are what tell an ear that something is made of a material.

Every voice is made about equally loud, so levels mean nearly the same whatever
plays; `bin/balance.ts <id>` then says how loud each layer and each of the
hand's sounds really is, alone, and where it sits. Set levels from that. A tune -11 to -15, a bed -20 to -24, fills -17 to
-22, drums -9 to -14 and their parts under that, a texture -24 and below.

## 9. Judge it

    node arcade/parts/music/bin/render.ts <id> --play --seconds 300 --out /tmp/a.wav
    node arcade/parts/music/bin/render.ts <id> --state tour --seconds 240 --out /tmp/b.wav
    node arcade/parts/music/bin/balance.ts <id>
    node arcade/parts/music/bin/hear.ts <id>
    node arcade/parts/music/bin/serve.ts          the listening room, no build

| It says | It means |
|---|---|
| `lufs` outside -26 to -16 | set `trim`; one number moves the whole. In play aim at -20, where every game is: the acceptance check allows 3 dB either side |
| `loud` minus `quiet` under 4 | it never breathes: lengthen the rests, deepen the arcs |
| ... over 16 | a cue or a drum is out of the picture |
| `bass` within 3 dB of the whole | it will be thin on a tablet: more `drive`, or an octave up |
| `middle` over everything | the music is in the hand's way |
| `high` under -30 | dull: brighten a plucked voice, or a shaker |
| `notesASecond` over 25 | nothing can be heard for the rest; under 1.5 and it is empty |
| `barsHeardBefore` over 5% | more `vary`, another motif, arcs of other lengths |
| one layer within 3 dB of `all` in `balance` | it is alone up there: bring it down, or the rest up |
| `roughness` well over `roughnessOnAPiano` | the chords are fighting the scale: `pure`, or fewer close tones |
| `one speaker loses` over 2.5 | too much `spread` or `pan` |
| `stolen` over 0 in play | too many long notes: shorten rings |

`--solo a,b` renders only some layers. `ffmpeg -i a.wav -lavfi
showspectrumpic=s=1600x700:legend=1 a.png` draws it: look for a floor and a
sky, gaps in the middle, lines that start and stop. Then listen, or have
someone listen, in the room, with "On a piano's twelve" to hear what the ratios
do, and for ten minutes, not one.

Test it: `node --test arcade/parts/music/scores.test.ts` holds every file in
`scores/` to what can be told without hearing: the notation, every note and
every sound of the hand in tune, no bar three times running, no hole, a problem
calmer than play, every layer heard somewhere, and no two scores alike on paper.
It opens no browser.

## 10. Write it down

Add its line to [`SCORES.md`](SCORES.md).
