"""Mechanics-only workspace instructions, independent of the director brief."""
KIT = '''# Screenplay mechanics

Write screenplay.json. schema.ts defines the exact JSON fields, figure components,
action names and target syntax. It is documentation, not a file to execute.
The root has id, title, optional seed, cast, and shots. Each shot has an optional
figure and beats. Each beat has speaker, say, optional pause, and a do action array.
Use cast {"teacher": {}, "learner": {}} and explicitly name a speaker on each beat.
Both roles speak. Production binds the voices; do not supply voice IDs or names.
Write spoken math as words in say; use TeX in tex fields and $math$ in prose fields.
A letter that is spoken by its name is marked in say: "Find *x*", "point *A*". The
marks tell the voice to say the letter; they never show on screen.

A figure can be {"example": true}, using the app's written-lesson example for the
root seed (default "film"), any app figure with your own data ({"scene": ...}, see
"App figures" below), or a custom geometry object with points and parts.
Custom points use mathematical coordinates. Parts have IDs. Parts with start:true
are initially visible; other parts appear with show/draw actions. Actions target
these IDs. The schema documents grids, counters, blocks, bars, tapes, tables, mosaics,
segments, polygons, circles, vectors, plots, axes, labels and their actions.
A network part draws dots joined by links (graphs, trees, inputs to outputs):
{"id":"g","network":{"A":[-6,0],"B":[0,4],"C":[0,-4],"D":[6,0]},
 "links":[["A","B",2],["B","D",6],["A","C",6],["C","D",4]],"start":true}
network is placed dots as above, a list (a ring; hub adds a middle dot), a list of
lists (columns, with heads), or "tree" with branches [2,2,2] (dots root, 1, 2, 11, 12;
more {"11":2} splits a leaf later). links also takes "ring", "hub" and "all". arrows:true
makes links one-way. Names: g.A, g.AB (g.20-27 when a name is not one letter), g.from.A,
g.level.2, g.dots, g.links. These looks last: take a link (thick), skip a link (faint),
tint a dot or a region (fill), reverse arrows, and walk a marker along a path:
{"do":"take","target":"g.AB","at":"two"}  {"do":"skip","target":"g.AC","at":"loop"}
{"do":"tint","target":"g.A","fill":"accent-fill","at":"start"}
{"do":"walk","target":"g","path":["A","B","D"],"at":"walk"}
draw g.from.11 grows a leaf's branches. Limits: 32 dots, 45 links, 16 dots across.
A label beside a dot sits at a point {"anchor":["g","by:A"]}, dir "c". A weight is a
label, not a length to scale. For a large case, draw a small one and count on the board.
Available example-figure part names are in each problem type in facts.json. Components and their
implementation are readable in runtime/amp/film; schema.ts is the JSON contract.

Numbered cells: a grid writes in its own cells, and tint is colour that stays.
  part:    {"id":"s","grid":[8,3],"at":"T","cells":{"from":51,"to":73},"start":true}
  actions: {"do":"tint","target":["s.6","s.14"],"fill":"gold-fill","at":"eight"}
           {"do":"dim","target":["s.1-5","s.7-13"],"at":"rest"}
           {"do":"given","target":"s.9-16","at":"half"}
cells may also be a list of texts, row by row. A cell is named by its place, not its
number (s.6 holds 56): s.6, s.8-14, s.row.2, s.col.3, s.cells. "later":true leaves the
cells empty until show s.6; fills lists starting colours. tint lasts until the next tint
("none" removes it) and also works on table cells (t.row.1) and on a whole poly, circle,
angle or sweep; highlight is only for a moment. dim sets something back for good. given
frames a run of cells and dims the rest; the next given slides the frame (binary search),
and target "s" releases it. Keep cells large: about 10 columns of two-digit numbers.

A solid part draws a prism, pyramid, cylinder, cone, double-cone, sphere or hemisphere
from its true dimensions (w,d,h or r,h; "area" of the base may replace w or r). Never
build ellipses by hand. Two solids in one figure share one scale:
{"id":"p","solid":"pyramid","at":"P","area":54,"h":6,"dims":{"h":"6","tip":"@t"},"later":["tip"],
 "slice":{"beside":"Q","tex":"@A"},"start":true}
{"do":"slice","target":"p","h":2,"at":"Cut"}   cuts it and lays the slice flat at Q, to scale
slice again to move the plane; "deg":45 tilts it (its angle with the axis; 90 is level).
{"do":"partition","target":"c","into":20} layers (a box also takes [3,3,3]);
{"do":"lean","target":"c","by":4} pushes the top sideways, layers and heights unchanged;
{"do":"fill","target":"k","to":41} pours to a height, or "share":0.33 of the volume.
dims labels: r, dia, w, d, h, slant, cut, tip, level. Live numbers in them: @h cut height,
@t to the tip, @r, @w, @A slice area, @p area over pi, @l level, @v volume, @b angle.
Conic sections: a double-cone with "alpha":39 (side to axis), beside a second one with
"side":true, whose dims alpha and beta show the true angles; slice both together, near
the tip. Also "tip":"down" (a cup), "bore":"cone" (cylinder minus cone), names p.base,
p.top, p.side, p.layer.3, p.slice, p.flat, p.above. Stack: a point {"anchor":["b","top"]}.

Matrices: list them and the kit lays them out ("points": {}, no view).
  parts:   {"id":"A","matrix":[["4","-8"],["-3","9"]],"name":"A","start":true},
           {"id":"X","matrix":[["0"],["-1"]],"name":"X","start":true},
           {"id":"AX","matrix":{"of":["A","X"]},"start":true}
  actions: {"do":"multiply","target":["A.row.1","X.col.1"],"into":"AX.1.1","at":"row",
            "products":["zero","eight"],"sum":"makes"}
A row lifts, stands against the column, the products appear on their words and the sum
lands in its entry; the kit computes them all and its product's entries wait for it. Give
the beat a pause of about 1.5 for the landing. "cross":true on the product sets it where
rows cross columns. Names: A.1.2 (row, column), A.row.1, A.col.2, A.main, A.off (the
diagonals), A.entries, for show, highlight, tint, dim and given. multiply
["A.main","A.off"] is a 2 by 2 determinant; swap "A.main", negate "A.off" and divide "A"
by "4" make an inverse. later:true keeps entries back until
{"do":"send","target":"e1","to":["A.row.1","B.1.1"]} flies the coefficients and the
constant in from the board line written with id e1 (unknowns on the left). Also op ("="),
rows and cols (names), brackets (round, bars), line (2 puts one below).

Cards: sentences that wrap and move into numbered places (order a proof, match a reason).
  part:    {"id":"p","cards":{"a":{"tag":"5","text":"Take a multiple $x$ of 9."},"b":"Write $x=9m$."},"start":true}
  actions: {"do":"send","target":"p.b","to":"p.slot.1","at":"first"}
           {"do":"swap","target":["p.a","p.b"],"at":"trade"}
           {"do":"strike","target":"p.a","at":"wrong"}
As written, that is a list to put in order: a card sent to a slot moves the others along.
"slots":4 gives empty slots and a tray for the cards; "slots":["$1+1$","$2+2$"] prints
something in each row to match; "reasons":true adds p.reason.1 beside p.slot.1; "heads"
names the columns. Send to p.slot.2, p.slots (next free) or p.tray. A struck card stays
struck. No points or view are needed: the kit sizes the type and arranges the cards.
About eight short cards fit with a tray, six of two lines in a list.

Sets: two or three circles, each member in its region, or only how many, to scale.
  part:    {"id":"v","sets":["A","B"],"members":{"from":7,"to":15},"counts":true,"start":true}
  actions: {"do":"send","target":["v.8","v.9"],"to":"v.A","at":"eight"}
           {"do":"tint","target":"v.union","fill":"gold-fill","at":"either"}
           {"do":"move","target":"v.A","to":"inside","at":"subset"}
Members wait under the box; "holds":{"A":["8"],"neither":["7"]} starts them in place. A
member sent to v.A and then v.B is in both. Regions: v.A, v.both, v.neither, v.only.A,
v.union, v.not.A. "counts" writes how many are in each. A circle moves to "overlap",
"apart" or "inside". With "sizes":{"A":47,"B":48},"total":71 instead of members, circles
are drawn to scale and {"do":"move","target":"v","both":24} slides them; the total stays.
No points or view are needed.

Work-column actions include problem, write, text, term, stack, column, answer,
clear, overview and recap. clear starts a new work column; overview can display
the columns. An action's at field matches a word in that beat's say; nth selects
an occurrence. Omit timing fields to use defaults. Geometry resets for each shot.
highlight can release on a spoken word with until; untilNth selects its occurrence
just as nth does for at. The word must exist in the same beat and not precede the
start. For example: {"do":"highlight","target":"radius","at":"radius","until":"height"}.
Without until, it holds through the beat. A highlight inside scene.actions uses
the enclosing scene action's start and holds until the next scene action unless
its own until specifies a release word.

On a custom geometry figure a highlight turns the part gold. When its colour carries
meaning, say so: "ink":"own" keeps the part's colour and only thickens or grows it, and
"ink":"warm" (or accent, blue, violet, gold, ink, muted, wood, paper) lights it in that ink.
"hold":"shot" keeps it lit to the end of the shot, "hold":2 through two more beats
(not together with until). So a side can take its colour as it is named and keep it:
{"do":"highlight","target":"rise","ink":"warm","hold":"shot","at":"height"}.
Ink recolours lines, dots, outlines, table cells and blocks. Labels, things, bars, tapes and
shapes with no outline keep their own colours. ink and hold are not for highlights
inside scene.actions; there, fill changes a colour and it stays.

## Paths, polar curves and growing circles

plot takes "x^2-3" (y from x), a path {"x":"3cos(t)-1","y":"3sin(t)+2"} with from and to,
or a polar curve {"r":"6-4sin(t)"} (one turn by default). t is in radians; "2pi" and
"pi/6" may be written for any t. Write sin(2t) with parentheses. A point
{"on":"c","t":0} sits on it, glide moves it by t, and "upto" traces the curve behind it.
"axes":"polar" draws circles out to r and named rays about the origin ("angles":"deg"
for degrees). Labels read @t, @r, @deg, @x, @y of a point ("of").
A circle takes "through":"F" instead of r: its radius follows the point, and @r of the
circle's id reads it. "arc":[30,120] keeps part of a circle, counterclockwise in degrees;
an end may be a point's name. This shot passes the check:
```json
{ "figure": { "view": [-3.75, -3.75, 3.75, 3.75],
    "points": { "O": [0, 0], "P": { "on": "rose", "t": 0 }, "R": [2.3, 3.4] },
    "parts": [
      { "id": "ax", "axes": "polar", "r": 3, "step": 1, "start": true },
      { "id": "rose", "plot": { "r": "3sin(2t)" }, "upto": "P", "ink": "accent", "start": true },
      { "id": "arm", "seg": ["O", "P"], "ink": "warm", "w": 8, "start": true },
      { "id": "now", "label": "r=@r", "at": "R", "of": "P", "dir": "e", "far": 0, "start": true } ] },
  "beats": [
    { "speaker": "teacher", "say": "Turn to forty-five degrees, and r grows to three.", "do": [
      { "do": "glide", "point": "P", "t": "pi/4", "at": "Turn", "dur": 2.4 } ] },
    { "speaker": "teacher", "say": "Past ninety, r is negative, so the point is behind us.", "do": [
      { "do": "glide", "point": "P", "t": "3pi/4", "at": "Past", "dur": 3 } ] } ] }
```

## App figures

"figure": {"scene": {"v": 1, "elements": [...]}} draws any figure the app can draw, laid
out and labelled for you. Use one before placing points by hand. Elements by type:
- venn: two sets. Parts region.a, region.ab, region.b, region.none, count.a, set.0
- table: up to 6 columns and 8 rows, 16 characters a cell. Parts cell.0.1 (row, column,
  from 0). Declare highlight rows, columns or cells, then appear band.row.1 or mark.0.1
- tree: probability tree of one or two stages, up to 10 paths. Parts b1.0 (first-stage
  branch), b2.0.1 (second stage), leaf.0.1; b1 alone means every first-stage branch
- numberLine: marks, up to 12 hops, intervals. Parts mark.0, hop.0, interval.0
- graph: points, lines, curves, regions; scatter with a fit line and residuals. Parts
  point.0, line.0, curve.0, scatter.0, fit, residual.0
- isoSolid: unit cubes in layers (layer.0), boxes. solid: upright prism, cylinder,
  pyramid, cone, sphere, with no size labels, cuts or tilts. Parts top, side, face.1
- circle, segment, rect, polygon, text: networks, schedules, stacks. Name each one
  yourself: nodeA, edgeAB, costAB
Give each element an id; a part's name is id.part (t.cell.0.1), and naming the id reaches
all of it. The exact fields are in runtime/amp/src/math/scene (spec.ts and components/).
To list the parts of a shot saved as shot.json, run in runtime/amp:
npx tsx film/parts.ts <path to shot.json>. For the example figure they are in facts.json
under kit_figure.named_parts. The check reports a name that does not exist.

Drive the parts with {"do":"scene","at":"word","actions":[...]}. Inside it: trace draws a
line from its start; appear and disappear show and hide (there is no show); fill sets a
"fill" or a line's "ink" for the rest of the shot; highlight lights a part until the next
scene action; also move, morph and count. A part you trace or appear is hidden until then.
Limits: at most 64 elements; it cannot share a card with points and parts (use another
shot); view and the other figure actions do not work on it; leave out steps.

This shot passes the check. A dim link stays under each link, and a thick one is traced
over it when it is chosen:
```json
{ "figure": { "scene": { "v": 1, "elements": [
    { "type": "segment", "id": "edgeAB", "from": [0, 0], "to": [3, 4], "stroke": "axis", "width": 3 },
    { "type": "segment", "id": "edgeBC", "from": [3, 4], "to": [6, 0], "stroke": "axis", "width": 3 },
    { "type": "segment", "id": "edgeAC", "from": [0, 0], "to": [6, 0], "stroke": "axis", "width": 3 },
    { "type": "segment", "id": "keepAB", "from": [0, 0], "to": [3, 4], "stroke": "accent", "width": 7 },
    { "type": "text", "id": "costAB", "at": [1.5, 2], "text": "2", "size": "lg", "bold": true, "halo": true },
    { "type": "text", "id": "costBC", "at": [4.5, 2], "text": "6", "size": "lg", "bold": true, "halo": true },
    { "type": "text", "id": "costAC", "at": [3, 0], "text": "9", "size": "lg", "bold": true, "halo": true },
    { "type": "circle", "id": "nodeA", "center": [0, 0], "r": 0.5, "fill": "paper", "stroke": "ink", "width": 2.5 },
    { "type": "circle", "id": "nodeB", "center": [3, 4], "r": 0.5, "fill": "paper", "stroke": "ink", "width": 2.5 },
    { "type": "circle", "id": "nodeC", "center": [6, 0], "r": 0.5, "fill": "paper", "stroke": "ink", "width": 2.5 },
    { "type": "text", "id": "nameA", "at": [0, 0], "text": "A", "font": "sans", "bold": true, "align": [0, 0] },
    { "type": "text", "id": "nameB", "at": [3, 4], "text": "B", "font": "sans", "bold": true, "align": [0, 0] },
    { "type": "text", "id": "nameC", "at": [6, 0], "text": "C", "font": "sans", "bold": true, "align": [0, 0] } ] } },
  "beats": [
    { "speaker": "teacher", "say": "The cheapest link costs two. Take it.", "do": [
      { "do": "scene", "at": "cheapest", "actions": [ { "do": "highlight", "target": "costAB" } ] },
      { "do": "scene", "at": "Take", "actions": [ { "do": "trace", "target": "keepAB" },
        { "do": "fill", "target": "nodeA", "fill": "accent-fill" }, { "do": "fill", "target": "nodeB", "fill": "accent-fill" } ] } ] },
    { "speaker": "teacher", "say": "Nine is dearer than six, so skip it.", "do": [
      { "do": "scene", "at": "Nine", "actions": [ { "do": "highlight", "target": "edgeAC" } ] },
      { "do": "scene", "at": "skip", "actions": [ { "do": "fill", "target": "edgeAC", "ink": "grid" } ] } ] } ] }
```

## Tapes

A tape is amounts to scale: bars on one shared scale, cut into named pieces. Use it
for money, votes and other amounts that split, move, leave or meet a limit. Give
amounts only; the kit works out widths, totals and label places. Omit view and h.
{"figure":{"points":{"O":[0,0]},"parts":[{"id":"m","tape":"O","w":14,"unit":"$",
"totals":true,"start":true,"rows":[{"id":"pay","name":"Take-home pay","pieces":[
{"id":"all","n":2500}]}],"limits":[{"id":"cap","n":2000,"name":"cap"}]}]}}
{"do":"split","target":"m.pay.all","into":{"save":{"n":450,"name":"savings"},
"bills":{"n":1754,"name":"bills"},"left":{"n":"rest","name":"left over"}},"at":"Save"}
{"do":"partition","target":"m.pay.left","size":41,"name":"lessons","rest":"spare","at":"lessons"}
split amounts must add up to the piece; one may be "rest". partition takes size, or
into (a count). Also: send pieces with "to":"m.otherRow" (that row may start with
"pieces":[]); leave takes pieces out and the bar closes up; show m.cap brings in a
limit line; highlight takes m, m.pay (a row), m.pay.save (a piece). A piece keeps its
first name wherever it goes. tex on a piece replaces its amount ("19m", "?").
A piece or row with "start":false waits for its own show. To work on a piece too thin
to see, hang a second tape with its own scale at the point {"anchor":["m","foot"]}.
For a balance over time add "upright":true: the rows become columns on one floor. Give
the first its piece, leave the rest "pieces":[], then copy and grow (3 to 5 columns):
{"do":"copy","target":"b.now","to":"b.one","at":"next"} (also "times":3 for three copies)
{"do":"grow","target":"b.one","times":1.01,"as":"interest","name":"interest","at":"interest"}
{"do":"grow","target":"b.one","by":-476,"name":"paid","at":"payment"} (or "to": an amount)
A loss is cut from the top and leaves. Name pieces in one short word.

The files in references/ are approved screenplays supplied as format references
only, not a teaching template. Use the assigned film ID, never a reference ID.
Run the exact check command in prompt.txt. Read check.json and open the images
in storyboards/. Fix errors and repeat the check until it passes. The check uses
the kit and installed review player, with landscape and portrait storyboards.
Do not edit runtime files or the kit. Do not run voice or video rendering commands.
'''
