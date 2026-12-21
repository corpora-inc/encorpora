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
const patterns = (values: boolean[]) =>
  values.map((v) => (v ? "T" : "F")).join("");
const rowSetup =
  "Rows give the truth of $P$ then $Q$. $T$ means true and $F$ means false.";
function rowTask(
  r: Random,
  values: boolean[],
  question: string,
  hint: string,
  reason: string,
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
      reason,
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
    goal: "Match three statements to formulas, or read three formulas in words.",
    opening:
      "A sentence that can be true or false is a proposition. Use $P$ for one sentence and $Q$ for another. A symbol between them tells how to combine their meanings.",
    method: [
      "Match “both” with $\\land$ and “at least one” with $\\lor$. The mark $\\neg$ reverses the truth of what follows.",
      "An arrow points from the condition to its consequence. A double arrow requires both directions.",
      "Read each translation back in words and record its digit.",
    ],
    watch: "Keep the arrow pointing from the “if” part to the “then” part.",
    principle:
      "The statement $P \\to Q$ excludes just one case, a true $P$ with a false $Q$. The statement $P \\leftrightarrow Q$ requires matching truth values.",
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
            ([words, tex], i) =>
              "Card " +
              c.labels[i] +
              " matches “" +
              words +
              "” with " +
              math(tex) +
              ".",
          ),
      };
    },
  },
  {
    id: "fd-truth-table",
    scene: true,
    skill: "logic-statements",
    benchmark: "LT.4.2",
    title: "Complete a truth table",
    goal: "Find every row where a compound statement is true.",
    opening:
      "A truth table lists each possible combination of true and false inputs. Two statements give four rows. Start with the simpler part of a rule and carry its value into the next part.",
    method: [
      "A negation, written $\\neg$, swaps true and false. Apply it to the letter it marks.",
      "An AND sign $\\land$ requires both inputs. An OR sign $\\lor$ requires at least one.",
      "Test the rule on each row and record every success.",
    ],
    watch: "A true input on each side also satisfies OR.",
    principle:
      "For two independent truth inputs, TT, TF, FT and FF exhaust the possibilities. A compound statement assigns a single truth value to each row.",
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
        "In TT, TF, FT, FF order, reversing " +
          math(vars[flip]) +
          " and requiring " +
          (alt ? "at least one true input" : "both inputs to be true") +
          " gives " +
          patterns(values) +
          ".",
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
    goal: "Build the converse, inverse and contrapositive of a rule.",
    opening:
      "A conditional promises that if one statement holds, a second follows. You can swap the two parts, reverse the truth of each, or do both.",
    method: [
      "Call the condition $P$ and the conclusion $Q$. Write the rule as $P \\to Q$.",
      "Swap the parts for the converse. Negate both parts for the inverse.",
      "Swap and negate both parts for the contrapositive. Two negations cancel.",
    ],
    watch:
      "An implication and its converse need not agree. A square is a rectangle, but a rectangle need not be a square.",
    principle:
      "An implication and its contrapositive fail in the same cases. The converse and the inverse are equivalent to each other.",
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
    goal: "Count exactly which records would disprove a rule.",
    opening:
      "One exception defeats a claim about every case. “Not all” means at least one case fails. The kind of exception depends on whether the rule works in one direction or both.",
    method: [
      "For “if a student has a pass, then the student has a badge,” inspect the pass holders without badges.",
      "For “if and only if,” also include badge holders without passes.",
      "Count each failing group once.",
    ],
    watch: "Someone with neither item satisfies both kinds of rule.",
    principle:
      "Negating “all satisfy the rule” gives “some violate the rule.” The biconditional, written $P \\leftrightarrow Q$, fails whenever the two truth values differ.",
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
          both +
            pass +
            " − " +
            both +
            " = " +
            pass +
            (pass === 1
              ? " student has only a pass."
              : " students have only a pass."),
          alt
            ? both +
              badge +
              " − " +
              both +
              " = " +
              badge +
              (badge === 1
                ? " student has only a badge."
                : " students have only a badge.") +
              " Either mismatch violates the rule, so the count is " +
              pass +
              " + " +
              badge +
              " = " +
              (pass + badge) +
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
    goal: "Calculate how often a two-input rule gives a true output.",
    opening:
      "A gate combines two on or off signals. Exclusive OR, called XOR, turns on for exactly one input. NOR turns on when neither input is on.",
    method: [
      "Split the readings into both on, left only, right only and both off.",
      "Subtract the overlap once from each input total to isolate the two single-input groups.",
      "Use those groups for XOR. For NOR subtract all readings with any input on from the total.",
    ],
    watch: "The readings with both on appear in both input totals.",
    principle:
      "XOR is $(P \\lor Q) \\land \\neg(P \\land Q)$. NOR is $\\neg(P \\lor Q)$. The symbol $\\neg$ reverses a truth value.",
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
          "The single-input counts are " +
            (l + b) +
            " − " +
            b +
            " = " +
            l +
            " and " +
            (rr + b) +
            " − " +
            b +
            " = " +
            rr +
            ".",
          alt
            ? "NOR needs both off. Remove the three disjoint groups with an input on. That leaves " +
              n +
              " − " +
              l +
              " − " +
              rr +
              " − " +
              b +
              " = " +
              (n - l - rr - b) +
              "."
            : "XOR accepts exactly the two single-input groups, giving " +
              l +
              " + " +
              rr +
              " = " +
              (l + rr) +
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
    goal: "Identify every input where two formulas disagree.",
    opening:
      "Two rules can look different and still produce exactly the same outputs. One row with different results settles the question. To establish agreement, check every possibility.",
    method: [
      "In the same row order, find the output for each rule. An arrow fails only when true leads to false.",
      "For $\\neg$, reverse the truth of the entire part it marks. The symbol $\\land$ requires both parts, and $\\lor$ requires at least one.",
      "Compare matching rows, and mark each pair of different outputs.",
    ],
    watch: "Equal counts of true outputs can hide different rows.",
    principle:
      "Two propositions are logically equivalent exactly when their truth columns agree in every row.",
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
        "In TT, TF, FT, FF order, the first formula gives " +
          patterns(first) +
          " and the second gives " +
          patterns(second) +
          ".",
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
    goal: "Find the rows in which all premises hold but a proposed conclusion fails.",
    opening:
      "A premise is a statement we take as given. An argument is valid if its conclusion must follow whenever all its premises hold. To test it indirectly, try to make the conclusion false.",
    method: [
      "Follow the arrow in the premise. Drop the row where its starting statement is true and its ending statement is false.",
      "Keep only rows where the second premise is true. Read $\\neg$ as “not.”",
      "Check whether the conclusion can be false in any remaining row.",
    ],
    watch:
      "A false conclusion challenges the argument only if all the premises are true.",
    principle:
      "The law of detachment derives $Q$ from $P \\to Q$ and $P$. Deriving $P$ from $Q$ and that same arrow is invalid without further information.",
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
        "Both premises hold on " +
          rowNames.filter((_, i) => survivors[i]).join(", ") +
          ". Check " +
          math(sign(conclusion)) +
          " only there.",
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
          ? "The conclusion must hold, so this argument is valid."
          : "The listed exception makes this argument invalid.",
      );
      return task;
    },
  },
  {
    id: "fd-proof-vocabulary",
    skill: "logic-proof",
    benchmark: "LT.4.7",
    title: "Identify the role of a statement",
    goal: "Distinguish starting assumptions, results, arguments and kinds of reasoning.",
    opening:
      "To build a mathematical theory, we start with some basic ideas and assumptions. A result follows only after we explain how those starting points lead to it.",
    method: [
      "An undefined term names a basic idea. An axiom is a statement accepted at the start.",
      "A theorem is an established result. A proof is the argument that establishes it.",
      "Inductive reasoning suggests a pattern from examples. Deductive reasoning draws a conclusion that follows from given rules.",
    ],
    watch: "A theorem names the result. Its proof supplies the reasons.",
    principle:
      "Checking examples may suggest a claim. A deductive proof must account for all cases allowed by the claim.",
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
        explanation: selected.map(
          ([term, definition], i) =>
            "Use " +
            c.labels[indices[i]] +
            " for " +
            term +
            ". It describes " +
            definition +
            ".",
        ),
      };
    },
  },
  {
    id: "fd-induction-step",
    skill: "logic-induction",
    benchmark: "LT.4.7",
    title: "Complete a proof by induction",
    goal: "Supply a missing coefficient that makes the next case follow from the previous one.",
    opening:
      "A proof by induction starts with one verified case. Then it shows how the truth of any one case guarantees the next. Together they establish the claim for every integer from the start onward.",
    method: [
      "Check the proposed sum at one term.",
      "Assume the formula for $k$ terms. This is the induction hypothesis. Add the next term once.",
      "Expand the result and compare it with the proposed formula for $k+1$ terms.",
    ],
    watch:
      "Use the claim at $k$ only. The case $k+1$ is what you must establish.",
    principle:
      "For a claim about all positive integers, a proof by induction needs the case $n=1$ and the implication from case $k$ to case $k+1$ for every positive integer $k$.",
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
          "The first term is " +
            c +
            ", which equals the proposed sum at $k=1$.",
          "The new term is " +
            math(2 * a + "k+" + c) +
            ". Adding it to " +
            math(current) +
            " gives " +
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
    goal: "Order the steps of a direct proof or a proof by contradiction.",
    opening:
      "A proof links each claim to a reason. A direct proof starts with what is given. A proof by contradiction starts by assuming the desired conclusion is false, then shows that this assumption is impossible.",
    method: [
      "Locate the starting assumption. Find the line introducing each new letter before using it.",
      "Apply the definition of a multiple. Any multiple of an integer equals that integer times another integer.",
      "Finish by deriving the claim directly or by rejecting the assumption that caused the contradiction.",
    ],
    watch:
      "An example about one multiple cannot establish a claim about all multiples.",
    principle:
      "If assuming the opposite leads to a contradiction, the opposite is false. In these proofs a number between 0 and 1 cannot be an integer.",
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
          ...steps.map(
            (line, i) =>
              "Step [" + (i + 1) + "] uses card " + c.labels[i] + ". " + line,
          ),
          alt
            ? "The assumption must be false, which proves the claim."
            : "The reasoning applies to every starting multiple.",
        ],
      };
    },
  },
  {
    id: "fd-proof-repair",
    skill: "logic-proof",
    benchmark: "LT.4.8",
    title: "Repair a counting proof",
    goal: "Replace a faulty step in a proof by contradiction with a sharp bound.",
    opening:
      "If five cards go into two boxes, at least one box gets three cards. Suppose neither did. Each could hold at most two, leaving room for only four. The fifth card contradicts that assumption.",
    method: [
      "Negate the claim exactly. If no box reaches the target, each has at most one fewer than the target.",
      "Multiply that limit by the number of boxes. Filling every box to the limit shows the bound is attainable.",
      "One card more than that total makes the assumption impossible. This proves some box reaches the target.",
    ],
    watch:
      "An average need not be a whole number. Showing that every box has the same number of cards is unnecessary.",
    principle:
      "The pigeonhole principle forces some box to hold at least $k$ cards when the total exceeds $b(k-1)$ for $b$ boxes. Both $b$ and $k$ are positive integers.",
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
            boxes +
            " × " +
            (target - 1) +
            " = " +
            capacity +
            ". Filling every box to that limit attains it.",
          threshold
            ? "One more card exceeds the bound, forcing some box to reach " +
              target +
              " cards. The least such total is " +
              capacity +
              " + 1 = " +
              (capacity + 1) +
              "."
            : "Any larger total would break the limit. The largest total that avoids the claim is " +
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
    goal: "Connect inclusion rules to a fact, then derive its consequence.",
    opening:
      "Imagine three circles, each inside the next. Any point in the smallest must belong to both larger circles. Drawings like this show how sets fit together. They are called Euler diagrams.",
    method: [
      "Join two rules with a common middle. From $P \\to Q$ and $Q \\to R$, infer $P \\to R$. This is a syllogism.",
      "Apply a rule to a known fact. For example, $P$ and $P \\to R$ give $R$ by detachment.",
      "To reason backward, reverse the arrow and negate both parts. Being outside a large circle excludes its inner circles.",
    ],
    watch:
      "Membership in an outer circle alone tells you nothing certain about membership in the smallest one.",
    principle:
      "Inclusion is transitive. If every member of one set belongs to a second set, and every member of the second belongs to a third, the first set lies inside the third.",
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
        ],
      };
    },
  },
  {
    id: "fd-tautology",
    skill: "logic-equivalence",
    benchmark: "LT.4.9",
    title: "Always true or always false",
    goal: "Find a tautology and a contradiction among related formulas.",
    opening:
      "“It rains or it does not rain” is always true. A statement that holds for every input is a tautology. A statement that fails for every input is a contradiction.",
    method: [
      "Treat the entire expression inside parentheses as one statement. Read $\\neg$ as reversing its truth.",
      "OR, written $\\lor$, needs at least one true input. AND, written $\\land$, needs both.",
      "Test whether changing the truth of the inner statement can change the result.",
    ],
    watch: "A statement true on just one row need not be a tautology.",
    principle:
      "For any proposition $S$, the statement $S \\lor \\neg S$ is always true and $S \\land \\neg S$ is always false.",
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
        ],
      };
    },
  },
  {
    id: "fd-counterexample",
    skill: "logic-proof",
    benchmark: "LT.4.10",
    title: "Disprove a claim with one number",
    goal: "Give the least integer in a range that satisfies a condition but violates the promised result.",
    opening:
      "A counterexample is one case that fits a claim’s assumptions and breaks its conclusion. One such case disproves a rule about every integer, even if a thousand examples support it.",
    method: [
      "List the multiples of the required number in increasing order, starting inside the stated range.",
      "Test the extra condition on the first allowed value. If the claim holds there, try the next multiple.",
      "Verify both the assumption and the failure of the conclusion before reporting a witness.",
    ],
    watch:
      "An integer outside the range cannot disprove a rule about the range.",
    principle:
      "To disprove a universal implication, produce one input from its domain with a true condition and a false conclusion.",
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
            a +
            " × " +
            k +
            " = " +
            first +
            ".",
          ...(alt
            ? [
                "The square of any multiple of " +
                  a +
                  " is divisible by " +
                  d +
                  " because " +
                  a +
                  " × " +
                  a +
                  " = " +
                  d +
                  ".",
              ]
            : []),
          ...(answer !== first
            ? [
                "The first value is divisible by " +
                  d +
                  ", so move to " +
                  first +
                  " + " +
                  a +
                  " = " +
                  answer +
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
    goal: "Write a rule with three statements and describe exactly what would break it.",
    opening:
      "A ticket may be required for entry without being enough to guarantee entry. “Enter only if you have a ticket” puts entry first in the arrow. “Enter if you have a ticket” puts the ticket first.",
    method: [
      "Find the condition that triggers the rule. Put it before the arrow and the promised result after it.",
      "Group related conditions with parentheses. Use $\\land$ for both and $\\lor$ for at least one.",
      "A violation requires the trigger to hold and the entire promised result to fail. Negate that result with $\\neg$.",
    ],
    watch:
      "Keep the words “only if” together. The requirement that follows them goes after the arrow.",
    principle:
      "An implication $P \\to Q$ fails exactly in the cases described by $P \\land \\neg Q$, even when either part is itself a compound statement.",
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
                  : "Either requirement is enough."),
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
        ],
      };
    },
  },
  {
    id: "fd-separating-value",
    skill: "logic-equivalence",
    benchmark: "LT.4.5",
    title: "Find a witness to disagreement",
    goal: "Find the first integer that makes two proposed rules give different results.",
    opening:
      "A rule can be tested on an actual number. Two rules about numbers are equivalent on a range if they agree on every number there. To disprove equivalence, find one input where only one rule holds.",
    method: [
      "Write down which truth values would make the formulas disagree. Inclusive OR accepts either input or both. Exclusive OR accepts exactly one.",
      "For the reverse of an implication, compare the two directions when just one condition is true.",
      "List multiples of each divisor from the lower limit. Check them in order for the first required pattern.",
    ],
    watch:
      "An abstract truth assignment settles the question only if an allowed integer realizes it.",
    principle:
      "The formulas $P \\lor Q$ and $P \\oplus Q$ differ only when both inputs are true. The implications $P \\to Q$ and $Q \\to P$ differ exactly when one input is true and the other is false.",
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
              answer +
              " = " +
              a +
              " × " +
              answer / a +
              " = " +
              b +
              " × " +
              answer / b +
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
    goal: "Use an alarm rule to count possible readings and test an inference in reverse.",
    opening:
      "Imagine an alarm that always sounds for a reading of 8. Silence rules out 8. Hearing it does not prove the reading was 8, because another trigger may be responsible.",
    method: [
      "When the alarm is silent, exclude every reading that would force it to sound.",
      "When it sounds, keep every reading allowed by the rule. A sufficient trigger need not be the only cause.",
      "Count the readings at each time. Multiply the counts because every possible first reading can be paired with every possible second one.",
    ],
    watch:
      "An alarm that must sound at a threshold can also sound for other reasons.",
    principle:
      "From $P \\to Q$ and $\\neg Q$ we can infer $\\neg P$. This is modus tollens. Inferring $P$ just from the arrow and $Q$ would require more information.",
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
            ". From " +
            (low ? cut + 1 : lo) +
            " through " +
            (low ? hi : cut - 1) +
            " there are " +
            silent +
            " choices.",
          "The alarm could have another cause, so every second reading is possible. There are " +
            hi +
            " − " +
            lo +
            " + 1 = " +
            total +
            " choices.",
          "Any first choice can accompany any second choice. That gives " +
            silent +
            " × " +
            total +
            " = " +
            silent * total +
            " pairs.",
        ],
      };
    },
  },
];
