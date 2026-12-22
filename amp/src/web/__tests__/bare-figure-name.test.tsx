import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Scene } from "../../math/scene";
import { SceneFigure } from "../scene/SceneFigure";

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const scene = (elements: object[]) =>
  ({ v: 1, elements }) as unknown as Scene;
const segment = { type: "segment", from: [-1, 0], to: [1, 0] };

test("a figure of plain shapes is named by the labels it shows, never one it asks for", () => {
  render(
    <SceneFigure
      scene={scene([
        segment,
        { type: "text", at: [-1, 1], text: "A" },
        { type: "text", at: [1, 1], text: "12", derived: true },
      ])}
    />,
  );
  expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
    "Figure labeled A, ?.",
  );
});

test("a figure with no label still has a name", () => {
  render(<SceneFigure scene={scene([segment])} />);
  expect(screen.getByRole("img").getAttribute("aria-label")).toBe("Figure.");
});
