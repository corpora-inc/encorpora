# Writing a lesson film

You write one JSON screenplay. The kit does everything else: voice, timing, layout, motion, 4K render, captions. You never give a pixel, a size or a time.

```sh
npx tsx film/facts.ts <template-id>         # what the lesson teaches and every problem variant
# write film/lessons/<template-id>.json
npx tsx film/make.ts <template-id> --dry    # free: every check on estimated timing; iterate with this
npx tsx film/make.ts <template-id> --check  # voice and layout; prints every problem (spends voice)
npx tsx film/make.ts <template-id>          # the 4K film, captions and contact.jpg
```

Fix everything `--check` prints before rendering. Then look at `contact.jpg`.

`--dry --board` also writes `storyboard.jpg`: the screen as each beat ends, numbered, and beside it a frame for every moment a highlight is held, marked `lit`. Look at every frame, including the lit ones. The picture should fill its card, a light must not leave the card or touch a label, labels should stand apart, and the board should show the step the voice just said.

The voice takes care of itself. Every take is transcribed and compared with your `say` lines; a take that skips, repeats or misreads a word, or is cut off, is made again automatically. Pauses go only into silence the voice really has, and a narration with an audible edit is never rendered. A stray sound in a pause (a breath, click or hiss) is removed, a last "s" the voice let drift off its word is joined back, a word's own last sound is left alone even when it sounds like a breath (the "ce" of "balance"), and a take with a stray too close to a word to remove is made again; `note:` lines say where each repair was made (strays.ts). A `note:` line from `--check` (a pause that had to be left out, a take that failed three times) needs no action unless it names a word: then reword that line. When voicing stops with "... is not in silence", the voice left a sound where a pause or a change of speaker goes; the message quotes the line it comes after: reword the end of that line (a last word ending in a hiss or a hard consonant is the usual cause) and voice again.

## The test

**After watching, a learner who knew nothing can do every variant of this problem type.** That beats everything else here.

- Teach the idea and why it works, then work real problems step by step.
- **Concise and complete.** Shorter is better as long as nothing is missing: these films are served and stored by the thousand. A lesson is as long as its content needs, and lengths vary; a short lesson is fine.
- **Every example is a different case.** Never work a second example of the same case. Choose the cases that can trip a learner up: the larger fraction with the smaller numerator (5/8 and 3/4), unit fractions (2/9 and 1/3), a fraction greater than one; a negative leading coefficient (a maximum, so there is no minimum); a harder form (ax² + bx + c instead of vertex form). Go beyond the variants `facts.ts` lists when the learner will meet the case soon: the lesson builds the idea, not just this one template.
- **Show the way to see it.** Lead with the simple idea a learner can see and use at a glance ("the square is smallest when it is zero", "make the pieces the same size") before, or instead of, letters and formal statements. Formal notation is welcome when it helps; never as clutter.
- **Never teach a shortcut that only works sometimes.** "Compare each fraction to one half" fails for 2/9 and 1/3. Teach the method that always works, and why it works.
- **Strike out only the mistake the lesson warns about.** One struck line, on the line it corrects or inside the `watch` card. Never cross out answer choices one by one, never leave a struck number floating under the answer, and in the early grades (K to 2) do not strike out at all: say what to do instead.
- **Count your cases before writing.** Two examples with the same kind of answer (two negative answers, two "more than ten ones", two bags of counters) are one case shown twice: keep the clearer one.
- **One phrase to remember.** When a short phrase captures how to think ("rise over run"), say it once, at the moment it applies, and put it on the board or in the recap.
- **One problem per screen.** Each problem is stated on its own screen (a `problem` after a `clear`), worked in full, and answered once. After the answer, only a check of that answer. Never write, say or recite another problem's answer at the end of an example. Variants that share a method are covered by the method; they need no example of their own.
- Define every word and symbol the problem uses, the moment it appears, in a few words.
- Use the problem's own notation, so the film looks like the problem.
- Short is good and rushed is bad. Say each thing once, plainly, then stop.
- One full example per distinct method. A different case that uses the same method is a quick example: its picture, two or three lines, the answer, in three or four beats. A case already shown is never shown again with new numbers.
- At most two `term` cards in a lesson, for words the problem uses that a learner at this grade may not know. Say other definitions in passing.
- No greeting, no "in this video", no "let's", no praise, no music. Start with the idea.
- A real-life use only if it truly builds the idea: one or two sentences, a plain application (a train slowing, a ramp, a recipe).
- No history in the lesson, and never compare or rank peoples, cultures, places or eras (who was first, ahead, behind, "caught up"). Research history if it helps you understand; teach the application.

## Two kinds of problem type

Read the variants in `facts.ts` first and decide which kind of problem type you are teaching.

**One method.** Every variant is solved the same way (solve a linear equation, find a slope, make ten). Teach the way to see it, then the method, on examples that are each a different case. The recap is the method's steps.

**Mixed.** The variants are different problems under one name: money stories that are sometimes fewest coins, sometimes a total, sometimes change, sometimes equal shares; word problems; "which equations are true" sets. There is no shared method, and pretending there is one is the worst fault a lesson can have.

A mixed lesson teaches reading:

- Never say the problems "use the same steps", and never recap a list of unrelated recipes as steps.
- Open with the one idea that is true for all of them: read the whole story, picture what happens, and the math comes from the picture.
- One example for each kind the app generates, each worked from the story. Read the story, stop on the facts that decide what happens, and say what happens in plain words ("She pays more than it costs, so money comes back.").
- The figure acts out the story, not the arithmetic: coins laid on the counter, a bill handed over and change counted back, erasers dealt out to friends.
- Look for the understanding that makes the recipe unnecessary. Ten erasers shared by five friends is two erasers each, so each friend pays for two erasers. Change is counted up from the cost to the payment, the way a cashier does.
- Show a check that the answer makes sense in the story (change is less than the payment; one share is less than the total).
- Never recite answers to other variants to "cover" them ("fifteen is two coins, eleven is two..."). A kind is covered by working one example of it.
- The recap names each kind by what happens in the story and what that means ("Money comes back: that is change."), not by a recipe.

## The shape

```json
{
  "id": "template-id",
  "title": "Title from facts.ts",
  "seed": "optional seed of the worked example",
  "shots": [ { "figure": { ... }, "beats": [ ... ] } ]
}
```

A **shot** is one figure and the words over it. A shot without a figure gives the work the whole frame. Prefer one shot per idea.

Optional `teaches` lists other problem type IDs that link to this film unless they have an approved film of their own.
Optional `skill` names an existing skill containing the film's own problem type; its film fills every type without an own-type or unique `teaches` film.
Only one approved film may claim a skill; conflicting claims are reported and supply no skill film, while own-type and `teaches` links keep working.
Like `teaches`, changing `skill` changes only routing and needs no new review or export.

A **beat** is one spoken phrase and what starts as it is spoken:

```json
{ "say": "Multiply both sides by two to clear the fraction.", "do": [ { "do": "write", "tex": "4x+14=50", "note": "\\times 2" } ] }
```

- `say` is exactly what the voice reads. Spell out math in words: "x plus six", "three x", "A B", "forty-two degrees", "twenty-three dollars", "negative four, negative four" for a point, "two sevenths", "y two minus y one". Numbers as words. Never TeX, and never symbols.
- Write a letter that is a name (a variable, side or point) as `*a*` in `say`: `"Make *a* longer and *b* shorter."` Otherwise the voice may read "a" as the article. Captions, transcripts and storyboards show the bare letter; word cues still use `"at": "a"`, with the same `nth` counting.
- Use `"at": "word"` on an action to start it as that word is spoken. It must be a word in this beat's `say`; `"nth": 2` picks the second time it occurs. Sync what appears to the word that names it. This is what makes a film feel alive, so use it often.
- An action without `at` starts with its beat. In a shot's first beat, the setup actions without `at` (`hide`, `show`, a `move` of 0.05 s or less, and in a shot with a figure `clear`) take effect at the shot's own start instead, so the shot appears already in that state and the old board leaves with the old figure. Their `dur` does not apply: the shot's fade-in is their entrance. To show something after the shot has appeared, give it an `at` word.
- `"pause"` adds silence after a beat. Use it after a question, and to give a motion time to finish.
- Split a sentence into two beats whenever the picture should change in the middle.

## A cast: who speaks

Screenplays name speakers. A speaker key maps to a role kind. Voices are bound when a film is made, without changing its words:

```json
{
  "id": "sinusoid-compare-rule--cast",
  "title": "The circle and the wave",
  "cast": { "teacher": {}, "learner": {} },
  "shots": [{ "beats": [
    { "speaker": "teacher", "say": "The point's height traces the wave." },
    { "speaker": "learner", "say": "So the wave shows how high the point is?" }
  ] }]
}
```

A speaker key that is itself a kind (`teacher`, `learner`, `narrator`) may leave the entry empty. Any other key names its kind:

```json
"cast": {
  "teacher": {},
  "champ": { "kind": "learner" },
  "maya": { "kind": "learner" }
}
```

A film may have several speakers of one kind. The first speaker says beats with no `speaker`. A screenplay with no cast uses `narrator`; existing solo films retain Madeline as their default. Existing `teacher` / `learner` / `narrator` screenplays stay valid as written.

| Kind | Voices |
|---|---|
| Teacher | Madeline Brousseaux (`XescS24CsOySAkKrLAO3`) or Paul (`J3Ei0Lj6fAobhIqY5ySH`) |
| Learner | Champ (`SYXbTJsLE7zmSjr1DchT`), with the `[energetic]` delivery tag, or Sparkles (`tapn1QwocNXk3viVSowa`), a girl |
| Narrator | Madeline or Paul |

A stable hash of the film ID selects the default teacher, distributing films between Madeline and Paul independently of catalog order. A film's learner is Champ unless it is voiced with `--voice learner=sparkles`. A later speaker of the same kind takes the next eligible voice (a second learner is Sparkles), and two speakers in one film never share a voice. A film with more speakers of one kind than approved voices of that kind still passes `--dry`. Voicing it fails (`needs another approved learner voice`, with that kind's name) instead of reusing a voice. Override a speaker with `--voice teacher=paul`. Paul cannot be the learner. Adding a voice is one entry in `voices.ts`. Adding a role kind is one name in that file's kind list.

Each production saves its exact voice bindings in `timing.json`, keyed by speaker key. A two-speaker film's binding stays `{teacher, learner}`. The renderer and live player use those bindings to choose the recorded voice. Names are not drawn on the picture. Use a separate `--out` directory for each voice edition. Consecutive beats by one speaker form a take; a change of speaker adds a half-second breath. Cache keys include the voice ID, model, words and delivery tag.

A cast serves the explanation: the learner asks a useful question, voices a plausible misconception, reads a second example or explains the recap. The teacher answers or clarifies. Avoid praise and chatter.

An ID of the form `<template>--<variant>` has its own screenplay and output directory while taking problem facts and skill metadata from `<template>`.

## The whiteboard

All writing goes on one whiteboard for the whole lesson. Each line is written under the last; the camera follows the newest line, so earlier steps scroll up and stay on the board. Never rewrite the problem to "start fresh": the progression from problem to answer is the lesson.

| Action | Use |
|---|---|
| `{"do":"problem","text":"... $equation$?","choices":["$x=1$ only", ...]}` | The problem exactly as the learner sees it, with its choices. An equation gets its own centered line by itself. |
| `{"do":"write","tex":"...","note":"\\times 2"}` | A line of working. Shared symbols travel down from the line above by themselves. `note` is the operation, in the margin. |
| `{"do":"write","tex":"...","fresh":true}` | A new statement that does not come from the line above. |
| `{"do":"answer","tex":"x=6\\ \\text{only}"}` | The final answer, boxed. |
| `{"do":"text","text":"... $math$ ...","tone":"muted"}` | A short line of words. |
| `{"do":"term","word":"...","meaning":"..."}` | A new word, defined in one or two plain sentences. |
| `{"do":"watch","text":"..."}` | The most common mistake, said as what to do instead. |
| `{"do":"strike","target":"slip","at":"missing"}` | Strike out a line already on the board, named by its `"id"`: on the cue word it is crossed out with an X, one stroke and then the other, and its text dims. It stays struck. |
| `{"do":"header","tex":"y-y_1=m(x-x_1)","label":"Point-slope form"}` | Pin a formula (or `text`, a few words) at the top of the board, under a fine-print name. It stays while the work under it is written and cleared. See "A header". |
| `{"do":"clear"}` | Start a new column on the board: a new example. The old column stays for the overview. |
| `{"do":"overview"}` | Pull back to show the current example whole, from problem to answer. `"of":"g1"` shows the column holding line `g1` (recap the first full example after quick ones). `"columns":"all"` shows every column. |
| `{"do":"recap","text":"...","marks":["id1","id2"]}` | A numbered step in a card beside the overview. The board lines named in `marks` stay bright; the rest dims. When the whole column is too tall to read, the camera moves to the marked lines by itself. |

Give board lines an `"id"` when a recap step will point at them. Keep the recap short: three or four steps of a line or two each. On the 16:9 film the card is as tall as its steps, and `--dry` reports a card taller than the frame ("The recap card is taller than the frame"), because its top and bottom would be cut off.

`strike` marks a line as wrong after it has been written and talked about: a learner writes a slip, the teacher questions it, and the line is struck before the mended line goes under it. The target is a `write`, `text` or `answer` of the column being written, one row long; the X takes no room, so nothing moves. `--dry` names a target that is not such a line, and the board's arithmetic check skips a struck line (it is wrong on purpose).

```json
{ "say": "Four plus four plus two is ten.", "speaker": "learner", "do": [ { "do": "write", "tex": "4+4+2=10", "id": "slip", "at": "Four" } ] },
{ "say": "Count the sides again. One is missing here.", "do": [ { "do": "strike", "target": "slip", "at": "missing" } ] },
{ "say": "Four plus four plus two plus two is twelve.", "speaker": "learner", "do": [ { "do": "write", "tex": "4+4+2+2=12", "fresh": true, "at": "Four" } ] }
```

### A header

A header keeps what the work refers back to in view: the form being used, or the original equation, for a whole example. It is pinned at the top of the board, its fine-print name over it and a quiet rule under it, while the lines under it are written, cleared and replaced and the figure changes.

```json
{ "say": "This is point-slope form: one point on the line, and the slope.", "do": [ { "do": "clear" }, { "do": "header", "tex": "y-y_1=m(x-x_1)", "label": "Point-slope form", "at": "point-slope" } ] },
{ "say": "y plus one is y minus negative one, so the point is two, negative one.", "do": [ { "do": "write", "tex": "y+1=3(x-\\cg{2})", "fresh": true } ] }
```

- `tex` is a formula, `text` a few words (math in `$...$`); `label` is optional. It shows on its `at` word.
- It stays through every `clear` until another `header` replaces it, `{"do":"header","off":true}` removes it, or the shot ends. A new shot starts with no header: give it the header again if it should go on, or put `"keep": true` on the header to carry it into the next shots.
- **It arrives, changes or leaves only on an empty column**: as the first thing on the board, or right after a `clear`, before the column's first line. The column under it is laid out in the room below it, so nothing written there ever moves. `--dry` names a header that comes after a line of the column, and a shot that goes on writing in a column begun under a header that ended with the last shot.
- It takes room from the work: on a phone, under a figure, the board is short. `--dry` says when a header is wider than the board or takes more than a third of its height, and when a column under it holds more than the board shows at a readable size ("under the header ..."): clear sooner or shorten the card.
- It is a line of the board: its arithmetic must be true, and a header in one letter (the original equation) must hold for the answer of the work under it. A general form (`y-y_1=m(x-x_1)`, `Ax+By=C`) is left alone. A header alone counts as something on screen.

Equals signs line up and the work centers itself. Color in TeX with `\ca{}` teal, `\cw{}` rust, `\cg{}` gold, `\cb{}` blue, `\cv{}` violet, `\cm{}` muted. Give each quantity one color and keep it for the whole film: the same color on the figure and in the equation. `\cancel{x=3}` strikes out a rejected value as it is written; to strike a whole line later, on a word, use `strike`.

Show every step of the algebra. Say what you did to both sides. Never skip from the equation to the answer. After finding `x`, go back and answer what the question actually asked.

A column is laid out for the window it is first written in: full width in a shot without a figure, the right half beside a figure. Start a new column (`clear`) when the layout changes, or `--check` will say a line is too wide.

Every lesson also plays in the app on a phone held upright, drawn live: the figure on top and the board below it, about 1000 px wide. `--dry` checks that layout too and reports what does not fit as "On a phone held upright: ...". Margin notes move under their lines by themselves when a column is narrow; if a line is still too wide, break it into two steps or use a shorter form. The phone hides a line whole rather than cut it at the board's edge, so `--dry` names any line that is hidden while it is the newest ("... is hidden on the phone"): the voice would be working something nobody sees.

### Column arithmetic: `stack`

Adding or subtracting multi-digit numbers or decimals is taught the standard way: stack the numbers with the place values (decimal points) lined up, and work one column at a time from the right. Never as a row of small equations ("6 - 5 = 1", "10 + 6 = 16"), and never beside unlabeled place-value bars. Give the work the whole frame (no figure).

```json
{ "say": "Line up the decimal points.", "do": [ { "do": "stack", "rows": ["9.26", "0.8"], "op": "+", "headers": true, "id": "s1", "at": "Line" } ] },
{ "say": "Write a zero, so both numbers have hundredths.", "do": [ { "do": "zeros", "of": "s1", "at": "zero" } ] },
{ "say": "Hundredths: six plus zero is six.", "do": [ { "do": "column", "of": "s1", "at": "Hundredths", "write": "is" } ] },
{ "say": "Tenths: two plus eight is ten. Write zero, carry one.", "do": [ { "do": "column", "of": "s1", "at": "Tenths", "write": "Write" } ] },
{ "say": "Ones: nine plus one is ten.", "do": [ { "do": "column", "of": "s1", "at": "Ones", "write": "ten" } ] },
{ "say": "Ten point zero six.", "do": [ { "do": "answer", "tex": "10.06", "at": "Ten" } ] }
```

- `rows`: two to four plain numbers; for `"op": "-"` exactly two, the larger on top. The kit computes every digit, carry and borrow; you only pace it.
- One `column` beat per column that is worked, right to left, saying what happens in that column. `--dry` tells you how many columns the stack needs.
- `zeros` writes the placeholder zeros (tinted) on the word that says so; leave it out when no number is short.
- A borrow shows the digit struck and its new value above: say it as a trade ("Trade one of the two ones for ten tenths. Ten minus two is eight.").
- A column's band lights on its `at` word. Its answer digit (and carry) is written on `"write"`, a later word of the same beat, and a borrow on `"trade"`: `{"do":"column","of":"s2","at":"Tenths","trade":"Trade","write":"eight"}`. Without them, both come a moment after the band, before the voice has said why.
- `"headers": true` on the stack makes it the place-value chart: each column's place named above it (tens, ones, tenths, hundredths), columns of one width, and the point drawn as a line through every row. Use it for decimals and wherever lining up places is the lesson. The names show with the stack, or come in on `{"do":"places","of":"s1","at":"place"}`; `{"do":"places","of":"s1","place":"tenths","at":"tenths"}` also lights that column until the next `places` or the end of the beat, so "ones over ones, tenths over tenths" lights each place as it is said.
- A stack is set as large as the board allows. A chart still too wide at the smallest type (five places under their names, on a phone) gives each place only its own name's width, so it fits; in a wide face the names also step a little smaller. If it still does not fit, `--dry` says so: split the work.

`decimal-sum-difference` is the reference: a chart-headed stack, the places lit one by one, a placeholder zero, a carry across the point, and a subtraction with two trades.

### Base-ten blocks: `blocks`

Place value, decimals and trades are drawn with the app's own base-ten blocks in a place-value chart, always to scale: a square, a rod of ten squares, a flat of ten rods. In a chart with decimal places the flat is the whole, the rod a tenth and the square a hundredth; in a whole-number chart the square is one. The place names sit under the columns, the numeral under that (a digit under each pile), and the point between the ones and the tenths. Blocks never stand for an amount they are not the size of.

```json
{ "figure": { "points": {}, "parts": [
  { "id": "b", "blocks": ["ones", "tenths", "hundredths"],
    "rows": [{ "id": "n", "pieces": { "tenths": 2, "hundredths": 7 }, "inks": { "hundredths": "warm" } }],
    "point": true, "digits": true, "counts": true } ] },
  "beats": [
    { "say": "Two tenths: two rods. Seven hundredths: seven squares.", "do": [
      { "do": "show", "target": "b.n.tenths", "at": "Two" }, { "do": "show", "target": "b.n.hundredths", "at": "Seven" } ] },
    { "say": "Each rod is ten squares: ten, twenty.", "do": [
      { "do": "split", "target": "b.n.tenths", "at": "ten", "nth": 2 }, { "do": "split", "target": "b.n.tenths", "at": "twenty" } ] }
  ] }
```

- `blocks`: the places, left to right. `rows[0].pieces`: how many pieces in each place (14 rods is allowed). `ink` colors the row, `inks` one place (the second addend in rust). `shown` lists the piles visible from the start; the others wait for `show`. The part's own `start: true` shows them all.
- `digits: true` writes the numeral under the chart. Placeholder zeros (the 0 of 0.70) wait for `{"do":"show","target":"b.digit.hundredths"}` on the word that says to write them. `counts: true` puts a live count above each pile that ticks as pieces arrive.
- `"digits": "later"` keeps every digit back, the zero of an empty place too, until its word: `{"do":"show","target":"b.digit.tens","at":"three"}` writes one digit, `{"do":"show","target":"b.digits","at":"numeral"}` the whole numeral. The row's room is kept from the first frame, so the chart does not move when a digit appears. Use it when the numeral is where the pieces lead. The digits are the numeral of the whole amount (2 flats and 13 rods read 3, 3, 0 before a trade and after it); what a trade changes is the counts above the piles.
- Names: `b` the chart, `b.n` the row, `b.n.tenths` a pile, `b.n.tenths.3` a piece, `b.n.ones.1.s10` the tenth strip of a flat, `b.n.ones.1.c37` one cell (row by row from the top-left), `b.place.tenths` a column's name, `b.digit.tenths` a digit, `b.digits` the numeral, `b.point` the point. `show`, `hide` and `highlight` take any of them.
- A lit pile (`{"do":"highlight","target":"b.n.hundreds","at":"hundreds"}`) lights every one of its pieces where it stands: a gold outline drawn inside the piece's own edge and a deeper fill. No piece changes size, so none reaches the piece beside it; one lit piece (`b.n.hundreds.2`) lights the same way. A lit digit (`{"do":"highlight","target":"b.digit.tens","at":"three"}`) turns gold, thickens and grows a little from its own baseline, inside its label: the digits beside it and the row do not move. Light a pile with its digit to tie the two: `"target": ["b.n.tens", "b.digit.tens"]`.
- `{"do":"split","target":"b.n.tenths"}`: the rightmost rod becomes ten squares that slide into the hundredths pile; counts and the pile follow; the amount never changes. One `split` per counted word ("ten, twenty, thirty") is the pattern. `"n": 3` cuts three in a row from one word.
- `{"do":"join","target":"b.n.tens","at":"Join"}` is the reverse, a trade up: the ten leftmost rods of the pile slide together side by side and fuse into one flat, which travels to its place at the end of the hundreds pile; ten cubes fuse into a rod the same way. It takes 1.4 s from its word. The counts change as the flat lands, and the pieces left behind then settle on the baseline. The chart keeps the room both states need from the shot's first frame, so nothing but the pieces moves. A pile with fewer than ten pieces is reported as a problem. `"n": 2` makes two joins, one after the other. `"dur"` up to 2.5 slows one join, or one split, for a first showing.
- A chart can start pushed in on one piece: `"focus": "n.ones.1"`, with `"lines": "none"` so the flat is a plain whole. Then `{"do":"cut","target":"b.n.ones.1","into":"tenths"}` draws its ten strips live, `"into":"hundredths"` its hundred cells, and `{"do":"zoom","target":"b","at":"chart"}` pulls back to the whole chart, whose names and point come in with the pull-back. `zoom` to a piece pushes in again.
- `labels` ride on a piece, a strip, a cell or a pile: `{ "id": "lt", "on": "n.ones.1.s10", "tex": "\\frac{1}{10}=0.1", "dir": "e" }`, shown and hidden by their id. The zoom leaves room for them.
- Columns are as wide as the widest pile they ever hold and never narrower than their name, so nothing but the pieces moves during a trade.

`tenths-as-hundredths` is the reference: the definition cut live on one flat, flat | rod | square under their names, a rename (7 rods into 70 squares, 0.7 = 0.70), the same with wholes in front, and tenths added to hundredths with the trap on a `watch` card.

`npx tsx film/make.ts <id> --dry --board --tall` shoots the storyboard for a phone held upright (`storyboard-tall.jpg`, beat frames in `board-tall/`, held highlights in `board-tall/lit/`); look at both.

### The circle and the wave

A sine wave is the height of a point going around a circle. The kit draws that literally: a point on a circle that turns, its height carried across to a graph, and the wave traced only as far as the point has gone.

```json
{ "figure": { "view": [-8.3, -6.5, 4.6, 4.7],
  "points": { "C": [-4.7, 0], "Q": { "on": "circ", "deg": 0 }, "Qf": { "foot": "Q" }, "P": { "on": "f", "x": 0 }, "Pf": { "foot": "P" } },
  "parts": [
    { "id": "ax", "axes": true, "step": 1, "every": 1, "yevery": 3, "xrange": [0, 4.15], "yrange": [-3.9, 4.3], "start": true },
    { "id": "circ", "circle": "C", "r": 3, "ink": "muted", "start": true },
    { "id": "sw", "sweep": "Q", "r": 84, "fill": "blue-fill", "ink": "blue", "tex": "\\cb{Bx}" },
    { "id": "f", "plot": "3sin(pi*x)", "from": 0, "to": 4, "upto": "P", "ink": "accent", "start": true },
    { "id": "rad", "seg": ["C", "Q"], "ink": "muted" }, { "id": "hQ", "seg": ["Qf", "Q"], "ink": "warm", "w": 7 },
    { "id": "hP", "seg": ["Pf", "P"], "ink": "warm", "w": 7 }, { "id": "link", "seg": ["Q", "P"], "ink": "muted", "dash": true } ] },
  "beats": [ { "say": "Turn the point once around. Its height, carried across, draws one cycle.", "do": [
    { "do": "glide", "point": "Q", "deg": 360, "at": "Turn", "dur": 4.6 },
    { "do": "glide", "point": "P", "x": 2, "at": "Turn", "dur": 4.6 } ] } ] }
```

- A point `{ "on": "circ", "deg": 0 }` sits on a circle part, `deg` degrees counterclockwise from three o'clock; `{"do":"glide","point":"Q","deg":360}` turns it (720 for two turns). A point `{ "foot": "Q" }` is the spot on the x axis straight below it, so a segment from the foot to the point is its height.
- `"upto": "P"` on a plot draws the graph only as far as that point's x. Glide the circle point and the graph point on the same word for the same `dur` and they stay in step: the wave is the height.
- `sweep` fills the angle the point has turned through (a sector in pixels of radius `r`, a full disc after one turn), with an optional reading (`tex`) that rides its bisector: the angle is `Bx`.
- `xrange` and `yrange` on `axes` keep the axes, ticks and numbers to a stretch of the view: the graph's x axis starts at 0 instead of running under the circle, and the room below for brackets has no axis in it. Axis numbers are haloed, so a curve through its own zero never cuts through the number there. Axis numbers never leave their ticks: a label that meets one (an axis title, a step label) takes the whole push, so the numbers keep one baseline.
- Plot expressions have no implied product between a name and a letter: write `3sin(pi*x)`, not `3sin(pi x)`.

A problem whose choices are sentences (which statement is true) sets its card in smaller type and wraps each choice inside its pill; the camera shows the whole card, a little smaller, instead of cutting its top off.

`sinusoid-compare-rule` is the reference: the wave built from the turning point, the swept angle `Bx`, one cycle bracketed and renamed "period" on the word, a longer-period wave over the first for frequency, then the graph of f beside the rule of g.

### The table, and the picture of its shares

A table is a figure part: a header row, a label column and the body, with cells as prose (`"Not $A$"`, `"12"`). Cells, rows and columns have names, so a lesson can build the table live, light the cell the voice names, and restrict it to one group with `given`.

```json
{ "figure": { "view": [-1.8, 12.6, 18.4, 21], "points": { "TL": [0, 20], "ML": [4.4, 11.6], "GE": { "anchor": ["m", "guide:end"] } },
  "parts": [
    { "id": "t", "table": true, "at": "TL", "head": ["Band", "No band", "Total"],
      "rows": [ { "label": "Sport", "cells": ["3", "9", "12"] }, { "label": "No sport", "cells": ["2", "6", "8"] }, { "label": "Total", "cells": ["5", "15", "20"] } ],
      "cell": [4.4, 1.6], "labelW": 4.6, "totals": true },
    { "id": "m", "mosaic": "ML", "w": 13.4, "h": 9, "slice": "rows", "groups": [{ "n": 12, "k": 3 }, { "n": 8, "k": 2 }],
      "names": ["\\text{Sport}\\ (12)", "\\text{No sport}\\ (8)"], "counts": true, "guide": true },
    { "id": "lg", "label": "\\cw{\\text{everyone: }\\tfrac{5}{20}}", "at": "GE", "dir": "s", "size": "s", "ink": "warm" } ] },
  "beats": [
    { "say": "Three students play a sport and are in the band.", "do": [ { "do": "show", "target": "t.cell.1.1", "at": "Three" } ] },
    { "say": "Given sport: look only at the sport row.", "do": [ { "do": "given", "target": "t.row.1", "at": "only" } ] },
    { "say": "The same share in both rows: one straight line.", "do": [ { "do": "given", "target": "t", "at": "The" }, { "do": "show", "target": ["m", "m.parts", "m.guide"], "at": "same" } ] } ] }
```

- `at` is the table's top-left corner; `cell` is one body cell's width and height in the figure's units; `labelW` the label column's. `ink` colours the grid: a function's own colour, when the table is one of two functions in a picture. `totals: true` draws a heavier rule before the last row and column and sets them in muted type. Rows and columns count from 0: `t.row.0` is the header row, `t.col.0` the labels, `t.cell.1.3` row 1's cell under the third header. `start: true` shows the whole table; otherwise `show` its rows, columns or cells as the story fills them in (the grid appears with the first cell). `highlight` lights any of them gold. `--dry` reports a cell whose text does not fit.
- `given` restricts: `{"do":"given","target":"t.row.1"}` keeps that row bright with a gold band and dims the rest (the header row stays legible), `t.col.2` does the same for a column, and the part's own id (`"t"`) releases it. One `given` replaces the last, so "North... South... East..." is one `given` per beat.
- The mosaic is the table as area: a rectangle for everyone, sliced into slabs in proportion to the groups (`slice: "rows"` stacks them from the top, colored from the left; `"cols"` sets them side by side, colored from the top), each slab colored by its group's share `k/n` of the event. Independent groups make one straight colored edge; `guide: true` draws the dashed line at everyone's share, so the eye sees which slab's edge sits on it. The condition slices, the question colors: for `P(A|B)` slice by `B` and color by `A`.
- Names: `m.slab.1` (a slab and its name), `m.part.1` (its colored part), `m.parts` (every colored part), `m.guide`, `m.name.1`. A slab's colored part waits for `m.parts` or `m.part.i` even after the slab is shown, so a lesson can draw the groups first and color them on the word. `given m.slab.1` dims the other slabs. `counts: true` writes `k` and `n − k` in the parts (a count too big for its part stays hidden); `names` are TeX, outside the rectangle.
- Points can sit on either: `{ "anchor": ["t", "cell:1,2"] }`, `right:1`, `bottom:2`, and for a mosaic `slab:1`, `part:1`, `edge:1` (the middle of its colored edge), `guide:start`, `guide:end`. Put labels and arrows on them.
- Start the view on the table alone and `view` out to table plus mosaic when the picture is introduced; the card is never half empty.

`independence-test` is the reference: a two-way table built from a story, `given` restricting it to a row and later to a column, the mosaic with a straight edge (independent) and a broken one (not), four groups against one dashed line, and the product rule as the area of one cell.

### Numbered cells, and colour that stays

A `grid` can write in its own cells. No point or label per cell is needed.

```json
{ "figure": { "view": [-0.3, -0.3, 8.3, 3.3], "points": { "T": [0, 3] },
  "parts": [ { "id": "s", "grid": [8, 3], "at": "T", "cells": { "from": 51, "to": 73 }, "start": true } ] },
  "beats": [
    { "say": "Fifty-six, sixty-four, seventy-two.", "do": [ { "do": "tint", "target": "s.col.6", "fill": "gold-fill", "at": "Fifty-six" } ] },
    { "say": "The rest say nothing about the claim.", "do": [ { "do": "dim", "target": ["s.1-5", "s.7-13", "s.15-21", "s.23"], "at": "rest" } ] },
    { "say": "So fifty-six breaks it.", "do": [ { "do": "tint", "target": "s.6", "fill": "warm-fill", "at": "breaks" } ] } ] }
```

- `cells` counts (`{ "from": 51, "to": 73, "by": 1 }`; cells past `to` stay empty) or lists what each cell says, row by row, as prose with `$math$` (`""` for an empty cell). One type size serves the whole grid: `text` (`s`, `m`, `l`) or as much smaller as the longest text needs.
- **A cell's name is its place, not its number.** Above, `s.6` holds 56. `s.8-14` is a run, `s.row.2` and `s.col.3` count from 1, `s.cells` is all of them. `show`, `hide`, `highlight`, `tint` and `dim` take any of these.
- `"later": true` starts with empty cells; each text waits for `show s.6`, `s.row.2` or `s.cells`. The grid itself still needs `start` or `show s`.
- `fills` colours cells from the start, row by row: `["gold-fill", "none", ...]`.
- `tint` gives a cell a fill that stays after the beat, until another `tint` replaces it; `"fill": "none"` takes it off. It works on a table's cells too (`t.row.1`, `t.col.2`, `t.cell.1.2`), so a truth table keeps its true rows marked, and on a whole `poly`, `circle`, `angle`, `sweep` or grid. Use `highlight` to point at something for a moment, `tint` to record what was decided.
- `dim` sets a cell, or any part, back for good while keeping it readable; `show` brings it back.
- `given` on a run draws a gold frame round it and dims the rest. The next `given` slides the frame to its own run, so a binary search narrows: `{"do":"given","target":"s.8-14"}`, then `s.12-14`. `"s"` releases it. The run must be one rectangle: part of one row, or whole rows.
- Without a word (`at`) in a shot's first beat, `tint` and `dim` set the state the shot opens in.
- Size: a cell must be at least 80 by 32 pixels on the card, and its text at least 28 px. That is about 10 columns of two-digit square cells. Give a `view` just outside the grid, and wrap a long list into rows (14 numbers as `[7, 2]`). `--dry` names the largest grid that fits.

`film/fixtures/cells/` holds three short examples: a counterexample search, a binary search, and a truth table with a two-dice grid.

### Matrices

List the matrices. The kit lays them side by side, sizes the columns and reserves the room for everything the shot will do, so a figure of matrices needs no `view` and no points (`"points": {}`).

```json
{ "figure": { "points": {}, "parts": [
    { "id": "B", "matrix": [["1", "-2"], ["-3", "2"]], "name": "B", "start": true },
    { "id": "A", "matrix": [["1", "-3"], ["1", "-2"]], "name": "A", "start": true },
    { "id": "BA", "matrix": { "of": ["B", "A"] }, "cross": true, "start": true } ] },
  "beats": [
    { "say": "Lift row one of *B* and stand it by column one of *A*. One times one is one. Negative two times one is negative two. The sum, negative one, lands where they cross.", "pause": 0.8, "do": [
      { "do": "multiply", "target": ["B.row.1", "A.col.1"], "into": "BA.1.1", "at": "Lift", "products": ["is", "is"], "sum": "sum" } ] } ] }
```

- `matrix` is its rows of TeX entries, at most 6 by 6, or `{ "of": ["B", "A"] }`: the product of two matrices listed before it. The kit computes it; its brackets show and its entries wait to be found.
- `name` goes above (`"A^{-1}"`); `rows` and `cols` name the rows and columns (prose, for a matrix of data); `op` is the sign before it (`"="`, `"+"`; a product has `=` already); `brackets` is `square`, `round` or `bars` (a determinant); `"line": 2` puts a matrix on a second line (`AB` over `BA`); `"later": true` keeps the entries back.
- `"cross": true` on a product of exactly two matrices sets it where the rows of the first cross the columns of the second. It is the larger picture, and it shows why row 1 and column 2 make entry 1, 2. Leave it out to read `A X = B` as it is written.
- Names: `A.1.2` (row, then column), `A.row.1`, `A.col.2`, `A.main` and `A.off` (the diagonals), `A.entries`. `show`, `hide`, `highlight`, `tint`, `dim` and `given` take any of them. A name is a place: after a `swap`, `A.1.1` is whatever stands there now. Points can sit beside one: `{ "anchor": ["A", "right:1"] }`, `"1,2"`, `"bottom:2"`.

| Action | Does |
|---|---|
| `{"do":"multiply","target":["A.row.1","X.col.1"],"into":"AX.1.1"}` | The row lifts, turns and stands against the column on a bench; the paired products are written, then their sum, which flies to `into`. `products` and `sum` are later words of the beat: one word for each product, in order (or the first one's), and the total's. Without `into` the sum stays on the bench. |
| `{"do":"multiply","target":["A.main","A.off"]}` | The determinant of a 2 by 2: `ad`, `bc`, and their difference. |
| `{"do":"swap","target":"A.main"}` | Two entries change places; also `["A.1.1","A.2.2"]`, two rows or two columns. |
| `{"do":"negate","target":"A.off"}` | The entries change sign. |
| `{"do":"divide","target":"A","by":"4"}` | Every entry divided, in lowest terms. |
| `{"do":"send","target":"e1","to":["A.row.1","B.1.1"]}` | An equation written on the board (`"id": "e1"`) fills the matrix: each coefficient flies from its own place in the line, then the constant. Write the line first, unknowns on the left. The order of the unknowns is read from the column of letters in the figure, or give `"vars": ["x","y"]`. |

- The kit does the arithmetic with integers, decimals, `\frac{a}{b}` and letters (`x`, `3k`), and refuses an entry that disagrees with it. A row times the column of unknowns writes the left side of the equation.
- A row or column used again in the next `multiply` stays standing and only the other changes. The work stays on the bench until the next `multiply` or `{"do":"hide","target":"A.work"}`, with any matrix's id.
- A row and a column of different lengths, with no `into`, stand side by side with a `?` where a partner is missing: the product is not defined.
- After the sum is said it takes about a second and a half to land. Give the beat a `pause`, or go on talking about the entry.
- The bench's room is empty until the first `multiply`. Introduce the matrices in a shot of their own when that takes more than a sentence or two.
- To put matrices beside other parts (a plane, a triangle), give the first matrix `at` (the top-left corner of them all) and `size` (one entry's height).

`fixtures/matrix/` holds three examples: a product in a cross, a system sent from the board, and a 2 by 2 inverse.

### Cards: sentences put in order or matched

`cards` are sentences on paper. They wrap, and they move into numbered places: the lines of a proof put in order, a reason beside each statement, a term beside its meaning. The kit sizes the type and arranges everything, so a card alone in its figure needs no point and no view.

```json
{ "figure": { "points": {}, "parts": [ { "id": "p", "start": true,
    "heads": ["Statement", "Reason"],
    "slots": ["$\\ell\\parallel m$", "$\\angle 1\\cong\\angle 4$"],
    "cards": { "given": "Given", "linear": "Linear pair", "vertical": "Vertical angles are congruent" } } ] },
  "beats": [
    { "say": "The parallel lines are given.", "do": [ { "do": "send", "target": "p.given", "to": "p.slot.1", "at": "given" } ] },
    { "say": "One and four: a linear pair? No.", "do": [ { "do": "send", "target": "p.linear", "to": "p.slot.2", "at": "linear" }, { "do": "strike", "target": "p.linear", "at": "No" } ] },
    { "say": "They are opposite, so vertical.", "do": [ { "do": "send", "target": "p.linear", "to": "p.tray", "at": "opposite" }, { "do": "send", "target": "p.vertical", "to": "p.slot.2", "at": "vertical" } ] } ] }
```

- **A list to put in order**: give only `cards`. Each card sits in its own numbered slot, in the order written. `send` one to a slot and the cards between close up; `swap` two. This is the largest type: use it when no card is a decoy.
- **A tray and empty slots**: add `"slots": 4`. The cards wait in a tray below or beside the slots, whichever sets larger type. Use it when some cards do not belong.
- **Matching**: `slots` lists what each row says, a phrase or a statement, and the card lands beside it.
- **A two-column proof built from nothing**: `"slots": 4, "reasons": true` gives each row a second place, `p.reason.1`.
- `heads` names the columns. A card written `{ "tag": "5", "text": "..." }` shows its number in the problem. `placed` starts a card in a place (`{"given": "slot.1"}`). `later` lists cards that wait for their own `show`.
- `send` takes `p.slot.2`, `p.reason.2`, `p.slots` (the next free one) or `p.tray`. A list of cards goes to that slot and the ones after it. A slot that is taken refuses a card from the tray: send its card away first, or `swap` them.
- `strike` rules a line through every row of a card. It stays struck wherever it goes, so send a wrong reason back to the tray and it is still seen to be wrong.
- `highlight` takes a card, a place (`p.slot.2`) or every place (`p.slots`), with `ink` and `hold` as for any part.
- Text is never smaller than 34 px. About eight short cards fit with a tray, or six of two lines in a list. `--dry` says when they do not: shorten the sentences first. Long formulas are set smaller before they are broken over two lines.
- To share the figure with a drawing, give the cards `at` (their top-left corner), `w` and `h` in the figure's units, and the figure a `view`.

`film/fixtures/cards/` has a list put in order and a two-column proof with a wrong reason.

### Sets: circles with members in them

`sets` draws two or three circles in a box that holds everyone. The kit places the circles, the names and every member, and counts the regions; alone in its figure it needs no point and no view.

**Named members** (numbers or short words) wait under the box and are sent in:

```json
{ "figure": { "points": {}, "parts": [
    { "id": "v", "sets": ["A", "B"], "members": { "from": 7, "to": 15 }, "counts": true, "start": true } ] },
  "beats": [
    { "say": "*A* holds eight, nine, eleven and twelve.", "do": [ { "do": "send", "target": ["v.8", "v.9", "v.11", "v.12"], "to": "v.A", "at": "eight" } ] },
    { "say": "*B* holds eight and nine too, so they are in both.", "do": [ { "do": "send", "target": ["v.8", "v.9"], "to": "v.B", "at": "nine" } ] },
    { "say": "Everything inside is in at least one set.", "do": [ { "do": "tint", "target": "v.union", "fill": "gold-fill", "at": "inside" } ] } ] }
```

**Only how many**: `{ "id": "v", "sets": ["Art", "Band"], "sizes": { "Art": 47, "Band": 48 }, "total": 71, "both": 47, "counts": true }`. The circles and their overlap are drawn to one scale. `{ "do": "move", "target": "v", "both": 24 }` slides them until 24 are in both; every number follows, and each set and the total stay what they are. A number that cannot be is refused, with the least and the most that can.

- Regions: `v.A` (the whole set), `v.both` (`v.all` of three), `v.neither` (`v.none`), `v.only.A`, `v.only.A.B` (three sets: in A and B, not C), `v.union`, `v.not.A`. `highlight` and `tint` take any of them. A tint stays, in the circles and in the counts.
- `send` to a set (`v.A`) keeps the sets a member is already in: sent to A and then to B, it is in both. `v.only.A`, `v.both`, `v.neither` and `v.pool` are exact.
- `holds` starts members in place, listed as the problem lists them: `{ "A": ["8", "9"], "B": ["9", "10"], "neither": ["7"] }`.
- With two sets of named members, `{ "do": "move", "target": "v.A", "to": "inside" }` slides A into B (a subset), `"apart"` parts them, `"overlap"` brings them back. No member may be in a region that the move takes away: send it out first. `shape` is how they stand at the start.
- `counts` writes how many are in each region, and in all, under the box. `names` writes a longer name (`{"A": "Art"}`), `universe` names the box, `later` lists sets, members or `"counts"` that wait for `show`.
- `highlight`, `dim`, `show` and `hide` also take one member (`v.8`).
- Room: about 12 numbers in two sets with `counts`, up to 5 of them in the overlap; about 8 short names in three sets without `counts`. `--dry` names the region that is too full.
- The box is not to scale. Do not say that its empty part shows how many are in neither.

`film/fixtures/sets/` has a sort by membership and the smallest possible overlap.

### Directed arrows in the complex plane

`vector` draws a directed segment from its first point to its second. Its arrowhead sits at the endpoint and follows the tip during `draw`. This is separate from `seg.arrows`, which draws parallel-line marks at a segment's middle.

```json
{ "id": "w", "vector": ["O", "Q"], "ink": "violet", "w": 7, "group": "copy" }
```

Use `show`, `draw`, `move`, `slide`, `turn`, `hide` and `highlight` as for other figure parts. A label can name the vector's id as its `at` anchor to ride its midpoint. Give the vector and label the same `group` when sliding or turning both. For tip-to-tail addition, keep the original arrow visible, show a copy, then slide that copy by the first addend's displacement. A zero-length vector draws nothing because it has no direction; use a dot for its endpoint.

The pure planner in `vector.ts` receives transformed endpoints and draw progress. It shrinks arrowheads on short strokes and produces the same geometry when seeking backwards. Run `npx vitest run film/vector.test.ts` to check it.

`complex-plane-forms` combines these arrows with existing circle, `glide`, `sweep`, projection (`foot`) and right-angle pieces. The complex plane has equal horizontal and vertical scales. Real components are blue, imaginary components rust, lengths teal, and polar angles gold. A modulus triangle labels its legs with nonnegative lengths; coordinate projections retain their signs. Each worked problem has its own screen and complete choices.

### The shape that works

1. **Why**, with a figure: a motion or a graph that shows the idea, with the board beside it building a small table or the key line.
2. **Example**, on the board: `clear`, the problem with its choices, then every step down to the boxed answer.
3. **Another example** for the variant that differs (a sign, a position, a special case): `clear` and the same steps, faster.
4. **Overview and recap**: `overview`, then one `recap` per step of the method, each marking the lines it names. Every lesson ends this way: when the last step is said, the kit pulls back to the whole example with every step lit and holds it as the film's last frame.

A picture earns its place only when it shows why. Every part of it must read without the voice: label what each bar, row or color stands for, or leave it out. Place-value pictures are labeled (whole, tenths, hundredths) and drawn to scale: a tenth is one tenth of the whole, a hundredth one hundredth. Unlabeled or unscaled bars are worse than no picture. When the numbers themselves are the clearest picture (adding or subtracting decimals or multi-digit numbers: stack them on the place values and run the algorithm), give the work the whole frame and draw no figure. When a picture does show why, it changes as the work does: when the board subtracts the fee, the fee block slides away.

The screenplays in `lessons/` are reference examples. Read the one closest to your topic and one using a different visual model:

| Lesson | Shows |
|---|---|
| `make-ten-remainder` | Early grades: ten-frames, counters that move between frames, live counts. Short sentences; the problem read aloud. |
| `tenths-as-hundredths` | Place value and decimals: base-ten blocks in a chart, the whole cut live into tenths and hundredths, a rod split into ten squares with the count ticking, the numeral under the piles. |
| `two-step-word-problem` | Word problems: a bar model for each story shape, parts that leave or split as each step is undone, quick variants in their own columns, recap on the first example. |
| `line-slope` | Graphs: two points, the run and rise drawn in the colors of the fraction, a line that tilts to show a negative slope. |
| `rational-two-denominators` | Algebra: a graph that glides to an excluded value, long progressions, choices. |
| `fl-trapezoid-consequences` | Geometry: a figure that turns and flips to prove a fact. |
| `triangle-area-base-height` | Geometry formula: a half-turned copy completes a rectangle, then a parallelogram; three different cases (right, height outside, height inside) and no repeats. |
| `compare-unlike-fractions` | Fractions: the idea that always works (make the pieces the same size), tricky cases (larger fraction with smaller numerator, unit fractions, greater than one), bars cut to a common size. |
| `mean-data` | Data: counters leveled into equal stacks to show what the number means, then bars leveled to the mean line. |
| `quadratic-vertex` | Functions: the way to see it first (make the square zero), then a negative leading coefficient with no minimum (zoom out as the arms fall), then a harder form completed to vertex form. |
| `linear-initial-value-meaning--sk` | Linear models, a whole skill: a story built into columns, a table, a line and `y = mx + b`; a line that slides and tilts with live `m` and `b`; a falling case; walking back to the start; a learner solving the last one from a table. |
| `compare-function-rates--sk` | Comparing functions in different forms, a whole skill: a table beside its graph; a table and a graph that are two named functions, each in its own colour; rows flown onto the graph, two functions' starts and steps side by side, a falling step that is steeper but smaller, and a rule that is not linear. |

## Never a blank or still screen

- Something must be on screen from the first word. Open on a figure or the problem, never on words over nothing.
- Every few seconds of speech, something changes: a line is written, a part is shown or moved, a value is highlighted. `--check` rejects more than 7.5 s of speech over an unchanging screen, and any speech over an empty one.
- When a beat explains a line, write that line at the word that begins the explanation, not after it.

## Figures

Use the lesson's real figure when it has one (`facts.ts` says so and lists its part names):

```json
{ "figure": { "example": true }, "beats": [
  { "say": "Start at eight.", "do": [ { "do": "scene", "actions": [ { "do": "highlight", "target": "nl.mark.0" } ] } ] }
] }
```

Scene actions (one `scene` action holds a list of them; the scene's own steps are not played):

| Scene action | Does |
|---|---|
| `{"do":"appear","target":"e0.bar.0","stagger":true}` | Fade in; `stagger` reveals its parts in order. Hidden until then. |
| `{"do":"disappear","target":"..."}` | Fade out |
| `{"do":"trace","target":"..."}` | Draw a stroke from its start |
| `{"do":"highlight","target":"..."}` | Emphasize |
| `{"do":"fill","target":"...","fill":"accent-fill"}` | Change a fill (or `ink`) from now on |
| `{"do":"move","target":"...","by":[2,0]}` | Translate by math units |
| `{"do":"morph","target":"...","into":"..."}` | Reshape one polygon into another |
| `{"do":"count","target":"...","from":0}` | Count a label up to its value |

A target names a part and everything under it: `e0.bar.0` matches `e0.bar.0.part.3`. Use the part names `facts.ts` prints.

### Any app figure

When the app already draws the picture you need (a bar chart, graph, number line, ten-frame, clock, any of the components in [docs/figures.md](../docs/figures.md)), give the shot that figure with your own data instead of building it from points: `"figure": { "scene": <scene spec> }`. The same scene actions drive it, on the words that say them. Leave out the spec's `steps`; the film's actions replace them.

```json
{ "figure": { "scene": { "v": 1, "title": "Trees by kind", "elements": [
    { "type": "barChart", "id": "c", "bars": [ { "label": "Oak", "value": 3 }, { "label": "Pine", "value": 5 }, { "label": "Maple", "value": 2 } ], "max": 6, "step": 1, "unit": "Trees" } ] } },
  "beats": [ { "say": "The trees are sorted into three kinds: oak, pine and maple.", "do": [
    { "do": "scene", "at": "oak", "actions": [ { "do": "highlight", "target": "c.bar.0" } ] },
    { "do": "scene", "at": "pine", "actions": [ { "do": "highlight", "target": "c.bar.1" } ] },
    { "do": "scene", "at": "maple", "actions": [ { "do": "highlight", "target": "c.bar.2" } ] } ] } ] }
```

```json
{ "figure": { "scene": { "v": 1, "elements": [
    { "type": "graph", "id": "g", "x": [-1, 9], "y": [-1, 10], "grid": 1, "tick": 2,
      "lines": [ { "line": { "through": [[3, 2], [5, 8]] }, "color": "accent" } ],
      "points": [ { "x": 3, "y": 2, "label": "(3, 2)", "color": "gold" }, { "x": 5, "y": 8, "label": "(5, 8)", "color": "gold" } ],
      "slopeTriangles": [ { "from": [3, 2], "to": [5, 8] } ] } ] } },
  "beats": [ { "say": "Slope measures how steep a line is.", "do": [
    { "do": "scene", "at": "Slope", "dur": 1.2, "actions": [ { "do": "trace", "target": "g.line.0" } ] } ] } ] }
```

List the part names a target can use (from a spec, `{"scene": ...}` or a whole shot, as a file or on stdin):

```sh
npx tsx film/parts.ts shot.json
```

A scene holds at most 64 elements, cannot share its card with `points` and `parts`, and has no camera: `view` and the other figure actions do not reach it.

The actions are the scene actions in the table above. A highlight eases out as the shot's next scene action begins unless its own `until` names a release word; `untilNth` selects that word's occurrence, and the enclosing `scene` action's `at` and `nth` set the start. `--dry` reports a target that names no part, and notes a crowded tick value the figure leaves out. A film with a shot like this plays only in app versions that can draw it; older ones keep showing the written lesson.

For money, `coins` places coin faces; `bill` places an original vector note:
`{"type":"bill","id":"dollar","value":1,"at":[0,0],"width":100}`.
Use value `1` or `5`. `at` is the lower-left corner (y up), and width is in
scene units; height follows the note's proportions. Repeat bill elements for
a row or overlapping stack, with later elements on top. Scene actions `appear` (show),
`move` and `highlight` target `dollar` directly; highlighting adds an accent
outline without recoloring the note. Bills require a `lesson-film-v5` player;
publication sets that capability automatically.

### Build a figure

Otherwise build one. Name the points, in the figure's own units with y up, then the parts:

```json
{ "figure": {
    "view": [-17, -13, 17, 13],
    "points": { "A": [-8, 7], "B": [4, 7], "C": [12, -7], "D": [-12, -7], "M": { "mid": ["A", "D"] } },
    "parts": [
      { "id": "tile", "poly": ["D", "C", "B", "A"], "fill": "accent-fill", "solid": true, "start": true },
      { "id": "AB", "seg": ["A", "B"], "ink": "accent", "w": 9 },
      { "id": "lA", "label": "A", "at": "A", "dir": "nw", "start": true }
    ] } }
```

Parts:

| Part | Fields |
|---|---|
| `poly` | Corner names, `fill`, `back` (fill when flipped), `ink`, `w`, `solid` (a physical tile that lifts and casts a shadow), `sheer` (see-through: what it slides over shows through its fill) |
| `seg` | Two point names, `ink`, `w`, `dash`, `arrows` (parallel marks), `ticks` (equal marks), `tickAt`, `extend` (a line, not a segment) |
| `dot` | A point name, `ink`, `r` |
| `angle` | Three point names with the corner in the middle, `fill`, `ink`, `r`, `right` |
| `label` | TeX, `at` (a point, a thing, or a seg's id for its middle), `dir` (`n`, `ne`, ...), `far`, `ink`, `size` (`s`, `m`, `l`, `xl` for a count beside a picture), `halo` (on a filled shape; automatic on a graph), `flies` (it travels; see "Pairs, and things that travel to a label") |
| `dim` | Two point names, `side`, `tex`: a measuring bracket |
| `curve` | Point names, `ink`, `w` |
| `axes` | `true`, `step` (tick spacing), `every` (number spacing), `ystep`, `yevery`, `ink`; `"y": false` draws only the x axis: a number line, with 0 labeled; `size` (`m`, `l`) sets the numbers larger, for a graph that shares its card or must read on a phone: number fewer ticks (`every`, `yevery`) to match |
| `circle` | A center point name and `r` (radius in units) or `through` (a point), `arc`, `fill`, `ink`, `w`: a clock face, a wheel, a pie |
| `plot` | An expression in `x`, a path `{x, y}` or a polar curve `{r}` in `t`; `from`, `to`, `upto`, `ink`, `w`. See "Paths and polar curves" |
| `grid` | `[columns, rows]`, `at` (its top-left corner), `size` (one cell, or `[w, h]`), `fill`, `ink`: a ten-frame is `[5, 2]`, a bar split into equal parts `[n, 1]`, an array, a hundred chart. `cells`, `text`, `later`, `fills`: see "Numbered cells, and colour that stays" |
| `cards` | Sentences by name, `slots`, `reasons`, `heads`, `placed`, `later`. See "Cards: sentences put in order or matched" |
| `sets` | Two or three names, `members` and `holds`, or `sizes` and `total`; `counts`. See "Sets: circles with members in them" |
| `counters` | A grid's id, `n`, `from` (first cell), `shape` (`round`, or `square` for the second addend as the app shows it), `ink`. Each counter is its own point and part, `id1`, `id2`, ...; showing `id` shows them all |
| `solid` | A prism, pyramid, cylinder, cone, double cone, sphere or hemisphere from its true dimensions, that is cut, leaned, layered or filled. See "A solid" |
| `network` | Dots joined by links: placed, in a ring, in columns, or a tree; weights, arrows, regions. See "A network" |
| `things` | A kind of real thing (`apple`, `duck`, ...), `n`, `at` or `in` (a grid), `arrange`, `slots`, `size`, `count`. See "Things to count" |

Fills: `accent-fill`, `warm-fill`, `gold-fill`, `blue-fill`, `violet-fill`, `paper`, `none`. Inks: `ink`, `muted`, `accent`, `warm`, `gold`, `blue`, `violet`.

Everything is hidden until shown, unless `"start": true`. `group` lets one name move or fade several parts.

A point can sit in a grid cell: `{ "cell": ["g", 3] }` is the middle of cell 3 of grid `g` (cells count from 1, row by row). To write in the cells, give the grid `cells` instead of a label per cell.

### A bar: one whole, equal parts, two scales

Use a bar when a length represents a whole quantity: a fraction, a percent, a ratio tape, or a story amount. Cutting changes the partition, never the whole's length or value. Shading uses a fraction of that length. `film/bar.ts` plans the geometry without DOM state; seeking to any time reproduces the same cuts and shading.

```json
{ "figure": {
    "view": [0, -1, 19, 11],
    "points": { "B": [3.6, 8] },
    "parts": [{
      "id": "b", "bar": "B", "w": 14, "h": 3,
      "whole": 50, "title": "\\text{All 50 books}",
      "scale": { "max": 100, "suffix": "\\%", "label": "Percent" },
      "unit": "Books", "start": true,
      "marks": [{ "id": "twenty", "value": 0.2 }]
    }]
} }
```

`bar` names the top-left point. `w` and `h` are figure units. `whole` is the positive quantity represented by the entire bar; omit it for an unknown whole. `divisions` sets the initial number of equal pieces (default 1, maximum 100). `ink` colors the shaded part. Move the named anchor with `move`; rotation, flipping and stretching are not supported.

The upper scale measures share, and the lower scale measures quantity. Both use exactly the same positions. A percent scale has `max: 100` and `suffix: "\\%"`; the default scale runs from 0 to 1. `scale.label` and `unit` are plain-text captions; `title` is TeX. Each interior mark has a unique `id` and a `value` strictly between 0 and 1. Its labels are calculated as `value × scale.max` and `value × whole`. Optional `top` and `bottom` TeX override those labels, for example `"top": "\\frac14"`. Supply exact fractional labels when a decimal would repeat. Unknown quantities display `?`. Endpoints are named `zero` and `end`; do not use these names for interior marks.

```json
{ "do": "show", "target": ["b.scale", "b.amounts"], "at": "whole" }
{ "do": "partition", "target": "b", "into": 10, "at": "ten", "dur": 2 }
{ "do": "show", "target": "b.values", "at": "five" }
{ "do": "shade", "target": "b", "to": 0.2, "at": "twenty", "dur": 1.7 }
{ "do": "show", "target": "b.mark.twenty", "at": "ten" }
```

`partition` grows the new cuts on the spoken word. Refining tenths into hundredths retains the tenth boundaries; changing quarters to thirds fades the old boundaries. `shade` animates the interval from `from` (default 0) to `to`, both fractions between 0 and 1, with `from ≤ to`. A later shade continues from the visible interval, including when it interrupts an earlier motion. To empty the bar, shade to 0. Leave enough speech or silence for each motion to finish before explaining its result.

Show, hide or highlight these targets:

| Target | Meaning |
|---|---|
| `b` | Entire bar and its labels |
| `b.whole` | Rectangle, cuts, shading and title; highlight outlines the whole |
| `b.part` | Shaded interval; highlight outlines that interval |
| `b.title` | Whole's title and measuring bracket |
| `b.unit` | Gold outline and fill on the first equal piece |
| `b.values` | Quantity inside each equal piece; at most 20 pieces |
| `b.scale` / `b.amounts` | Upper / lower number line, caption and endpoint labels |
| `b.mark.twenty` | Both labels and ticks at an authored interior mark |
| `b.mark.twenty.top` / `.amount` | Just that mark's share / quantity label and tick |

Scales, interior marks, the unit outline and per-piece values start hidden. Show each scale before its marks. Per-piece values wait for the cuts to settle; hide them before refining beyond 20 pieces. Nonintegral per-piece values use fractions. The layout check reports values that cannot fit their cells. Nearby scale labels spread apart with leaders to their true ticks; the ticks never move. An impossible label row is reported, so show fewer marks together or widen the bar.

Bar anchors work as points: `{ "anchor": ["b", "share:0.2"] }`. Use `left`, `right`, `part` (shaded interval's center), `edge` (its right boundary), `top:f`, `bottom:f`, `share:f`, or `amount:f`, where `f` is a fraction from 0 to 1. The share line is 1.5 units below the bar; the amount line is 3.3 units below it. Reserve room for the title above and numeric labels below. The example view does so in both landscape and portrait.

Verify changes with `npx vitest run film/bar.test.ts`, then inspect both orientations. A scale label's correct position does not by itself establish that the learner understands what the two scales measure: explain their correspondence before using it.

### A tape: amounts to scale, in named pieces

Use a tape when a story moves amounts around: pay cut into savings and bills, a deduction that comes off, votes that change sides, a fee beside a payment, a cap or a quota. It is one or more bars on one shared scale. You give amounts; the kit works out every width, total and label place, for both layouts. (Use a `bar` for one whole with a percent or fraction scale.)

```json
{ "figure": {
    "points": { "O": [0, 0] },
    "parts": [{
      "id": "m", "tape": "O", "w": 14, "unit": "$", "totals": true, "start": true,
      "rows": [{ "id": "pay", "name": "Take-home pay", "pieces": [{ "id": "all", "n": 2500 }] }],
      "limits": [{ "id": "cap", "n": 2000, "name": "spending cap", "ink": "violet" }]
    }]
} }
```

```json
{ "do": "split", "target": "m.pay.all", "at": "Save", "into": {
    "save": { "n": 450, "name": "savings" }, "bills": { "n": 1754, "name": "bills" },
    "left": { "n": "rest", "name": "left over", "ink": "blue" } } }
{ "do": "partition", "target": "m.pay.left", "size": 41, "name": "lessons", "rest": "unassigned", "at": "lessons" }
{ "do": "leave", "target": "m.pay.save", "at": "away" }
{ "do": "show", "target": "m.cap", "at": "cap" }
```

`tape` names the top-left corner. Leave out `view`, and `h` (a bar's thickness), when the tape has the card to itself: the bars then share the card. `max` is the amount the full width stands for; by default the longest bar or limit of the shot. `unit` is `"$"` ($1,754 and $20.30), `"%"`, or a word that follows the number. `totals` writes each bar's live total beside its name. Up to 8 rows; 1 to 4 read best.

A piece has an `id` and its amount `n`, and optionally a `name` (words, math in `$...$`), an `ink`, and a `tex` shown in place of the amount (`"19m"`, `"?"`). A row may have no pieces: others are sent to it. `"start": false` on a row or a piece keeps it hidden, its place kept, until it is shown by its own name.

| Action | What happens |
|---|---|
| `split` with `into` | The piece becomes these pieces, left to right. The amounts must add up to it; one may be `"rest"`. Short form: `"into": {"fee": 41, "left": "rest"}` |
| `partition` with `size` or `into` | Equal parts of a size (as many as fit; what is left over becomes `.rest`), or a number of equal parts. They are labelled together: 7 × $41. `name` and `rest` name the parts and the leftover |
| `send` with `"to": "m.b"` | Pieces go to the end of another bar; the bar they left closes up |
| `leave` | Pieces drop out and the bar closes up. What stays starts at 0 again, ready to be read against a limit |
| `show`, `hide`, `highlight` | The tape (`m`), a row and what it holds now (`m.pay`), a piece (`m.pay.save`), a limit (`m.cap`) |

**Names last.** A piece is `row.piece` by the row it began in, also after it is sent to another. Pieces from a `split` take the row's name (`m.pay.save`); parts from a `partition` go under the piece (`m.pay.left.3`, `m.pay.left.rest`). The name of a piece that was cut still works for `highlight`, `send` and `leave`: it means all it became.

**Limits** wait for `show`, unless they have `"start": true`. `"rows": ["pay"]` draws one across those bars only.

**Labels** sit in their piece when they fit, and otherwise under the bar on a leader. If the check says that labels do not fit side by side, shorten the names or split in two steps.

**A small piece, up close.** Pieces stay to scale, so $9 beside $1,754 is a sliver. To work on it, hang a second tape under the first, with its own scale: `"Q": { "anchor": ["m", "foot"] }` and `{ "id": "z", "tape": "Q", "w": 14, "unit": "$", "rows": [{ "id": "left", "name": "Left over, up close", "pieces": [{ "id": "all", "n": 296 }] }] }`. Say that it is the same money, closer.

A tape's places work as points: `{ "anchor": ["m", "pay.left.top"] }`, on a piece, a row or a limit, with `center`, `top`, `bottom`, `left`, `right`, `topleft`, `topright`, `bottomleft` or `bottomright`. They follow the piece.

#### Columns: a balance over time

`"upright": true` stands the rows up as columns on one floor, left to right: months of a loan, days of a pond, an account after each bill. Each has its name under it and, with `totals`, its amount over it. Give the first column its piece and leave the others empty; then each starts as a copy of the last and changes.

```json
{ "id": "b", "tape": "O", "w": 14, "upright": true, "unit": "$", "totals": true, "start": true, "rows": [
    { "id": "now", "name": "loan", "pieces": [{ "id": "all", "n": 7600 }] },
    { "id": "one", "name": "month 1", "pieces": [] }, { "id": "two", "name": "month 2", "pieces": [] }] }
```

```json
{ "do": "copy", "target": "b.now", "to": "b.one", "at": "starts" }
{ "do": "grow", "target": "b.one", "times": 1.01, "as": "interest", "name": "interest", "at": "interest" }
{ "do": "grow", "target": "b.one", "by": -476, "name": "loan", "at": "payment" }
```

| Action | What happens |
|---|---|
| `copy` | The row's whole amount slides into an empty row as one piece, `b.one.all` (or `as`). `"times": 3` stacks three copies, labelled 3 × 12 |
| `grow` | `by` an amount, `times` a factor, or `to` an amount. A gain is a new piece at the end, named `as`. A loss is marked at the end, then leaves; here the payment takes the $76 of interest first and $400 of the loan after it, which is what a payment does |

`split`, `partition`, `send`, `leave` and limits work on columns too, and `grow` and `copy` on bars. Limits are level lines, named at the right. With `totals`, a piece with no `name` is labelled only when the label fits inside it: name the pieces you talk about, in one short word, since a name beside a column takes width from all of them. Three to five columns fit with dollar amounts; from five on, name them `1`, `2`, `3`. A loss takes 2.6 s so its label can be read: give it that much speech or `pause`, or use a longer `dur`.

Amounts are never below zero. For a running balance that would go negative, start from the opening amount and show the floor as a limit.

`film/fixtures/tape.ts` has eight short films, four of bars and four of columns. A film with a tape needs a `lesson-film-v6` player.

### A solid: cut, leaned, layered, filled

Give a solid its real dimensions and the kit draws it as the app does, with hidden edges dashed. Two solids in one figure share one scale. Never build an ellipse from points.

```json
{ "id": "p", "solid": "pyramid", "at": "P", "area": 54, "h": 6, "start": true,
  "dims": { "h": "6", "tip": "@t" }, "later": ["tip"],
  "slice": { "beside": "Q", "tex": "@A\\text{ cm}^2" } }
{ "do": "slice", "target": ["p", "c"], "h": 2, "at": "Cut" }
```

| `solid` | Dimensions |
|---|---|
| `prism`, `pyramid` | `w`, `d` (as `w` when omitted), `h`; or `sides` and `w` for a regular base |
| `cylinder`, `cone` | `r`, `h`; a cone may give `alpha`, the angle between its side and its axis, in place of `r` |
| `double-cone` | `r` or `alpha`, and `h` of one half |
| `sphere`, `hemisphere` | `r` |

`area`, the area of the base, can stand in for `w` or `r`. `at` is the middle of the base, a sphere's centre, a double cone's shared tip. `"tip": "down"` stands a cone or a pyramid on its tip, a cup. `"bore": "cone"` takes a cone out of a cylinder. Stack solids by placing one at another's anchor: `"T": { "anchor": ["b", "top"] }` (also `base`, `tip`, `center`, `cut`, `level`).

**Labels.** `dims` holds a TeX label for each measure to draw: `r`, `dia`, `w`, `d`, `h`, `slant`; `cut` (base to plane), `tip` (plane to tip), `level` (filled height). List in `later` the ones that wait for `show p.tip`. A label can hold live numbers: `@h` the cut's height, `@t` its distance from the tip, `@r` and `@w` the slice's radius and width, `@A` its area, `@p` its area over pi (`"@p\\pi"`), `@b` the plane's angle, `@l` the filled height, `@v` the filled volume.

**Cut.** `slice` brings the plane in at height `h`; the next `slice` moves it. `deg` tilts it: its angle with the axis, as the problems give it, so 90 is level. With `slice.beside`, the cut face lifts out and lies flat at that point, to the same scale, with `tex` under it and `len` on its radius or edge. `hide p.above` takes away what stands on the plane. For conic sections cut near the tip: an ellipse needs room to close, and `--dry` says when it does not.

**True angles.** The ordinary view slants them. Put a second solid with `"side": true` beside it and send both the same `slice`: seen level, its angles are true, and `dims` can hold `alpha` (side and axis) and `beta` (plane and axis).

```json
{ "id": "k", "solid": "double-cone", "at": "O", "alpha": 39, "h": 6, "start": true }
{ "id": "s", "solid": "double-cone", "at": "S", "alpha": 39, "h": 6, "side": true, "dims": { "alpha": "39^\\circ", "beta": "@b^\\circ" }, "later": ["beta"], "start": true }
{ "do": "slice", "target": ["k", "s"], "h": 1, "at": "Cut" }
{ "do": "slice", "target": ["k", "s"], "deg": 45, "at": "tilt" }
```

| Action | Does |
|---|---|
| `{"do":"partition","target":"c","into":20}` | Parts it into equal layers (up to 40). `[3,3,3]` parts a box into equal boxes along `w`, `d` and `h` |
| `{"do":"lean","target":"c","by":4}` | Pushes the top 4 units to the right; a layered solid moves in whole layers. Nothing changes height. 0 stands it up again |
| `{"do":"fill","target":"k","to":41}` | Pours to a height, or to a `share` of the volume (0 to 1): a third of a cylinder is one coneful |

Names to show, hide or highlight: `k`, `k.base`, `k.top`, `k.side`, `k.layer.3` (from the bottom), `k.slice`, `k.flat`, `k.above`, `k.level`, `k.axis`, and each measure in `dims`. A light turns lines gold; `"ink": "own"` keeps their colour. `tint` works on `k` and `k.slice`. Move a solid by moving its `at` point. A filled solid is not also cut, and a leaned or layered one is cut level: use a second solid. Leave about half a solid's width between two that are cut, for the plane around each.

The examples are in `fixtures/solid/`: a cone's four sections with the angles beside it, and a pyramid and a cone with equal slices.

### A network: dots, links and trees

Stops and trails, one-way arrows, who plays whom, inputs matched to outputs, a tree of questions. Name the dots and the links; the kit places them, bends a link that would cross a dot or lie on its twin, and finds a clear spot for each weight. Use it when the lesson is about what is joined to what. Weights are labels: a link's length on screen says nothing about its number.

```json
{ "figure": { "points": {}, "parts": [
    { "id": "g", "network": { "A": [-6, 0], "B": [0, 4.6], "C": [0, -4.6], "D": [6, 0] },
      "links": [["A", "B", 2], ["B", "D", 6], ["A", "C", 6], ["C", "D", 4], ["A", "D", 12]],
      "regions": { "loop": ["A", "B", "D", "C"] }, "start": true } ] },
  "beats": [
    { "say": "Start with the shortest, two.", "do": [ { "do": "take", "target": "g.AB", "at": "two" } ] },
    { "say": "This six would only close a loop, so skip it.", "do": [
      { "do": "tint", "target": "g.loop", "fill": "gold-fill", "at": "loop" }, { "do": "skip", "target": "g.AC", "at": "skip" } ] } ] }
```

Four ways to say where the dots are:

| `network` | Picture |
|---|---|
| `{"A": [-4, 0], ...}` | Placed: your own points |
| `["A", "B", "C"]` | A ring, clockwise from the top. `"hub": "M"` puts one more dot in the middle. With `"layout": "tree"`, a tree: the first name is the root, and your links say the rest |
| `[["20", "21"], ["27", "28"]]` | Columns, left to right: inputs and outputs, students and projects. `"heads": ["Inputs", "Outputs"]` titles them |
| `"tree"` with `"branches": [2, 2, 2]` | A tree the kit names: `root`, its branches `1` and `2`, theirs `11`, `12`, ... `"choices": ["\\text{yes}", "\\text{no}"]` labels each split, on every level with room for them. `"more": {"111": 2}` splits a leaf again later, in room kept from the start |

- **Links** are `[from, to]` or `[from, to, weight]` (a number or TeX). Shorthands go in the same list: `"ring"` (each dot to the next, closed), `"hub"` (the middle to each), `"all"` (every pair; in columns, every pair of neighbours). `"arrows": true` makes them one-way. A second link between the same two dots needs its own name, `{ "id": "hill", "link": ["A", "B", 3] }`, and is drawn apart from the first; `bend` (such as `0.3` or `-0.3`) bows a link yourself.
- **Names**: a dot `g.A`; a link `g.AB` when both names are single letters, otherwise `g.20-27`; its weight `g.AB.w`; a region `g.loop`; `g.dots`, `g.links`, `g.weights`; `g.from.A` and `g.to.A` (the links out of and into a dot; without arrows, all its links); `g.level.2` (a tree's dots, the root is level 0); `g.walk`.
- **Size**: `w` and `h` (default 12 by 11) size a layout the kit makes; `at` names its middle point. `names` puts TeX in place of a name, or `""` for a plain dot. Names that fit go inside the dots; otherwise all of them go beside.
- **Beside a dot**: a point `{ "anchor": ["g", "by:A"] }` sits on the free side of dot A. Put a count or a distance there with a `label` (`"dir": "c"`). `["g", "A"]`, `["g", "AB"]` and `["g", "loop"]` are the middles of a dot, a link and a region.

Decisions stay on screen until you change them:

| Action | What stays |
|---|---|
| `{ "do": "take", "target": "g.AB" }` | The link, thick, drawn from its first dot (`g.BA` draws it from B). `ink` picks the colour |
| `{ "do": "skip", "target": "g.AC" }` | The link, faint and dashed. A later `take` brings it back |
| `{ "do": "tint", "target": ["g.A", "g.loop"], "fill": "accent-fill" }` | The colour of a dot or region; `"none"` clears it |
| `{ "do": "walk", "target": "g", "path": ["A", "C", "D"] }` | A marker on D and its trail. A walk that starts where the last one ended goes on with that trail, so say one leg at a time; a walk from anywhere else clears it, unless the old one has `"keep": true`. `hide` `g.walk` removes both |
| `{ "do": "reverse", "target": "g.links" }` | The arrows, turned around. Links keep their names |

`show`, `hide`, `draw` and `highlight` work on every name. Drawing or taking a hidden link brings in the dots it reaches, so `{ "do": "draw", "target": "t.from.111" }` grows a leaf into a question with its new leaves. A highlight leaves the part its own colour and lights a gold band around it (`ink` picks another). `"later": ["CD"]` holds a dot or link back when the rest is shown. In a shot's first beat, `take`, `skip`, `tint` and `reverse` without an `at` are how the shot opens, already done: carry the last shot's decisions over that way.

At most 32 dots and 45 links, and about 16 dots across. For 17 stops all linked, or 35 leaves, draw a small case and count the large one on the board. The kit reports what is too crowded, a link it cannot route around a dot, and a weight with no clear place.

`fixtures/network/` holds two short examples: the cheapest links that join four stops, and a tree whose leaves split. A film with a network needs a `lesson-film-v6` player.

### Counting

```json
{ "id": "fa", "grid": [5, 2], "at": "TA", "size": [2.2, 2], "start": true },
{ "id": "a", "counters": "fa", "n": 7, "ink": "accent" },
{ "id": "la", "label": "@n", "at": "NA", "of": "fa", "dir": "c", "size": "xl", "ink": "accent" }
```

`{"do":"move","points":{"b9":{"cell":["fa",10]}},"at":"three"}` slides a counter into another frame. Move them one at a time on the words that count them ("one, two, three"). A label `@n` with `of` a grid counts the counters in it, ticking as each one lands.

### Things to count: `things`

In kindergarten to grade 2, count real things a child knows before counters: apples, ducks, cookies. Use two or three different quick situations in a film, then the problem's own picture. A `things` part is one group. Its things are the app's drawings, each named `id1`, `id2`, … for the whole shot, wherever it goes. A group's places never move, so nothing shifts when a thing arrives, leaves or is lit.

The kinds, and no others: `apple` `banana` `strawberry` `orange` `ball` `block` `bear` `balloon` `duck` `fish` `cat` `ladybug` `car` `bus` `boat` `pencil` `book` `backpack` `flower` `leaf` `star` `cookie` `egg` `carrot`.

**Example 1. Count out five from a pile, and stop.** Each apple lights and slides to the row exactly as the voice says its number; the number under the row ticks with it.

```json
{ "figure": {
    "view": [0, 0, 12, 11.4],
    "points": { "P": [0, 11.4], "L": [0, 4.4] },
    "parts": [
      { "id": "pile", "things": "apple", "n": 7, "at": "P", "arrange": "scatter", "perRow": 4, "start": true },
      { "id": "lunch", "things": "apple", "n": 0, "slots": 5, "at": "L", "count": true }
    ] },
  "beats": [
    { "say": "Take an apple for each number. One, two, three, four, five.",
      "do": [ { "do": "count", "target": "pile", "to": 5, "into": "lunch" } ] },
    { "say": "Five. Now stop.", "do": [ { "do": "highlight", "target": "lunch", "at": "Five" } ] }
  ] }
```

**Example 2. Things in a ten-frame, counted where they sit, then traded for counters.** `in` puts the things in a grid's cells. The same cells then hold the problem's counters.

```json
{ "figure": {
    "view": [0, -2.2, 12, 4.8],
    "points": { "T": [0, 4.8] },
    "parts": [
      { "id": "tray", "grid": [5, 2], "at": "T", "size": 2.4, "start": true },
      { "id": "c", "things": "cookie", "n": 7, "in": "tray", "start": true, "count": true },
      { "id": "k", "counters": "tray", "n": 7 }
    ] },
  "beats": [
    { "say": "Count the cookies, not the places. One, two, three, four, five, six, seven.",
      "do": [ { "do": "count", "target": "c" } ] },
    { "say": "Trade each cookie for a dot. Still seven.",
      "do": [ { "do": "hide", "target": "c", "at": "Trade" }, { "do": "show", "target": "k", "at": "Trade" } ] }
  ] }
```

The part:

- `things`: one kind with `n` (0 to 20), or each thing's kind in order with no `n`: `["bear", "bear", "ball"]`.
- Where: `"at": "P"` (the group's top-left corner) with `arrange`: `row` (the default), `grid` (rows of `perRow`, default 5) or `scatter` (tidy, never overlapping; the same `seed` is always the same picture). Or `"in": "g"`, the cells of grid `g`: a five-frame is `[5, 1]`, a ten-frame `[5, 2]`; `from` is the first cell.
- `slots`: how many places, when things will join later. An empty group that things are sent to is `"n": 0` with `slots`.
- `size`: one thing's width in the figure's units (default 2). Places are 1.2 widths apart, so a row of five things of size 2 is 12 wide. Set `view` to just fit the groups.
- `"count": true`: a live number under the group. It ticks as each number is said and shows nothing while the group is empty.
- `"start": true`: on screen from the start. Otherwise the things wait for `arrive`, `count` or `show`.

Names: `a` is the group (the things in it at that moment), `a3` is one thing for the whole shot, and `a.3` is whatever sits in the third place of `a` at that moment (use it after things have moved).

| Action | Does |
|---|---|
| `{"do":"arrive","target":"a","at":"word"}` | The group's hidden things come in one by one. |
| `{"do":"count","target":"a"}` | Count along: each thing lights exactly as its number is said in this beat. A thing not yet on screen arrives on its number. |
| `{"do":"count","target":"pile","to":4,"into":"bowl"}` | Counting out: each counted thing slides to `bowl` on its number, and the count stops at four. |
| `{"do":"count","target":"more","from":8}` | Counting on: the first number said is "eight". A group of three more things takes "eight, nine, ten"; a group that already has eight things picks up at its eighth. |
| `{"do":"send","target":["a4","a5"],"to":"b"}` | Things go to the next free places of another group: joining, taking away. `"to": ["p", "q"]` deals them out in turn: sharing. |
| `{"do":"leave","target":["a4","a5"]}` | Things go away one by one, fading where they sit. |
| `{"do":"leave","target":["a4","a5"],"toward":"n"}` | Each drifts that way (`n`, `s`, `e`, `w`, `ne`, `nw`, `se`, `sw`) about one and a half of its widths as it fades: ducks fly off, a bear eats the cookies. The group's places stay where they are, so nothing shifts. Leave room in the `view` on that side, since a thing is clipped at the card's edge. |
| `show`, `hide`, `highlight` | Work on a group or a thing, as on any part. |

Rules for `count`:

- Say every number in the same beat as the `count`, in order. Other words between the numbers are fine ("one duck, two ducks"). `at` is not needed; the count starts at the first number.
- The numbers said must match the things counted: five things, "one" to "five". When the voice stops early on purpose, give `"to"`. When a later sentence of the beat goes on to the next number for another reason, also give `"to"`.
- A learner who touches one thing twice, or skips one: list the things in the order touched, one per word: `"target": ["a1", "a2", "a2", "a3"]` with "one, two, three, four".
- One light at a time. Each thing counted where it sits takes a small tick as the light moves on. The last one keeps the light to the end of the beat, since the last number tells how many, and takes its tick a moment after it lights. A thing that arrived or slid away needs none. The ticks fade just after the beat ends. A `"pause"` on the counting beat holds the counted row, ticks and last light, through that pause; it fades as the next beat begins. A light grows that thing about its own centre and boldens its stroke, on a short ease. Nothing around it moves.

`--dry` stops with a plain message, before any voice is paid for, when a kind is not in the list, when the numbers said and the things counted do not match, when a thing or group does not exist, or when a group has no room.

### Graphs

For anything about functions, graph the real function:

```json
{ "figure": {
    "view": [-3, -5.5, 7, 6.5],
    "points": { "P": { "on": "f", "x": 4 }, "R": [4.7, 5.4] },
    "parts": [
      { "id": "ax", "axes": true, "step": 1, "every": 2, "start": true },
      { "id": "f", "plot": "1/(x-2)", "ink": "accent" },
      { "id": "dP", "dot": "P", "ink": "gold" },
      { "id": "ly", "label": "y=@y", "at": "R", "of": "P", "ink": "gold" }
    ] } }
```

- `plot` takes a plain expression in `x`: `2x+1`, `x^2-3x`, `1/(x-2)`, `sqrt(x)`, `abs(x)`, `sin(x)`. It breaks at asymptotes by itself.
- A point `{ "on": "f", "x": 4 }` sits on the graph; `{"do":"glide","point":"P","x":2.01}` slides it along. A dot on it follows, and leaves the view when the value grows past it.
- A label with `@x` or `@y` is a live readout of a point (`of`), counting as it glides. Where there is no value it reads "undefined".
- A label with `@m` or `@b` reads a line as `y = mx + b`: the slope and the y-intercept of the line through a `seg`'s two points (`of` is the seg's id). The numbers count as `move` slides or tilts the line, to two decimals; a vertical line reads "undefined". See "A line that slides and tilts".
- `{"do":"view","to":[...]}` zooms the graph: pull far back to show a value growing without end (the axes renumber themselves). Give readouts and the function's name `"pin": true` so they stay put on the card while the view moves.
- Put labels in empty space, away from the axes and the curve. Two labels never touch: a side's length sits outside the shape at the middle of that side, a height's label beside its dashed line, away from the others.
- A graph may set `"stretch": true` on the figure: x and y get their own scales so the view fills the card, and a steep curve shows as a bowl instead of a spike. Then give the y axis its own `ystep` and `yevery`. Never stretch geometry.

### Paths and polar curves

Not every curve is y = f(x). A `plot` also takes a path, `{ "x": ..., "y": ... }`, or a polar curve, `{ "r": ... }`, each written in `t`. A point placed at a `t` glides along it, and `upto` traces the curve as the point goes. This shot draws a rose with four petals. The dashed ray faces the angle, and the arm shows where a negative `r` puts the point: behind.

```json
{ "figure": { "view": [-3.75, -3.75, 3.75, 3.75],
  "points": { "O": [0, 0], "P": { "on": "rose", "t": 0 }, "F": { "on": "rim", "deg": 0 }, "R": [2.3, 3.4] },
  "parts": [
    { "id": "ax", "axes": "polar", "r": 3, "step": 1, "start": true },
    { "id": "rim", "circle": "O", "r": 3 },
    { "id": "rose", "plot": { "r": "3sin(2t)" }, "upto": "P", "ink": "accent", "start": true },
    { "id": "face", "seg": ["O", "F"], "ink": "blue", "dash": true, "start": true },
    { "id": "arm", "seg": ["O", "P"], "ink": "warm", "w": 8, "start": true },
    { "id": "now", "label": "\\cw{r=@r}", "at": "R", "of": "P", "dir": "e", "far": 0, "start": true } ] },
  "beats": [ { "say": "Now r is negative. I face this way, but I walk backward.", "do": [
    { "do": "glide", "point": "F", "deg": 135, "at": "negative", "dur": 2.4 },
    { "do": "glide", "point": "P", "t": "3pi/4", "at": "negative", "dur": 2.4 } ] } ] }
```

- A path needs `from` and `to`, its first and last `t`: `{ "id": "c", "plot": { "x": "3cos(t)-1", "y": "3sin(t)+2" }, "from": 0, "to": "2pi" }`. Ellipses, sideways parabolas (`"x": "t^2"`, `"y": "t"`) and hyperbolas (`"x": "4/cos(t)"`, `"y": "3tan(t)"`) are paths. A polar curve makes one turn, 0 to 2π, unless you say otherwise.
- `t` is in radians. Wherever a `t` goes you may write a constant: `"2pi"`, `"3pi/4"`. In an expression put a function's input in parentheses, `sin(2t)`, and write a square as `(sin(t))^2`. A polar curve may say `theta` for `t`.
- The curve is drawn from `from` toward `to`, so `from` may be the larger. A point's `t` stays between them.
- Two points on two curves glided on one word for the same `dur` stay in step. A point straight below another on the line y = -4 rides `{ "x": "t", "y": "-4" }`.
- `"axes": "polar"` draws the grid out to `r`: circles every `step`, numbers every `every`, rays every `rays` degrees (30), names every `rayEvery`, in radians or `"angles": "deg"` or `"none"`. Its center is the origin, and every curve in the shot shares it. Leave room for the names: a `view` about a quarter wider than the outer circle, or none at all. A corner of the card is free for a reading.
- Readings in a label: `@t` (where the point is in `t`), `@r` (its polar r, sign included), `@deg` (its angle), beside `@x` and `@y`. They show one decimal while they run and settle on the value, to two.

**A circle through a point.** Give a `circle` `"through": "F"` instead of `r`: its radius is the distance to F and changes as either point moves, and `@r` with `"of"` the circle's id reads it. Center it on a point of a parabola, through the focus, and it touches the directrix all the way along.

**Part of a circle.** `"arc": [30, 120]` keeps the piece from 30 to 120 degrees, counterclockwise from three o'clock. An end may be a point the arc runs toward: `"arc": ["A", "B"]`, or `[0, "Q"]` with Q turning on that circle. `draw` swings it like a compass: `{ "id": "k", "circle": "A", "through": "B", "arc": [40, 80] }`. An arc has no fill; `sweep` fills a sector.

`film/fixtures/param-plot/` holds three short examples: this rose, a point tested against a focus and directrix, and a path turned into its equation.

### A line that slides and tilts

In `y = mx + b`, `b` says where the line starts and `m` how steeply it climbs. Show that by moving the line and letting the two numbers read themselves: slide it and only `b` counts; tilt it about its start and only `m` counts.

```json
{ "figure": { "stretch": true, "view": [-0.62, -2.6, 4.9, 21.3],
  "points": { "S": [0, 4], "E": [4, 16], "C": [1, 4], "T": [1, 7], "RM": [0.4, 19.3], "RB": [0.4, 17.1] },
  "parts": [
    { "id": "ax", "axes": true, "step": 1, "every": 1, "ystep": 1, "yevery": 2, "xrange": [0, 4.85], "yrange": [0, 19.6], "start": true },
    { "id": "line", "seg": ["S", "E"], "ink": "accent", "w": 7, "start": true },
    { "id": "run", "seg": ["S", "C"], "ink": "blue", "w": 6, "start": true }, { "id": "rise", "seg": ["C", "T"], "ink": "warm", "w": 6, "start": true },
    { "id": "dS", "dot": "S", "ink": "gold", "r": 14, "start": true },
    { "id": "rm", "label": "\\cw{m=@m}", "at": "RM", "of": "line", "dir": "e", "far": 0, "size": "l", "start": true },
    { "id": "rb", "label": "\\cg{b=@b}", "at": "RB", "of": "line", "dir": "e", "far": 0, "size": "l", "start": true } ] },
  "beats": [
    { "say": "Start with seven, and the line slides up. Only b changes.", "do": [
      { "do": "move", "points": { "S": [0, 7], "C": [1, 7], "T": [1, 10], "E": [4, 19] }, "at": "slides", "dur": 1.6 } ] },
    { "say": "Back to four, and a slower step. The line tilts about its start. Only m changes.", "do": [
      { "do": "move", "points": { "S": [0, 4], "C": [1, 4], "T": [1, 7], "E": [4, 16] }, "at": "Back" },
      { "do": "move", "points": { "T": [1, 5], "E": [4, 8] }, "at": "tilts", "dur": 1.6 } ] } ] }
```

- The line is a `seg` between two points, with no `extend`: give it the ends you want and keep every position it will take inside the `view`, because the shot is framed once for everything it draws.
- To slide, move both ends by the same amount. To tilt about the start, leave the start where it is and move the other end. Points moved in one `move` ease together, so the line stays straight on the way.
- `@m` and `@b` follow `move`. They do not follow `slide` or `turn`, which carry a drawing without changing its points.
- A step drawn on the line (a run of 1, then the rise) moves with the same `move`: its corner and top are points too. A readout placed beside a short rise will sit on the next tread; hide it while the slope is small.
- Give `m` and `b` one colour each and use the same colours in the equation on the board.

`linear-initial-value-meaning--sk` is the reference: columns of "start plus steps" whose tops make the line, then a staircase under the line that slides (only `b` counts) and tilts (only `m` counts, down to a negative rate).

### A table beside its graph

A function shown two ways is one figure: the table to the left of the y axis, the graph to the right, with `xrange` and `yrange` keeping the axes off the table. On a stretched graph each side of a cell maps on its own axis's scale, so give `cell` in the figure's units and the numbers keep their size.

```json
{ "figure": { "stretch": true, "view": [-6.9, -2, 6.4, 15.2],
  "points": { "TL": [-5.5, 12.6], "F1": { "anchor": ["t", "right:2"] }, "A1": [1, 3] },
  "parts": [
    { "id": "ax", "axes": true, "step": 1, "every": 1, "ystep": 1, "yevery": 2, "xrange": [0, 5.7], "yrange": [0, 13.2], "start": true },
    { "id": "t", "table": true, "at": "TL", "corner": "$x$", "head": ["$y$"], "rows": [{ "label": "0", "cells": ["1"] }, { "label": "1", "cells": ["3"] }], "cell": [1.5, 2], "size": "m" },
    { "id": "fA1", "dot": "F1", "ink": "violet", "r": 12 } ] },
  "beats": [ { "say": "Each row is a point.", "do": [
    { "do": "show", "target": "fA1", "at": "row" }, { "do": "move", "points": { "F1": "A1" }, "at": "row", "dur": 1.2 } ] } ] }
```

- A point on a table's anchor (`right:2`, the middle of row 2's right edge) can be moved: it leaves from the table and lands on the graph. One `move` per row, on successive words, sends the rows across one after another.
- Changes between rows go beside them on points `{ "mid": [...] }` of two `left:` or `right:` anchors: the change in x on the left (blue), the change in y on the right (rust), so "x goes up two, y goes up four" is read straight off the table.
- A start the table hides is a row whose cells wait for `show` (its grid is drawn from the first cell, so its place is kept).

A table and a graph share one card, so keep both large: few rows (the cells hold numerals at `size` m), a graph with a short range and large axis numbers (`"size": "l"`, numbers every third unit), single-number change labels at `size` l, and step labels at `size` l. Keep change labels and axis titles clear of the axis numbers (titles at `far` about 2); the numbers stay put and the label is the one pushed.

When the table and the graph are two different functions, a viewer must never read the graph as the table's picture:

- Name both the same way, each in its own colour: "Function A" over the table, "Function B" over the graph. Say it as the picture appears ("Function A is a table, and Function B is a graph.").
- Everything of a function wears its colour: the table's grid (`ink`), its change labels, its points, line, start and step, and its results on the board (`\cv{2}`, `\ca{-3}`).
- A dashed line between them keeps them apart until the table's rows fly onto the graph; hide it as they fly.
- Once both lines share the axes, cut to a figure of the graph alone, so the comparison fills the card, with each name beside its own line.

`compare-function-rates--sk` is the reference: a taxi's table, graph, equation and words holding one start and one step; then Function A (a violet table) and Function B (a teal falling graph) on one card split by a dashed line, A's hidden start walked back, A's rows flown onto B's axes, and the two lines alone on a full card so both starts and both steps stand side by side; and, in the learner's closing turn, a rule whose steps grow, so its third point leaves the line.

Figure actions:

| Action | Does |
|---|---|
| `{"do":"show","target":"id"}` / `hide` | Fade |
| `{"do":"draw","target":"id"}` | Draw a stroke from its start |
| `{"do":"highlight","target":"id"}` | Emphasize until the beat ends |
| `{"do":"tint","target":"id","fill":"gold-fill"}` | Colour that stays: grid or table cells, or a filled shape |
| `{"do":"dim","target":"id"}` | Set back for good, still readable; `show` restores it |
| `{"do":"move","points":{"A":[-2,7]}}` | Move points; every shape built on them follows. This is how a figure changes shape and proves something holds for every case. A point can also move to another point's name, or into `{"cell":[grid, n]}`. |
| `{"do":"glide","point":"P","x":2.5}` | Slide a point along its graph (`"t": "pi/2"` on a path or a polar curve, `deg` on a circle) |
| `{"do":"turn","target":"t","about":"N","deg":180}` | Rotate about a point, lifted off the page |
| `{"do":"flip","target":"t","over":["P","Q"]}` | Turn over across a line |
| `{"do":"slide","target":"t","by":[4,14]}` | Translate |
| `{"do":"send","target":"p.a","to":"p.slot.1"}` | A card goes to a slot; `swap` exchanges two; `strike` rules one out |
| `{"do":"view","to":[-8,-8,8,8]}` | Push in or pull back, on purpose |

`target` may be a list. Leave `dur` out unless a motion needs more room.

`highlight` holds through the beat unless `until` names the spoken word where it starts easing out, using the same word matching as `at`. Use `untilNth` to select a repeated word's occurrence, counting from 1 just like `nth`; a missing word or a release before the start is an error. For “The radius is five. The height is twelve,” use `{"do":"highlight","target":"radius","at":"radius","until":"height"}`.

A highlight turns the part gold. When its colour carries meaning, choose the ink and how long it stays:

| Field | Does |
|---|---|
| `"ink": "own"` | Keeps the part's own colour; the light only thickens or grows it |
| `"ink": "warm"` | Lights the part in that ink (any ink a part can have) |
| `"hold": "shot"` | Stays lit to the end of the shot |
| `"hold": 2` | Stays lit through two more beats |

`{"do":"highlight","target":"rise","ink":"warm","hold":"shot","at":"height"}` gives a side its colour as it is named, and it keeps it. Ink recolours lines, dots, outlines, table cells and blocks. Labels, things, bars, tapes and shapes with no outline keep their own colours, and an `ink` aimed only at those is an error. A held shape with an outline stays thick but does not grow, so a label that arrives beside it later moves nothing. `hold` and `until` do not go together. Neither field works inside `scene` actions: there, `fill` with an `ink` or a `fill` changes a colour for the rest of the shot. The film needs no newer player: an older one lights the part gold until its beat ends.

### Pairs, and things that travel to a label

Comparing two groups is pairing: every bear gets one balloon, and whatever is left over says which group has more. Make the pair something a child can see.

**A line between two things.** A `seg` may name things as its ends. It follows them wherever they are sent, and things paint over it, so it reads as a string from one to the other. `draw` it on the word that makes the pair.

```json
{ "figure": {
    "view": [0, 0, 9.6, 9.1],
    "points": { "B": [0, 2.5], "H": [0, 6.1], "S": [0.3, 9] },
    "parts": [
      { "id": "s1", "seg": ["sky1", "bear1"], "ink": "muted", "w": 4 },
      { "id": "s2", "seg": ["sky2", "bear2"], "ink": "muted", "w": 4 },
      { "id": "bear", "things": "bear", "n": 3, "at": "B", "start": true },
      { "id": "held", "things": "balloon", "n": 0, "slots": 3, "at": "H" },
      { "id": "sky", "things": "balloon", "n": 2, "at": "S", "arrange": "scatter", "perRow": 3, "start": true }
    ] },
  "beats": [
    { "say": "One for you. One for you.", "do": [
      { "do": "send", "target": "sky1", "to": "held", "at": "One" }, { "do": "draw", "target": "s1", "at": "you" },
      { "do": "send", "target": "sky2", "to": "held", "at": "One", "nth": 2 }, { "do": "draw", "target": "s2", "at": "you", "nth": 2 } ] },
    { "say": "One bear has no balloon.", "do": [ { "do": "highlight", "target": "bear3", "at": "One" } ] }
  ] }
```

- Put the partner group's places (`held`) straight above or below the group that stays (`bear`), with the same `size`: the first thing sent lands by the first bear, the second by the second, and the one with no partner is plain to see.
- List the `seg` parts before the things. A segment keeps the names it was given: `["sky1", "bear1"]` still joins that balloon and that bear after the balloon has moved to `held`.
- Counters pair the same way: a `seg` between two counters (`["c1", "q1"]`) follows a counter that is moved into another grid's cell. A hidden grid (no `start`) with wide cells is a spread-out row; `move` its counters into a grid with narrow cells to slide them together.

**A label that travels.** A label rides whatever its `at` names: a point that is moved, or a thing that is sent. Give a travelling label `"flies": true`. In flight it passes over the labels in its way; without it, a label crossed in mid-flight is pushed aside and stays aside for the whole shot. Where a flying label comes to rest it is kept clear of the others, as any label is.

```
{ "id": "mA", "label": "\\text{A}", "at": "MA", "dir": "c", "size": "l", "flies": true }
{ "do": "show", "target": "mA", "at": "four" }, { "do": "move", "points": { "MA": [5.25, 2.75] }, "at": "four" }
```

This is how a group's letter leaves its group and lands on its count on a number path (a `grid` of `[n, 1]` cells with a numeral in each). `compare-groups--sk` uses all three: balloons handed to bears, a spread-out row slid together and paired, and four groups' letters flown to a number path.

## Make it show why

Prefer motion that proves over a static picture with words beside it. A half turn that fits two pieces together, a flip that lands on its own outline, a slide that keeps a length, a morph that keeps a sum. Draw figures true to scale whenever numbers are given: if the angle is 70 degrees, draw 70 degrees.

## Check your own work

1. Every number on screen and in `say` is correct. Recompute them. The answer matches `facts.ts`. `--dry` also checks the board itself: every line of plain numbers must be true, and every line of a worked example must hold for that example's answer.
2. What is said and what is shown agree at each moment.
3. The notation matches the problem.
4. Every kind of problem in `facts.ts` is worked once, on its own screen; nothing is recited to "cover" a variant.
5. `--check` prints nothing.
6. You read the gold lesson closest to yours (see "The shape that works"): it is the standard.
