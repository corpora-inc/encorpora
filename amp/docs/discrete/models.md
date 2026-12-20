# Discrete mathematics performance tasks · Modeling and patterns

Use any task on its own to check how a learner sets up a problem, explains a decision or justifies a rule. Give the learner the prompt and keep the corresponding teaching note for discussion. Accept equivalent reasoning, including a diagram or a clearly labeled table.

The identifiers refer to [Florida Discrete Mathematics Honors](https://cdn.fldoe.org/core/fileparse.php/7576/urlt/Discrete-Math-Honors.pdf). These are original practice tasks.

## Learner prompts

### MA.912.AR.9.6 · A shipment with two limits

A shelter orders exactly 24 blankets. A light blanket costs 8 dollars and weighs 1 kg. A heavy blanket costs 14 dollars and weighs 3 kg. The shelter can spend at most 258 dollars. The shipment can weigh at most 44 kg.

Choose two variables. Write a system that describes every possible order. A volunteer suggests buying 11 heavy blankets and filling the rest of the order with light ones. Does the order work? Find the largest possible number of heavy blankets. Show why one more cannot fit.

### MA.912.AR.9.8 · Whole items in a workshop

A workshop has 13 boards and 10 hours of machine time. Each stool uses 2 boards and 1 hour and earns 7 dollars of profit. Each shelf uses 1 board and 2 hours and earns 5 dollars. Only finished items earn money.

Write the constraints and profit rule. On a graph, shade all the points allowed if fractions of an item were possible. Find the best point in that region. Then find the most profitable whole-item plan and prove that no other whole-item plan earns more.

### MA.912.AR.10.1 · Sizing the rows

A theater adds the same number of seats from each row to the next. Row 4 has 26 seats and row 10 has 44 seats. Write a rule for the number of seats in any row, starting with row 1. Find the first row with at least 60 seats. Explain what happens if the theater has only 15 rows.

### MA.912.AR.10.2 · Repeated filtering

A tank initially contains 200 grams of dye. Each complete filtration pass removes 20 percent of the dye present at the beginning of that pass. No dye is added.

Write a rule for the amount left after any whole number of passes. A technician predicts that five passes remove all the dye. Check the prediction and determine the first pass that leaves less than 70 grams. A calculator is allowed.

### MA.912.AR.10.5 · Two rules for one pattern

A printed border is made of identical square frames in a row. Each frame has one stick on each side. Neighboring frames share their common side. The border starts with one frame.

Let $f(n)$ count the sticks in a border of $n$ frames. Sketch the first three borders. Write one rule for adding a frame to a finished border and another that gives the total directly from $n$. Explain why both rules count the same sticks for every positive whole number $n$.

### MA.912.AR.10.6 · Which readings exist?

A machine starts with 73 labels and uses 8 for each complete box. It stops when it cannot finish another box. A display records the initial supply and the supply after each complete box.

One display uses $f(n)=73-8n$, where $n$ is the number of completed boxes. A second display labels its first reading $g(1)=73$ and uses $g(k)=g(k-1)-8$ for every later reading.

List all possible input values for each display. Do the two displays show the same final supply? Explain why an input of 2.5 is invalid even though the first rule gives a positive number.

### MA.912.GR.2.4 · An endless checkerboard

Draw a patch of a plane covered by equal square tiles colored alternately black and white in both directions. Imagine the pattern continuing forever. A symmetry must match the tile edges and colors. The order of a motion is the least positive number of repetitions that returns **every point** to its original position, if such a number exists.

For each motion, decide whether it is a symmetry. For every symmetry, give its order and justify it.

- A quarter turn about the center of a black tile
- A quarter turn about a corner shared by four tiles
- A reflection across a horizontal line through the centers of a row of tiles
- A slide one tile to the right
- A slide one tile to the right and one tile up

Find the shortest positive horizontal slide that preserves the tiling.

### MA.912.LT.1.1 · A floor with no cut tiles

A rectangular floor measures 252 cm by 198 cm. Cover it with identical square tiles arranged in rows parallel to the walls. Use no gaps or cuts.

Find the largest possible tile side in whole centimeters. Record a repeated procedure for finding it. Explain why replacing a pair of lengths by smaller lengths in your procedure preserves all common divisors, and why your procedure stops. How many tiles are needed?

### MA.912.LT.1.2 · A triangular cutout

Start with a solid triangular sheet of area 256 square centimeters. Call this stage zero. In each round, join the midpoints of the three sides of every solid triangle. Remove the middle triangle and keep the three corner triangles. Count each removed triangle as one cutout.

Sketch the first two rounds. Let $H(n)$ count all cutouts made through round $n$. Give a starting value, a rule using the previous total and a formula using only $n$. Explain the connection between the two rules. After four rounds, how many cutouts have been made and how much area remains?

## Teaching notes and criteria

### MA.912.AR.9.6 · A shipment with two limits

Let $x$ count light blankets and $y$ count heavy ones. Both must be nonnegative integers.

$$
x+y=24,\qquad 8x+14y\le258,\qquad x+3y\le44
$$

The proposed 13 light and 11 heavy blankets cost exactly 258 dollars but weigh 46 kg. Replacing $x$ by $24-y$ gives a cost of $192+6y$ and a weight of $24+2y$. The budget allows 11 heavy blankets. The weight limit allows only 10. The order with 14 light and 10 heavy blankets costs 252 dollars and weighs 44 kg.

**Criterion.** The learner models all three conditions, identifies the failed condition and verifies a feasible order at the limiting value.

### MA.912.AR.9.8 · Whole items in a workshop

Let $x$ count stools and $y$ count shelves. For $x,y\ge0$, the resource limits are $2x+y\le13$ and $x+2y\le10$. Maximize $P=7x+5y$.

The continuous region has corners $(0,0)$, $(13/2,0)$, $(16/3,7/3)$ and $(0,5)$. Three times the board constraint plus the time constraint gives $7x+5y\le49$. The intersection $(16/3,7/3)$ meets both limits exactly, so it earns the continuous maximum of 49 dollars.

For a fixed whole number of stools, more shelves always increase profit. Test the greatest whole shelf count that fits each possible stool count.

| Stools | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Most shelves | 5 | 4 | 4 | 3 | 3 | 2 | 1 |
| Profit in dollars | 25 | 27 | 34 | 36 | 43 | 45 | 47 |

Six stools and one shelf earn **47 dollars**. Seven stools would need 14 boards. Simply rounding the continuous solution to five stools and two shelves earns only 45 dollars.

**Criterion.** The learner models and graphs both limits, justifies the continuous optimum and proves the best whole-item plan by exhausting possibilities or giving a valid upper bound it attains.

### MA.912.AR.10.1 · Sizing the rows

There are six jumps between rows 4 and 10. Each adds $(44-26)/6=3$ seats. Going back three jumps gives 17 seats in row 1, so $f(n)=17+3(n-1)$. Row 15 has 59 seats and row 16 has 62. The first qualifying row is 16 if it exists. A 15-row theater has no qualifying row.

**Criterion.** The learner recovers the constant difference, checks the two rows around the threshold and respects the actual number of rows.

### MA.912.AR.10.2 · Repeated filtering

Each pass leaves 80 percent of the previous amount. The amount after $n$ passes is $200(0.8)^n$ grams for whole $n\ge0$. Four passes leave 81.92 grams. Five leave 65.536 grams. The amount decreases with each pass, so pass five is the first below 70 grams. It does not reach zero. Each removal uses a smaller starting amount.

**Criterion.** The learner uses the fraction retained, distinguishes multiplicative change from a fixed subtraction and checks consecutive values around the threshold.

### MA.912.AR.10.5 · Two rules for one pattern

The first three borders use 4, 7 and 10 sticks. Each new frame shares one side and needs three new sticks. Thus $f(1)=4$ and $f(n)=f(n-1)+3$ for integers $n\ge2$. The border has $n$ top sticks, $n$ bottom sticks and $n+1$ vertical sticks. This gives $f(n)=3n+1$, the same as $4+3(n-1)$.

**Criterion.** The learner includes a starting value, specifies both rules in function notation and accounts for the shared sides in a general argument.

### MA.912.AR.10.6 · Which readings exist?

Nine boxes use 72 labels. A tenth would require 80. The inputs of $f$ are $0,1,\ldots,9$. The inputs of $g$ are $1,2,\ldots,10$. Each has ten readings, with $g(k)=f(k-1)$ and $g(10)=f(9)=1$. The input 2.5 describes neither the starting state nor a whole number of completed boxes.

**Criterion.** The learner explains both endpoints for each domain and excludes fractional inputs on contextual grounds.

### MA.912.GR.2.4 · An endless checkerboard

A quarter turn about a tile center preserves the pattern. A tile displaced by $a$ columns and $b$ rows moves to displacement $(-b,a)$ under a counterclockwise turn. Its color is preserved because $a+b$ and $a-b$ differ by an even number. Four quarter turns return each point, so the order is 4.

A quarter turn about a shared corner takes a black tile to an adjacent white tile. It fails the color test. A reflection across a row of centers swaps rows the same distance above and below the line. They have matching colors, and two reflections restore every point. Its order is 2.

A one-tile horizontal slide swaps colors. A two-tile horizontal slide is the shortest positive horizontal symmetry because a slide must align the grid lines. Moving one tile right and one tile up swaps colors twice, so the diagonal slide also works. Both nonzero slides have infinite order. Repeating either slide moves a marked point farther from its starting place.

**Criterion.** The learner distinguishes matching colors from matching edges, uses the center of rotation and distinguishes a pattern repeating from every point returning.

### MA.912.LT.1.1 · A floor with no cut tiles

The tile side must divide both dimensions. Repeated division gives

$$
252=198+54,\quad 198=3\cdot54+36,\quad 54=36+18,\quad 36=2\cdot18
$$

If $a=qb+r$, every divisor of both $a$ and $b$ divides $r=a-qb$. Conversely, every divisor of both $b$ and $r$ divides $a$. The positive remainders strictly decrease until a remainder is zero. The greatest common divisor is the last nonzero divisor, 18. The floor takes $14\cdot11=154$ tiles.

**Criterion.** The learner explains both directions of divisor preservation, gives a reason for stopping and connects the final divisor to tile size and count.

### MA.912.LT.1.2 · A triangular cutout

The first two rounds give 1 and 4 cutouts in total. The central cutout is surrounded by three smaller copies of the preceding stage. Thus $H(0)=0$ and $H(n)=1+3H(n-1)$ for integers $n\ge1$. The quantity $2H(n)+1$ starts at 1 and triples each round. Therefore $H(n)=(3^n-1)/2$ and $H(4)=40$.

The four smaller triangles in each cut have equal area. Three survive, so the remaining area is $256(3/4)^4=81$ square centimeters.

**Criterion.** The learner justifies the starting condition and both equivalent rules, then tracks the area separately from the increasing number of cutouts.
