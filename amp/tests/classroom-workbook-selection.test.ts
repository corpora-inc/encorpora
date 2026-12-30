import assert from "node:assert/strict";
import test from "node:test";
import {
  printableStudents,
  reprintWords,
} from "../src/web/features/school/classroom/stack-selection.js";

test("reprints include every issued holder regardless of focus, and never spend another student's exhausted allowance", () => {
  const students = ["a", "b", "c", "d"].map((id) => ({
    id,
    name: id,
    seated: false,
    canReadWorkbooks: true,
    canMakeWorkbook: id === "d",
  }));
  const common = {
    date: "2026-11-09",
    number: 1,
    minutes: 30 as const,
    students: 1,
    marked: 0,
  };
  const sets = [
    { ...common, focus: null, studentIds: ["a"] },
    { ...common, focus: "add-within-20", studentIds: ["b"] },
  ];
  assert.deepEqual(
    printableStudents(students, sets, common.date, 1, 30).map((s) => s.id),
    ["a", "b", "d"],
  );
  assert.deepEqual(
    printableStudents(students, sets, common.date, 2, 30).map((s) => s.id),
    ["d"],
  );
  assert.deepEqual(
    printableStudents(
      students.map((s) => ({
        ...s,
        canReadWorkbooks: false,
        canMakeWorkbook: false,
      })),
      sets,
      common.date,
      1,
      30,
    ),
    [],
  );
});

test("printing for everyone says who gets the same workbook again, and only them", () => {
  const all = ["Ada", "Ben", "Cleo"].map((name) => ({ id: name, name }));
  const set = (...studentIds: string[]) => ({
    date: "2026-12-21",
    number: 1,
    minutes: 45 as const,
    students: studentIds.length,
    marked: 0,
    focus: null,
    studentIds,
  });
  assert.equal(reprintWords(all, []), "");
  assert.equal(
    reprintWords(all, [set("Ada")]),
    " Ada’s is the same as last time; the others are new.",
  );
  assert.equal(
    reprintWords(all, [set("Ada"), { ...set("Ben"), focus: "add-within-20" }]),
    " Ada’s and Ben’s are the same as last time; the other is new.",
  );
  assert.equal(
    reprintWords(all, [set("Ada", "Ben", "Cleo")]),
    " The same ones as last time.",
  );
  assert.equal(
    reprintWords(all.slice(0, 1), [set("Ada")]),
    " The same one as last time.",
  );
  assert.equal(reprintWords(all.slice(1), [set("Ada")]), "");
});
