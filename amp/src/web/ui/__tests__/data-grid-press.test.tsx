import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DataGrid } from "../DataGrid";

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** One row with a mark whose figure a finger reads by tapping it. */
function grid(open: (row: { id: string }) => void) {
  const { getByText } = render(
    <DataGrid
      label="Practice by week"
      columns={[
        { id: "name", header: "Class", width: 200, cell: () => "Grade 5 Math" },
        {
          id: "week",
          header: "Week",
          width: 80,
          cell: () => <span data-tip="35 minutes">35</span>,
        },
      ]}
      rows={[{ id: "one" }]}
      rowKey={(row) => row.id}
      onRowActivate={open}
      cardsBelow={0}
    />,
  );
  return (text: string, pointerType: string) => {
    const click = new MouseEvent("click", { bubbles: true });
    Object.defineProperty(click, "pointerType", { value: pointerType });
    getByText(text).dispatchEvent(click);
  };
}

test("a finger on a mark reads its figure; anywhere else on the row opens it", () => {
  const open = vi.fn();
  const press = grid(open);
  press("35", "touch");
  expect(open).not.toHaveBeenCalled();
  press("Grade 5 Math", "touch");
  expect(open).toHaveBeenCalledTimes(1);
});

test("a mouse, which reads a mark by hovering, opens the row from it", () => {
  const open = vi.fn();
  grid(open)("35", "mouse");
  expect(open).toHaveBeenCalledTimes(1);
});
