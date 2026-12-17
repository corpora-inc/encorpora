import { render } from "@testing-library/react";
import { expect, test } from "vitest";
import { ReplyText } from "../ReplyText";

test("a reply's paragraphs, list, bold and math show without their marks", () => {
  const { container } = render(
    <ReplyText
      text={
        "The slip is **one** step.\n\n- Cut $x$ first\n- Then add\n\n$$\\frac{1}{2}=0.5$$"
      }
    />,
  );
  expect(container.querySelectorAll("p")).toHaveLength(2);
  expect(container.querySelectorAll("ul li")).toHaveLength(2);
  expect(container.querySelector("strong")?.textContent).toBe("one");
  expect(container.querySelectorAll(".katex")).toHaveLength(2);
  expect(container.textContent).not.toMatch(/[*$]/);
});
