# The bar

A game goes on the shelf when it is A+: an A on every line below. One C
anywhere keeps it off. The acceptance check ([`check/`](check/README.md))
tries what a machine can; the rest is judged by someone who plays it to break
it, with what they saw written down. How to meet it: [`BUILDING.md`](BUILDING.md).

Each line says what a child should find, then how we know.

## 1. Ten seconds

A child who cannot read is playing within ten seconds of the first frame. One
tap leaves the title. The first touch does something that feels good. The game
teaches by what happens, not by text, and a wrong move first spoils no lesson.

*Known by:* `inputs` (a tap starts a round); a first-session capture watched
with the sound off and no words read; a test that makes each wrong move first.

## 2. The toy

The main thing the hand does (drop, flip, jump, drag, aim) is a pleasure with
no goal at all. It answers on the press, within a frame or two. One gesture
makes one move, however slow or long. It has weight: a little wind-up, a
landing, a sound that fits. If the toy is dull on an empty board, nothing
built on it helps.

*Known by:* frame captures of one action from press to rest; the time from
input to first changed frame; a test that counts the moves in slow and fast
gestures.

## 3. Always clear

At every moment the child can tell what is theirs, what is dangerous, what can
be touched, what just happened and why the round ended. Without colour. At 320
wide. At arm's length. A rule that changes, or a move that is forced, is shown
before the child gets it wrong. A meter shows its number.

*Known by:* `viewports` for the title, the game's layout walk for every other
screen at its fullest; stills in greyscale; the last second of each kind of
ending watched again.

## 4. Fair

A loss is the child's own and looks it. No state that cannot be won without
saying so. Hit areas forgive the player and are strict with hazards. Action
games remember a press made a moment early and a jump made a moment late. One
press is one act: a held key does not act again unless holding is the play, and
a double tap never reaches the next screen. A card, a goal or a prize does what
its words say. Opponents err as people do and never look at hidden things.
Chance comes from a seed and has no long droughts.

*Known by:* the game's own tests (every deal or level proven winnable, or
labelled; each card's effect measured); opponents measured against each other
and against simulated children; `held` for the title, and by hand on every
other screen, a key held and each button double-tapped.

## 5. The curve

The youngest child the game names wins in the first session. The oldest still
has something hard at the fiftieth. A child who keeps losing, or is stuck,
meets a quietly easier game, and still does the next day; nobody is punished
for winning. One button held, blind tapping and random moves do worse than a
child who is learning. A game with no loss keeps a real choice open.

*Known by:* simulated children at three levels of care, and a mindless one,
with the win rates in the game's README and held by a test.

## 6. Something new

A new thing (a way to play, an opponent, a place, a look, a goal) in each of
the first ten sessions, and every few sessions to the fiftieth, for a child who
only taps Play; and the child is shown it. A count going up is not new. A mode
with no end that stays worth playing. Nothing bought changes who wins.

*Known by:* a simulated career with no points and no problems, tapping only
Play, its rounds really played, its save stored and loaded between sessions
(`simulateVisits`): the table of what is new at sessions 1, 5, 10, 20, 50 and
100, in the README and held by a test. A stretch of ten sessions with nothing
new fails (`career`).

## 7. Never canned

Whatever a child sees or hears often comes in many forms: a dozen or more of
each frequent reaction, a line not said again until the others have been,
levels and deals that differ every time.

*Known by:* counting them in the source; twenty rounds captured, no two alike.

## 8. Its own sound

The score is a work of art in its own right, and the child may never notice
why the game feels so good. It is composed for this game on the music engine
([`parts/music`](parts/music)): tuned by exact ratios, in a system and a
groove chosen for this game's world from the world's musics, on instruments
made for it. No other game sounds like it, and one sound in it a child would
know with eyes shut.

The music follows play without being noticed: it rises, thins, waits and
resolves with what the child does, and it changes on the beat, never with a
cut. Every action sounds, in the key of the moment and in time, and pitch
carries meaning. Motifs develop; nothing loops exactly; nothing repeats the
same three times running. It sits under play and leaves room to think. An
adult in the room can hear it for an hour. Everything a sound tells is also
on screen.

*Known by:* the game's entry in the scores registry (system, mode, tonic,
tempo, groove, instruments, signature: none shared with another game); five
minutes of each state rendered and measured: no clipping, loudness in range,
no silence in play, no exact repeats, effects in the sounding harmony, and a
fingerprint far from every other game's (`sound`, with `"music": true`,
[`check/`](check/README.md)); silence measured in play at a child's pace,
a move every few seconds; and listening, in the listening room and in play.
Until someone has listened, this is not an A.

## 9. Its own look

Its own world: a palette, shapes, characters with names and manners. One hand
drew all of it. Every screen has life when nothing is touched. The corners are
finished: title, results, empty shelves, the last item earned.

*Known by:* stills of every screen at the five sizes; `idle-life` for the
title, two stills a few seconds apart for each menu.

## 10. Fits two minutes

A round means something in two minutes. What the screen says is won is already
saved: time running out or the page closing never loses a win, a find, or what
a right answer gave. What is gathered is never taken back. The game comes back
where it was left, and coming back is as fair as starting. Pause is instant.

*Known by:* `pause`, `time-up`; a save written mid-round and read back; tests
that end the time, or close the game, just after a win and under an answer.

## 11. Every device, every hand

Five sizes, touch, mouse and keyboard, each reaching everything the others do.
One hand on a phone. Nothing to touch smaller than 44 px. Reduced motion. No
reading needed in a game that names K-2.

*Known by:* `viewports`, `inputs`, `reduced-motion`, `targets`; a session
played by keyboard alone.

## 12. Kind

Nothing judges the child. Praise is true, and said for something the child
did. A loss is light and the next try is two taps and two seconds away; nobody
who is out waits long to play. No clock punishes reading. No false urgency, no
guilt for a missed day, nothing bought that wins. A problem is an offer, never
a toll; its button says so before the tap, to a child who cannot read too; and
no stray tap opens one.

*Known by:* every line of text read beside what must be true to show it; the
time from a loss to playing again; fast taps through the end of a round;
`offers`, and stills of every offer beside the way on that costs nothing.

## 13. Sturdy

Ten minutes of random input: no error, no dead end, no blank frame. Pause and
resume anywhere. Turned or resized mid-round. An old or broken save. Every
choice and count comes back on the next visit, and play waits for the save.
Time up at any moment. Memory steady for half an hour.

*Known by:* `monkey` and `soak` (a minute each; longer with the play probe),
`reload`; a test that sets every field of the save away from its default and
compares them all after two visits (`saveFaults`, `twoVisits`); one that taps
Play before a slow load answers.

## 14. The host's rules

Every rule in [`games/README.md`](games/README.md): the host owns time, points,
prices, pause and sound; no free text; no network.

*Known by:* the acceptance check; a test that no line names an amount of time
or points.

## 15. Ours

A kind of play children already love, with our own name, characters, art,
sound and levels, and at least one turn that makes it ours. Never a copy of a
particular game.

*Known by:* reading it against the games it resembles.

## Grades

- **A**: a child would notice nothing wrong, and a maker would find something
  to admire.
- **B**: right, with a flaw a child would meet in the first few sessions.
- **C**: a flaw a child meets in the first session.
- **F**: broken, unfair or unkind.

An audit gives each line a grade and the evidence for it (a file and line, a
still, a number), then the fixes in order. Then someone who made none of the
fixes reads the game again. What was not tried is written down. No test is
lowered to pass, or allows what a line here fails. A game is A+ when every line
is A and the auditor can name three moments a child would tell a friend about.
