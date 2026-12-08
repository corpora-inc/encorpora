import assert from "node:assert/strict";
import test from "node:test";
import { generateProblem, gradeAnswer } from "../src/math/engine";

/** At least `need` problems whose variant id is `task`, from consecutive seeds. */
function draw(
  id: string,
  task: string,
  need: number,
): ReturnType<typeof generateProblem>[] {
  const found = [];
  for (let i = 0; found.length < need && i < 20000; i++) {
    const problem = generateProblem(id, `gap3-${task}-${i}`);
    if (problem.variant?.id === task) found.push(problem);
  }
  assert.equal(found.length, need, `${id} ${task}`);
  return found;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

test("a two-place decimal is that many hundredths", () => {
  const seen = new Set<string>();
  const positions = new Set<string>();
  for (const problem of draw(
    "tenths-as-hundredths",
    "hundredths-to-fraction",
    200,
  )) {
    const written = /^Which fraction is equal to (0\.(\d)(\d))\?$/.exec(
      problem.public.prompt,
    );
    assert.ok(written, problem.public.prompt);
    const a = Number(written![2]);
    const b = Number(written![3]);
    const n = a * 10 + b;
    assert.notEqual(b, 0);
    assert.equal(problem.public.response.kind, "choice");
    if (problem.public.response.kind !== "choice") continue;
    const options = problem.public.response.options;
    assert.equal(options.length, 4);
    assert.equal(new Set(options.map((o) => o.label)).size, 4);
    const equal = options.filter((o) => {
      const [top, bottom] = o.label.split("/").map(Number);
      return top! * 100 === n * bottom!;
    });
    assert.equal(equal.length, 1);
    assert.equal(equal[0]!.id, problem.answer);
    assert.equal(equal[0]!.label, `${n}/100`);
    // Typing the decimal back is not an answer to a choice.
    assert.equal(gradeAnswer(problem, written![1]!), false);
    const labels = new Set(options.map((o) => o.label));
    assert.ok(labels.has(`${n}/10`) && labels.has(`${n}/1`));
    assert.ok(labels.has(a === 0 ? `${n}/1000` : `${a}/${b}`));
    for (const option of options)
      if (option.id !== problem.answer)
        assert.ok(problem.choiceFeedback?.[option.id]?.length);
    assert.equal(problem.hint.includes(`${n}/100`), false);
    positions.add(problem.answer);
    seen.add(`${a}${b}`);
  }
  assert.equal(positions.size, 4, "the answer moves");
  assert.ok(
    [...seen].some((ab) => ab.startsWith("0")),
    "a zero tenths digit",
  );
});

test("the digit in a named decimal place is that digit", () => {
  const places = ["tenths", "hundredths", "thousandths"];
  const seen = new Set<string>();
  let tens = 0;
  for (const problem of draw("decimal-digit-value", "place-to-digit", 200)) {
    const named =
      /^Which digit is in the (tenths|hundredths|thousandths) place of (\d{1,2}\.\d{3})\?$/.exec(
        problem.public.prompt,
      );
    assert.ok(named, problem.public.prompt);
    const place = named![1]!;
    const number = named![2]!;
    const digits = number.replace(".", "");
    assert.equal(new Set(digits).size, digits.length);
    assert.equal(problem.public.response.kind, "number");
    const decimals = number.split(".")[1]!;
    const digit = decimals[places.indexOf(place)]!;
    if (number.indexOf(".") === 2) tens++;
    assert.equal(problem.answer, digit);
    assert.equal(gradeAnswer(problem, digit), true);
    for (const other of new Set(digits))
      if (other !== digit) assert.equal(gradeAnswer(problem, other), false);
    seen.add(place);
    if (number === "7.384" && place === "tenths")
      assert.equal(problem.answer, "3");
  }
  assert.deepEqual(seen, new Set(places));
  assert.ok(tens > 0 && tens < 200, `${tens} numbers with a tens digit`);
});

const wordValues: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

function wordsToInt(text: string): number {
  let total = 0;
  let part = 0;
  for (const raw of text.replace(/,/g, "").split(/[\s-]+/)) {
    if (raw === "hundred") part *= 100;
    else if (raw === "thousand") {
      total += part * 1000;
      part = 0;
    } else {
      if (!(raw in wordValues)) throw new Error(raw);
      part += wordValues[raw]!;
    }
  }
  return total + part;
}

function wordsToDecimal(text: string): number {
  const named = /^(?:(.*?) and )?(.+) (tenths?|hundredths?|thousandths?)$/.exec(
    text,
  );
  if (!named) return wordsToInt(text);
  const den = named[3]!.startsWith("tenth")
    ? 10
    : named[3]!.startsWith("hundredth")
      ? 100
      : 1000;
  return (named[1] ? wordsToInt(named[1]) : 0) + wordsToInt(named[2]!) / den;
}

test("a decimal numeral is read in words from its last place", () => {
  const seen = { zeroTenths: 0, onePlace: 0, wholeZero: 0 };
  for (const problem of draw(
    "staar-number-word-form",
    "numeral-to-words",
    200,
  )) {
    const named = /^How is (\d+)\.(\d+) written in words\?$/.exec(
      problem.public.prompt,
    );
    assert.ok(named, problem.public.prompt);
    const whole = Number(named![1]);
    const frac = named![2]!;
    assert.ok(frac.length === 1 || frac.length === 2);
    assert.notEqual(frac.at(-1), "0");
    assert.equal(problem.public.response.kind, "choice");
    if (problem.public.response.kind !== "choice") continue;
    const labels = problem.public.response.options.map((o) => o.label);
    assert.equal(new Set(labels).size, 4);
    const values = labels.map(wordsToDecimal);
    assert.equal(new Set(values).size, 4);
    const target = whole + Number(frac) / 10 ** frac.length;
    const correct = problem.public.response.options.find(
      (o) => o.id === problem.answer,
    )!;
    assert.equal(wordsToDecimal(correct.label), target);
    assert.equal(
      problem.public.response.options.filter(
        (o) => wordsToDecimal(o.label) === target,
      ).length,
      1,
    );
    for (const option of problem.public.response.options)
      if (option.id !== problem.answer)
        assert.ok(problem.choiceFeedback?.[option.id]?.length);
    assert.equal(problem.hint.includes(correct.label), false);
    if (frac.length === 2 && frac.startsWith("0")) seen.zeroTenths++;
    if (frac.length === 1) seen.onePlace++;
    if (whole === 0) {
      seen.wholeZero++;
      assert.equal(correct.label.startsWith("zero"), false, correct.label);
    }
    if (named![0]!.includes("4.06"))
      assert.equal(correct.label, "four and six hundredths");
    if (named![0]!.includes("12.4"))
      assert.equal(correct.label, "twelve and four tenths");
  }
  assert.ok(seen.zeroTenths > 0, "a zero in the tenths place");
  assert.ok(seen.onePlace > 0, "one decimal place");
  assert.ok(seen.wholeZero > 0, "a whole part of zero");
});

test("two-digit groups fill a total of at most 100", () => {
  let shelves = 0;
  let ribbons = 0;
  let showcase = false;
  for (const problem of draw("measure-whole-pieces", "two-digit", 200)) {
    const shelf =
      /^(\d+) shirts are put on shelves, (\d+) on each shelf\. How many shelves are filled\?$/.exec(
        problem.public.prompt,
      );
    const ribbon =
      /^A ribbon is (\d+) cm long\. Cut it into pieces exactly (\d+) cm long\. How many pieces will you have\?$/.exec(
        problem.public.prompt,
      );
    const match = shelf ?? ribbon;
    assert.ok(match, problem.public.prompt);
    const total = Number(match![1]);
    const size = Number(match![2]);
    assert.ok(size >= 11 && size <= 25);
    assert.ok(total <= 100 && total % size === 0);
    const pieces = total / size;
    assert.ok(pieces >= 2 && pieces <= 9);
    assert.equal(problem.public.response.kind, "number");
    assert.equal(Number(problem.answer), pieces);
    assert.equal(gradeAnswer(problem, problem.answer), true);
    assert.equal(gradeAnswer(problem, String(total - size)), false);
    assert.equal(gradeAnswer(problem, String(total * size)), false);
    if (shelf) shelves++;
    else ribbons++;
    if (total === 84 && size === 14) {
      showcase = true;
      assert.equal(problem.answer, "6");
    }
  }
  for (let i = 0; !showcase && i < 8000; i++) {
    const problem = generateProblem("measure-whole-pieces", `gap3-shelf-${i}`);
    if (
      !/84/.test(problem.public.prompt) ||
      !/, 14 |exactly 14 /.test(problem.public.prompt)
    )
      continue;
    showcase = true;
    assert.equal(problem.answer, "6");
  }
  assert.ok(
    shelves > 0 && ribbons > 0,
    `${shelves} shelves, ${ribbons} ribbons`,
  );
  assert.equal(showcase, true, "84 divided by 14");
});

function fractionValue(label: string): number {
  const equation = /^(\d+)\/(\d+) = (\d+)$/.exec(label);
  if (equation) return Number(equation[1]) / Number(equation[2]);
  const fraction = /^(\d+)\/(\d+)$/.exec(label);
  assert.ok(fraction, label);
  return Number(fraction![1]) / Number(fraction![2]);
}

test("one choice equals a small whole number", () => {
  let equations = 0;
  let fractions = 0;
  let loneBottom = 0;
  const positions = new Set<string>();
  for (const problem of draw("fraction-whole-as-parts", "which-equals", 200)) {
    assert.equal(problem.public.response.kind, "choice");
    if (problem.public.response.kind !== "choice") continue;
    const options = problem.public.response.options;
    assert.equal(options.length, 4);
    assert.equal(new Set(options.map((o) => o.label)).size, 4);
    const asked = /^Which fraction is equal to (\d+)\?$/.exec(
      problem.public.prompt,
    );
    const equation = problem.public.prompt === "Which equation is true?";
    assert.ok(asked || equation, problem.public.prompt);
    const wholes = new Set(
      options.map((o) => (asked ? asked[1] : /= (\d+)$/.exec(o.label)?.[1])),
    );
    assert.equal(wholes.size, 1, "every equation names the same whole");
    const target = Number([...wholes][0]);
    assert.ok([2, 3, 4, 5].includes(target));
    const hits = options.filter((o) => fractionValue(o.label) === target);
    assert.equal(hits.length, 1);
    assert.equal(hits[0]!.id, problem.answer);
    const correct = hits[0]!;
    assert.ok([1, 2, 3, 4].includes(Number(/\/(\d+)/.exec(correct.label)![1])));
    assert.equal(gradeAnswer(problem, problem.answer), true);
    for (const option of options) {
      if (option.id === problem.answer) continue;
      assert.equal(gradeAnswer(problem, option.id), false);
      assert.ok(problem.choiceFeedback?.[option.id]?.length);
    }
    assert.equal(problem.hint.includes(correct.label), false);
    // The answer is never the only choice whose bottom differs from the rest.
    const bottoms = options.map((o) => /\/(\d+)/.exec(o.label)![1]);
    const mine = /\/(\d+)/.exec(correct.label)![1];
    if (
      bottoms.filter((b) => b === mine).length === 1 &&
      new Set(bottoms.filter((b) => b !== mine)).size === 1
    )
      loneBottom++;
    positions.add(problem.answer);
    if (asked) fractions++;
    else equations++;
  }
  assert.equal(loneBottom, 0, "an odd bottom gives the answer away");
  assert.equal(positions.size, 4, "the answer moves");
  assert.ok(
    fractions > 0 && equations > 0,
    `${fractions} fractions, ${equations} equations`,
  );
});
