import * as walk from "./discrete-logic-scenes";
import { table, venn } from "./scene/author";
import type { DiscreteTask } from "./discrete-kit";
import type { Random } from "./variation/axes";

function draw<T>(r: Random, pool: readonly T[], n: number): T[] {
  const left = [...pool];
  return Array.from(
    { length: n },
    () => left.splice(r(0, left.length - 1), 1)[0],
  );
}

// Digit labels preserve order in a single response, including when a learner
// must supply several steps. No digit is zero, so a first step cannot vanish.
function cards(r: Random, labels: string[]) {
  const digits = draw(r, [1, 2, 3, 4, 5, 6, 7, 8, 9], labels.length);
  const list = labels
    .map((label, i) => ({ digit: digits[i], label }))
    .sort((a, b) => a.digit - b.digit);
  return {
    text: list
      .map(({ digit, label }) => "[" + digit + "] " + label)
      .join(" · "),
    first: "[" + list[0].digit + "]",
    labels: digits.map((d) => "[" + d + "]"),
    digits,
    sequence: (indices: number[]) =>
      Number(indices.map((i) => digits[i]).join("")),
  };
}
const math = (s: string) => "$" + s + "$";
const vars = ["P", "Q"];
const neg = (a: string) => "\\neg " + a;
const implies = (a: string, b: string) => a + " \\to " + b;
const rows = [
  [true, true],
  [true, false],
  [false, true],
  [false, false],
];
const rowNames = ["TT", "TF", "FT", "FF"];
const truth = (value: boolean) => (value ? "true" : "false");
const rowSetup =
  "Rows give the truth of $P$ then $Q$. $T$ means true and $F$ means false.";
function rowTask(
  r: Random,
  values: boolean[],
  question: string,
  hint: string,
  explainRow: (index: number) => string,
  work: walk.TruthColumn[],
) {
  const c = cards(r, rowNames);
  const codes = c.digits.filter((_, i) => values[i]).sort((a, b) => a - b);
  const answer = Number(codes.join(""));
  return {
    walkthrough: walk.truthTable(c.labels, rows, work, {
      matches: values,
      caption: codes.length
        ? "Read the marked row labels in increasing order. Enter " +
          answer +
          "."
        : "No row passes the test. Enter 0.",
    }),
    figure: {
      kind: "scene" as const,
      scene: table({
        corner: "Row",
        columns: ["P", "Q"],
        rows: rowNames.map((letters, i) => ({
          label: c.labels[i],
          cells: [...letters],
        })),
      }).scene({ title: "Truth table inputs" }),
    },
    prompt:
      rowSetup +
      " " +
      rowNames.map((row, i) => c.labels[i] + " " + row).join(" · ") +
      ". " +
      question +
      " Enter all matching digits in increasing order, or 0 for none.",
    answer,
    hint: "Read the two letters on row " + c.labels[0] + " in order. " + hint,
    explanation: [
      ...rowNames.map(
        (row, i) =>
          "Row " + c.labels[i] + " " + math(row) + ". " + explainRow(i),
      ),
      codes.length
        ? "In increasing label order, select " +
          codes
            .map((d) => {
              const i = c.digits.indexOf(d);
              return c.labels[i] + " " + rowNames[i];
            })
            .join(", ") +
          ". Enter " +
          answer +
          "."
        : "No row meets the condition. Enter 0.",
    ],
  };
}

const translation: [
  string,
  string,
  (p: boolean, q: boolean) => boolean,
  string,
][] = [
  [
    "both $P$ and $Q$",
    "P \\land Q",
    (p, q) => p && q,
    "Both inputs must be true.",
  ],
  [
    "at least one of $P$ and $Q$",
    "P \\lor Q",
    (p, q) => p || q,
    "Either true input is enough, including when both are true.",
  ],
  [
    "if $P$, then $Q$",
    implies("P", "Q"),
    (p, q) => !p || q,
    "The implication fails only when $P$ is true and $Q$ is false.",
  ],
  [
    "$P$ exactly when $Q$",
    "P \\leftrightarrow Q",
    (p, q) => p === q,
    "The two truth values must agree.",
  ],
  [
    "$P$ and not $Q$",
    "P \\land \\neg Q",
    (p, q) => p && !q,
    "The first input must hold and the second must fail.",
  ],
  [
    "neither $P$ nor $Q$",
    "\\neg(P \\lor Q)",
    (p, q) => !(p || q),
    "Negating the entire OR makes this true only when both inputs are false.",
  ],
  [
    "if $Q$, then $P$",
    implies("Q", "P"),
    (p, q) => !q || p,
    "The implication fails only when $Q$ is true and $P$ is false.",
  ],
];

const vocabulary = [
  [
    "undefined term",
    "a starting idea such as point, left without a formal definition",
    "point, taken as a basic idea without a definition",
  ],
  [
    "axiom",
    "a rule accepted as a starting assumption",
    "the rule that two distinct points determine a line, taken as given",
  ],
  [
    "theorem",
    "a result established from earlier rules",
    "the triangle angle sum rule, after it has been proved",
  ],
  [
    "proof",
    "a chain of valid reasons establishing a claim",
    "the complete argument deriving the triangle angle sum rule",
  ],
  [
    "inductive reasoning",
    "guessing a general pattern from examples",
    "predicting the next term from the first few numbers",
  ],
  [
    "deductive reasoning",
    "applying a general rule to a specific case",
    "using the triangle angle sum rule for one triangle",
  ],
];

export const logic: DiscreteTask[] = [
  {
    id: "fd-translate-logic",
    skill: "logic-statements",
    benchmark: "LT.4.1",
    title: "Translate logical statements",
    goal: "Translate a sentence into symbols and read the same symbols back in words.",
    reasonGoal:
      "Give a light setting that makes an if-then rule true and its reverse false.",
    opening:
      "“The blue light is on” can be true or false. A sentence like that is called a proposition. Let $P$ mean blue is on and $Q$ mean red is on. Suppose only blue is on. The rule $P \\land Q$ means both lights are on, so it fails. The rule $P \\lor Q$ means at least one is on, so it holds.",
    headline: "Read a promise in both directions",
    bridge:
      "With blue on and red off, “if blue is on, red is on” fails. The arrow in $P \\to Q$ points toward the promised result. The reverse rule $Q \\to P$ holds because red is off, so its promise never comes into play. The double arrow in $P \\leftrightarrow Q$ requires both directions. It holds when both lights are on or both are off.",
    terms: ["biconditional"],
    method: [
      "Find the main joining word. Write $P \\land Q$ for “both” and $P \\lor Q$ for “at least one.” The second rule includes both.",
      "Read $\\neg$ as “not.” It reverses the truth of the part that follows. So $P \\land \\neg Q$ says blue alone is on. Group the whole choice in $\\neg(P \\lor Q)$ to say neither is on.",
      "Read $P \\to Q$ as “if $P$, then $Q$.” For “exactly when,” require both directions. This two-way rule, called a biconditional, is written $P \\leftrightarrow Q$.",
      "Read each card back in words. Test one light at a time to check the direction of each arrow before recording the matching card.",
    ],
    watch:
      "“Both” and “exactly when” agree when both lights are on. Test both lights off to tell them apart. Only the two-way rule holds then.",
    secondWatch:
      "The “if” part can come last. In “red lights up if blue does,” blue starts the rule. Put blue before the arrow.",
    principle:
      "A proposition takes one truth value, true or false. The rule $P \\to Q$ fails only for a true $P$ and a false $Q$. The biconditional $P \\leftrightarrow Q$ holds exactly when both propositions have the same truth value.",
    coach: "Ask for a case where reversing an arrow changes the truth.",
    targets: ["write", "read"],
    make(r, alt) {
      const items = draw(r, translation, 4);
      const phrases = items.map(([words, tex]) => (alt ? math(tex) : words));
      const labels = items.map(([words, tex]) => (alt ? words : math(tex)));
      const c = cards(r, labels);
      return {
        walkthrough: walk.truthTable(
          rowNames,
          rows,
          items.slice(0, 3).map(([words, tex, test, reason], i) => ({
            heading: c.labels[i],
            values: rows.map(([p, q]) => test(p, q)),
            caption:
              "Card " +
              c.labels[i] +
              " pairs “" +
              words +
              "” with " +
              math(tex) +
              ". " +
              reason,
          })),
        ),
        prompt:
          "Match each of these three expressions to a card. " +
          phrases.slice(0, 3).join(" / ") +
          ". Cards are " +
          c.text +
          ". Enter the three digits together in question order.",
        answer: c.sequence([0, 1, 2]),
        hint:
          "For card " +
          c.first +
          ", identify the main operation. Check the order of the letters for an arrow.",
        explanation: items
          .slice(0, 3)
          .map(
            ([words, tex, , reason], i) =>
              "Card " +
              c.labels[i] +
              " matches “" +
              words +
              "” with " +
              math(tex) +
              ". " +
              reason,
          )
          .concat("Enter " + c.sequence([0, 1, 2]) + "."),
      };
    },
  },
  {
    id: "fd-truth-table",
    scene: true,
    skill: "logic-statements",
    benchmark: "LT.4.2",
    title: "Complete a truth table",
    goal: "Find every pair of true or false inputs that makes a rule true.",
    reasonGoal: "Explain why four rows cover every setting of two switches.",
    opening:
      "Two switches can each be on or off. Pair each setting of the first switch with both settings of the second. That gives $2 \\times 2 = 4$ possible settings. A truth table records one setting per row and shows what a rule does with it. Let $P$ and $Q$ say the first and second switches are on. Write $T$ for true and $F$ for false.",
    headline: "One switch changes the result",
    bridge:
      "Try “the first switch is off and the second is on.” The mark $\\neg$ means “not” and $\\land$ means “and,” so the rule is $\\neg P \\land Q$. On row $FT$, reversing the first value gives two true inputs. On row $TT$, the first becomes false. Only $FT$ works. Changing “and” to “or” also admits $TT$ and $FF$, since either part can now make the rule true. The symbol for this inclusive “or” is $\\lor$.",
    method: [
      "Read each row in the order $P$, then $Q$. Use $TT$, $TF$, $FT$ and $FF$ to include every possible pair.",
      "A negation means reversing a truth value. Find the letter marked by $\\neg$ and flip its value in each row. Keep the other column unchanged.",
      "For AND, written $\\land$, keep rows with both parts true after the flip. For OR, written $\\lor$, keep rows with at least one part true.",
      "Use the labels on the original rows to report the matches. Sort those digits in increasing order.",
    ],
    watch:
      "When a letter is negated, its original value must be false for that part to be true. Write a separate column for the flipped values so the original labels stay in place.",
    secondWatch:
      "An OR rule also accepts two true parts. Check the row where both parts are true after any flips.",
    principle:
      "A compound statement joins simpler statements by rules such as AND and OR. Each choice of truth values for the simple statements determines exactly one result. Counting both choices for each input makes the table complete.",
    coach:
      "Cover the right input. Ask for the left column after negation, then uncover the right input.",
    targets: ["both", "either"],
    make(r, alt) {
      const flip = r(0, 1);
      const [x, y] = vars.map((v, i) => (i === flip ? neg(v) : v));
      const values = rows.map((row) => {
        const [p, q] = row.map((v, i) => (i === flip ? !v : v));
        return alt ? p || q : p && q;
      });
      return rowTask(
        r,
        values,
        "Where is " + math(x + (alt ? " \\lor " : " \\land ") + y) + " true?",
        "Reverse the value of " +
          math(vars[flip]) +
          (alt ? ". Is either input now true?" : ". Are both inputs now true?"),
        (i) => {
          const row = rows[i];
          const marked = vars[flip];
          return (
            math(marked) +
            " is " +
            truth(row[flip]) +
            ", so " +
            math(neg(marked)) +
            " is " +
            truth(!row[flip]) +
            ". " +
            math(vars[1 - flip]) +
            " is " +
            truth(row[1 - flip]) +
            ". " +
            (alt
              ? values[i]
                ? "At least one part is true. Keep this row."
                : "Both parts are false. Skip this row."
              : values[i]
                ? "Both parts are true. Keep this row."
                : "AND requires two true parts. Skip this row.")
          );
        },
        [
          {
            heading: "¬" + vars[flip],
            values: rows.map((row) => !row[flip]),
            caption:
              "Negate " +
              math(vars[flip]) +
              " by reversing each truth value in its column.",
          },
          {
            heading: alt ? "OR" : "AND",
            values,
            caption:
              "Compare the new column with " +
              math(vars[1 - flip]) +
              ". " +
              (alt
                ? "OR needs at least one true input."
                : "AND needs two true inputs."),
          },
        ],
      );
    },
  },
  {
    id: "fd-conditional-forms",
    skill: "logic-statements",
    benchmark: "LT.4.3",
    title: "Turn a conditional around",
    goal: "Change an if-then statement by swapping its parts, reversing their truth, or doing both.",
    reasonGoal:
      "Explain why swapping the two parts and reversing both truth values preserves the original rule.",
    opening:
      "If a whole number divides evenly by 4, it divides evenly by 2. Dividing evenly means leaving nothing over. Each group of 4 splits into two groups of 2. An if-then rule like this is called a conditional. The first part gives a condition. The second part says what follows whenever that condition holds.",
    headline: "A number that separates the rules",
    bridge:
      "Try 6. It divides evenly by 2 but leaves 2 over when divided by 4. So the reversed rule fails. The original rule makes no promise about 6. Now try a number that cannot split into pairs. It cannot split into groups of 4 either. That last rule works because groups of 4 would have supplied the missing pairs. Write $\\to$ for “if … then” and $\\neg$ for “not.” Swapping the parts gives the converse. Reversing the truth of both gives the inverse. Doing both gives the contrapositive.",
    terms: ["converse", "inverse-statement", "contrapositive"],
    method: [
      "Call the first part $A$ and the second $B$, including any “not” marks. The arrow in $A \\to B$ means “if $A$, then $B$.” Swap the parts for the converse, $B \\to A$.",
      "Start again with the original. Negating a part means saying it is false. Write $\\neg$ for “not.” Negate both parts in place to get the inverse, $\\neg A \\to \\neg B$.",
      "Swap the two negated parts to get the contrapositive, $\\neg B \\to \\neg A$. Match each form to a card in the requested order.",
    ],
    watch:
      "Keep a “not” attached to its letter when swapping. When negating, two negatives cancel. For example, the contrapositive of $\\neg P \\to Q$ is $\\neg Q \\to P$.",
    secondWatch:
      "Swapping alone can change the rule. Try 6 to test whether dividing evenly by 2 guarantees dividing evenly by 4.",
    principle:
      "Two rules are equivalent when they agree in every case. The rule $A \\to B$ and its contrapositive fail exactly when $A$ is true and $B$ is false. The converse and inverse fail exactly when $B$ is true and $A$ is false.",
    coach:
      "Have the learner state the single case that makes the original rule false.",
    targets: ["positive", "negative"],
    make(r, alt) {
      const [p, q] = draw(r, vars, 2);
      const a = alt ? neg(p) : p,
        na = alt ? p : neg(p);
      const b = r(0, 1) ? neg(q) : q,
        nb = b === q ? neg(q) : q;
      const forms = [
        implies(b, a),
        implies(na, nb),
        implies(nb, na),
        implies(a, b),
      ];
      const c = cards(r, forms.map(math));
      return {
        walkthrough: walk.sequence(
          "Changing a conditional",
          "Form",
          ["If", "Then", "Card"],
          [
            [
              "Given",
              a,
              b,
              "Read the starting condition on the left of the arrow and the consequence on the right.",
            ],
            [
              "Converse",
              b,
              a,
              "Swap the two parts. Keep the signs attached to their letters.",
            ],
            [
              "Inverse",
              na,
              nb,
              "Return to the given statement. Negate both parts, cancelling any double negation.",
            ],
            [
              "Contrapositive",
              nb,
              na,
              "Swap the two parts of the inverse. The result is equivalent to the given statement.",
            ],
          ].map(([label, left, right, instruction], i) => {
            const index = (i + 3) % 4;
            return {
              label,
              cells: [
                left.replace("\\neg ", "¬"),
                right.replace("\\neg ", "¬"),
                c.labels[index],
              ],
              caption: instruction + " This gives " + math(forms[index]) + ".",
            };
          }),
        ),
        prompt:
          "Start with " +
          math(forms[3]) +
          ". Cards are " +
          c.text +
          ". Enter the digits for its converse, inverse and contrapositive in that order.",
        answer: c.sequence([0, 1, 2]),
        hint:
          "For card " +
          c.first +
          ", compare the letter before the arrow with the starting condition " +
          math(a) +
          ". Track its sign separately.",
        explanation: [
          "Swapping gives " + math(forms[0]) + " on card " + c.labels[0] + ".",
          "Negating both gives " +
            math(forms[1]) +
            " on card " +
            c.labels[1] +
            ".",
          "Doing both gives " +
            math(forms[2]) +
            " on card " +
            c.labels[2] +
            ".",
          "Enter " + c.sequence([0, 1, 2]) + ".",
        ],
      };
    },
  },
  {
    id: "fd-negate-all",
    scene: true,
    skill: "logic-statements",
    benchmark: "LT.4.3",
    title: "Find exceptions to an all claim",
    goal: "Count the people who break a one-way or two-way rule.",
    reasonGoal:
      "Explain why a person with only a badge can break one rule while satisfying another.",
    opening:
      "“Every rider wears a helmet” fails as soon as one rider has no helmet. A single case that disproves a claim is called a counterexample. Someone wearing a helmet while walking is allowed. The claim tells us what riders must do and says nothing about walkers.",
    headline: "Which students break the rule?",
    bridge:
      "Suppose 6 students have passes, 5 have badges and 4 have both. Draw a circle for each item. The 4 in the overlap count in both totals. “A student gets a badge if they have a pass” fails for the $6 - 4 = 2$ with only a pass. Requiring a pass for every badge adds the $5 - 4 = 1$ with only a badge. The two-way rule has $2 + 1 = 3$ exceptions.",
    terms: ["biconditional", "counterexample"],
    method: [
      "Read “a badge if a pass” as “if a pass, then a badge.” Start with all pass holders because those are the people covered by the promise.",
      "Subtract the people with both items from the pass total. The rest lack the promised badge.",
      "For “if and only if,” check the reverse promise too. Subtract the overlap from the badge total and add the two single-item counts. Nobody can be in both groups.",
    ],
    watch:
      "“Not everyone” means at least one person fails the rule. A person with neither item breaks neither promise, so leave that group out.",
    secondWatch:
      "The total with passes includes students who have both items. Subtract the overlap before counting missing badges.",
    principle:
      "Let $P$ mean having a pass and $Q$ having a badge. Write $P \\to Q$ for “if $P$, then $Q$.” It fails only when $P$ holds and $Q$ fails. A biconditional means both directions hold. Written $P \\leftrightarrow Q$, it fails exactly when one statement is true and the other is false.",
    coach:
      "Ask why a student with only a badge might be allowed by one rule and excluded by the other.",
    targets: ["implication", "biconditional"],
    make(r, alt) {
      const both = r(3, 12),
        pass = r(1, 14),
        badge = r(1, 14),
        neither = r(1, 10);
      return {
        walkthrough: walk.regions(
          alt ? "agreement" : "pass",
          pass,
          badge,
          both,
          neither,
        ),
        figure: {
          kind: "scene",
          scene: venn("Pass", "Badge", {
            universe: both + pass + badge + neither + " students",
          })
            .totals(both + pass, both + badge)
            .regions({ ab: both })
            .scene({ title: "Students with passes and badges" }),
        },
        prompt:
          "Of " +
          (both + pass + badge + neither) +
          " students, " +
          both +
          " have both a pass and a badge, " +
          (both + pass) +
          " have a pass in all, and " +
          (both + badge) +
          " have a badge in all. How many violate the claim “Every student has a badge " +
          (alt ? "if and only if" : "if") +
          " they have a pass”?",
        answer: alt ? pass + badge : pass,
        hint: alt
          ? "Both directions matter. Exclude the " +
            both +
            " students with both items from each circle total. Which two groups violate the rule?"
          : "Check just the " +
            (both + pass) +
            " pass holders. Which ones lack a badge?",
        explanation: [
          math(both + pass + "-" + both + "=" + pass) +
            (pass === 1
              ? " student has only a pass."
              : " students have only a pass."),
          alt
            ? math(both + badge + "-" + both + "=" + badge) +
              (badge === 1
                ? " student has only a badge."
                : " students have only a badge.") +
              " Either mismatch violates the rule, so the count is " +
              math(pass + "+" + badge + "=" + (pass + badge)) +
              "."
            : "The rule requires a badge only for pass holders. Exactly " +
              pass +
              (pass === 1
                ? " student lacks the required badge."
                : " students lack the required badge."),
        ],
      };
    },
  },
  {
    id: "fd-logic-gates",
    skill: "logic-statements",
    benchmark: "LT.4.4",
    title: "Count outputs of a logic gate",
    goal: "Count how often exactly one signal is on and how often both are off.",
    reasonGoal: "Predict how the result changes when a second signal turns on.",
    opening:
      "A logic gate is a rule that reads on-or-off signals and gives one on-or-off result. Let $P$ mean the left signal is on and $Q$ mean the right is on. With just the left on, exclusive OR, written $P \\oplus Q$, turns on because exactly one signal is on. With both on, exclusive OR turns off. Ordinary OR, written $P \\lor Q$, stays on because at least one signal is on.",
    headline: "Separate the readings into four groups",
    bridge:
      "In 10 readings, the left signal is on 6 times and the right is on 5 times. Both are on 3 times. The left alone accounts for $6 - 3 = 3$ readings and the right alone for $5 - 3 = 2$. Exclusive OR, or XOR, is on $3 + 2 = 5$ times. Adding the shared readings gives $5 + 3 = 8$ with at least one signal on. The mark $\\neg$ means “not.” The gate NOR, written $\\neg(P \\lor Q)$, turns on only for the $10 - 8 = 2$ readings with both signals off.",
    method: [
      "Let $P$ and $Q$ mean the two signals are on. Draw a circle for each signal and put readings with both on into the overlap.",
      "Remove that shared count from each signal total. Add the two single-signal counts to get XOR, written $P \\oplus Q$.",
      "OR, written $P \\lor Q$, needs at least one signal on. Add the overlap once to the XOR count to find the OR count.",
      "The mark $\\neg$ means “not.” NOR reverses the entire OR result, so subtract the OR count from all readings to count $\\neg(P \\lor Q)$.",
    ],
    watch:
      "Subtracting the XOR count from all readings leaves both-on readings as well as both-off readings. Check that all four separate groups add to the total.",
    secondWatch:
      "Adding the two signal totals counts readings with both on twice. Subtract the overlap once to count readings with any signal on.",
    principle:
      "Write $\\land$ for “and.” XOR requires at least one signal on and rules out both on, so $P \\oplus Q$ means $(P \\lor Q) \\land \\neg(P \\land Q)$. NOR requires both signals off. Its rule $\\neg(P \\lor Q)$ means $\\neg P \\land \\neg Q$.",
    coach: "Ask for the result of each gate when both signals are on.",
    targets: ["xor", "nor"],
    make(r, alt) {
      const l = r(5, 25),
        rr = r(6, 23),
        b = r(2, 10),
        n = l + rr + b + r(2, 19);
      return {
        walkthrough: walk.regions(
          alt ? "nor" : "xor",
          l,
          rr,
          b,
          n - l - rr - b,
        ),
        prompt:
          "Across " +
          n +
          " readings, $P$ is on " +
          (l + b) +
          " times, $Q$ is on " +
          (rr + b) +
          " times, and both are on " +
          b +
          " times. In how many readings is " +
          (alt ? "NOR, $\\neg(P \\lor Q)$" : "XOR, $P \\oplus Q$") +
          ", on?",
        answer: alt ? n - l - rr - b : l + rr,
        hint: alt
          ? "Among the " +
            n +
            " readings, count those with at least one input on. Count the " +
            b +
            " shared readings only once. Which readings remain?"
          : "Remove the " +
            b +
            " shared readings from each input count. Which readings have just one input on?",
        explanation: [
          "Subtract the readings with both signals on. The single-input counts are " +
            math(l + b + "-" + b + "=" + l) +
            " and " +
            math(rr + b + "-" + b + "=" + rr) +
            ".",
          alt
            ? "NOR needs both off. Remove the three separate groups with an input on. That leaves " +
              math(n + "-" + l + "-" + rr + "-" + b + "=" + (n - l - rr - b)) +
              "."
            : "XOR accepts exactly the two single-input groups, giving " +
              math(l + "+" + rr + "=" + (l + rr)) +
              ".",
        ],
      };
    },
  },
  {
    id: "fd-equivalent-logic",
    scene: true,
    skill: "logic-equivalence",
    benchmark: "LT.4.5",
    title: "Find a separating row",
    goal: "Compare two rules on every possible pair of inputs and identify exactly where their results differ.",
    reasonGoal:
      "Explain why one disagreement settles the question but one agreement cannot.",
    opening:
      "Let $P$ mean a card is red and $Q$ mean it has a star. A plain red card satisfies $P \\lor Q$, meaning at least one feature is present. It fails $P \\land Q$, meaning both features are present. The sign $\\neg$ means “not.” On that same card, $\\neg Q$ is true because there is no star. But $\\neg(P \\lor Q)$ is false because the card is red.",
    headline: "Equal totals can hide a disagreement",
    bridge:
      "A truth table records every possible pair of inputs and what each rule does with it. The arrow in $P \\to Q$ means “if red, then starred.” This fails only on red cards without stars. The reverse rule $Q \\to P$ fails only on starred cards that are not red. Each rule passes 3 of the 4 rows. Yet they disagree on both rows with just one feature.",
    terms: ["counterexample"],
    method: [
      "Use $T$ for true and $F$ for false. List the values of $P$ then $Q$ as $TT$, $TF$, $FT$ and $FF$. Keep that order for both rules.",
      "Read $\\neg$ as “not,” $\\land$ as “both” and $\\lor$ as “at least one.” Work inside parentheses first. Reverse the whole result when $\\neg$ stands outside.",
      "For an arrow, ask whether the starting part is true while the ending part is false. That is its only failure. For example, $P \\to Q$ holds whenever $P$ is false or $Q$ true.",
      "Compare the two results across each row. Mark every disagreement. If there is none, the rules agree everywhere.",
    ],
    watch:
      "To reverse “at least one is true,” require both to be false. Test one true and one false to see why “at least one is false” is too weak.",
    secondWatch:
      "Matching totals can hide different results. Compare the two answers on each row before deciding that the rules agree.",
    principle:
      "Logical equivalence means agreement for every assignment of truth values. In particular, $P \\to Q$ is equivalent to $\\neg P \\lor Q$. Negating an OR changes it to an AND of the negations. The formulas $\\neg(P \\lor Q)$ and $\\neg P \\land \\neg Q$ agree on all four rows.",
    coach: "Ask why matching on three rows cannot guarantee equivalence.",
    targets: ["implication", "negation"],
    make(r, alt) {
      const flip = !!r(0, 1);
      const a = flip ? "Q" : "P",
        b = flip ? "P" : "Q";
      const same = !!r(0, 1);
      const left = alt ? "\\neg(" + a + " \\lor " + b + ")" : implies(a, b);
      const right = alt
        ? neg(a) + (same ? " \\land " : " \\lor ") + neg(b)
        : neg(same ? a : b) + " \\lor " + (same ? b : a);
      const pairs = rows.map(([p, q]) => (flip ? [q, p] : [p, q]));
      const first = pairs.map(([x, y]) => (alt ? !(x || y) : !x || y));
      const second = pairs.map(([x, y]) =>
        alt ? (same ? !x && !y : !x || !y) : same ? !x || y : !y || x,
      );
      const task = rowTask(
        r,
        first.map((x, i) => x !== second[i]),
        "Where do " + math(left) + " and " + math(right) + " disagree?",
        "Evaluate both formulas on that same input pair.",
        (i) => {
          const [x, y] = pairs[i];
          const leftReason = alt
            ? math(a + " \\lor " + b) +
              " is " +
              truth(x || y) +
              ", so " +
              math(left) +
              " is " +
              truth(first[i]) +
              ". "
            : math(left) +
              " is " +
              truth(first[i]) +
              (!x
                ? " because the condition is false. "
                : y
                  ? " because both parts hold. "
                  : " because the promised result fails. ");
          const terms = alt ? [!x, !y] : same ? [!x, y] : [!y, x];
          return (
            leftReason +
            "The two parts of " +
            math(right) +
            " are " +
            truth(terms[0]) +
            " and " +
            truth(terms[1]) +
            ". " +
            (alt && same ? "AND" : "OR") +
            " gives " +
            truth(second[i]) +
            (first[i] === second[i] ? ". They agree." : ". They differ.")
          );
        },
        [
          {
            heading: "Left",
            values: first,
            caption:
              "Evaluate " +
              math(left) +
              ". " +
              (alt
                ? "Negating OR leaves only the case where both inputs are false."
                : "An implication fails only when the first part is true and the second false."),
          },
          {
            heading: "Right",
            values: second,
            caption:
              "Now evaluate " +
              math(right) +
              " on the same inputs. " +
              (alt
                ? "Negate both inputs before combining them."
                : "Negate the first letter of this formula before applying OR."),
          },
          {
            heading: "Differ?",
            values: first.map((v, i) => v !== second[i]),
            caption:
              "Compare across each row. " +
              (same
                ? "Every pair agrees, so the formulas are equivalent."
                : "A single difference is enough to rule out equivalence."),
          },
        ],
      );
      task.explanation.push(
        same
          ? "Every row agrees, so the rules are equivalent."
          : "A mismatch disproves equivalence.",
      );
      return task;
    },
  },
  {
    id: "fd-argument-test",
    scene: true,
    skill: "logic-inference",
    benchmark: "LT.4.6",
    title: "Test a proposed conclusion",
    goal: "Check whether the facts given force a conclusion, and find every case where they could hold without it.",
    reasonGoal:
      "Construct a case that shows why a true result alone cannot establish its cause.",
    opening:
      "A premise is a statement we take as given. A conclusion is what someone claims follows. An argument is valid if the conclusion must be true whenever all the premises are true. To test an argument, try to make all the premises true and the conclusion false at once.",
    headline: "Two ways to light a lamp",
    bridge:
      "Suppose a lamp always shines while a button is down. If the lamp is dark, the button must be up. But a lit lamp does not tell us which switch was used. A second switch could light it while the button is untouched. That one case defeats the argument that the lit lamp proves someone pressed the button. Let $P$ mean the button is down and $Q$ mean the lamp is on. Write $P \\to Q$ for “if $P$, then $Q$.” The sign $\\neg$ means “not,” so $\\neg Q$ says the lamp is dark.",
    terms: ["counterexample"],
    method: [
      "Let $P$ and $Q$ stand for two statements. List their possible values as $TT$, $TF$, $FT$ and $FF$, with $T$ for true and $F$ for false.",
      "An arrow means “if the first part holds, the second follows.” Drop the row where the arrow starts with a true statement and ends with a false one. That row breaks a premise.",
      "Keep only rows where the second premise also holds. The sign $\\neg$ means “not,” so $\\neg P$ requires $P$ to be false.",
      "Test the conclusion only on the rows left. Each failure is a counterexample, a case that disproves the argument. No failures means the argument is valid.",
    ],
    watch:
      "A false starting condition leaves the result open. To test the claim that the result must also be false, try a row with the condition false and the result true.",
    secondWatch:
      "A false conclusion counts against the argument only when every premise holds. Check each given fact before keeping the row.",
    principle:
      "Given $P \\to Q$, the additional fact $P$ forces $Q$. This is called detachment. The fact $\\neg Q$ forces $\\neg P$ because a true $P$ would require $Q$. Knowing only $Q$ or only $\\neg P$ alongside the arrow does not determine the other statement.",
    coach:
      "Ask for a valid argument whose conclusion can be false if a premise fails.",
    targets: ["affirm", "deny"],
    make(r, alt) {
      const [x, y] = draw(r, vars, 2);
      const valid = !!r(0, 1);
      const reverse = valid === alt;
      const second = reverse ? y : x;
      const conclusion = reverse ? x : y;
      const sign = alt ? neg : (s: string) => s;
      const survivors = rows.map(
        (row) =>
          !(row[vars.indexOf(x)] && !row[vars.indexOf(y)]) &&
          row[vars.indexOf(second)] !== alt,
      );
      const challenge = survivors.map(
        (ok, i) => ok && rows[i][vars.indexOf(conclusion)] === alt,
      );
      const task = rowTask(
        r,
        challenge,
        "Given " +
          math(implies(x, y)) +
          " and " +
          math(sign(second)) +
          ", which rows satisfy both premises but falsify " +
          math(sign(conclusion)) +
          "?",
        "First rule out a true " +
          math(x) +
          " leading to a false " +
          math(y) +
          ".",
        (i) => {
          const row = rows[i];
          if (row[vars.indexOf(x)] && !row[vars.indexOf(y)])
            return (
              math(x) +
              " is true and " +
              math(y) +
              " is false. The premise " +
              math(implies(x, y)) +
              " fails, so skip this row."
            );
          if (!survivors[i])
            return (
              "The arrow holds, but the second premise " +
              math(sign(second)) +
              " is false. Skip this row."
            );
          return (
            "Both premises hold. The conclusion " +
            math(sign(conclusion)) +
            (challenge[i]
              ? " is false, so this is a counterexample."
              : " is true, so this row cannot disprove the argument.")
          );
        },
        [
          {
            heading: "Given",
            values: survivors,
            caption:
              "Mark T only where both premises hold, " +
              math(implies(x, y)) +
              " and " +
              math(sign(second)) +
              ".",
          },
          {
            heading: "Claim",
            values: rows.map((row) => row[vars.indexOf(conclusion)] !== alt),
            caption:
              "Evaluate the conclusion " +
              math(sign(conclusion)) +
              " in each row.",
          },
          {
            heading: "Fails?",
            values: challenge,
            caption:
              "Look for T under Given and F under Claim. " +
              (valid
                ? "No such row exists, so the conclusion follows."
                : "This combination gives a counterexample to the argument."),
          },
        ],
      );
      task.explanation.push(
        valid
          ? "The conclusion holds in every row with true premises, so the argument is valid."
          : "The listed exception makes this argument invalid." +
              (alt
                ? " The starting condition can fail even when the ending statement is true."
                : " A true ending statement does not guarantee that the starting condition holds."),
      );
      return task;
    },
  },
  {
    id: "fd-proof-vocabulary",
    skill: "logic-proof",
    benchmark: "LT.4.7",
    title: "Identify the role of a statement",
    goal: "Tell apart the ideas we start with, the results we establish and the reasons behind them.",
    reasonGoal:
      "Explain why a pattern seen in a few examples may fail in a later case.",
    opening:
      "Imagine explaining a game. You need names for the pieces, rules everyone accepts and reasons why a move works. In mathematics, an undefined term names a basic idea, such as a point, left without a formal definition. An axiom is a statement accepted at the start. A proof is a chain of reasons showing why a result must hold. A result established by proof is called a theorem.",
    headline: "A pattern and its explanation",
    bridge:
      "Try adding two numbers that each split into pairs. Both $2 + 4 = 6$ and $4 + 6 = 10$ split into pairs. Guessing the pattern from examples is called inductive reasoning. Now put any two collections of pairs together. All the pairs stay intact, so the total must also split into pairs. This is deductive reasoning, drawing a conclusion that follows from the starting facts.",
    terms: ["proof", "theorem"],
    method: [
      "Ask whether the phrase names an idea or states a rule. An undefined term is a basic idea left without a formal definition, such as a point. An axiom is a statement accepted at the start.",
      "Separate a proved result, called a theorem, from the reasoning that establishes it, called its proof. For example, the three inside angles of a flat triangle add to half a turn, or 180 degrees. The reasons for that fact are the proof.",
      "Decide whether the reasoning guesses a rule from cases or applies established rules. Predicting the next number from a few terms is inductive. Applying a proved rule to one triangle is deductive.",
      "Match the role in each phrase to a card. Record the matches in phrase order.",
    ],
    watch:
      "The same rule may be given at the start of one problem and proved in another. Look for words such as “assumed,” “predicted” or “proved” before choosing its role.",
    secondWatch:
      "The result and the argument that establishes it have different names. Underline what was shown as the theorem and mark the supporting steps as the proof.",
    principle:
      "A proof must establish the claim in every case it covers. Examples alone can prove a general claim only when they cover every possible case and each has been verified.",
    coach: "Ask for an example of each role from a recent geometry lesson.",
    targets: ["definitions", "instances"],
    make(r, alt) {
      const terms = draw(r, vocabulary.slice(0, 2), 1).concat(
        draw(r, vocabulary.slice(2, 4), 1),
        draw(r, vocabulary.slice(4), 1),
      );
      const selected = draw(r, terms, 3);
      const c = cards(
        r,
        vocabulary.map((item) => item[0]),
      );
      const indices = selected.map((item) => vocabulary.indexOf(item));
      return {
        walkthrough: walk.sequence(
          "The role of each phrase",
          "No.",
          ["Clue", "Term", "Card"],
          selected.map(([term, definition, example], i) => {
            const index = indices[i];
            return {
              label: "[" + (i + 1) + "]",
              cells: [
                [
                  "Basic idea",
                  "Assumed",
                  "Proved",
                  "Steps",
                  "Pattern",
                  "Apply rule",
                ][index],
                [
                  "Undefined",
                  "Axiom",
                  "Theorem",
                  "Proof",
                  "Inductive",
                  "Deductive",
                ][index],
                c.labels[index],
              ],
              caption:
                "“" +
                (alt ? example : definition) +
                "” describes " +
                (index < 4 ? (index < 2 ? "an " : "a ") : "") +
                term +
                ". " +
                (alt
                  ? "Look for " + definition + "."
                  : "One example is " + example + "."),
            };
          }),
        ),
        prompt:
          "Choose a term for each phrase. " +
          selected.map((item) => item[alt ? 2 : 1]).join(" / ") +
          ". Use " +
          c.text +
          ". Enter the three digits in phrase order.",
        answer: c.sequence(indices),
        hint:
          "Decide whether card " +
          c.first +
          " describes a starting point, a result or a way of reasoning.",
        explanation: selected
          .map(([term, definition, example], i) => {
            const reason = [
              "It names a starting idea without making any claim about it.",
              "The rule is accepted before any argument begins.",
              "The phrase names the proved result itself.",
              "The phrase describes the reasoning that establishes the result.",
              "Examples suggest the pattern, but a later case could break it.",
              "An established rule applies to this case, so it forces the conclusion.",
            ][indices[i]];
            return (
              "“" +
              (alt ? example : definition) +
              "” matches " +
              term +
              " on card " +
              c.labels[indices[i]] +
              ". " +
              reason
            );
          })
          .concat("Enter " + c.sequence(indices) + "."),
      };
    },
  },
  {
    id: "fd-induction-step",
    skill: "logic-induction",
    benchmark: "LT.4.7",
    title: "Complete a proof by induction",
    goal: "Find the number multiplying the count of terms after adding one more term.",
    reasonGoal:
      "Explain why a check at the start and a rule for reaching the next case establish every case.",
    opening:
      "A sum is the result of adding numbers. Each number added is a term. Suppose you have a rule for the sum of the first few terms. Checking the first case gives a starting point. If the rule for any count guarantees the rule for the next count, the chain reaches every positive whole number. This way to prove a claim is called mathematical induction. It is deductive reasoning, meaning that each case must follow from established facts. Spotting a pattern in a few cases only suggests a rule.",
    headline: "From three terms to four",
    bridge:
      "Add the first odd numbers, the numbers 1, 3, 5 and so on. The first three give $1 + 3 + 5 = 9$. The next adds 7 to give 16. Squaring means multiplying a number by itself, so $3^2 = 9$ and $4^2 = 16$. Why does the pattern continue? If the first $k$ terms give $k^2$, the next odd number is $2(k+1)-1 = 2k+1$. Adding it gives $k^2 + 2k + 1 = (k+1)^2$.",
    terms: ["proof", "coefficient", "integer"],
    method: [
      "Check the starting case by putting 1 into both the term rule and the proposed sum rule. The first term is the whole sum at that point.",
      "Let $k$ be any positive whole number. Assume the proposed sum works for $k$ terms. This assumption is the induction hypothesis. For example, if term $i$ is $4i$, suppose the sum through term $k$ is $2k(k+1)$.",
      "The letter $i$ names a term’s position. Replace it with $k+1$ to get the next term, $4(k+1)$. Add that term once to the old sum. Multiplying out gives $2k(k+1) + 4(k+1) = 2k^2 + 2k + 4k + 4$.",
      "Group like terms to get $2k^2 + 6k + 4$. The coefficient of $k$, the number multiplying $k$ alone, is 6. Check the entire result against the original sum rule with $k+1$ in place of $k$. Here $2(k+1)(k+2)$ gives the same three parts.",
    ],
    watch:
      "A term like $k(k+1)$ already contributes a copy of $k$ because $k(k+1) = k^2 + k$. Include it when finding the new coefficient.",
    secondWatch:
      "Using the next case as a starting fact makes the reasoning circular. Add the new term to the old sum first, then compare.",
    principle:
      "For a claim about all positive integers, the numbers 1, 2, 3 and so on, prove the first case. Then prove that case $k$ implies case $k+1$ for every positive integer $k$. The first check and this general step together establish every case.",
    coach:
      "Ask what would go wrong if a valid step started from a false base case.",
    targets: ["squares", "consecutive"],
    make(r, alt) {
      const a = r(2, 25);
      const term = alt ? 2 * a + "i" : a + "(2i-1)";
      const current = alt ? a + "k(k+1)" : a + "k^2";
      const next = alt ? a + "(k+1)(k+2)" : a + "(k+1)^2";
      const b = alt ? 3 * a : 2 * a,
        c = alt ? 2 * a : a;
      return {
        walkthrough: walk.sequence(
          "Coefficients of the sum",
          "Part",
          ["k²", "k", "Constant"],
          [
            {
              label: "Old sum",
              cells: [a, alt ? a : 0, 0],
              caption:
                "Separate the coefficients of " +
                math(current) +
                ". " +
                (alt
                  ? "Distribute the product to find the linear term."
                  : "The old sum has no linear term."),
            },
            {
              label: "New term",
              cells: [0, 2 * a, c],
              caption:
                "Substitute $k+1$ for $i$ in " +
                math(term) +
                ". This adds " +
                math(2 * a + "k+" + c) +
                ".",
            },
            {
              label: "New sum",
              cells: [a, b, c],
              caption:
                "Add down each column. The resulting polynomial is " +
                math(a + "k^2+" + b + "k+" + c) +
                ", which factors as " +
                math(next) +
                ".",
            },
          ],
          {
            row: 2,
            column: 1,
            caption:
              "The coefficient of $k$ is " +
              (alt ? a : 0) +
              " + " +
              2 * a +
              " = " +
              b +
              ", so " +
              math("b=" + b) +
              ".",
          },
        ),
        prompt:
          "Term $i$ is " +
          math(term) +
          ". Assume the sum of the first $k$ terms is " +
          math(current) +
          ". After adding the next term the sum is " +
          math(a + "k^2+bk+" + c) +
          ". Find $b$ to complete the induction step.",
        answer: b,
        hint:
          "Keep " +
          math(current) +
          " as the old sum. Replace $i$ by $k+1$ in " +
          math(term) +
          " to find the added term.",
        explanation: [
          "At $k=1$ the sum must equal the first term. The term rule gives " +
            math((alt ? 2 * a + "\\times 1" : a + "(2\\times 1-1)") + "=" + c) +
            ". The sum rule agrees because " +
            math((alt ? a + "\\times 1(1+1)" : a + "\\times 1^2") + "=" + c) +
            ".",
          "Substitute $k+1$ for $i$ to find the new term, " +
            math(
              (alt ? 2 * a + "(k+1)" : a + "(2(k+1)-1)") +
                "=" +
                2 * a +
                "k+" +
                c,
            ) +
            ".",
          alt
            ? "Expand the old sum as " +
              math(current + "=" + a + "k^2+" + a + "k") +
              ". The new term adds another " +
              math(2 * a + "k") +
              ", giving " +
              math(a + "k+" + 2 * a + "k=" + b + "k") +
              "."
            : "The old sum " +
              math(current) +
              " has no term in $k$ alone. The entire " +
              math(b + "k") +
              " comes from the added term.",
          "Keep the squared term and the constant. The new sum is " +
            math(a + "k^2+" + b + "k+" + c) +
            ".",
          "Factoring gives " +
            math(next) +
            ", exactly the claimed formula for $k+1$ terms. The missing coefficient is " +
            math("b=" + b) +
            ".",
        ],
      };
    },
  },
  {
    id: "fd-assemble-proof",
    skill: "logic-proof",
    benchmark: "LT.4.8",
    title: "Build an argument step by step",
    goal: "Put the reasons for a claim in order, starting from what is given or from an assumption that leads to an impossibility.",
    reasonGoal:
      "Explain why an impossible consequence rules out the assumption that produced it.",
    opening:
      "A multiple of 3 is 3 times an integer, a whole number or its negative. For example, $12 = 3 \\times 4$. Double the 12 and you have twice as many groups of 3. A direct proof shows why this always works. If $x = 3m$ for any integer $m$, then $2x = 3(2m)$. Since $2m$ is an integer, $2x$ is a multiple of 3.",
    headline: "Why adding one leaves a gap",
    bridge:
      "Can adding 1 to a multiple of 3 give another multiple of 3? Suppose it could. Then $3n + 1 = 3m$ for integers $n$ and $m$. Subtracting $3n$ gives $1 = 3(m-n)$. Dividing by 3 gives $m-n = \\tfrac{1}{3}$. The difference between two integers must be an integer, yet one third lies strictly between 0 and 1. This impossibility is a contradiction. It rules out the assumption.",
    terms: ["integer", "multiple", "proof", "contradiction"],
    method: [
      "Read the claim first. For a direct proof, start with any number satisfying the given condition. For a proof by contradiction, suppose the claim is false.",
      "Find the line that introduces each letter. Saying $x$ is a multiple of $a$ lets you write $x = am$ for some integer $m$.",
      "In a direct proof, multiply and regroup to keep $a$ visible. Show that the number multiplying $a$ is an integer, so the result fits the definition.",
      "In a contradiction proof, subtract the original multiple from both sides. Divide by the positive group size. Explain why the resulting fraction cannot equal an integer.",
    ],
    watch:
      "Check that each card uses only facts already established. A single example cannot justify a claim about every multiple, so keep the starting integer arbitrary.",
    secondWatch:
      "A difference of integers can be negative. To show the difference is impossible here, check that the fraction lies strictly between 0 and 1.",
    principle:
      "For integers $a$ and $b$ with $0 < b < a$, meaning $b$ is positive and smaller than $a$, the number $\\tfrac{b}{a}$ lies strictly between 0 and 1. Thus $an+b$ cannot equal $am$ for integers $n$ and $m$. Such an equality would force $m-n = \\tfrac{b}{a}$.",
    coach: "Ask which earlier line justifies each new step.",
    targets: ["direct", "contradiction"],
    make(r, alt) {
      const a = r(3, 16),
        b = r(2, a - 1);
      const steps = alt
        ? [
            "Suppose " + math(a + "n+" + b) + " is a multiple of " + a + ".",
            "Then " +
              math(a + "n+" + b + "=" + a + "m") +
              " for some integer $m$.",
            "Thus " + math("m-n=\\tfrac{" + b + "}{" + a + "}") + ".",
            "This integer lies strictly between 0 and 1, an impossibility.",
          ]
        : [
            "Take an arbitrary multiple $x$ of " + a + ".",
            "Write " + math("x=" + a + "m") + " for an integer $m$.",
            "Then " + math(b + "x=" + a + "(" + b + "m)") + ".",
            "Since " +
              math(b + "m") +
              " is an integer, " +
              math(b + "x") +
              " is a multiple of " +
              a +
              ".",
          ];
      const c = cards(r, steps);
      const goal = alt
        ? "For integer $n$, " +
          math(a + "n+" + b) +
          " cannot be a multiple of " +
          a +
          "."
        : "Multiplying a multiple of " +
          a +
          " by " +
          b +
          " gives a multiple of " +
          a +
          ".";
      return {
        walkthrough: walk.sequence(
          alt ? "Proof by contradiction" : "Direct proof",
          "Step",
          ["Reason", "Card"],
          steps.map((line, i) => ({
            label: "[" + (i + 1) + "]",
            cells: [
              (alt
                ? [
                    "Assume opposite",
                    "Definition",
                    "Rearrange",
                    "Contradiction",
                  ]
                : ["Choose x", "Definition", "Regroup", "Conclude"])[i],
              c.labels[i],
            ],
            caption:
              "Card " +
              c.labels[i] +
              ". " +
              line +
              (alt && i === 3 ? " Reject the starting assumption." : ""),
          })),
        ),
        prompt:
          "Prove this claim. " +
          goal +
          " " +
          c.text +
          " Enter the four digits together in proof order.",
        answer: c.sequence([0, 1, 2, 3]),
        hint:
          "Start with " +
          (alt
            ? "the assumption you want to rule out about " +
              math(a + "n+" + b) +
              "."
            : "an arbitrary multiple of " +
              a +
              ", before expressing it as a product."),
        explanation: [
          ...steps.map((line, i) => {
            const reasons = alt
              ? [
                  "Start by assuming the opposite of the claim.",
                  "By the definition of a multiple, the expression must equal " +
                    a +
                    " times an integer.",
                  "Subtract " +
                    math(a + "n") +
                    " from both sides, then divide by " +
                    a +
                    ".",
                  "The difference of two integers must be an integer. But " +
                    math("0<" + b + "<" + a) +
                    " makes this fraction strictly between 0 and 1.",
                ]
              : [
                  "The claim must work for every multiple, so leave its value open.",
                  "This is the definition of a multiple of " + a + ".",
                  "Substitute for $x$ and regroup the factors using " +
                    math(b + "(" + a + "m)=" + a + "(" + b + "m)") +
                    ".",
                  "Multiplying two integers gives an integer, so the result fits the definition.",
                ];
            return "Card " + c.labels[i] + ". " + line + " " + reasons[i];
          }),
          alt
            ? "The contradiction rules out the starting assumption and proves the claim."
            : "The reasoning applies to every starting multiple.",
          "Enter " + c.sequence([0, 1, 2, 3]) + ".",
        ],
      };
    },
  },
  {
    id: "fd-proof-repair",
    skill: "logic-proof",
    benchmark: "LT.4.8",
    title: "Repair a counting proof",
    goal: "Find the most cards that can fit below a stated limit and the first total that forces a box to reach it.",
    reasonGoal:
      "Give an arrangement showing why one fewer card can avoid the target.",
    opening:
      "Put 5 cards into 2 boxes. Can both boxes have fewer than 3? Each could hold at most 2. That leaves room for only $2 \\times 2 = 4$ cards, so the fifth card forces one box to reach 3. This is a proof by contradiction. Assuming the claim is false leads to something impossible.",
    headline: "Two totals on either side of the limit",
    bridge:
      "Try 3 boxes and a target of 4 cards in one box. A split of 3, 2 and 1 keeps every box below 4. So the claim that every box must contain exactly 3 is wrong. The most we can fit is $3 + 3 + 3 = 9$. That split actually works. With 10 cards the extra card has nowhere to go without making a group of 4.",
    terms: ["proof", "contradiction"],
    method: [
      "State the opposite of “some box has at least the target.” Every box would have fewer than the target. Since cards are counted whole, the largest allowed count is one less.",
      "Multiply that limit by the number of boxes. No arrangement staying below the target can hold more, since each box obeys the same limit.",
      "Fill every box to that limit to check the largest total is possible. If asked for the first total that forces the target, add one card.",
    ],
    watch:
      "“At most” allows smaller counts, including zero. Check whether the question asks for the last total that might work or the first total that cannot work.",
    secondWatch:
      "One lopsided arrangement can reach the target early. To prove the target is unavoidable, count how many cards all boxes together could hold below it.",
    principle:
      "Let $b$ be the number of boxes and $k$ the target, both positive whole numbers. Each card goes into exactly one box. With no box reaching $k$, the total is at most $b(k-1)$. Thus $b(k-1)+1$ cards force at least one box to reach $k$. This counting rule is called the pigeonhole principle.",
    coach:
      "Ask for a distribution that reaches the bound without exceeding the limit in any box.",
    targets: ["bound", "threshold"],
    make(r, threshold) {
      const boxes = r(3, 15),
        target = r(3, 18);
      const capacity = boxes * (target - 1);
      return {
        walkthrough: walk.capacity(boxes, target, threshold),
        prompt:
          "Cards go into " +
          boxes +
          " boxes, one box per card. Prove some box must get at least " +
          target +
          " cards when there are enough cards. A draft says “Otherwise, every box holds exactly " +
          (target - 1) +
          " cards.” Repair that step. " +
          (threshold
            ? "What is the smallest total that makes the assumption that no box reaches " +
              target +
              " impossible?"
            : "What is the largest possible total if no box reaches " +
              target +
              "?"),
        answer: capacity + Number(threshold),
        hint:
          "Replace “exactly” by “at most” for a box holding fewer than " +
          target +
          " cards. " +
          (threshold
            ? "What total would first exceed the combined limit?"
            : "What total could all the boxes hold at that limit?"),
        explanation: [
          "Assume every box has fewer than " +
            target +
            " cards. Each holds at most " +
            (target - 1) +
            ", but some can hold fewer.",
          "The largest allowed total is " +
            math(boxes + "\\times " + (target - 1) + "=" + capacity) +
            ". Filling every box to that limit attains it.",
          threshold
            ? "One more card forces some box to reach " +
              target +
              " cards. The least such total is " +
              math(capacity + "+1=" + (capacity + 1)) +
              "."
            : "Any larger total would break the limit. The largest total below the threshold is " +
              capacity +
              ".",
        ],
      };
    },
  },
  {
    id: "fd-inference-chain",
    skill: "logic-inference",
    benchmark: "LT.4.9",
    title: "Link reasons to a conclusion",
    goal: "Link two rules about groups, then apply the result to a particular point inside or outside a circle.",
    reasonGoal:
      "Use a point between two circles to show which reversed claims can fail.",
    opening:
      "Every drummer in the school band is a band member. Every band member is a student. So every drummer in that band is a student. A set is a collection of things. Draw a circle for each set, placing the drummers inside the band and the band inside the students. Such a picture showing how groups fit together is an Euler diagram.",
    headline: "Who must be outside the smallest group?",
    bridge:
      "Nia is outside the student circle. Could she be in the band? That would make her a student, so she must be outside the band too. This puts her outside the drummer circle. By contrast, a student could be in the band or could be outside it. One direction of the rule leaves the other direction open.",
    terms: ["contrapositive", "converse"],
    method: [
      "Read the circle names from the smallest to the largest. Every point in the inner circle is in the middle circle and therefore also in the outer circle.",
      "For a point outside the outer circle, follow the circles in reverse. A point in the middle circle would also be in the outer one. That rules out the middle circle and therefore the inner one.",
      "First choose the rule connecting the two end circles for any point $y$. Then substitute the given point $x$ for $y$. Its known location supplies the starting fact, so the rule gives its conclusion.",
    ],
    watch:
      "Test a proposed reverse rule with a point inside the largest circle but outside the smallest. That point defeats the claim that every member of the larger set belongs to the smaller.",
    secondWatch:
      "A rule about every point must also work for points other than the one marked. Check the nesting before using the marked point.",
    principle:
      "Write $P \\to Q$ for “if $P$, then $Q$.” Linking $P \\to Q$ with $Q \\to R$ gives $P \\to R$ by the law of syllogism. Given $P$, the rule yields $R$ by detachment. Write $\\neg$ for “not.” The contrapositive, $\\neg R \\to \\neg P$, expresses the same rule by reversing and negating both parts.",
    coach:
      "Draw the circles. Place a point inside the outer circle but outside the inner one to test the converse.",
    targets: ["membership", "exclusion"],
    make(r, alt) {
      const [a, b, c] = draw(r, ["A", "B", "C", "D", "E", "F"], 3);
      const member = (name: string, point = "$x$") =>
        point + " is " + (alt ? "outside " : "in ") + math(name);
      const inner = alt ? c : a,
        outer = alt ? a : c;
      const rule =
        "If " + member(inner, "$y$") + ", then " + member(outer, "$y$") + ".";
      const reverse =
        "If " + member(outer, "$y$") + ", then " + member(inner, "$y$") + ".";
      const deck = cards(r, [
        rule,
        member(outer) + ".",
        reverse,
        member(b) + ".",
      ]);
      return {
        walkthrough: walk.nesting(a, b, c, alt, deck.labels[0], deck.labels[1]),
        prompt:
          "In the Euler diagram, circle " +
          math(a) +
          " is entirely inside " +
          math(b) +
          ", which is entirely inside " +
          math(c) +
          ". " +
          member(inner) +
          ". " +
          deck.text +
          " Enter two digits together. First choose the rule that holds for every point $y$ by nesting alone. Then select its conclusion for $x$.",
        answer: deck.sequence([0, 1]),
        hint:
          "Trace the nested circles from " +
          math(inner) +
          " toward " +
          math(outer) +
          ". Test card " +
          deck.first +
          " against that direction.",
        explanation: [
          "Passing through " +
            math(b) +
            " joins the two inclusions. Card " +
            deck.labels[0] +
            " follows. " +
            rule,
          "Use $x$ in place of $y$. The given fact supplies the condition, so card " +
            deck.labels[1] +
            " follows. " +
            member(outer) +
            ".",
          "Enter " + deck.sequence([0, 1]) + ".",
        ],
      };
    },
  },
  {
    id: "fd-tautology",
    skill: "logic-equivalence",
    benchmark: "LT.4.9",
    title: "Always true or always false",
    goal: "Find a rule that always holds and a rule that always fails, even as the facts inside them change.",
    reasonGoal:
      "Show why repeating a statement can give a different result from pairing it with its opposite.",
    opening:
      "Think about one lamp at one instant. If it has just two settings, it must be on or off. It cannot be both at once. A statement true for every allowed choice of facts is called a tautology. A statement false for every choice is called a contradiction.",
    headline: "A statement and its opposite",
    bridge:
      "Let $S$ mean “both switches are on.” Its opposite, written $\\neg S$, means that at least one is off. Turn on both switches. Then $S$ is true and $\\neg S$ is false. Turn off one switch and their values trade places. Exactly one statement holds either way. Repeating $S$ twice would leave both copies true together or false together. Write $\\land$ for “and,” requiring both parts, and $\\lor$ for “or,” requiring at least one.",
    terms: ["contradiction"],
    method: [
      "Give the whole statement inside parentheses a short name, such as $S$. Read $\\land$ as AND, requiring both parts, and $\\lor$ as OR, requiring at least one.",
      "List both inputs on, each one on alone and both off. Find $S$ in each case. The mark $\\neg$ reverses the entire result it precedes.",
      "Join $S$ and its opposite using the rule on the card. OR accepts the true one on every row. AND always fails because one part is false.",
      "Check the cards that repeat the same part. Both AND and OR return that part unchanged. Here the repeated part can be true or false, so these cards give neither extreme.",
    ],
    watch:
      "Keep the parentheses when taking the opposite. To make “both on” false, one switch off is enough. To make “at least one on” false, both must be off.",
    secondWatch:
      "One successful row cannot show a rule always holds. Try making the inner statement false as well as true.",
    principle:
      "Whenever $S$ takes exactly one of the two values true and false, $S \\lor \\neg S$ is a tautology and $S \\land \\neg S$ is a contradiction. This holds even if $S$ contains many smaller statements.",
    coach: "Ask the learner to test an entire two-part statement as one input.",
    targets: ["conjunction", "disjunction"],
    make(r, alt) {
      const [p, q] = draw(r, vars, 2);
      const s = "(" + p + (alt ? " \\lor " : " \\land ") + q + ")";
      const deck = cards(
        r,
        [
          s + " \\lor " + neg(s),
          s + " \\land " + neg(s),
          s + " \\lor " + s,
          s + " \\land " + s,
        ].map(math),
      );
      const inner = rows.map(([pv, qv]) => (alt ? pv || qv : pv && qv));
      return {
        walkthrough: walk.truthTable(rowNames, rows, [
          {
            heading: "S",
            values: inner,
            caption:
              "Let $S$ stand for " +
              math(s) +
              ". " +
              (alt
                ? "At least one true input makes it true."
                : "Both inputs must be true."),
          },
          {
            heading: "¬S",
            values: inner.map((v) => !v),
            caption:
              "Reverse each value of $S$. Every row now contains one true and one false value in these two columns.",
          },
          {
            heading: deck.labels[0],
            values: inner.map((v) => v || !v),
            caption:
              "Card " +
              deck.labels[0] +
              " joins the opposites with OR. Every row is true, so this is a tautology.",
          },
          {
            heading: deck.labels[1],
            values: inner.map((v) => v && !v),
            caption:
              "Card " +
              deck.labels[1] +
              " joins them with AND. Every row is false, so this is a contradiction.",
          },
        ]),
        prompt:
          "Use every possible truth assignment to $P$ and $Q$. " +
          deck.text +
          ". Enter two digits together, first the tautology and then the contradiction.",
        answer: deck.sequence([0, 1]),
        hint:
          "On card " +
          deck.first +
          ", replace each copy of " +
          math(s) +
          " by one letter. Keep any negation marks.",
        explanation: [
          "The inner statement can be true or false. Its negation always has the opposite value.",
          "Card " +
            deck.labels[0] +
            " joins opposites with OR, so it always holds. Card " +
            deck.labels[1] +
            " joins them with AND, so it never holds.",
          "The remaining cards repeat the same value on both sides and can change truth.",
          "Enter " + deck.sequence([0, 1]) + ".",
        ],
      };
    },
  },
  {
    id: "fd-counterexample",
    skill: "logic-proof",
    benchmark: "LT.4.10",
    title: "Disprove a claim with one number",
    goal: "Find the smallest allowed number that meets every condition of a claim but breaks its conclusion.",
    reasonGoal:
      "Explain why one failure can overturn a claim supported by many examples.",
    opening:
      "“Every number divisible by 3 is divisible by 6” fails at 9. Divisible means the division leaves nothing over. We have $9 = 3 \\times 3$, but dividing 9 by 6 leaves 3. A counterexample is a case where every starting condition holds and the promised result fails. One such case disproves a claim about every number in a group.",
    headline: "Why the first candidate might pass",
    bridge:
      "Consider the integers from 7 through 15. Integers are whole numbers and their negatives. Suppose a number must divide evenly by 2 and its square must divide evenly by 4. Must the number itself divide evenly by 4? The first candidate, 8, does. The next, 10, has square $10^2 = 10 \\times 10 = 100$. That is $4 \\times 25$, yet 10 leaves 2 when divided by 4. So 10 is the first failure.",
    terms: ["counterexample", "divisible-by", "multiple", "integer"],
    method: [
      "Identify both endpoints and include them. Start at the first multiple of the required number within those limits. A multiple is the result of multiplying by an integer.",
      "Check every extra condition. Squaring means multiplying a number by itself. If the number is a multiple of 3, its square automatically contains two factors of 3, so it is divisible by 9.",
      "Divide the original number by the promised divisor, the number it should divide evenly by. A nonzero remainder, the amount left over, breaks the conclusion.",
      "If the conclusion holds, move to the next multiple. For multiples of 3, add 3 each time. Testing eligible numbers in order ensures the first failure is the least.",
    ],
    watch:
      "Keep the number and its square separate. A square can divide evenly by the larger divisor even when the original number leaves something over.",
    secondWatch:
      "A number that fails a starting condition cannot disprove the claim. Check the allowed range and each condition before testing the conclusion.",
    principle:
      "A universal claim applies to every allowed input. Write $P$ for all starting conditions together and $Q$ for the conclusion. The claim “for every input, if $P$ then $Q$” fails exactly when at least one allowed input makes $P$ true and $Q$ false.",
    coach: "Ask why the proposed witness is the first possible failure.",
    targets: ["divisibility", "square"],
    make(r, alt) {
      const a = r(3, 11),
        b = alt ? a : r(2, 6),
        k = r(2, 12);
      const lo = a * k - r(0, a - 1),
        hi = a * (k + 2) + r(0, a - 1);
      const d = a * b,
        first = a * k,
        answer = k % b === 0 ? first + a : first;
      const condition = alt
        ? "is divisible by " + a + " and has a square divisible by " + d
        : "is divisible by " + a;
      const candidates = [first, first + a, first + 2 * a];
      return {
        walkthrough: walk.columns(
          "Checking each eligible integer",
          "n",
          candidates.map(String),
          [
            {
              heading: "n÷" + a,
              values: candidates.map((n) => n / a),
              caption:
                "Starting at " +
                lo +
                ", take only multiples of " +
                a +
                ". The quotients show that these are consecutive multiples.",
            },
            ...(alt
              ? [
                  {
                    heading: "n²÷" + d,
                    values: candidates.map((n) => (n * n) / d),
                    caption:
                      "Squaring a multiple of " +
                      a +
                      " produces a multiple of " +
                      d +
                      ". The square passes the extra test in every row.",
                  },
                ]
              : []),
            {
              heading: "Remainder",
              values: candidates.map((n) => n % d),
              caption:
                "Divide each original number by " +
                d +
                ". A nonzero remainder makes the conclusion false.",
            },
          ],
          {
            matches: candidates.map((n) => n === answer),
            caption:
              "The first nonzero remainder occurs at " +
              answer +
              ". This is the least counterexample.",
          },
        ),
        prompt:
          "A claim about integers from " +
          lo +
          " through " +
          hi +
          " says that every number that " +
          condition +
          " must itself be divisible by " +
          d +
          ". Give the least counterexample.",
        answer,
        hint:
          "Start at " +
          lo +
          " and find the first multiple of " +
          a +
          (alt
            ? " in the range. Check its square and the number itself separately."
            : " in the range. Test whether it also divides evenly by " +
              d +
              "."),
        explanation: [
          "The first multiple of " +
            a +
            " in range is " +
            math(a + "\\times " + k + "=" + first) +
            ".",
          ...(alt
            ? [
                "The square of any multiple of " +
                  a +
                  " is divisible by " +
                  d +
                  " because " +
                  math(a + "\\times " + a + "=" + d) +
                  ".",
              ]
            : []),
          ...(answer !== first
            ? [
                "The first value is divisible by " +
                  d +
                  ", so move to " +
                  math(first + "+" + a + "=" + answer) +
                  ".",
              ]
            : []),
          "Dividing " +
            answer +
            " by " +
            d +
            " leaves a remainder of " +
            (answer % d) +
            ". The least counterexample is " +
            answer +
            ".",
        ],
      };
    },
  },
  {
    id: "fd-policy-logic",
    skill: "logic-statements",
    benchmark: "LT.4.1",
    title: "Translate a rule and its violation",
    goal: "Translate a rule containing “if” or “only if” and describe exactly what would break it.",
    reasonGoal:
      "Give an example of a requirement that must be met but does not guarantee the result.",
    opening:
      "Compare two rules. “You get a seat if you have a ticket” promises a seat to each ticket holder. “You get a seat only if you have a ticket” requires a ticket for every seated person. A ticket holder left standing breaks the first promise. A seated person without a ticket breaks the second.",
    headline: "A ticket and a reservation",
    bridge:
      "Let $B$ mean getting a seat, $T$ having a ticket and $R$ having a reservation. The arrow means “if … then” and $\\land$ means both. Under $B \\to (T \\land R)$, a seated rider with just a ticket breaks the rule. Now use $\\lor$, meaning “or.” The rule $B \\to (T \\lor R)$ allows that seated rider because it requires at least one document. Having a document still does not guarantee a seat. Write $\\neg$ for “not.” Then $B \\land \\neg(T \\lor R)$ describes a violation of the second rule. The rider has a seat but neither document.",
    method: [
      "Name each event. Use parentheses to group the conditions that belong together. Write $\\land$ when both must hold and $\\lor$ when at least one must hold.",
      "For “a badge if the condition holds,” the condition is sufficient, meaning enough to guarantee a badge. Put the condition before the arrow.",
      "For “a badge only if the condition holds,” the condition is necessary, meaning required for the badge. Put the badge before the arrow and the requirement after it.",
      "To describe a violation, keep the entire starting part true and require the entire ending part to be false. Use $\\neg$ for “not” and $\\land$ to join these two facts.",
    ],
    watch:
      "Check which side of the arrow contains the combined condition. Before the arrow, a violation needs that condition true and the badge missing. After the arrow, it needs a badge and that condition false. To make AND false, at least one item must be missing. To make OR false, both must be missing.",
    secondWatch:
      "The word “only” can change which side starts the rule. Read “you get a badge only if you signed in” as “every badge holder signed in.”",
    principle:
      "For statements $P$ and $Q$, the rule $P \\to Q$ fails exactly when $P \\land \\neg Q$ holds. Either part may itself be a combination of several statements. Reversing the arrow changes which failure to look for.",
    coach:
      "Ask whether a student who meets the stated requirement must receive a badge.",
    targets: ["sufficient", "necessary"],
    make(r, only) {
      const both = !!r(0, 1);
      const condition = both ? "(S \\land P)" : "(S \\lor P)";
      const rule = implies(condition, "B"),
        reversed = implies("B", condition);
      const violation = condition + " \\land \\neg B",
        other = "B \\land " + neg(condition);
      const deck = cards(r, [rule, reversed, violation, other].map(math));
      const first = Number(only),
        second = first + 2;
      const breaches = rows.map(([c, badge]) =>
        only ? badge && !c : c && !badge,
      );
      return {
        walkthrough: walk.columns(
          "When does the policy fail?",
          "Case",
          rowNames,
          [
            {
              heading: "C",
              values: rows.map(([c]) => c),
              caption:
                "Let $C$ mean " +
                math(condition) +
                ". " +
                (both
                  ? "Both requirements must hold."
                  : "At least one makes the condition true."),
            },
            {
              heading: "B",
              values: rows.map(([, badge]) => badge),
              caption:
                "Pair each condition value with each possible badge outcome.",
            },
            {
              heading: deck.labels[first],
              values: rows.map(([c, badge]) =>
                only ? !badge || c : !c || badge,
              ),
              caption:
                (only
                  ? "“Only if” makes the badge the trigger."
                  : "“If” makes the condition the trigger.") +
                " Card " +
                deck.labels[first] +
                " gives " +
                math(only ? reversed : rule) +
                ".",
            },
            {
              heading: deck.labels[second],
              values: breaches,
              caption:
                "A true trigger with a false consequence violates the rule. Card " +
                deck.labels[second] +
                " gives " +
                math(only ? other : violation) +
                ".",
            },
          ],
          {
            matches: breaches,
            caption: only
              ? "A badge issued despite a failed condition breaks the rule."
              : "The condition holds but the badge is missing.",
          },
        ),
        prompt:
          "Let $B$ mean receiving a badge, $S$ signing in and $P$ having a pass. A student receives a badge " +
          (only ? "only if" : "if") +
          " they " +
          (both
            ? "sign in and have a pass"
            : "sign in or have a pass or both") +
          ". " +
          deck.text +
          ". Enter two digits together, first the rule and then the condition for a violation.",
        answer: deck.sequence([first, second]),
        hint:
          "On card " +
          deck.first +
          ", treat " +
          math(condition) +
          " as one statement. Which event triggers the rule?",
        explanation: [
          (only
            ? "Receiving a badge requires " + math(condition)
            : "Meeting " + math(condition) + " guarantees a badge") +
            ". This gives " +
            math(only ? reversed : rule) +
            " on card " +
            deck.labels[first] +
            ".",
          (only
            ? "A badge issued without meeting the requirement"
            : "Meeting the condition without receiving a badge") +
            " breaks the rule. This is " +
            math(only ? other : violation) +
            " on card " +
            deck.labels[second] +
            ".",
          "Enter " + deck.sequence([first, second]) + ".",
        ],
      };
    },
  },
  {
    id: "fd-separating-value",
    skill: "logic-equivalence",
    benchmark: "LT.4.5",
    title: "Find a witness to disagreement",
    goal: "Find the smallest allowed number on which two rules give different answers.",
    reasonGoal:
      "Explain why a number on neither list cannot distinguish these pairs of rules.",
    opening:
      "A number is divisible by 2 when it splits into pairs with nothing left over. It is divisible by 3 when it splits into groups of 3. The number 6 passes both tests, 8 passes only the first and 7 passes neither. To separate two rules built from the tests, find the pattern of passes and failures that makes just one rule true.",
    headline: "Two lists of multiples",
    bridge:
      "Look from 5 through 12. The multiples of 2, numbers you reach by counting in twos, are 6, 8, 10 and 12. The multiples of 3 are 6, 9 and 12. The first shared number is 6. It passes “at least one” but fails “exactly one.” The first number on just one list is 8. At 8, “if divisible by 2, then divisible by 3” fails while the reverse holds. Let $P$ and $Q$ name the two tests. Use $P \\lor Q$ for “at least one,” $P \\oplus Q$ for “exactly one” and $P \\to Q$ for “if the first passes, then the second passes.”",
    terms: ["multiple", "divisible-by"],
    method: [
      "Let $P$ and $Q$ name the two tests. Inclusive OR, written $P \\lor Q$, accepts either or both. Exclusive OR, written $P \\oplus Q$, accepts exactly one. To separate them, look for a number passing both.",
      "Read $P \\to Q$ as “if $P$, then $Q$.” It fails only when $P$ holds and $Q$ fails. Reversing the arrow swaps that failure. To separate the arrows, look for a number passing just one test.",
      "Start each list at its first multiple within the allowed limits. Compare the two smallest entries. Equal entries belong to both lists. The smaller of two unequal entries belongs to one list at this stage.",
      "If the pattern is wrong, advance the list with the smaller entry by its step size. On a tie, advance both. Stop at the first qualifying number.",
    ],
    watch:
      "Include the lower endpoint if it passes a test. A number before the starting point cannot answer a question about the given interval.",
    secondWatch:
      "Advancing both lists at once can skip a match. When entries differ, keep the larger one in place until the smaller list catches up.",
    principle:
      "Two rules are equivalent on a collection of numbers when they agree for every number there. A pair of truth values that separates the rules must actually occur in the collection. Numbers on neither list make both OR rules false and both arrows true.",
    coach:
      "Ask why testing a number that is a multiple of neither divisor cannot distinguish these pairs.",
    targets: ["reverse", "exclusive"],
    make(r, xor) {
      const [a, b] = draw(r, [2, 3, 4, 5, 6, 7, 8, 9], 2);
      const lo = r(11, 50),
        hi = lo + a * b;
      const next = (d: number) => Math.ceil(lo / d) * d;
      let first = next(a),
        second = next(b);
      if (xor) {
        while (first !== second) {
          if (first < second) first += a;
          else second += b;
        }
      } else if (first === second) {
        first += a;
        second += b;
      }
      const answer = Math.min(first, second);
      const earliest = Math.min(next(a), next(b));
      return {
        walkthrough: walk.multiples(a, b, lo, answer, xor),
        prompt:
          "For integers from " +
          lo +
          " through " +
          hi +
          ", let $P$ mean divisible by " +
          a +
          " and $Q$ mean divisible by " +
          b +
          ". Find the least integer where " +
          (xor
            ? "$P \\lor Q$ (inclusive OR) and $P \\oplus Q$ (exclusive OR)"
            : "$P \\to Q$ and $Q \\to P$") +
          " disagree.",
        answer,
        hint:
          "Start at " +
          lo +
          ". List the multiples of " +
          a +
          " and " +
          b +
          (xor
            ? " in two columns. When do inclusive and exclusive OR differ?"
            : " in two columns. When can one arrow fail while its reverse holds?"),
        explanation: [
          xor
            ? "Only a common multiple makes inclusive OR true and exclusive OR false."
            : "If both conditions have the same truth value, both implications hold. Find a multiple of just one divisor.",
          "The first multiples of " +
            a +
            " and " +
            b +
            " in range are " +
            next(a) +
            " and " +
            next(b) +
            ", respectively.",
          xor
            ? "Advance the smaller entry by its divisor until the lists meet. The first match is " +
              math(
                answer +
                  "=" +
                  a +
                  "\\times " +
                  answer / a +
                  "=" +
                  b +
                  "\\times " +
                  answer / b,
              ) +
              "."
            : (next(a) === next(b)
                ? "Skip the shared value " +
                  earliest +
                  ". The next entries are " +
                  first +
                  " and " +
                  second +
                  ". "
                : "") +
              "The earliest unshared entry is " +
              answer +
              ", a multiple of " +
              (answer % a === 0 ? a : b) +
              " only.",
        ],
      };
    },
  },
  {
    id: "fd-alarm-inference",
    skill: "logic-inference",
    benchmark: "LT.4.6",
    title: "What does a silent alarm prove?",
    goal: "Use an alarm rule to work out which readings are possible and how many pairs they make.",
    reasonGoal:
      "Explain why silence rules out a cause while hearing the alarm can leave that cause uncertain.",
    opening:
      "An alarm always sounds if a door opens. Silence tells you the door stayed closed. Hearing the alarm tells you less about the door because a window could have triggered it too. The rule says opening the door is enough to sound the alarm. It leaves other causes possible.",
    headline: "Two readings from one to five",
    bridge:
      "Suppose readings run from 1 through 5. A reading of at least 3 forces an alarm. Silence on the first reading leaves 1 or 2. An alarm on the second reading allows any of the 5 values. Even a second reading of 1 could come with an alarm from another cause. Each of 2 first readings allows 5 second readings, giving $2 \\times 5 = 10$ pairs.",
    terms: ["ordered-pair", "contrapositive"],
    method: [
      "Mark every reading that forces the alarm. “At least” includes the cutoff and all higher readings. “At most” includes the cutoff and all lower readings.",
      "For silence, cross out the marked readings. Count the remaining whole numbers by subtracting the first from the last and adding 1 to include both endpoints.",
      "For an alarm, keep the entire list. Another trigger allows the alarm to sound even for a reading outside the marked group.",
      "An ordered pair records the first reading followed by the second. Each possible first reading can accompany every possible second reading, including itself. Multiply the two counts.",
    ],
    watch:
      "Exclude the cutoff itself from the silent readings. Test your second list by asking whether a different cause could explain the alarm at its smallest and largest values.",
    secondWatch:
      "The readings can repeat. Include a pair with the same value twice whenever that value is allowed at both times.",
    principle:
      "Let $P$ mean the reading forces an alarm and $Q$ mean the alarm sounds. The arrow in $P \\to Q$ expresses “if $P$, then $Q$.” The mark $\\neg$ means “not.” From that rule and $\\neg Q$ we can infer $\\neg P$. This reasoning is called modus tollens. Knowing $Q$ alone does not establish $P$.",
    coach:
      "Ask for a pair in which the second reading alone would not have forced the alarm to sound.",
    targets: ["high", "low"],
    make(r, low) {
      const lo = r(1, 12),
        cut = lo + r(2, 10),
        hi = cut + r(2, 10);
      const silent = low ? hi - cut : cut - lo;
      const total = hi - lo + 1;
      return {
        walkthrough: walk.alarm(lo, hi, cut, low, silent, total),
        prompt:
          "Two readings are integers from " +
          lo +
          " through " +
          hi +
          ". The alarm must sound whenever a reading is " +
          (low ? "at most " : "at least ") +
          cut +
          ". Other triggers can also sound it. It is silent on the first reading and sounds on the second. How many ordered pairs of readings are possible, allowing repeats?",
        answer: silent * total,
        hint:
          "Silence rules out " +
          cut +
          (low ? " and every lower reading." : " and every higher reading.") +
          " Could the second alarm have another cause?",
        explanation: [
          "The first reading must be " +
            (low ? "above " : "below ") +
            cut +
            ". Counting from " +
            (low ? cut + 1 : lo) +
            " through " +
            (low ? hi : cut - 1) +
            " gives " +
            math(
              (low ? hi : cut - 1) +
                "-" +
                (low ? cut + 1 : lo) +
                "+1=" +
                silent,
            ) +
            " choices.",
          "The alarm could have another cause, so every second reading is possible. There are " +
            math(hi + "-" + lo + "+1=" + total) +
            " choices.",
          "Any first choice can accompany any second choice. That gives " +
            math(silent + "\\times " + total + "=" + silent * total) +
            " pairs.",
        ],
      };
    },
  },
];
