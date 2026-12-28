import { LayerHost } from "../../nav/LayerHost";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { AppError } from "../../lib/AppError";
import { Button, buttonClass } from "../../ui/Button";
import { EmptyState } from "../../ui/EmptyState";
import { LoadingScreen } from "../../ui/LoadingScreen";
import { Page } from "../../ui/Page";
import { tabOf } from "../../ui/Tabs";
import { useLocationMatch, useSpace } from "../spaces/useSpace";
import { currentSession, orgOptions } from "./api";
import type { SchoolCrumb } from "./SchoolFrame";
import frame from "./SchoolFrame.module.css";
import { SubTabsShown } from "./parts";

export type NavId =
  | "overview"
  | "practice"
  | "standing"
  | "schools"
  | "integrations"
  | "privacy"
  | "activity"
  | "classes"
  | "students"
  | "staff"
  | "calendar"
  | "import"
  | "license"
  | "sign-in-help"
  | "experience"
  | "settings"
  | "family"
  | `class:${string}`;

/** Slides the row, never the page, so this link shows. */
const intoSight = (link: HTMLAnchorElement | null) => {
  const row = link?.parentElement;
  if (!link || !row) return;
  const end = link.offsetLeft + link.offsetWidth - row.offsetLeft;
  if (end > row.clientWidth) row.scrollLeft = end - row.clientWidth;
};

/** Content under AppShell; related screens stay reachable from their group. */
export function OrgFrame({
  orgId,
  nav,
  narrow = false,
  children,
}: {
  orgId: string;
  nav: NavId;
  title: string;
  /** One focused, centred column: a Settings page. */
  narrow?: boolean;
  crumbs?: readonly SchoolCrumb[];
  children: ReactNode;
}) {
  const org = useQuery({
    ...orgOptions(currentSession(), orgId),
    refetchOnMount: false,
  });
  const pathname = useLocation({ select: (location) => location.pathname });
  const space = useSpace(useLocationMatch());
  if (org.isPending)
    return (
      <Page width="wide" className={frame.content} data-dense>
        <LoadingScreen overlay />
      </Page>
    );
  if (!org.data) {
    // Not found says so; anything else is this request, and trying again works.
    const missing =
      !(org.error instanceof AppError) || org.error.status === 404;
    return (
      <Page
        width="wide"
        id="school-content"
        className={frame.content}
        data-dense
      >
        {missing ? (
          <EmptyState
            title="This school isn’t available to your account"
            action={
              <Link to={"/school" as never} className={buttonClass("primary")}>
                Open your schools
              </Link>
            }
          >
            If someone sent you this link, ask them to invite this account, or
            sign in with the address they invited.
          </EmptyState>
        ) : (
          <EmptyState
            title="This school didn’t load"
            action={
              <Button variant="primary" onClick={() => void org.refetch()}>
                Try again
              </Button>
            }
          >
            {org.error?.message}
          </EmptyState>
        )}
      </Page>
    );
  }
  // The open tab's views, as one row under the bar, the open one marked, so
  // the row never changes shape between them (spaces/tabs.ts).
  const views = tabOf(space?.tabs ?? [], space?.active ?? null)?.views ?? [];
  const here = pathname.replace(/^\/+|\/+$/g, "");
  // The view on screen: its own address, else the one it was opened from (a
  // session's report, under Time).
  const open =
    views.find((view) => view.path === here)?.id ?? space?.active ?? null;
  // Settings and its pages are one focused column, standard width; the
  // rest (classes, tables, dashboards) are wide (ui/Page).
  const focused =
    narrow ||
    nav === "settings" ||
    nav === "privacy" ||
    nav === "integrations" ||
    nav === "license" ||
    nav === "calendar" ||
    nav === "sign-in-help";
  return (
    <Page
      width={focused ? "standard" : "wide"}
      id="school-content"
      tabIndex={-1}
      className={frame.content}
      data-dense
    >
      {/* Which class is the shell bar's place name, at every width: the
          page never says it again. */}
      {views.length > 1 && (
        <nav className={frame.links} aria-label="In this section">
          {views.map((view) => (
            <Link
              key={view.id}
              to="/$"
              params={{ _splat: view.path }}
              // One current view, decided here: never the router's prefix
              // match as well.
              activeOptions={{ exact: true, includeSearch: false }}
              activeProps={{}}
              aria-current={view.id === open ? "page" : undefined}
              // A phone's row may be longer than the screen: the open view
              // is always in sight.
              ref={view.id === open ? intoSight : undefined}
            >
              {view.label}
            </Link>
          ))}
        </nav>
      )}
      <SubTabsShown.Provider value={views.length > 1}>
        {children}
      </SubTabsShown.Provider>
      {/* Details opened over this page (?open=): it stays, they stack. */}
      <LayerHost org={orgId} />
    </Page>
  );
}
