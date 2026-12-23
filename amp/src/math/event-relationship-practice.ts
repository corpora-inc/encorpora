import {
  chainFamily,
  choiceSurface,
  dispatch,
  gcd,
  pick,
  type ChoiceOption,
} from "./chain-kit";
import type { TemplateMetadata } from "./contracts";
import { need } from "./curriculum-gap-kit";
import { defineAxis, type Random } from "./variation/axes";

/**
 * Tell independent, mutually exclusive and nested events apart, and say what
 * each relationship makes of P(A and B) (HSS.CP.A.2, HSS.CP.B.7). Events of
 * one numbered draw are listed and counted, so every relationship is a
 * fact about the two sets.
 */
export const eventRelationshipTemplate: TemplateMetadata = {
  id: "event-relationship",
  version: 1,
  title: "Tell independent, mutually exclusive and nested events apart",
  skillId: "independent-events",
  gradeBand: "9–12",
  requiredResponseCapability: "single-choice-v1",
  description:
    "Decide whether two events are independent, mutually exclusive, one inside the other or none of these, and choose the value of $P(A \\text{ and } B)$, a value it could have, or the equation that must be true.",
  glossarySenses: { event: "event", events: "event" },
  glossaryNoLink: ["even", "odd", "multiple", "number", "outside", "product"],
};

type Relation = "independent" | "exclusive" | "inside" | "none";
interface Event {
  text: string;
  /** The same words for several numbers: "the numbers that are …". */
  many?: string;
  has: (v: number) => boolean;
}
const manyOf = (e: Event) => e.many ?? e.text;
const drawEvent = (r: Random, n: number): Event => {
  const kind = pick(r, [
    "even",
    "odd",
    "multiple",
    "multiple",
    "above",
    "below",
    "between",
  ] as const);
  if (kind === "even") return { text: "even", has: (v) => v % 2 === 0 };
  if (kind === "odd") return { text: "odd", has: (v) => v % 2 === 1 };
  if (kind === "multiple") {
    const m = r(3, 6);
    return {
      text: `a multiple of ${m}`,
      many: `multiples of ${m}`,
      has: (v) => v % m === 0,
    };
  }
  if (kind === "above") {
    const k = r(Math.ceil(n / 4), n - 2);
    return { text: `greater than ${k}`, has: (v) => v > k };
  }
  if (kind === "below") {
    const k = r(3, Math.floor((3 * n) / 4));
    return { text: `less than ${k}`, has: (v) => v < k };
  }
  const low = r(2, n - 4);
  const high = r(low + 2, Math.min(n - 1, low + Math.floor(n / 2)));
  return {
    text: `from ${low} to ${high}`,
    has: (v) => v >= low && v <= high,
  };
};
const stories = [
  (n: number) =>
    `Cards are numbered 1 to ${n}, one number on each. One card is drawn at random.`,
  (n: number) =>
    `A spinner has ${n} equal sections numbered 1 to ${n}. It is spun once.`,
  (n: number) =>
    `Raffle tickets are numbered 1 to ${n}. One ticket is drawn at random.`,
] as const;

const frac = (a: number, b: number) => {
  const g = gcd(a, b);
  return b / g === 1 ? String(a / g) : `\\frac{${a / g}}{${b / g}}`;
};
const share = (a: number, n: number) => {
  const plain = `\\frac{${a}}{${n}}`;
  const low = frac(a, n);
  return plain === low ? plain : `${plain} = ${low}`;
};
const both = "P(A \\text{ and } B)";
/** Hundredths as a decimal: 24 -> "0.24", 30 -> "0.3". */
const dec = (hundredths: number) => String(hundredths / 100);
const list = (v: number[]) =>
  v.length === 1
    ? String(v[0])
    : `${v.slice(0, -1).join(", ")} and ${v.at(-1)}`;

export const eventRelationship = chainFamily({
  template: eventRelationshipTemplate,
  axes: {
    task: defineAxis(
      "task",
      ["name", "equation", "value", "possible"] as const,
      {
        legacy: "name",
        weights: [4, 3, 3, 1],
      },
    ),
    relation: defineAxis("relation", [
      "independent",
      "exclusive",
      "inside",
      "none",
    ] as const),
  },
  model: (r, axes) => {
    // "None of these" fixes no value or equation, so only naming uses it.
    const relation: Relation =
      axes.relation === "none" && axes.task !== "name"
        ? pick(r, ["independent", "exclusive", "inside"] as const)
        : axes.relation;
    const p = 5 * r(6, 15);
    const q = 5 * r(2, 9);
    for (let tries = 0; tries < 2000; tries++) {
      const n = pick(r, [10, 12, 15, 16, 18, 20, 24, 30]);
      const A = drawEvent(r, n);
      const B = drawEvent(r, n);
      const all = Array.from({ length: n }, (_, i) => i + 1);
      const a = all.filter(A.has);
      const b = all.filter(B.has);
      const ab = a.filter(B.has);
      const [x, y, z] = [a.length, b.length, ab.length];
      if (x < 2 || y < 2 || x === n || y === n || A.text === B.text) continue;
      const found: Relation =
        z === 0
          ? "exclusive"
          : z === x || z === y
            ? "inside"
            : z * n === x * y
              ? "independent"
              : "none";
      // Two events with the same outcomes are not one inside the other.
      if (found !== relation || (x === y && z === x)) continue;
      return {
        task: axes.task,
        relation,
        n,
        A,
        B,
        a,
        b,
        ab,
        p,
        q,
        story: r(0, 2),
      };
    }
    throw new Error("Need three retries");
  },
  // Every "possible" item is about one event inside the other.
  variant: (m) => `${m.task}-${m.task === "possible" ? "inside" : m.relation}`,
  render: (m, _axes, r) => {
    const { relation, n, A, B, a, b, ab } = m;
    const [x, y, z] = [a.length, b.length, ab.length];
    if (m.task === "name" || m.task === "equation") {
      const aInside = z === x;
      const setting = `${stories[m.story]!(n)} Event $A$ is that the number is ${A.text}. Event $B$ is that the number is ${B.text}.`;
      const counts = [
        `List the outcomes. $A$ has ${x}: ${list(a)}. $B$ has ${y}: ${list(b)}.`,
        z === 0
          ? "No number is in both lists, so $A$ and $B$ cannot happen together."
          : `Both lists contain ${list(ab)}. So $${both} = ${share(z, n)}$.`,
      ];
      const product = `$P(A) \\cdot P(B) = ${frac(x, n)} \\cdot ${frac(y, n)} = ${frac(x * y, n * n)}$`;
      const inner = aInside ? "A" : "B";
      const outer = aInside ? "B" : "A";
      const reason: Record<Relation, string> = {
        independent: `${product}, which equals $${both}$. So the events are independent: knowing one happened does not change the probability of the other.`,
        exclusive:
          "Events that cannot happen together are called mutually exclusive.",
        inside: `Every outcome of $${inner}$ is also an outcome of $${outer}$. So $${inner}$ is inside $${outer}$, and whenever $${inner}$ happens, $${outer}$ happens too.`,
        none: `They overlap, but each has an outcome the other lacks. ${product}, which is not $${both}$, so they are not independent either.`,
      };
      const fail: Record<Exclude<Relation, "none">, string> = {
        independent:
          z === 0
            ? `If $A$ happens, $B$ cannot, so knowing $A$ happened changes the probability of $B$ from $${frac(y, n)}$ to 0.`
            : `${product}, but $${both} = ${frac(z, n)}$. Independent events would make these equal.`,
        exclusive: z
          ? `Both events happen when the number is ${ab[0]}. Mutually exclusive events never happen together.`
          : "",
        inside:
          z === 0
            ? "The two lists share no number, so neither event is inside the other."
            : `The number ${a.find((v) => !B.has(v)) ?? ""} is only in $A$ and ${b.find((v) => !A.has(v)) ?? ""} is only in $B$, so neither event is inside the other.`,
      };
      if (m.task === "name") {
        const labels: Record<Relation, string> = {
          independent:
            "Independent: one happening does not change the probability of the other",
          exclusive: "Mutually exclusive: the two events cannot both happen",
          inside:
            "One inside the other: one of them can happen only when the other does",
          none: "None of these: they can both happen, but no other description fits",
        };
        const options: ChoiceOption[] = (
          ["independent", "exclusive", "inside", "none"] as const
        ).map((key) =>
          key === relation
            ? { label: labels[key], correct: true }
            : {
                label: labels[key],
                feedback:
                  key === "none"
                    ? `One description does fit. ${reason[relation]}`
                    : fail[key],
              },
        );
        return choiceSurface(r, {
          prompt: `${setting} Which describes events $A$ and $B$?`,
          label: "Choose the relationship",
          options,
          hint: `List the numbers from 1 to ${n} that are ${manyOf(A)}, then those that are ${manyOf(B)}. Look for numbers in both lists before you compare any probabilities.`,
          explanation: [...counts, reason[relation]],
        });
      }
      // Which equation is true? One choice per relationship and one slip.
      const small = relation === "inside" ? inner : pick(r, ["A", "B"]);
      const options: ChoiceOption[] = [
        {
          label: `$${both} = 0$`,
          ...(relation === "exclusive"
            ? { correct: true as const }
            : { feedback: fail.exclusive }),
        },
        {
          label: `$${both} = P(A) \\cdot P(B)$`,
          ...(relation === "independent"
            ? { correct: true as const }
            : { feedback: fail.independent }),
        },
        {
          label: `$${both} = P(${small})$`,
          ...(relation === "inside"
            ? { correct: true as const }
            : {
                feedback: `That is true only when every outcome of $${small}$ is in the other event. Here $${both} = ${frac(z, n)}$ and $P(${small}) = ${frac(small === "A" ? x : y, n)}$.`,
              }),
        },
        {
          label: `$${both} = P(A) + P(B)$`,
          feedback:
            "Adding is for $A$ or $B$, when the events cannot happen together. Both happening is never more likely than one of them alone.",
        },
      ];
      return choiceSurface(r, {
        prompt: `${setting} Which equation is true?`,
        label: "Choose the equation",
        options,
        hint: `List the numbers from 1 to ${n} that are ${manyOf(A)} and those that are ${manyOf(B)}. How many are in both lists? That count gives $${both}$.`,
        explanation: [
          ...counts,
          reason[relation],
          relation === "exclusive"
            ? `Mutually exclusive events never happen together, so $${both} = 0$.`
            : relation === "independent"
              ? `For independent events, $${both} = P(A) \\cdot P(B)$.`
              : `$A$ and $B$ both happen exactly when $${inner}$ happens, so $${both} = P(${inner})$.`,
        ],
      });
    }
    const { p, q } = m;
    if (m.task === "possible") {
      const inside = Math.max(5, Math.round(p / 10) * 5 - 5);
      const over = Math.min(95, p + 10);
      need(inside < p && over > p);
      const [inner, outer] = r(0, 1) ? ["B", "A"] : ["A", "B"];
      return choiceSurface(r, {
        prompt: `Event $${inner}$ can happen only when event $${outer}$ happens. Event $${outer}$ sometimes happens without $${inner}$. Neither event is impossible, and $P(${outer}) = ${dec(p)}$. Which could be the value of $${both}$?`,
        label: "Choose a possible value",
        options: [
          { label: dec(inside), correct: true },
          {
            label: "0",
            feedback: `$${inner}$ is possible, and whenever it happens $${outer}$ happens too. So both can happen together.`,
          },
          {
            label: dec(p),
            feedback: `That would mean $${inner}$ happens every time $${outer}$ does. Here $${outer}$ sometimes happens without $${inner}$.`,
          },
          {
            label: dec(over),
            feedback: `Both events happening cannot be more likely than $${outer}$ alone, which has probability ${dec(p)}.`,
          },
        ],
        hint: `Whenever $${inner}$ happens, $${outer}$ happens too. Compare how often both happen with how often $${outer}$ happens, ${dec(p)}.`,
        explanation: [
          `Every time $${inner}$ happens, $${outer}$ happens too. So "both happen" means the same as "$${inner}$ happens", and $${both} = P(${inner})$.`,
          `$${inner}$ is possible, so this probability is greater than 0.`,
          `$${outer}$ sometimes happens without $${inner}$, so $P(${inner})$ is less than $P(${outer}) = ${dec(p)}$.`,
          `The value must be between 0 and ${dec(p)}. Of the choices, only ${dec(inside)} is.`,
        ],
      });
    }
    // The value of P(A and B) from the relationship and two probabilities.
    need(q < p && p + q <= 95);
    const flip = r(0, 1) === 1;
    const [pA, pB] = flip ? [q, p] : [p, q];
    const small = flip ? "A" : "B";
    const large = flip ? "B" : "A";
    const times = (p * q) / 100;
    const value = (v: number) => String(+(v / 100).toFixed(4));
    const said =
      relation === "independent"
        ? "Events $A$ and $B$ are independent."
        : relation === "exclusive"
          ? "Events $A$ and $B$ are mutually exclusive."
          : `Event $${small}$ can happen only when event $${large}$ happens.`;
    const right = {
      independent: times,
      exclusive: 0,
      inside: q,
      none: NaN,
    }[relation];
    const why = {
      independent: `Independent events do not change each other's probability, so multiply: $${both} = P(A) \\cdot P(B) = ${dec(pA)} \\times ${dec(pB)} = ${value(times)}$.`,
      exclusive: `Mutually exclusive events cannot happen together. So $${both} = 0$, whatever $P(A)$ and $P(B)$ are.`,
      inside: `Whenever $${small}$ happens, $${large}$ happens too. So both happen exactly when $${small}$ does, and $${both} = P(${small}) = ${dec(q)}$.`,
      none: "",
    }[relation];
    const options: ChoiceOption[] = [
      {
        v: 0,
        slip: `A probability of 0 would mean the events never happen together. ${relation === "independent" ? "Independent is not the same as mutually exclusive." : `Here they do whenever $${small}$ happens.`}`,
      },
      {
        v: times,
        slip: `Multiplying $P(A)$ and $P(B)$ is only for independent events. ${relation === "exclusive" ? "If one of these happens, the other cannot." : `Here, knowing $${small}$ happened makes $${large}$ certain.`}`,
      },
      {
        v: q,
        slip: `That is $P(${small})$. It would be right only if $${small}$ never happened without $${large}$.`,
      },
      {
        v: p + q,
        slip: `Adding gives the probability of $A$ or $B$ for events that cannot happen together. This asks for both.`,
      },
    ].map(({ v, slip }) =>
      v === right
        ? { label: value(v), correct: true as const }
        : { label: value(v), feedback: slip },
    );
    return choiceSurface(r, {
      prompt: `${said} $P(A) = ${dec(pA)}$ and $P(B) = ${dec(pB)}$. What is $${both}$?`,
      label: "Choose the probability",
      options,
      hint: `Use the relationship before the numbers ${dec(pA)} and ${dec(pB)}. If $${small}$ happens, what does that tell you about $${large}$?`,
      explanation: [
        `$${both}$ is the probability that both events happen in the same trial. How to find it depends on how the events are related.`,
        why,
      ],
    });
  },
});

export const eventRelationshipTemplates = [eventRelationshipTemplate] as const;
export const generateEventRelationship = dispatch(eventRelationshipTemplates, {
  "event-relationship": (seed) => eventRelationship.generate(seed).problem,
});
