/**
 * The public pages' screens, rendered at build time, for readers that never
 * run the app (search engines and AI crawlers) and as the first paint of the
 * school, research and comparison pages (docs/seo.md). Built on its own by
 * `vite build --ssr` (scripts/build-prerender.ts), so each page's markup,
 * words, links and pictures are the ones the screen paints, with the same
 * hashed asset names as the browser build. The documents carry the result
 * (scripts/build-home-document.ts, scripts/build-public-documents.ts).
 *
 * Each page renders as a signed-out visitor first sees it: no session, no
 * prices (they come from the live API), the data its route loads passed in.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import type { ComponentType, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type {
  CurriculumSummary,
  ScopeAndSequence,
} from "../schools/share-contracts";
import { PitchNavProvider, type PitchNav } from "./features/pitch/nav";
import { PitchPage } from "./features/pitch/PitchPage";
import { PilotScreen } from "./features/research/PilotScreen";
import { ResearchScreen } from "./features/research/ResearchScreen";
import { ScopeScreen } from "./features/schools/ScopeScreen";
import { SchoolsScreen } from "./features/schools/SchoolsScreen";
import { TrustScreen } from "./features/schools/TrustScreen";
import { StudyScreen } from "./features/study/StudyScreen";
import { VERSUS } from "./features/versus/links";
import { VersusScreen } from "./features/versus/VersusScreen";
import { loadVersusPage, versusCatalog } from "../versus/pages";
import { qk } from "./lib/keys";

/** What the routes load from the API, computed by the build from the same
 * functions the API answers with. */
export type PrerenderData = {
  curriculum: CurriculumSummary;
  scope: ScopeAndSequence;
};

/** The pages rendered here, by path: every comparison's too. */
export const prerenderedPaths = [
  "/",
  "/schools",
  "/schools/scope-and-sequence",
  "/schools/trust",
  "/schools/study",
  "/research",
  "/research/pilot",
  "/versus",
  ...versusCatalog.map((entry) => `/versus/${entry.slug}` as const),
] as const;
export type PrerenderedPath = (typeof prerenderedPaths)[number];

/** A signed-out visitor's cache: the session answered, nothing else. */
function signedOutClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  client.setQueryData(qk.session(), null);
  return client;
}

/** The pitch moves by plain addresses here: nothing runs. */
const staticNav: PitchNav = {
  search: {},
  href: ({ to }) => to,
  go: () => {},
  preload: () => {},
  reload: () => {},
};

/** One route of the app's (its path as the app's router names it), alone
 * under a root, at `href`, with its loader's data. */
async function routed(
  path: string,
  Screen: ComponentType,
  loaderData?: unknown,
  href = path,
): Promise<ReactNode> {
  const root = createRootRoute({ component: Outlet });
  const route = createRoute({
    getParentRoute: () => root,
    path,
    loader: () => loaderData,
    component: () => <Screen />,
  });
  const router = createRouter({
    routeTree: root.addChildren([route]),
    history: createMemoryHistory({ initialEntries: [href] }),
    isServer: true,
  });
  await router.load();
  return <RouterProvider router={router} />;
}

async function page(path: PrerenderedPath, data: PrerenderData) {
  switch (path) {
    case "/":
      return (
        <PitchNavProvider value={staticNav}>
          <PitchPage />
        </PitchNavProvider>
      );
    case "/schools":
      return routed(path, SchoolsScreen, data.curriculum);
    case "/schools/scope-and-sequence":
      return routed(path, ScopeScreen, data.scope);
    case "/schools/trust":
      return routed(path, TrustScreen);
    case "/schools/study":
      return routed(path, StudyScreen);
    case "/research":
      return routed(path, ResearchScreen);
    case "/research/pilot":
      return routed(path, PilotScreen);
  }
  // The hub, or one comparison with the words its route loads.
  const slug = path.slice("/versus/".length);
  const comparison = path === "/versus" ? null : await loadVersusPage(slug);
  if (comparison === undefined)
    throw new Error(`prerender: no comparison at ${path}`);
  return routed(VERSUS, VersusScreen, comparison, path);
}

/** A page's markup, as a signed-out visitor's first paint shows it. */
export async function prerender(
  path: PrerenderedPath,
  data: PrerenderData,
): Promise<string> {
  const element = await page(path, data);
  return renderToStaticMarkup(
    <QueryClientProvider client={signedOutClient()}>
      {element}
    </QueryClientProvider>,
  );
}
