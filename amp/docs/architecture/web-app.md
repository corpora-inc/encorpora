# RFC: AMP web app architecture

**Status:** Accepted direction, founder-mandated (2026-10-18). Every AMP UI change follows this document. Tracking: #1097 (app shell, routes, onboarding) and #1087 (consent through purchase).

## Why

AMP sells at $599 a year, and premium means good foundations, not styling over a prototype. Today the web app is about 11k lines in one flat `src/web/` folder (61 files). `main.tsx` alone is 1,560 lines and works as a single-URL state machine. It has no router, no server-data cache and no component kit; every screen calls `fetch` itself and keeps its own copy of shared data.

The failures that follow from this, as seen on stage:
- No URLs, so Back, refresh and shared links don't work.
- Stale learners after navigating between screens.
- Actions offered that can only fail (403).
- Generic banners that shift the layout.
- Raw native inputs, and overlapping or squashed layouts.

These are failures of structure, not of individual screens. Every rule below enforces the **Premium UI standard** in `amp/AGENTS.md`.

## Decisions

| Concern | Decision |
|---|---|
| Language | TypeScript, `strict`. No `any` in app code. |
| UI runtime | React 19 and Vite 7, as today. |
| Routing | **TanStack Router**, code-based and fully typed. Search params are validated by zod. Every route is code-split. The native shell (Tauri) uses memory history; the web uses browser history. |
| Server state | **TanStack Query**. Keys are scoped by account and learner. Every mutation invalidates the queries it affects. No component calls `fetch` directly. |
| Client state | **zustand**, only for state that belongs to no server resource: the current learner selection, input modality and practice-session UI. |
| API client | A single typed client (`web/lib/api`). It validates responses with the server's zod contracts and maps every non-2xx response to a typed `AppError` (`kind`, user message, retry, `log()`). |
| Accessible primitives | **Radix UI** primitives (Dialog, Popover, Select, Tabs, Toast, Tooltip), wrapped by AMP's own components. They are never used raw in features. |
| Styling | CSS Modules plus design tokens (CSS custom properties for color, space, type, radius, motion, elevation) in `web/ui/tokens.css`, with light and dark themes. Colors are role pairs (`surface`/`on-surface`, `menu`/`on-menu`, `primary`/`on-primary`, …) with derived hover/active layers; a rule that sets a role background sets its `on-` color. `tests/color-roles.test.ts` proves every pair in both themes, `npm run lint:colors` rejects any color literal outside `tokens.css`, and `npm run test:contrast` sweeps every route and state. No ad-hoc colors or pixel values in features. |
| Motion | CSS transitions from tokens. Layout-affecting animation only through reserved space. `prefers-reduced-motion` is respected. |
| Math | KaTeX (`MathText`) and the exact-geometry figure components, moved as they are into `web/math/`. |
| Forms | Small zod-validated form hooks. Errors appear inline at the field, with no layout shift. |

## Structure

```
amp/src/web/
  app/            router, route tree, providers (Query, theme), app shell, error boundaries
  ui/             the premium kit: tokens.css, Button, TextField, YearPicker, Select, Segmented,
                  Stepper, Dialog, Sheet, Toast, Tabs, Skeleton, EmptyState, Field, Layout primitives
  lib/            api client, AppError, logging, analytics events, formatting (currency, dates)
  math/           MathText, figures, calculator
  features/
    auth/         sign-in, sign-up, verify, reset (Better Auth client)
    onboarding/   /start: the guided first run (see Flow)
    trial/        /try: anonymous placement, teaching, result
    practice/     /learn/:learnerId: immersive loop, hints, lessons-in-context
    lessons/      /lessons, /lessons/:type
    progress/     /progress/:learnerId
    family/       /family/learners, /family/access, /family/privacy
    billing/      plan control, offers, enrollment checkout, receipts
    pay/          /pay/<learner>: the one pay flow (see "Pay")
```

**Module boundaries:**
- Each feature owns its routes, components, query hooks (`api.ts`), local state and tests.
- Features import from `ui/`, `lib/`, `math/` and the server's contracts. They never import from another feature's internals. Cross-feature navigation goes only through typed route links.
- `amp/AGENTS.md` documents this structure. A new screen means a new route in a feature, never another branch in a top-level component.

## The app frame (`app/AppShell.tsx`)

One frame wraps every signed-in app screen. It is mounted once at the router's root, so its bar and drawer never remount between screens (#2062).

- **The logo** (the wave and "AMP") sits in the same top-left spot on every framed screen and size. It is always the button that opens and closes the one drawer, which opens with the same logo in the same spot as its close control.
- **The bar:** the logo, the group's tabs (`ui/Tabs.tsx`, one style for every group; one row, scrolling on a phone, a second row below 640 px), and one action at the right edge. Practice is the same bar with its topic and tools beside the logo and no tabs: only the problem's tools, never a name or Sign out, which are the drawer's there.
- **Groups** (`features/navigation/shell-frame.ts`): Progress is Overview (`/overview`, `/me` for an adult's own practice, `/try/map` for the free assessment), Pathways and Inventory. Account is Profile & sign-in, Family, Billing and Privacy (`/family/{security,learners,access,privacy}`). Lessons and the older progress list get the bar with the logo alone. The pitch, sign-in, `/start`, `/try` practice, joining a class and school screens keep frames of their own; school and class screens are the next to move.
- **The drawer:** where you are (place and learner) at the top, one link per group, the screen's own settings, and who is signed in with Sign out at its foot. It reads only data the screen already loaded.
- **The frame follows the screen that is rendered**, not the URL being loaded, so a route that redirects never flashes a bar. Screens on the frame know the session before they paint.
- **A screen's own controls** reach the frame through `lib/shell-slots.ts`: practice portals its topic and calculator into the bar, its adjustments into the drawer, and a student's raised hand into the drawer's rows while no session runs (`features/live/RaiseHand.tsx`; while one runs the hand is in the bar). A layer with a bar of its own gives the screen inside it that bar's tools slot instead (`LayerToolsProvider`, `lib/shell-tools.ts`): a problem over a paused game does.
- **One practice problem, two hosts.** The practice screen (`app/LegacyApp.tsx`) and a problem over a paused game (`features/practice-overlay`, docs/rewards.md "A problem inside a game") draw the same surface, `features/practice/PracticeProblem.tsx`, and make the same requests (`features/practice/problem-requests.ts`, `features/practice/open-problem.ts`). Each host keeps its own state and its own after-effects (the practice screen's next problem ahead, first result and checkpoints; the overlay's way back to the game), and says what follows an answer (`next`, `nextLabel`) and where the lesson's film plays (its own address, or in place with `playFilm` and `features/films/LessonFilmPlayer.tsx`).
- **Holding still** is a browser check: `scripts/verify-app-shell-stability.ts` fails on a moved logo or tab, a remounted bar, layout shift, a resource requested twice while a screen loads, or text that changes without input.

## The account state is one server resource

Add `GET /api/v1/me`. Every guard and every first-run decision reads it:

```ts
{ signedIn, account: { id, email, emailVerified, confirmationRequired },
  consent: { status, method },                       // none | pending | active | withdrawn
  learners: [{ id, name, birthYear, entitlement: { active, plan, endsAt } }],
  trial?: { token, placement },                      // an unsaved anonymous placement
  next: "try" | "add-learner" | "choose-plan" | "practice" }
```

**Route guards (`beforeLoad`)** redirect by `next`. The UI never offers an action that `me` says will fail; it shows the step that makes it possible instead. For example:
- **Add learner without consent:** the button opens the consent or purchase step inside onboarding.
- **Practice without a license:** opens the plan choice.

## First run (`/start`)

**Flow:** sign up (or arrive from a saved trial) → free trial → confirm email if the account's address is unconfirmed (a passkey sign-up; in place, nothing shifts) → **choose a plan** (`/start/plan`: annual or monthly from the server offer, the direct notice and an explicit parent acknowledgement; payment is the verified parental consent, #1087) → Stripe Checkout → **return** (`/start/purchase` polls the verified enrollment phase) → **add your learner** (`/start/name`, then the birth-year picker; no learner profile exists before consent) → the paid enrollment is claimed for that learner → **practice**.

One guard (`features/onboarding/guard.ts`) maps `me.next` to the allowed steps for both route `beforeLoad` and the mounted screen. A paid, unassigned purchase makes `next` = `add-learner` until it is claimed.

[Complimentary access](../complimentary-access.md) uses `/access` and `next = accept-gift`. A verified email reservation takes the recipient through consent and learner setup without checkout. The first new or adopted learner receives the gift atomically; existing learners can claim it explicitly. Paid enrollments awaiting assignment take precedence and leave the gift reserved.

**Rules:**
- One task per screen, with progress shown, Back working at every step, and everything resumable by URL.
- No settings detours, and no 403 ever reaches the screen.
- Email-plus consent is offered only to parents who don't pay by card. It's a step in the same flow, with clear "we'll email you" states.

## Pay (an overlay over the screen it opens from)

Paying for a learner is one overlay (`features/pay`, the shared `Sheet`), nested under the screen it was opened from, which stays behind it: `/family/<family>/kids/<learner>/pay` over a child's page, `/family/<family>/pay/<learner>` over Today, `/account/billing/pay/<learner>` over Billing (`address.ts`). The cross, Escape or the scrim close it to exactly that screen's address; there is no Back control. A refresh restores it over its screen.

- `…/pay`: "Choose your plan / For <name>". **Card | Education funds** are tabs of the overlay (the shared `Segmented`); both panels draw in one grid cell, so switching moves nothing. Card: the plan control (`PlanPicker`, shared by both tabs), then Stripe Checkout; a child of a family without consent pays through the enrollment checkout with the direct notice. Education funds: steps (program, plan, the student's name as the program account has it), then **Create invoice**, which creates the invoice and claims it for the learner in one action: access starts at once, and the invoice email is queued with the invoice.
- `…/pay/done`: back from Stripe; follows the verified payment until the learner has access.
- `…/pay/invoice/<invoice>`: the invoice: access, the PDF, the program's own submission steps (the offer's `instructions`, one sentence to a step), its deadline, and "I've submitted it". Its later status is in Billing.

**State.** Paths name the screen behind, the learner and the invoice; nothing else rides in the address. The tab, plan, program and education-funds step live in the pay store (`features/pay/store.ts`, zustand, keyed by account and learner, kept for the tab in sessionStorage); the billing name is in memory only. Switching tabs or steps is never a new address or history entry. Server data is in the Query cache; mutations invalidate the account. Stripe's return address is read once (`stripe-return.ts`), resolved through the server, and replaced by the overlay it was opened from, on its confirmation. Older addresses (`/continue/<learner>`, `/pay/<learner>`, `/purchase/annual`, `/purchase/funded`, `/purchase/choose`, the program entries) each make one hop to the overlay over the learner's own page and seed the store with what they carried (`app/pay-routes.tsx`).

## Public documents and indexing

`app/document-routes.ts` lists registered browser-route shapes and retained
redirects. The build generates Nginx's SPA fallback map from that list. Add a
shape when adding a route; `npm run test:document-indexing-ui` compares the
list with the browser router. Route matching does not grant access to an
account or resource.

The public home, school information pages and curriculum map are indexable.
Authentication, purchasing, account and learning screens use `noindex, follow`.
`route-head.ts` owns browser metadata; the Pathways writer adopts its generated
head tags and keeps family maps private. `build-public-documents.ts` emits
initial school metadata and a standalone404 document. Unknown addresses return
HTTP404; missing pages have no canonical URL. Public curriculum skill pages
retain their generated metadata and sitemap entries.

## Errors

**Route-level:** error boundaries render a designed full-screen state. **Mutations:**
- Field errors appear inline at the field.
- Errors without a field go to the fixed-position `Toast`. Nothing ever pushes layout.

Every `AppError` is logged, including the request id. The user always sees a specific message and the next action.

## Quality gates (CI)

- **Unit and component:** Vitest with Testing Library for `ui/`, `lib/` and feature hooks.
- **End to end:** Playwright, per flow:
  - sign-up through first problem;
  - trial → purchase → practice;
  - family management;
  - lessons, progress and receipts.

  Each runs at 320/390/768/1280 px.
- **Layout stability:** each flow records `layout-shift` entries with a `PerformanceObserver` and asserts a cumulative layout shift of 0 for user-initiated transitions. Tests also assert no horizontal overflow and that error and toast states don't move content (bounding boxes compared before and after).
- **Accessibility:** axe on each route, with no serious or critical violations. Keyboard paths through every flow.
- **Visual regression:** screenshots per route, per width, per theme. PRs attach them.
- **Performance budgets:**
  - initial JS for `/`, `/try` and `/start` stays under 180 KB gzip;
  - math, figures and books load lazily;
  - LCP under 2 s on mid-range mobile over 4G.

## Migration (trunk, small PRs, main always green)

1. **Foundation.** `app/` (router, providers, shell), `ui/` core (tokens, Button, TextField, YearPicker, Toast, Dialog), `lib/api` with `AppError`, and `GET /api/v1/me`. The router hosts the legacy screen as a fallback route.
2. **Onboarding and auth.** `/sign-in`, `/start` and verification, plus the #1087 consent-through-purchase step. This fixes the founder-reported first-run failures.
3. **Family and billing.** Move to `features/family` and `features/billing` on the Query cache. Stale learners become impossible.
4. **Practice, lessons, progress and trial.** Move them into modules, keeping the immersive practice shell exactly as it behaves today.
5. **Delete the legacy `main.tsx` state machine.** Update `amp/AGENTS.md`.

Each phase merges only with its quality gates green and screenshots reviewed against the Premium UI standard.

**Done** means a brand-new parent on stage gets from sign-up to their child practicing, and through a test purchase, with no operator steps, every screen reachable by URL, and zero layout shift.
