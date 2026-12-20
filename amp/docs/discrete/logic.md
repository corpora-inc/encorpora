# Logic and proof · Written tasks

Each task stands alone. Choose one to check a specific idea from [Florida Discrete Mathematics Honors](https://cdn.fldoe.org/core/fileparse.php/7576/urlt/Discrete-Math-Honors.pdf). Ask for the reasoning on paper or in a conversation. The teacher notes give one possible solution and the evidence to look for.

## Student tasks

### MA.912.LT.4.1 · From words to symbols

A reader may borrow a book if and only if the reader has a library card and has no overdue books. Write $B$ for “may borrow,” $C$ for “has a card” and $D$ for “has overdue books.”

Translate the policy into one formula. Write an argument in symbols that starts from this policy and the fact that Noor may borrow. What can you conclude about Noor? Would the policy “may borrow only if the reader has a card” give both conclusions? Explain.

### MA.912.LT.4.2 · A truth table with a missing fact

Let $P$ mean “the pump runs” and $Q$ mean “water flows.” The record says both “if the pump runs, water flows” and “water does not flow.”

Make a table with one row for every possible pair of truth values. Include columns for the conditional, for the second statement and for the two statements together. Which rows fit the record? What does the record tell you about the pump?

### MA.912.LT.4.3 · Reversing a rule

Consider the claim “For every integer, if it is a multiple of 12, then it is a multiple of 6.”

Write the converse, inverse and contrapositive. Decide which of the four claims hold. State a reason or give an exception for each. Replace “if” with an “if and only if” rule about the same two properties. Is that rule true? Finally write the logical negation of the original universal claim.

### MA.912.LT.4.4 · Design two indicators

Two sensors send on or off signals $P$ and $Q$. A blue indicator should light when neither sensor is on. A green indicator should light when exactly one sensor is on.

Write the blue rule using NOR and the green rule using XOR. Rewrite each using only AND, OR and NOT. Make a truth table for both lights. Can both lights come on together? When are both dark?

### MA.912.LT.4.5 · When do two rules agree?

A technician proposes three rules. The arrow means “if … then,” $\neg$ means NOT, $\lor$ means inclusive OR and $\land$ means AND.

- Rule A is $P \to Q$.
- Rule B is $\neg P \lor Q$.
- Rule C is $\neg(P \land Q)$.

Compare every pair. Prove agreement in all cases or exhibit an input where the rules differ. Explain why counting the number of true outputs alone could give the wrong verdict.

### MA.912.LT.4.6 · Audit two arguments

Take the rule “If a shape is a square, it has four equal sides” as given.

- Mira says a shape has four equal sides, so it must be a square.
- Owen says another shape has two sides of different lengths, so it cannot be a square.

Judge each argument. Give a concrete shape to challenge any invalid inference. For a valid inference, explain how assuming the opposite conclusion creates a contradiction. Then use the original rule directly to state a fact about a square of your own choosing.

### MA.912.LT.4.7 · What counts as proof?

In a geometry system, the word “point” is taken as basic. The system accepts without proof that two distinct points determine exactly one line. A student derives a result about triangles from accepted rules.

Identify an undefined term, an axiom and a theorem in this description. What distinguishes the theorem from its proof? Give a different example of each role from geometry, stating what your system assumes.

A second student notices that $2=1(2)$, $2+4=2(3)$ and $2+4+6=3(4)$. State a general claim about the sum of the first $n$ positive even integers. Explain the role of inductive reasoning in finding the claim. Prove it by mathematical induction, with a base case and a step from $k$ to $k+1$. Why is that proof deductive?

### MA.912.LT.4.8 · Write two complete proofs

1. Use a direct proof to show that adding any two odd integers gives an even integer. Make sure the argument also covers negative odd integers.
2. Use contradiction to prove that there is no smallest positive rational number. A rational number can be written as a ratio of integers with a nonzero denominator. Show why the smaller number you produce is also positive and rational.

### MA.912.LT.4.9 · A diagram and a chain of reasons

An Euler diagram uses regions to represent sets. Draw one for the integers divisible by 20, those divisible by 10 and those divisible by 5. Label the sets and place 40, 30, 15 and 7 in the appropriate regions.

Write the two inclusions as if–then rules. Chain them into a single rule by syllogism. Use detachment, which applies a rule to a known fact, to reach a conclusion about 40. Can the argument run backward? Give a number from your diagram as evidence.

Let $P$ mean “the number is divisible by 5.” Write a tautology, which is always true, and a contradiction, which is always false, using only $P$, its negation and a connective. Explain each using the diagram.

### MA.912.LT.4.10 · One example that settles a claim

A student claims that whenever the product of two positive integers is divisible by 6, at least one factor must be divisible by 6. The student argues that a product divisible by 6 has factors 2 and 3, so they must occur together in one of the two integers.

Find a counterexample. Show explicitly that it meets the condition and violates the conclusion. Identify the unsupported step. Repair the claim by replacing 6 in both places with 2, and prove the new version.

## Teacher notes and scoring evidence

### MA.912.LT.4.1 · From words to symbols

**Ask** “Which direction of the double arrow uses the fact that Noor may borrow?”

**Solution** The policy is $B \leftrightarrow (C \land \neg D)$. Its forward implication is $B \to (C \land \neg D)$. Given $B$, detachment gives $C \land \neg D$. Noor has a card and has no overdue books. The weaker rule $B \to C$ establishes only the card requirement. A reader with a card and overdue books who may borrow would satisfy that weaker rule.

**Look for** Both directions of the policy, a negation on overdue books alone and a justified separation of the two conclusions.

### MA.912.LT.4.2 · A truth table with a missing fact

**Ask** “Which single input pair breaks the conditional?”

**Solution** An implication fails when its condition holds but its conclusion fails.

| $P$ | $Q$ | $P \to Q$ | $\neg Q$ | $(P \to Q) \land \neg Q$ |
|---|---|---|---|---|
| T | T | T | F | F |
| T | F | F | T | F |
| F | T | T | F | F |
| F | F | T | T | T |

Only the last row fits. The pump does not run.

**Look for** Four distinct input rows, correct intermediate columns and a conclusion supported by the final column.

### MA.912.LT.4.3 · Reversing a rule

**Ask** “Can a single number refute both the converse and the inverse?”

**Solution** Write $P$ for divisibility by 12 and $Q$ for divisibility by 6.

| Form | Claim about every integer | Verdict |
|---|---|---|
| Original | $P \to Q$ | True because $12k=6(2k)$ for every integer $k$. |
| Converse | $Q \to P$ | False. 6 is divisible by 6 but not by 12. |
| Inverse | $\neg P \to \neg Q$ | False. 6 also refutes this claim. |
| Contrapositive | $\neg Q \to \neg P$ | True. A multiple of 12 would be a multiple of 6. |

The biconditional $P \leftrightarrow Q$ fails at 6. The negation of the original claim is “There exists an integer divisible by 12 that is not divisible by 6.” This negation is false.

**Look for** Correct direction and signs on every arrow, a valid exception and the change from “every” to “there exists” when negating the claim.

### MA.912.LT.4.4 · Design two indicators

**Ask** “Which input row distinguishes exclusive OR from inclusive OR?”

**Solution** Blue uses $P\operatorname{NOR}Q$, or $\neg(P\lor Q)$. Green uses $P\oplus Q$, or $(P\lor Q)\land\neg(P\land Q)$.

| $P$ | $Q$ | Blue | Green |
|---|---|---|---|
| On | On | Off | Off |
| On | Off | Off | On |
| Off | On | Off | On |
| Off | Off | On | Off |

The blue light requires zero active sensors and the green light requires one. Both are dark when both sensors are on.

**Look for** The two symbolic forms for each rule and correct behavior on both equal-input rows.

### MA.912.LT.4.5 · When do two rules agree?

**Ask** “If two rules each fail once, must they fail on the same row?”

**Solution** Rules A and B are false exactly when $P$ is true and $Q$ is false. Therefore they agree on every row. Rule C is false exactly when both are true. That input separates C from each of A and B. All three rules are true on three of the four rows.

**Look for** An exhaustive reason for the equivalent pair and a specific separating input for each other pair.

### MA.912.LT.4.6 · Audit two arguments

**Ask** “Which argument uses the reverse of the given arrow?”

**Solution** Mira uses the converse. A rhombus with angles of 60 and 120 degrees has four equal sides but is not a square. Owen is correct. Assuming his shape is a square forces every side length to agree, contradicting the unequal pair. A direct application of the rule gives four sides of length 3 cm for a square with one side of length 3 cm.

**Look for** A viable counterexample to the converse, an explicit contradiction and a direct application in the licensed direction.

### MA.912.LT.4.7 · What counts as proof?

**Ask** “After proving the step, what starts the chain?”

**Solution** Point is an undefined term. The statement about two points is an axiom. The established triangle result is a theorem, and the proof is the chain of reasons establishing it. In another Euclidean presentation we may take “line” as basic, assume the parallel postulate and prove the triangle angle sum theorem.

The examples suggest $2+4+\cdots+2n=n(n+1)$ for every positive integer $n$. Generalizing a pattern from examples is inductive reasoning. For the base case, $2=1(1+1)$. Assume the formula at a positive integer $k$. The sum through the next even integer is

$$
k(k+1)+2(k+1)=(k+1)(k+2)
$$

This is the formula at $k+1$. The base case and step together force every positive integer case. That implication makes the proof deductive.

**Look for** A distinction between assumed and derived facts, an explicit hypothesis at $k$ and a reason the next case follows.

### MA.912.LT.4.8 · Write two complete proofs

**Ask** “Why do the two odd integers need separate letters? Which property of a supposed smallest rational leads to the contradiction?”

**Solution** Write the odd integers as $2a+1$ and $2b+1$ for arbitrary integers $a$ and $b$. Their sum is $2(a+b+1)$. Since $a+b+1$ is an integer, this is even. The argument allows negative integers.

For the second proof, suppose a smallest positive rational $r$ exists. Write $r=a/b$ with positive integers $a,b$. Then $r/2=a/(2b)$ is a positive rational. But $0<r/2<r$, contradicting the minimality of $r$. Hence no smallest positive rational exists.

**Look for** Arbitrary inputs and closure under addition in the direct proof. In the indirect proof, require the opposite assumption, a valid smaller member of the same set and the contradiction.

### MA.912.LT.4.9 · A diagram and a chain of reasons

**Ask** “Which region contains numbers that make the reverse rule fail?”

**Solution** Each outlined region includes everything inside its inner boundaries.

```text
All integers
┌─────────────────────────────────────┐
│  7                                  │
│  ┌─ Multiples of 5 ──────────────┐  │
│  │ 15                            │  │
│  │ ┌─ Multiples of 10 ─────────┐ │  │
│  │ │ 30                        │ │  │
│  │ │ ┌─ Multiples of 20 ─────┐ │ │  │
│  │ │ │ 40                    │ │ │  │
│  │ │ └───────────────────────┘ │ │  │
│  │ └───────────────────────────┘ │  │
│  └───────────────────────────────┘  │
└─────────────────────────────────────┘
```

A multiple of 20 is a multiple of 10. A multiple of 10 is a multiple of 5. By syllogism, a multiple of 20 is a multiple of 5. Since $40=20\times2$, detachment shows 40 is a multiple of 5. The reverse rule fails at 15 or 30.

Every integer is either inside or outside the multiples-of-5 region. Thus $P\lor\neg P$ is a tautology. No integer is both inside and outside, so $P\land\neg P$ is a contradiction.

**Look for** Nested regions with all four examples correctly placed and distinct uses of chaining and applying a rule.

### MA.912.LT.4.10 · One example that settles a claim

**Ask** “Do the two required prime factors have to come from the same integer?”

**Solution** Choose 2 and 3. Their product is 6, but neither is divisible by 6. The argument wrongly assigns two prime factors of the product to a single input.

The repaired claim says that if a product is even, at least one factor is even. If both factors were odd, they would have the form $2a+1$ and $2b+1$ for integers $a,b$. Their product would be $2(2ab+a+b)+1$, which is odd. This contradicts the even product.

**Look for** An example satisfying the hypothesis while violating the conclusion, plus an argument covering every pair in the revised claim.
