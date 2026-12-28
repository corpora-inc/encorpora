import { expect, test } from "vitest";
import { readTable } from "../../../../../schools/sources/csv";
import { classLists } from "../class-list";

const read = (text: string) => classLists(readTable(text), "list.csv");

test("a school's export reads first name first, past its title rows", () => {
  expect(
    read(
      "Class roster,,\nFall 2026,,\nLast name,First name,Grade\nRuiz,Ana,4\nLind,Bo,4\n",
    ),
  ).toEqual([{ label: "list.csv", names: ["Ana Ruiz", "Bo Lind"] }]);
});

test("a file of several classes is a list a class, staff left out", () => {
  expect(
    read(
      'Student,Section,Role\n"Ruiz, Ana",Period 1,Student\nBo Lind,Period 2,Student\nMs. Oh,Period 1,Teacher\n',
    ),
  ).toEqual([
    { label: "Period 1", names: ["Ana Ruiz"] },
    { label: "Period 2", names: ["Bo Lind"] },
  ]);
});

test("cells pasted without a heading keep the name and drop the rest", () => {
  expect(read("Ana\tRuiz\t4\nBo\tLind\t4")).toEqual([
    { label: "list.csv", names: ["Ana Ruiz", "Bo Lind"] },
  ]);
  expect(read("1\tAna Ruiz\n2\tBo Lind")[0]?.names).toEqual([
    "Ana Ruiz",
    "Bo Lind",
  ]);
});

test("two students with one name both stay; one ID listed twice is one", () => {
  expect(read("Name\nAna Ruiz\nAna Ruiz")[0]?.names).toHaveLength(2);
  expect(read("ID,Name\n7,Ana Ruiz\n7,Ana Ruiz")[0]?.names).toHaveLength(1);
});
