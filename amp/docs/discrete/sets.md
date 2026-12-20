# Sets, relations and counting · Written tasks

Choose any prompt to check a skill from [Florida Discrete Mathematics Honors](https://www.fldoe.org/core/fileparse.php/7576/urlt/Discrete-Math-Honors.pdf). Give students the prompt without its solution. Ask them to show why their answer works. The two proof tasks for MA.912.LT.5.6 can be used independently.

## Student tasks

### MA.912.DP.4.1 · Describe the same event two ways

Draw one card from a pack labeled 1 through 12, with one card per number. Event $E$ means the number is even. Event $M$ means it is a multiple of 3.

Write the sample space, the set of all possible draws. List the members of $E$ and $M$. For each event below, write an expression using $E$ and $M$ and list its members.

- The number is even or a multiple of 3, including numbers that are both.
- The number is a multiple of 3 but is not even.
- The number is neither even nor a multiple of 3.

Explain why 6 belongs to just one of those three events.

### MA.912.DP.4.9 · What does a random ticket mean?

A museum ticket lists a start time and one workshop. There are three morning start times with four workshops available at each. There are two afternoon start times with three workshops at each.

Count the distinct tickets. In one drawing, a box contains one of each distinct ticket and each ticket is equally likely. In another drawing, a computer first chooses one of the five start times uniformly, then chooses one of the workshops at that time uniformly.

Find the chance of getting an afternoon ticket in each drawing. Explain why the answers differ.

### MA.912.DP.4.10 · What changes when two people swap?

Eight students volunteer for three places. No one can fill two places. Count the possible outcomes under each rule.

- The three students have equal roles on a committee.
- The three students serve as chair, recorder and presenter.
- One of the three is chair and the other two have equal roles.

Explain which swaps change the outcome. Verify the last count by choosing the chair first and then by choosing the committee first.

### MA.912.LT.5.1 · Equal size, different members

Let $A=\{2,4,6\}$, $B=\{6,2,8\}$ and $C=\{2,4,6,8\}$. Two finite sets are equivalent in size if their members can be paired one to one with none left over.

Identify every equivalent pair among these three sets. Which distinct sets are subsets of others? Give a witness for each failed inclusion between $A$ and $B$.

Write the power set of $A$, meaning the set of all its subsets. Explain why your list is complete.

### MA.912.LT.5.2 · Which relations can be reversed?

Use inputs $X=\{1,2,3\}$ and allowed outputs $Y=\{4,5,6\}$. Each ordered pair gives the input first and the output second.

- $R=\{(1,5),(2,6),(3,4)\}$
- $S=\{(1,4),(2,4),(3,6)\}$
- $T=\{(1,5),(1,6),(3,4)\}$

For each relation, decide whether it is a function from $X$ to $Y$ and whether it is a bijection. Reverse every pair to write the inverse relation. Which inverse relations are functions from $Y$ to $X$? Explain why having an inverse relation and having an inverse function are different claims.

### MA.912.LT.5.3 · Groups across zero

Use all integers from $-4$ through 8. Place two integers in the same group when their difference is a multiple of 4.

Write every group. Identify the equivalence class of $-1$, meaning the group containing $-1$. Is it also the class of 7? Prove the groups cover the entire set and no two distinct groups overlap.

### MA.912.LT.5.4 · One draw or two choices?

One of the numbers in $U=\{1,2,3,4,5,6\}$ is chosen uniformly at random. Let $A=\{1,2,3\}$ and $B=\{2,4\}$.

List $A^c$, $A\cup B$, $A\cap B$ and $A\setminus B$. The complement is taken inside $U$. Describe the last three events using OR, AND or NOT. Give the probability of each of the four events.

A second experiment chooses one number from $A$ and then one from $B$, allowing the same number twice. List the Cartesian product $A\times B$, the set of possible ordered pairs. Explain why $(2,2)$ is possible but $(4,2)$ is not.

### MA.912.LT.5.5 · How much overlap is forced?

Among 30 students, 19 study art and 16 study music. A student argues that exactly five must study both because the two groups have 35 memberships.

Draw two Venn diagrams with these totals. In one, make the overlap as small as possible. In the other, make it as large as possible. Label the counts in all four regions, including the region outside both circles. Prove both limits and evaluate the student's claim.

A teacher later reports that four students study neither subject. What is the overlap? Explain what happens to the overlap for each additional student outside both circles if all three totals stay fixed.

### MA.912.LT.5.6 · Prove two complement laws

Let $A$ and $B$ be any subsets of a common universe $U$. A complement contains the elements of $U$ outside the named set.

Prove each identity for every choice of $A$ and $B$. Start with an arbitrary element of $U$ and justify both directions of membership. A chain of reversible steps is acceptable.

1. $(A\cup B)^c=A^c\cap B^c$
2. $(A\cap B)^c=A^c\cup B^c$

Explain why replacing the union on the right in the second identity with an intersection would fail. Give a specific counterexample.

### MA.912.LT.5.6 · Prove a relation is an equivalence

For integers $x$ and $y$, write $x\sim y$ when $x-y$ is a multiple of 5. Show that this rule defines an equivalence relation on all integers. Prove each required property.

- Reflexivity means $x\sim x$ for every integer $x$.
- Symmetry means $x\sim y$ implies $y\sim x$.
- Transitivity means $x\sim y$ and $y\sim z$ together imply $x\sim z$.

The rule groups integers by remainder. Explain why $-2$ and 8 lie in the same class. Explain what a single example can establish about the general proof.

## Teacher notes and scoring evidence

Each prompt is worth three points. Award one point for each item in its scoring line. Accept equivalent notation, valid alternative proofs and clearly labeled diagrams. Score the two proof prompts separately.

### MA.912.DP.4.1 · Describe the same event two ways

The sample space is $U=\{1,2,3,4,5,6,7,8,9,10,11,12\}$. The two events are $E=\{2,4,6,8,10,12\}$ and $M=\{3,6,9,12\}$.

- Inclusive OR gives $E\cup M=\{2,3,4,6,8,9,10,12\}$.
- Keeping odd multiples of 3 gives $M\cap E^c=\{3,9\}$.
- Excluding both gives $(E\cup M)^c=\{1,5,7,11\}$.

The card 6 satisfies both starting conditions, so inclusive OR includes it once. The other two events exclude even numbers.

**Scoring** — Identify the sample space and starting events. Match all three expressions to their members. Justify the placement of 6.

### MA.912.DP.4.9 · What does a random ticket mean?

The morning contributes $3\cdot 4=12$ tickets. The afternoon contributes $2\cdot 3=6$. No ticket has two start times, so the counts add to 18.

With equal chances for tickets, the afternoon probability is $6/18=1/3$. With equal chances for start times, it is $2/5$. The second drawing gives each afternoon ticket probability $1/15$ and each morning ticket probability $1/20$. Choosing the start time first favors each ticket at a time with fewer options.

**Scoring** — Count both branches and explain why they add. Compute both probabilities. Identify what is equally likely in each drawing.

### MA.912.DP.4.10 · What changes when two people swap?

Three distinct roles give $8\cdot7\cdot6=336$ assignments. Every swap changes the assignment. For an equal-role committee, the $3!=6$ orders of its members give one group, leaving $336/6=56$ committees.

With a chair, swapping the other two members changes nothing. Choosing the chair first gives $8\binom{7}{2}=168$ outcomes. Choosing three people first and naming one chair gives $\binom{8}{3}\cdot3=168$.

**Scoring** — Justify the ordered count. Justify division by six for equal roles. Derive the mixed-role count both ways.

### MA.912.LT.5.1 · Equal size, different members

Only $A$ and $B$ are equivalent in size. Pair 2 with 2, 6 with 6 and 4 with 8. Both $A$ and $B$ are subsets of $C$. The number 4 belongs to $A$ alone among the first two sets, while 8 belongs to $B$ alone. Neither contains the other. The four-member set cannot fit inside either three-member set.

The power set consists of

- the empty set $\varnothing$,
- the singletons $\{2\}$, $\{4\}$ and $\{6\}$,
- the pairs $\{2,4\}$, $\{2,6\}$ and $\{4,6\}$,
- the full set $\{2,4,6\}$.

Every member can be kept or omitted independently, giving $2^3=8$ subsets. The eight distinct subsets listed exhaust those choices.

**Scoring** — Show the size comparison. Justify containment and both failures. List the complete power set and establish completeness.

### MA.912.LT.5.2 · Which relations can be reversed?

- $R$ is a function and a bijection. Each input and each output occurs once. Its inverse $\{(5,1),(6,2),(4,3)\}$ is a function.
- $S$ is a function. It uses 4 twice and misses 5, so it is not bijective. Its inverse $\{(4,1),(4,2),(6,3)\}$ gives two outputs for 4 and none for 5.
- $T$ is not a function and cannot be a bijection. Input 1 has two outputs and input 2 has none. Its inverse $\{(5,1),(6,1),(4,3)\}$ is a function because each member of $Y$ appears once as an input.

Swapping the entries always gives an inverse relation. For a function to have a two-sided inverse function, it must pair every input with a different output and use all outputs. Only $R$ does this. The reversed $T$ is itself a function, even though $T$ is not.

**Scoring** — Classify all originals with reasons. Reverse all pairs correctly. Explain why the reversed $T$ is a function while the reversed $S$ is not.

### MA.912.LT.5.3 · Groups across zero

The groups, indexed by the nonnegative remainders after division by 4, are

- $\{-4,0,4,8\}$ for remainder 0,
- $\{-3,1,5\}$ for remainder 1,
- $\{-2,2,6\}$ for remainder 2,
- $\{-1,3,7\}$ for remainder 3.

The class of $-1$ is the class of 7 since their difference is 8 in absolute value. Every integer has a unique remainder from 0 through 3 after division by 4. Equal remainders give a difference divisible by 4. Unequal remainders differ by 1, 2 or 3 in absolute value, so they cannot give such a difference. Each integer therefore belongs to exactly one group.

**Scoring** — Construct the four groups. Identify and compare the requested classes. Justify both coverage and disjointness.

### MA.912.LT.5.4 · One draw or two choices?

| Event | Members | Probability |
| --- | --- | --- |
| NOT in $A$ | $\{4,5,6\}$ | $3/6=1/2$ |
| In $A$ OR in $B$ | $\{1,2,3,4\}$ | $4/6=2/3$ |
| In $A$ AND in $B$ | $\{2\}$ | $1/6$ |
| In $A$ AND NOT in $B$ | $\{1,3\}$ | $2/6=1/3$ |

The product has one row for each possible first entry.

- $(1,2)$ and $(1,4)$
- $(2,2)$ and $(2,4)$
- $(3,2)$ and $(3,4)$

The value 2 belongs to both sets. The value 4 can appear only in the second position.

**Scoring** — Give all four events and their members. Compute probabilities using the six equally likely numbers. List all ordered pairs and explain the role of position.

### MA.912.LT.5.5 · How much overlap is forced?

| Diagram | Art only | Both | Music only | Neither |
| --- | ---: | ---: | ---: | ---: |
| Least overlap | 14 | 5 | 11 | 0 |
| Greatest overlap | 3 | 16 | 0 | 11 |
| Four outside | 10 | 9 | 7 | 4 |

Each shared student is counted twice in the 35 memberships. At most 30 students can be in the union, so at least 5 must be shared. The overlap cannot exceed the smaller group of 16. The first two diagrams attain both bounds, disproving the claim of exactly five.

If $d$ students study neither subject, the union has $30-d$ students. The overlap is $35-(30-d)=5+d$. Each extra student outside forces one more student into the overlap while the counts remain possible, for integers $0\le d\le11$.

**Scoring** — Draw and label both extreme arrangements. Prove both limits and judge the claim. Find the overlap for four outside and justify the pattern.

### MA.912.LT.5.6 · Prove two complement laws

Choose any $x$ in $U$. Membership in a complement reverses membership in the original set.

1. For $x$ to be outside the union, $x$ must belong to neither $A$ nor $B$. Thus $x$ belongs to both complements. Conversely, a member of both complements belongs to neither original set and therefore lies outside the union.
2. For $x$ to be outside the intersection, at least one membership must fail. Thus $x$ lies in at least one complement. Conversely, a member of either complement cannot belong to both original sets, so it lies outside the intersection.

Each argument works for every $x$ in $U$, proving both set equalities.

Take $U=\{1,2\}$, $A=\{1\}$ and $B=\{2\}$. The element 1 is outside $A\cap B$ but belongs to $A$. It therefore fails to belong to $A^c\cap B^c$, disproving the proposed replacement.

**Scoring** — Prove the first law in both directions. Prove the second law in both directions. Supply a counterexample to the incorrect replacement. A numerical illustration alone earns neither proof point.

### MA.912.LT.5.6 · Prove a relation is an equivalence

Let $x,y,z$ be arbitrary integers.

- **Reflexivity.** Since $x-x=0=5\cdot0$, every integer relates to itself.
- **Symmetry.** If $x-y=5m$ for an integer $m$, then $y-x=5(-m)$. The number $-m$ is an integer, so $y\sim x$.
- **Transitivity.** Suppose $x-y=5m$ and $y-z=5n$ for integers $m,n$. Adding cancels $y$ and gives $x-z=5(m+n)$. The sum $m+n$ is an integer, so $x\sim z$.

Together these properties establish an equivalence relation. In particular, $-2-8=-10=5(-2)$, so the two numbers share a class. This verifies one pair. It cannot establish any of the three universal properties.

**Scoring** — Award one point per property proved for arbitrary integers. Use the example as a separate check that the student can apply the rule to negative numbers.
