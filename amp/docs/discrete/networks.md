# Networks and collective decisions · Written tasks

Use any task independently. Have the learner show the construction or explain the decision. Use the teacher notes to evaluate the reasoning as well as the answer. The identifiers refer to [Florida Discrete Mathematics Honors](https://cdn.fldoe.org/core/fileparse.php/7576/urlt/Discrete-Math-Honors.pdf).

## Student tasks

### MA.912.LT.2.1 · Draw the delivery network

Five depots are named Oak, Hill, Lake, Mill and Park. Two-way roads join Oak to Hill, Hill to Lake, Lake to Mill and Mill to Oak. A fifth road joins Oak to Park.

1. Draw a graph with one vertex per depot and one edge per road. Give every vertex's degree, the number of edges touching it. Can you draw the graph with no crossing edges?
2. Split the vertices into two groups with every edge running between groups. Explain how you know this division works. Is this graph a tree?
3. Change the Park road into a one-way road from Park to Oak. Which depots can a truck reach from Hill? Give Oak's incoming and outgoing counts, treating each two-way road as one arrow each way.

### MA.912.LT.2.2 · Two different tours

Draw a square with vertices $A,B,C,D$ in order. Add the diagonal $AC$. All five links run both ways.

1. Give a simple path from $B$ to $D$ and a circuit that uses only three edges. A simple path does not repeat vertices. A circuit returns to its start without repeating edges.
2. Find a Hamiltonian path and a Hamiltonian circuit. Each visits every vertex once, apart from returning to the start for a circuit.
3. An Euler trail uses every edge once. Find one, then explain why an Euler circuit is impossible. How would removing the diagonal change that answer?

### MA.912.LT.2.3 · A schedule that survives a delay

Draw a Gantt chart, a bar for each job on a shared time axis. Start at time zero. Workers are available for all jobs that can run together.

| Job | Hours | Must follow |
|---|---:|---|
| Set up | 2 | Nothing |
| Wire | 4 | Set up |
| Paint | 3 | Set up |
| Inspect | 2 | Wire |
| Install | 4 | Paint |
| Test | 1 | Inspect and Install |

Mark the earliest start and finish of every job. Identify the critical path, a chain that determines the earliest finish. How long can wiring wait without delaying the project? Redraw the bars affected if wiring starts three hours late.

### MA.912.LT.2.4 · Scheduling with colors

Five committees arranged around a ring each share a member with each neighboring committee. A sixth committee shares a member with every ring committee. There are no other conflicts.

Draw the conflict graph. Give a timetable that uses as few time slots as possible. Explain why fewer cannot work. Draw a map with the same adjacencies and explain how your timetable colors this map. Regions that meet only at a point do not count as neighbors.

### MA.912.LT.2.5 · Which tree is best?

There are five two-way trails. Oak–Mill is 2 km, Oak–Hill 3 km, Hill–Lake 4 km, Oak–Lake 5 km and Mill–Lake 7 km.

1. Draw the network. Use a spreadsheet or short program to list all three-edge selections, mark those connecting all four stops, and find the least total distance. Explain why three links are necessary.
2. Change only Oak–Mill to 6 km. Which cheap link must you skip when building in ascending order? Explain.
3. Restore the original distances. Draw a tree rooted at Oak that preserves the shortest travel distance from Oak to each stop. Compare its total length with the cheapest network.
4. Someone secretly selects one of the four stops. Draw a binary decision tree that always identifies it in two yes-or-no questions. Explain why one question cannot suffice.

### MA.912.LT.3.1 · Read one election several ways

Twenty-seven people rank four candidates. Each voter approves their first two. The first name is the favorite.

| Ballots | First | Second | Third | Last |
|---:|---|---|---|---|
| 10 | Oak | Hill | Mill | Lake |
| 8 | Hill | Mill | Lake | Oak |
| 6 | Mill | Lake | Hill | Oak |
| 3 | Lake | Mill | Hill | Oak |

Find the plurality winner, the majority threshold and the approval winner. Give the Borda scores using 3, 2, 1 and 0 points. Compare a runoff between the top two first-choice candidates with a sequential runoff that eliminates one last-place candidate at a time. Identify any candidate who defeats every rival head to head.

### MA.912.LT.3.2 · What does a majority decide?

Three groups of four voters each rank three choices. They rank them as $A>B>C$, $B>C>A$ and $C>A>B$ respectively, where $>$ means preferred to. Count all three pairwise votes. Can a single ranking agree with all these majorities? Explain what the example illustrates about collective preference. Distinguish that result from Arrow’s impossibility theorem.

### MA.912.LT.3.3 · Voting shares and power

A cooperative has four voting blocks with weights 4, 3, 2 and 1. Call them $A,B,C,D$ in that order. Passing a proposal requires at least 6 votes. A coalition is a group that votes together. A block is pivotal if removing it from a winning group causes that group to lose.

List all winning groups. Count the times each block is pivotal. Divide each count by the sum of all four counts to compute each block's normalized Banzhaf power. Would a block of weight 1 necessarily have some power if the threshold changed to 5? Give an advantage and a disadvantage of this rule for an organization whose members make different investments.

### MA.912.LT.3.4 · Fair shares under different rules

1. Two heirs must divide a painting. One values it at 480 dollars, the other at 320 dollars. The higher bidder deposits their bid, each receives half their own bid, and any money left in the account is split equally. Calculate the final payment and show whether each heir receives at least half the value they assign to the estate.
2. A league limits payroll to 83 million dollars. A team has committed 62 million. Find the largest equal whole-million offers for five additional players. Could it spend the whole allowance with offers differing by at most one million?
3. Three districts have populations of 510, 310 and 180 thousand. Allocate 12 seats in proportion to population by giving each district its lower whole quota, then distributing the rest in decreasing order of fractional remainders. Explain why the final count is 12.
4. Two people value a rectangular field differently. For the first, value is uniform over its length. For the second, the western half is worth 70% of the total. The first cuts across the midpoint and the second chooses. Give each person's value for the part received and explain why neither envies the other.

## Teacher notes and scoring evidence

### MA.912.LT.2.1 · Depots

Draw a four-cycle in the order Oak, Hill, Lake, Mill. Attach Park outside at Oak. The degrees in that order are 3, 2, 2, 2, with 1 at Park. The sum is 10, twice the number of edges. No crossing is needed, so the graph is planar. The groups {Oak, Lake} and {Hill, Mill, Park} put every edge across the split, proving the graph is bipartite. It has a cycle, so it is not a tree.

With the arrow into Oak, Hill can reach Oak, Lake and Mill and return to Hill, but cannot reach Park. Oak has three incoming and two outgoing arrows.

**Look for** the correct model, a justified partition, and an explanation of how changing one direction changes reachability.

### MA.912.LT.2.2 · Paths and circuits

$B,A,D$ is a simple path. $A,B,C,A$ is a circuit. $B,A,D,C$ visits all four vertices once. $A,B,C,D,A$ is a Hamiltonian circuit. $A,B,C,D,A,C$ uses all five edges exactly once. Vertices $A$ and $C$ have odd degree. An Euler circuit would pair every arrival with a departure, so it is impossible. Removing $AC$ leaves the square, whose four-edge circuit uses every remaining edge.

**Look for** a check of every vertex in a Hamiltonian route and every edge in an Euler route. Accept reversals and equivalent constructions.

### MA.912.LT.2.3 · Parallel work

The bar endpoints are Set up 0–2, Wire 2–6, Paint 2–5, Inspect 6–8, Install 5–9 and Test 9–10. Set up, Paint, Install and Test take 10 hours in sequence. That lower bound is attained. Wire has one hour of slack because Inspect finishes one hour before Install. With the three-hour delay, Wire runs 5–9, Inspect 9–11 and Test 11–12. The project ends two hours late.

**Look for** aligned bars, the later finish at the join and an explanation of how one hour of slack absorbs part of the delay.

### MA.912.LT.2.4 · A minimum coloring

Use slots 1, 2, 1, 2, 3 around the ring. The central committee gets slot 4. Two slots would have to alternate on the ring. The first and last committees would then clash, so at least three are necessary. The center conflicts with every color on the ring and needs a fourth. A central disk surrounded by an annulus split into five sectors gives the same map.

**Look for** both a feasible assignment and a lower bound. A four-color diagram alone establishes only that four suffice.

### MA.912.LT.2.5 · Construction versus travel

Use the original distances as edge labels. There are ten triples. The triangles (2, 5, 7) and (3, 4, 5) each leave a stop out. Every other triple connects the four stops.

| Edges | Total km | Edges | Total km |
|---|---:|---|---:|
| 2, 3, 4 | 9 | 2, 3, 5 | 10 |
| 2, 3, 7 | 12 | 2, 4, 5 | 11 |
| 2, 4, 7 | 13 | 3, 4, 7 | 14 |
| 3, 5, 7 | 15 | 4, 5, 7 | 16 |

One edge can reduce four separate groups by at most one. Three edges are necessary. The 9 km tree achieves the sum of the cheapest three available links. When Oak–Mill costs 6, skip Oak–Lake at 5 because Oak and Lake are joined through Hill. Attach Mill for 6, giving $3+4+6=13$ km.

Shortest paths from Oak use the three direct links, totaling 10 km. The minimum network saves one kilometer of construction but increases Oak-to-Lake travel from 5 to 7 km.

A binary tree can first ask whether the stop belongs to {Oak, Mill}, then ask about one member of the remaining pair. One yes-or-no question produces at most two outcomes.

**Look for** actual edge selections, an exhaustive check or valid optimality argument, the different objective of the rooted tree and four distinguishable leaves.

### MA.912.LT.3.1 · Election results

Oak wins plurality with 10. A majority requires 14. Approval gives Oak 10, Hill 18, Mill 17 and Lake 9, so Hill wins. Borda scores in that order are 30, 53, 50 and 29. Hill wins the top-two runoff 17–10 against Oak. Sequential elimination first removes Lake. Its three ballots go to Mill, giving Oak 10, Hill 8 and Mill 9. Hill is removed next and its eight ballots go to Mill, which wins 17–10. Hill beats Oak 17–10, Mill 18–9 and Lake 18–9, so Hill is the Condorcet winner.

**Look for** transfers of whole ballot groups, preservation of all 27 votes and an explanation of why the two runoff rules differ.

### MA.912.LT.3.2 · A majority cycle

Each of $A>B$, $B>C$ and $C>A$ wins 8–4. Following all three would put $A$ above itself. No transitive ranking agrees with these three comparisons. This profile shows that pairwise majority can fail transitivity. It does not prove the theorem for all voting rules.

For three or more options and unrestricted strict voter rankings, Arrow's theorem rules out a rule that always gives a complete, transitive social ordering while respecting unanimity, independence of irrelevant alternatives and nondictatorship. Independence means the social comparison of two options depends only on how voters compare that pair.

**Look for** the three margins, the contradiction and a distinction between a counterexample to one method and a theorem about all such methods.

### MA.912.LT.3.3 · Pivotal votes

For threshold 6 the winning groups are $AB,AC,ABC,ABD,ACD,BCD,ABCD$. Block $A$ is pivotal in five of them. Blocks $B,C,D$ are pivotal in three, three and one respectively, giving power shares $5/12,3/12,3/12,1/12$. For threshold 5 the small block can turn $A$ alone into a winner. Its power is therefore positive in this case. A weight of 1 does not guarantee power for every system. For example, with weights 4, 2, 1 and threshold 4, only the first voter can change the outcome.

Weighting shares gives larger investors more influence. A small group can have very little practical control or even none. Accept other reasoned trade-offs.

**Look for** all winning coalitions, testing removal separately for each member and a distinction between weight and power.

### MA.912.LT.3.4 · Shares and limits

The painting account pays 240 and 160, leaving 80. Each receives 40 more. The winner pays 200 net, keeping value 280. The other receives 200. Both exceed their own half-value benchmarks.

Payroll has 21 million available. Each player can receive 4 million with 1 million left. One offer of 5 million and four of 4 million use it all.

The quotas are 6.12, 3.72 and 2.16. The lower quotas allocate 11 seats. The second district has the largest remainder, so the final allocation is 6, 4, 2.

The chooser takes the western half worth 70% by their valuation. The cutter values both halves equally at 50%. Each values their own piece at least as highly as the other piece.

**Look for** conserved totals, correct whole-unit choices and a comparison using each participant's own values.
