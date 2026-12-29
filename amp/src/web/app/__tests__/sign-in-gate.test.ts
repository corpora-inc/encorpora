import { expect, test } from "vitest";
import { signInTarget } from "../sign-in-gate";
import { signInLink } from "../../features/schools/sign-in-link";

const at = (pathname: string) =>
  signInTarget({ pathname, searchStr: "" }, "here");

test("someone starting a class or a school is new: they make an account, and come back to the start", () => {
  for (const start of ["/school/start", "/school/start/school"])
    expect(at(start)).toEqual({
      to: "/sign-up",
      search: { return: "school", next: start },
    });
});

test("every other place of a school asks for the account they have", () => {
  for (const place of ["/school", "/school/start/students", "/school/o"])
    expect(at(place).to).toBe("/sign-in");
  // A link that names its own step keeps it.
  expect(signInLink("/school/start").to).toBe("/sign-in");
});
