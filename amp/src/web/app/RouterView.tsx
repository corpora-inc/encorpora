import { RouterProvider, useRouterState } from "@tanstack/react-router";
import { LoadingScreen } from "../ui/LoadingScreen";
import { homeRouteId, router } from "./router";
import { useLayoutEffect } from "react";
import type { HomeScreen } from "../../analytics/page-titles";
import { applyRouteHead, ownDocumentTitle, routeHead } from "./route-head";

/** Keep the bootstrap frame until the router can render its first match. */
export function RouterView() {
  // The resolved route and what `/` showed, as one string so the head is
  // written once per settled route. The router's stores update separately, so
  // an in-between state (old matches, new location) yields "" and writes
  // nothing. Until the first route resolves, `index.html`'s pitch head stays.
  const head = useRouterState({
    router,
    select: (state) => {
      const resolved = state.resolvedLocation;
      const leaf = state.matches.at(-1);
      const trim = (path: string) => path.replace(/(.)\/$/, "$1");
      if (
        !resolved ||
        !leaf ||
        state.status !== "idle" ||
        resolved.href !== state.location.href ||
        trim(leaf.pathname) !== trim(resolved.pathname)
      )
        return "";
      // A route that found nothing (a loader's notFound, as the market's
      // with rewards off) shows the not-found screen, which writes its own
      // head: the route's title would replace it after it painted.
      if (
        state.matches.some(
          (match) => match.status === "notFound" || match._notFound,
        )
      )
        return "";
      const pitch = state.matches.some(
        (match) =>
          match.routeId === homeRouteId() &&
          (match.loaderData as { pitch?: unknown } | undefined)?.pitch === true,
      );
      // A screen named by what it shows (a film) brings its own title.
      const title = ownDocumentTitle(leaf.loaderData);
      return `${pitch ? "pitch" : "app"}\n${resolved.pathname}${resolved.searchStr}\n${title}`;
    },
  });
  // Before the browser paints the screen it names: the title never lags a
  // frame behind the screen (a hop from `/` to a place, say).
  useLayoutEffect(() => {
    if (!head) return;
    const [home, location = "", title] = head.split("\n");
    const next = routeHead(location, home as HomeScreen);
    if (next) applyRouteHead(document, title ? { ...next, title } : next);
  }, [head]);
  const awaitingFirstMatch = useRouterState({
    router,
    select: (state) => state.matches.length === 0,
  });
  return (
    <>
      <RouterProvider router={router} />
      {awaitingFirstMatch && <LoadingScreen />}
    </>
  );
}
