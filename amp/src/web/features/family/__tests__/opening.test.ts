import { act, renderHook } from "@testing-library/react";
import { expect, test } from "vitest";
import { useOpening } from "../opening";

const at = (key: string, settled: boolean, several: boolean) => ({
  key,
  settled,
  several,
});
const hook = (first: ReturnType<typeof at>) =>
  renderHook(
    ({ key, settled, several }) => useOpening(key, settled, { several }),
    { initialProps: first },
  );

test("a screen keeps what it opened with until it is opened again", () => {
  const { result, rerender } = hook(at("monday", true, false));
  rerender(at("monday", true, true));
  expect(result.current.several).toBe(false);
  act(() => result.current.reopen());
  expect(result.current.several).toBe(true);
  rerender(at("monday", true, false));
  expect(result.current.several).toBe(true);
  // The next day is another screen.
  rerender(at("tuesday", true, false));
  expect(result.current.several).toBe(false);
});

test("a copy kept from before decides nothing", () => {
  const { result, rerender } = hook(at("monday", false, false));
  rerender(at("monday", true, true));
  expect(result.current.several).toBe(true);
});
