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
  for (const problem of draw(
    "tenths-as-hundredths",
    "hundredths-to-fraction",
    200,
  )) {
    const written = /^Write (0\.(\d)(\d)) as a fraction\.$/.exec(
      problem.public.prompt,
    );
    assert.ok(written, problem.public.prompt);
    const a = Number(written![2]);
    const b = Number(written![3]);
    const hundredths = a * 10 + b;
    assert.notEqual(b, 0);
    assert.equal(problem.public.response.kind, "fraction");
    assert.equal(problem.answer, `${hundredths}/100`);
    assert.equal(gradeAnswer(problem, problem.answer), true);
    assert.equal(gradeAnswer(problem, `0.${a}${b}`), true);
    const g = gcd(hundredths, 100);
    assert.equal(
      gradeAnswer(problem, `${hundredths / g}/${100 / g}`),
      true,
    );
    assert.equal(gradeAnswer(problem, `${hundredths}/10`), false);
    assert.equal(gradeAnswer(problem, `${a}/${b}`), false);
    assert.notEqual(hundredths / 100, a / b);
    seen.add(`${a}${b}`);
  }
  for (let i = 0; (!seen.has("37") || !seen.has("07")) && i < 8000; i++) {
    const problem = generateProblem(
      "tenths-as-hundredths",
      `gap3-hundredths-extra-${i}`,
    );
    const written = /^Write 0\.(\d)(\d) as a fraction\.$/.exec(
      problem.public.prompt,
    );
    if (written) seen.add(`${written[1]}${written[2]}`);
  }
  assert.ok(seen.has("37"), "0.37");
  assert.ok(seen.has("07"), "0.07");
});

test("the digit in a named decimal place is that digit", () => {
  const places = ["tenths", "hundredths", "thousandths"];
  const seen = new Set<string>();
  for (const problem of draw("decimal-digit-value", "place-to-digit", 200)) {
    const named =
      /^Which digit is in the (tenths|hundredths|thousandths) place of (\d\.\d{3})\?$/.exec(
        problem.public.prompt,
      );
    assert.ok(named, problem.public.prompt);
    const place = named![1]!;
    const number = named![2]!;
    const digits = number.replace(".", "");
    assert.equal(new Set(digits).size, 4);
    assert.equal(problem.public.response.kind, "number");
    const index = places.indexOf(place) + 1;
    const digit = digits[index]!;
    assert.equal(problem.answer, digit);
    assert.equal(gradeAnswer(problem, digit), true);
    for (const other of new Set(digits))
      if (other !== digit) assert.equal(gradeAnswer(problem, other), false);
    seen.add(place);
    if (number === "7.384" && place === "tenths")
      assert.equal(problem.answer, "3");
  }
  assert.deepEqual(seen, new Set(places));
});
