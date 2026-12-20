# Extension tasks

These written comparisons use selected goals from [North Carolina](https://www.dpi.nc.gov/documents/files/2019-ncscos-discrete-math/open) and [Virginia](https://www.doe.virginia.gov/home/showpublisheddocument/53455/638470379160900000). Try each before opening the worked arguments.

## Problems

### One network, three objectives · DCS.GT.2.2 and DCS.GT.2.4

The two-way costs are $AB=1$, $AC=5$, $AD=3$, $BC=2$, $BD=4$ and $CD=10$.

1. A tour visits each stop once and returns to the start. Start at $A$. Each time, choose the nearest unvisited stop. How much does this tour cost?
2. Try choosing links from cheapest to dearest. Never let a stop have more than two links or close a loop before it includes all four stops. Does this improve the tour?
3. List the tours starting at $A$, counting reversals once. Prove which tour is cheapest.
4. Connect all stops at minimum total cost, without requiring a tour. Use Kruskal’s rule, adding the cheapest link that avoids a cycle. Then use Prim’s rule, starting at $D$ and adding the cheapest link from the growing tree to a new stop. Compare the order of the links.

### Search or sort first? · DM.CM.1

A shelf holds catalog numbers 8, 3, 5, 1. Scan left to right, swapping adjacent entries whenever the left entry is greater. Repeat on the prefix that excludes the last entry of the previous pass. Stop when the prefix has one entry. Count comparisons and swaps.

A search compares its target with one entry at a time. For a sorted list, check the lower middle of the remaining entries and discard the half that cannot contain the target. Trace the search for 8. For repeated searches in the worst case, when can the comparison savings first outweigh the initial sorting work? Compare against scanning up to four unsorted entries per search. Ignore the cost of swaps.

### Two ways to count · DM.SNT.3 and DM.LR.4

Row $0$ of Pascal’s triangle is $1$. Each new row has ones at its ends. Between the ends, add the two entries immediately above. Write rows 1 to 4. Guess the sum in row $n$. Prove the rule by induction, then explain why counting subsets gives the same answer.

## Worked arguments

### One network, three objectives

The nearest-neighbor tour is $A,B,C,D,A$ and costs $1+2+10+3=16$. Cheapest-link selection accepts $AB,BC,AD$ in order. Only $CD$ can finish the tour. Both rules force the expensive link. The other tours up to reversal are $A,B,D,C,A$ costing $1+4+10+5=20$ and $A,C,B,D,A$ costing $5+2+4+3=14$. There are $3!=6$ orders of the other stops and each reversal has equal cost. These three cases exhaust the possibilities.

Kruskal takes $AB,BC,AD$. Prim takes $DA,AB,BC$. The three cheapest links connect all four stops for 6. Every connected solution requires at least three links. A tree may have endpoints of degree one. A tour cannot.

### Search or sort first?

The passes finish at (3, 5, 1, 8), (3, 1, 5, 8) and (1, 3, 5, 8). They use 3, 2 and 1 comparisons and 3, 1 and 1 swaps. The search checks 3, 5 and 8. The worst-case costs for $k$ searches are $6+3k$ with sorting and $4k$ without. Equality holds at six searches. Sorting first wins from seven. The example target 8 happens to come first in the unsorted list. A worst-case comparison makes no claim about repeating that particular search.

### Two ways to count

The rows are (1, 1), (1, 2, 1), (1, 3, 3, 1) and (1, 4, 6, 4, 1). Row zero has sum $1=2^0$. Suppose row $k$ sums to $2^k$. With zeros just outside the row, each entry contributes once to each of two neighbors below it. Hence the next sum is $2\cdot2^k=2^{k+1}$.

An $n$-element set has $2^n$ subsets because each element can be included or omitted. Partition those subsets by size. For each size, separate subsets containing a fixed element from those omitting it. The two counts are adjacent entries of the preceding row. This gives the same recurrence and boundary values as the triangle.
