import { act, cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";

/*
 * A handed device's way home is its own chunk, out of the app's entry. Its
 * box holds the bar's place until it is in, and the router loads it before
 * any screen (app/sign-in-gate.ts), so it paints with the bar.
 */
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  useRouter: () => ({ history: { location: { pathname: "/overview" } } }),
  Link: ({ children, ...props }: { children: ReactNode }) => (
    <a {...props}>{children}</a>
  ),
}));

const { FamilyWayHome, loadHandedHome } = await import("../HandedHome");

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

test("nothing on a device that was not handed over", () => {
  const { container } = render(<FamilyWayHome inBar />);
  expect(container.innerHTML).toBe("");
});

test("a handed device: the box holds the place, then the way home paints in it", async () => {
  sessionStorage.setItem(
    "amp.student",
    JSON.stringify({ accountId: "school:child", token: "child" }),
  );
  sessionStorage.setItem("amp.student.handed", "1");
  const before = render(<FamilyWayHome inBar />);
  const held = before.container.querySelector("[data-handed-home-held]");
  expect(held?.getAttribute("aria-hidden")).toBe("true");
  expect(before.container.querySelector("[data-handed-home]")).toBeNull();
  before.unmount();
  await act(() => loadHandedHome());
  const after = render(<FamilyWayHome inBar />);
  expect(after.container.querySelector("[data-handed-home]")).not.toBeNull();
  expect(after.container.querySelector("[data-handed-home-held]")).toBeNull();
  // The same class, so its size and place are the held box's.
  expect(after.container.querySelector("[data-handed-home]")?.className).toBe(
    held?.className,
  );
});
