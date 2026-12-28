import { expect, test } from "vitest";
import { readTable } from "../../../../../schools/sources/csv";
import { classLists, listedRows, typedBeside } from "../class-list";

const lists = (text: string) => classLists(readTable(text), "list.csv");
const read = (text: string) =>
  lists(text).map(({ label, names }) => ({ label, names }));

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

test("IDs and emails go to the class's import, for students it is sure of", () => {
  const [list] = lists(
    'Student ID,Name,Email\n101,"Ruiz, Ana",Ana@School.test\n102,Bo Lind,not an address\n103,Cy Park,cy@school.test\n104,Cy Park,\n,Di Ode,di@school.test\n',
  );
  const rows = listedRows(
    ["Ana Ruiz", "Bo Lindt", "Cy Park", "Cy Park", "Di Ode"],
    list!.listed,
  );
  expect(rows).toMatchObject([
    {
      sourcedId: "101",
      identifier: "101",
      email: "ana@school.test",
      givenName: "Ana",
      familyName: "Ruiz",
    },
    { sourcedId: expect.stringMatching(/^name:v2:/), email: "di@school.test" },
  ]);
  expect(listedRows(["Ana Ruiz"], [{ name: "Ana Ruiz" }])).toEqual([]);
});

test("one ID on two names keeps both students, gives neither the ID and says the rows", () => {
  const [list] = lists(
    "Class roster,\nID,Name\n7,Ana Ruiz\n8,Cy Park\n\n7,Bo Lind\n7,ana  ruiz\n",
  );
  expect(list).toEqual({
    label: "list.csv",
    names: ["Ana Ruiz", "Cy Park", "Bo Lind"],
    listed: [
      { name: "Ana Ruiz" },
      { name: "Cy Park", identifier: "8" },
      { name: "Bo Lind" },
    ],
    conflicts: [
      {
        id: "7",
        rows: [
          { row: 3, name: "Ana Ruiz" },
          { row: 6, name: "Bo Lind" },
        ],
      },
    ],
  });
});

test("what was typed is what no file put there", () => {
  const listed = [{ name: "Ana Ruiz" }, { name: "Bo Lind" }];
  expect(typedBeside("Cy Park\nAna Ruiz\n Bo Lind \nDi Ode\n", listed)).toBe(
    "Cy Park\nDi Ode",
  );
  // Typed as well as listed: hers stays.
  expect(typedBeside("Ana Ruiz\nAna Ruiz\nBo Lind", listed)).toBe("Ana Ruiz");
  // A listed name she corrected is hers.
  expect(typedBeside("Ana Ruiz\nBo Lindt", listed)).toBe("Bo Lindt");
  expect(typedBeside("Ana Ruiz\n", [])).toBe("Ana Ruiz");
});
