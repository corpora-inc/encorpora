// @vitest-environment jsdom
/** `/versus` and `/schools` record the landing the home page does
 * (docs/engagement-measurement.md): for a signed-out visitor, once the
 * session is known. The study's page: features/research/__tests__. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import * as analytics from "../analytics";
import { qk } from "../keys";
import { authConfigOptions } from "../query";
import { SchoolsScreen } from "../../features/schools/SchoolsScreen";
import { VersusHubScreen } from "../../features/versus/VersusHubScreen";

const landed = vi.spyOn(analytics, "trackOnce").mockImplementation(() => {});
afterEach(() => {
  cleanup();
  landed.mockClear();
});

async function open(path: "/versus" | "/schools", session: object | null) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  client.setQueryData(qk.session(), session as never);
  client.setQueryData(authConfigOptions.queryKey, {
    mode: "accounts",
    passwords: true,
    providers: [],
  } as never);
  const root = createRootRoute();
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({
        getParentRoute: () => root,
        path,
        loader: () => null,
        component: path === "/versus" ? VersusHubScreen : SchoolsScreen,
      }),
    ]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await act(() => router.load());
  expect(document.querySelector("h1")).not.toBeNull();
}

test.each(["/versus", "/schools"] as const)(
  "%s records a signed-out visitor's landing, and no one else's",
  async (path) => {
    await open(path, null);
    expect(landed.mock.calls.map(([, event]) => event)).toEqual([
      "landing_view",
    ]);
    cleanup();
    landed.mockClear();
    await open(path, { accountId: "amp|someone", token: "t" });
    expect(landed).not.toHaveBeenCalled();
  },
);
