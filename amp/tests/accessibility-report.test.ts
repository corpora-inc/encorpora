import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { knownFailures } from "../scripts/accessibility-known";

/** docs/accessibility.md stays whole and agrees with the one list of known
 * failures (scripts/accessibility-known.ts). */
const report = readFileSync(
  new URL("../docs/accessibility.md", import.meta.url),
  "utf8",
);
const statuses = [
  "Supports",
  "Partially supports",
  "Does not support",
  "Not applicable",
];
/** WCAG 2.2, https://www.w3.org/TR/WCAG22/ (4.1.1 was removed in 2.2). */
const A =
  "1.1.1 1.2.1 1.2.2 1.2.3 1.3.1 1.3.2 1.3.3 1.4.1 1.4.2 2.1.1 2.1.2 2.1.4 2.2.1 2.2.2 2.3.1 2.4.1 2.4.2 2.4.3 2.4.4 2.5.1 2.5.2 2.5.3 2.5.4 3.1.1 3.2.1 3.2.2 3.2.6 3.3.1 3.3.2 3.3.7 4.1.2".split(
    " ",
  );
const AA =
  "1.2.4 1.2.5 1.3.4 1.3.5 1.4.3 1.4.4 1.4.5 1.4.10 1.4.11 1.4.12 1.4.13 2.4.5 2.4.6 2.4.7 2.4.11 2.5.7 2.5.8 3.1.2 3.2.3 3.2.4 3.3.3 3.3.4 3.3.8 4.1.3".split(
    " ",
  );
const rows = [
  ...report.matchAll(
    /^\| (\d\.\d\.\d+) [^|]+\| (A|AA) \| ([^|]+) \| (.+) \|$/gm,
  ),
].map(([, id, level, status, seen]) => ({
  id: id!,
  level: level!,
  status: status!,
  seen: seen!,
}));

test("the report has every A and AA criterion once, at its level", () => {
  const at = (level: string) =>
    rows.filter((row) => row.level === level).map((row) => row.id);
  assert.deepEqual(at("A").sort(), [...A].sort());
  assert.deepEqual(at("AA").sort(), [...AA].sort());
  for (const row of rows) {
    assert.ok(statuses.includes(row.status), `${row.id}: ${row.status}`);
    assert.ok(row.seen.length > 20, `${row.id} says what was seen`);
  }
});

test("the counts are the rows'", () => {
  for (const status of statuses) {
    const of = rows.filter((row) => row.status === status);
    const a = of.filter((row) => row.level === "A").length;
    assert.ok(
      report.includes(`| ${status} | ${a} | ${of.length - a} | ${of.length} |`),
      `${status}: ${a} at A, ${of.length - a} at AA`,
    );
  }
});

test("every known failure is on the page, and its criterion is not Supports", () => {
  const listed = [
    ...report.matchAll(/^\| `([a-z0-9-]+)` \| ([\d., ]+) \|/gm),
  ].map(([, id, criteria]) => `${id}: ${criteria}`);
  assert.deepEqual(
    listed,
    knownFailures.map(({ id, criteria }) => `${id}: ${criteria.join(", ")}`),
  );
  for (const { id, criteria } of knownFailures)
    for (const criterion of criteria) {
      const row = rows.find((entry) => entry.id === criterion);
      assert.ok(row, `${id}: ${criterion} is a criterion`);
      assert.match(row.status, /^(Partially supports|Does not support)$/);
      assert.ok(row.seen.includes(`\`${id}\``), `${criterion} names ${id}`);
    }
});
