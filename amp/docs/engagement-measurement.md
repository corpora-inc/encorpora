# First-party engagement measurement

AMP records acquisition context and categorized page engagement to explain where
visitors enter, what they use, and where their observed activity stops. These
records complement server-verified purchase and funded-invoice reports.

Run `npm run report:engagement -- 7` in `amp/` with `AMP_DATABASE_URL` supplied
through the deployment's secret configuration. The output contains aggregate
screen visits, browser counts, first-touch source/campaign, active seconds, and
screen transitions. It never prints visitor or session identifiers. Run
`npm run report:funnel` for product and card-purchase milestones and
`npm run report:campaign` for funded invoice, payment, and activation cohorts.
Do not sum these different reports as if they represented distinct people.

## Collection and interpretation

A document load starts a random session. Navigation inside the application starts
an ordered page visit; reloading starts another document session. This is not a
30-minute marketing-session definition. Routes are reduced to a fixed vocabulary;
raw URLs, query strings, form contents, keystrokes and learner identifiers are not
stored in page records. Source, medium and campaign use the existing constrained
UTM vocabulary. Entry context is captured on every application entry route,
including direct links into practice. The browser's first recorded source wins;
subsequent direct navigation does not replace it.

Each page sends cumulative visible and active milliseconds at entry, every 15
seconds, on navigation, and when hidden or leaving. Visible time requires a
visible, focused document. Active time stops 60 seconds after input; opening a
page starts the initial 60-second interval. Only the presence of an interaction
is measured, never its contents. Timer gaps longer than 60 seconds are excluded
as suspension. Duplicate or out-of-order snapshots take the maximum of each
counter instead of adding time again. Missing delivery can undercount time.
These counters estimate engagement, not attention or learning outcomes.

The production marketing site uses the same random browser identifier as AMP
through a secure first-party cookie scoped to `corpora.inc`. Validated entry
campaign labels are stored alongside it before collection, so a delayed marketing
request cannot turn a paid arrival into an internal referral. No identifier is
placed in links. Existing local identifiers are retained unless the browser
already has a shared cookie. Older records under a different identifier are not
retroactively joined. Cookie refusal can prevent cross-site correlation.

`AMP_CAMPAIGN_SITE_ORIGIN` enables the marketing collector for exactly one HTTPS
origin. It accepts only categorized marketing page snapshots and fixed actions;
it cannot record trial answers or purchases. Previews do not load this collector.
The production site build bundles `/assets/engagement.js` from shared source.

Reports include source, medium, campaign and creative (`utm_content`), marketing
actions, and observed transitions between documents. An action UUID prevents
retries from counting the same action twice. Cross-document order uses the
arrival order of the first snapshot for each page. Delayed requests and concurrent
tabs can change that order; it is not a precise chronological recording.
The older aggregate campaign counters are a separate series and can include tests;
use the engagement report's filtered browser counts for marketing-site activity.

Browser IDs are not unique people. A final observed screen is not necessarily
abandonment. An invoice-form click is not an invoice, and an invoice is not a
paid purchase. Page counters are stored separately from milestone events in
`amp_engagement_pages`, avoiding heartbeat inflation in event funnels.

`landing_view` marks a signed-out visitor's first public landing page in a tab:
the pitch, the study's page (`/research/pilot`), a comparison (`/versus` and
`/versus/<slug>`) or `/schools`. It is sent once per tab, so moving between
these pages does not count again. The study's page, the comparisons and
`/schools` began sending it in late December 2026, so landing counts before and
after are not alike. Their engagement screen is still `other`.

## The acquisition flow

`npm run report:flow -- --days 7` follows browsers that loaded the parent pitch at `/`: landed, stayed, how far they watched, what they chose and where they stopped, overall and by first-touch source and medium, device, mix and creative. `--since 2026-11-06T16:16:00Z` limits it to browsers that landed after a time, so a report can start at a change. `--json` prints the same data.

A browser counts as **stayed** after 3 seconds of visible time, a video play, or a real tap or key. Scanners and link previews load pages and follow links without staying, so they stay in the Landed count and out of every later step. **TooFast** counts Buy or Try clicks within 1 second with no input. These are thresholds, not proof: a person who leaves within 3 seconds and a scanner look alike. Visible time can also undercount if a browser leaves before its last snapshot arrives. Each step counts browsers, not people, and source is first touch.

The pitch adds three fixed events, each sent at most once per tab session through the normal queue: `video_seconds` (3, 10, 20 and 30 seconds of the film, since the quartiles are about 41 seconds apart), `first_interaction` (the kind of the first real input: pointer, key or scroll, never its contents) and `pitch_buy_seen` (half of the main Buy control came into view). None is forwarded to Google Analytics. Their listeners and observer are removed after they fire, so they add no ongoing work to the page.

## Separate tests from customer activity

Automated browsers declaring `navigator.webdriver` are marked `automated`.
So is a browser whose storage holds
`localStorage['amp.analytics.traffic'] = 'automated'`: our own checks set it
before any page runs (`scripts/lib/driven-browser.ts`), including the ones that
set `navigator.webdriver` false to load a page as a visitor's browser does. No
link or page sets it. A check that serves production's address through
Playwright's `route()` must also take `sealedFromProduction()` from the same
file: `route()` does not see a keepalive request sent as a page unloads, and
until 2026-12-07 those requests reached production as "external" phone
visitors pressing Try it free (`verify-hostile-entry-ui.ts`).
For a staff browser, set `localStorage['amp.analytics.traffic'] = 'internal'` on
either the marketing or AMP origin before testing. The next analytics request
shares the marker with the other origin. The marker persists on that browser. It is not a
security credential and is never used to authorize access. Once a browser is
marked internal or automated, retained records for that browser stay excluded
from customer reports even if the marker is removed. A fresh browser profile is
required for a separate customer simulation.

External means not marked as staff or automation; it is not proof of a human.
Older unclassified records have `unknown` traffic kind and may include tests.
The report exposes coverage by traffic kind so uncertainty is visible. Historical
durations and missing acquisition context are not reconstructed.

Collection and optional checkout-attribution headers honor browser Global
Privacy Control. Do Not Track has no legal force and the app ignores it; the
public site's own measurement scripts still stop on it. Native shells
do not send web funnel events. Events and engagement records follow the 90-day
funnel retention policy. Page records expire independently even for browsers that
continue visiting; deleting a visitor also deletes its page records. No page
engagement or learner activity is exported to an advertising platform, apart
from the Google conversions for an ad-attributed account's first answer and
its 20th answer (docs/signup-conversions.md#google-milestone-conversions),
which carry only the click and the time.

## Verification

- `node --import tsx --test tests/engagement.test.ts`
- `npm exec -- vitest run --environment jsdom src/web/lib/__tests__/analytics.test.ts src/web/lib/__tests__/engagement.test.ts`
- With a dedicated `AMP_TEST_DATABASE_URL`, run
  `node --import tsx --test tests/funnel.integration.ts` and
  `npm run test:engagement-ui`. Never use production or the shared preview
  database as a test target.
- With the same dedicated test database, run
  `node --import tsx --test tests/site-journeys.integration.ts` and
  `npm run test:site-journeys-ui`.
  The browser fixture intercepts every request, exercises both HTTPS origins with
  the actual browser collectors, and sends events only to its isolated database.

The browser check drives the actual application and collector against a temporary
PostgreSQL schema, verifies SPA navigation, attribution and automated-traffic
exclusion, and confirms that Global Privacy Control suppresses collection.

## Acquisition report

Generate a private, standalone HTML report and its JSON snapshot with a read-only
production database connection:

```sh
npm run report:acquisition -- --days 7 --output /private/amp-report.html --costs /private/ad-costs.json
```

`AMP_DATABASE_URL` supplies the database connection. Omit `--costs` to report
site activity without imported advertising costs. The report combines source and
creative attribution, focused page time, observed paths, assessment and checkout
milestones, funded payment status, fulfillment, and aggregate parent feedback.
The companion JSON preserves the report inputs for comparison between snapshots.
Keep both files private; neither file requires an external service to display.

Cost snapshots follow `adCostsSchema` in `src/analytics/ad-costs.ts`: one source
per provider, with observation time, provider-local date window, timezone,
currency, click definition and campaign rows. Each row has a native campaign ID,
label, impressions, clicks and integer spend in millionths of the currency unit.
UTM source lists and campaign mappings must be copied from configured ads together.
A Meta campaign can map to both Facebook and Instagram without splitting its cost
by guesswork.
Unresolved spend is `null` with an explanatory source note; it does not become
zero or a partial sum. Optional account-level billing evidence appears separately
and is never allocated to campaigns automatically.

The report exposes differences in cohort and time-window definitions. Funded
purchase cohorts follow invoices created in the window through settlement;
card purchase counts follow verified payment events in the window. Operational
fulfillment and problem reports can include testing. These counts must not be
combined into an ad conversion rate or compared with unlike cost windows to
claim return on ad spend. Missing campaign mappings and cost imports are visible.

## Asks to buy

`ask_view` (one per showing), `ask_click` and `ask_dismiss` carry the ask's moment (`first-result`, `workbook`, a checkpoint `20` … `90`, `100`; `25` was the retired milestone card's, valid for one release) and persona (`parent`, `adult`, `tutor`, `teacher`); a click carries where it went (`pay`, "Choose your plan"; `schools`; `plans` was the retired Plans page's). `pay_open` is "Choose your plan" opened: the tab it shows first (`card` or `esa`), how it was opened (`menu`, `ask`, `settings`, `pause`; none for a learner's own link or a shared address) and the account's program, if any. `pay_method` is a tab the reader chose; `pay_step` each education-funds step shown (`program`, `plan`, `name`). `plans_view` was the retired Plans page's, kept valid for the events already recorded (migration 0166). The funnel report's asks block counts by event day, not first visit, since an ask comes days into a trial: the visitors shown an ask in the window, and of them those who clicked, opened "Choose your plan" on each tab, reached its education-funds Name step, started checkout, made or used an education-funds invoice (`purchase_attempt` `funded_invoice` or `funded_claim` succeeded), and bought by card; then each moment's views, clicks and dismissals. A funded purchase settles later: its settlement is in the acquisition report.

The first result and the checkpoints after it (`src/learning/checkpoints.ts`) record their own showing: `first_result_view`, `first_result_print` and `first_result_keep_going` carry who it was for (`adult` or `child`); `checkpoint_view`, `checkpoint_print` (its workbook downloaded) and `checkpoint_keep_going` carry the checkpoint (`at`: 20 … 90 on the free meter) and who it was for. `show_grown_up` carries `at` when it was a checkpoint's. The plan line at a checkpoint is an ask like any other: its `ask_view`, `ask_click` and `ask_dismiss` name the checkpoint as their moment.

## Activation milestones

The server records the first time each sign-in account reaches a step of its
first run, where the step happens, so an ad blocker, a closed tab or Global
Privacy Control cannot drop it (`src/analytics/activation.ts`, table
`amp_activation_milestones`, one row per account and step; a repeat is a
no-op). Rows hold the step, the persona and the time: no names, learners or
answers. Work inside a demo org and simulated learners never count.

| Persona                 | Steps, in order                                                                                                      |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Parent, tutor           | signed up, persona chosen, child or student added, first answer by any of their learners, 20 answers, first workbook |
| Learning for themselves | signed up, persona chosen, first answer, 20 answers                                                                  |
| Teacher                 | signed up, persona chosen, a real class, its first student, the first answer in it, 20 answers in it                 |
| School                  | signed up, persona chosen, demo opened, school set up, first teacher added                                           |

The persona is the first answer tapped on "What brings you to AMP?"
(`POST /api/v1/start/choice`), or the first place made if that call was lost.
Accounts from before the table existed were filled from the records they had
already left. Milestones follow funnel analytics: kept 90 days, included in
the family export, erased with learning data and with the account.
Past the first run, a family's account also reaches `second_day` (its
learners practiced on a second calendar date) and `learners_5` (five of them
have answered), each with the time of the answer that completed it, counted
for the 90 days after the account was made. A school's class never counts for
either. A teacher's account reaches `class_made` when it makes its first class
itself, at the class's creation
([how they count](signup-conversions.md#google-milestone-conversions)).
For ad-attributed accounts, `learner_added`, `first_answer`, `answers_20` and
those three (and the first education-funds invoice) can also go to Google as
conversions, each to its own configured action
([Google milestone conversions](signup-conversions.md#google-milestone-conversions)).
`workbook_opened` and the steps that read a school class (`class_created`,
`student_joined`, `class_first_answer`, `class_answers_20`) never do: a
school's student data is used for no advertising. Nor does any step of
an account whose holder AMP knows to be under 18.

The weekly funnel by persona, with step-to-step conversion, is one read-only
`SELECT` that needs no application code (internal staff accounts excluded):

```sh
psql "$AMP_DATABASE_URL" -f amp/scripts/activation-funnel.sql
```

Any read-only query runner that takes one statement works the same way with
the file's text, comment lines removed, for example the operator's production
query wrapper: `prodq.sh "$(grep -v '^--' amp/scripts/activation-funnel.sql)"`.

The screens themselves are measured in the first-party funnel, under the same
consent and GPC rules as every client event: `setup_step` (persona, step,
`view` or `complete`) for each first-run screen, and `invoice_step` (program,
then `view`, `term`, `email`, `student`, `submit`, `error` with a category, or
`success`) for the ESA/EFA invoice form. Neither carries what was typed.

The ESA/EFA invoice funnel by program (form steps from browsers, then the
invoices created, claimed and paid from the server's records) is the same
kind of file:

```sh
psql "$AMP_DATABASE_URL" -f amp/scripts/invoice-funnel.sql
```

## Monetization scorecard

One read-only `SELECT` prints, by week first seen and by source, how far real
browsers got from the pitch, the skill map or a library page to payment:

```sh
psql "$AMP_DATABASE_URL" -f amp/scripts/monetization-scorecard.sql
prodq.sh "$(grep -v '^--' amp/scripts/monetization-scorecard.sql)"
```

Sources are each ad campaign (`ad:` and `utm_campaign`), `library` (any
`library_*` event, without a campaign), then the referrer category (`direct`,
`search`, `social`, `email`, `other`, `internal`). Steps: visitors, tried
(`try_click`), answered (`visit_answer`, or a `first_answer` milestone of an
account the browser signed in to), result (`visit_result_view` or
`first_result_view`), account, its persona (`adult`: parent, tutor, teacher
or school; `myself`; `no_persona`), returned on a later day, asked
(`ask_view`, `pay_open`, `plans_view`, `pitch_buy_seen`), started_pay (an
invoice submitted, a purchase attempt or checkout started, an education-funds
invoice or request, a card checkout), and paid (a verified `purchase`, or an
education-funds invoice paid).

A library page records an ad's campaign with the visitor's arrival when the
label is in AMP's fixed vocabulary (`CAMPAIGN_NAMES` in
`src/analytics/campaign-names.ts`), and its source and medium when each is
a known one, so a search ad's visitors show as `ad:lessons-search`; an
unknown label is dropped. Ten campaigns have no funding program:
`lessons-search` (ads to the library's lesson and film pages),
`compare-search` (ads to the comparison pages), and `programs-search`,
`free-search`, `research-search`, `parents-video` and `parents-social` (ads
to the home page and the skill map, `/pathways`), `world-search` (search
ads outside the US, to the home page), `growth-pmax` (the nationwide
Performance Max campaign, to the home page and the study's page,
`/research/pilot`), and `aln-pilot` (a partner network's link to the study's
page, with no source or medium; docs/research-join.md). They never become funded
attribution, which takes only the three program campaigns
(`FUNDED_CAMPAIGN_NAMES`). On the home page, a program-less ad's Google click
is kept without its labels like any other click there, so a verified signup
from it is exported to Google (`tests/programless-campaign.integration.ts`).
AMP's own records keep no click from the skill map: the app captures clicks
only on home, sign-up, the study's page and the comparisons
(`src/web/lib/openai-acquisition.ts`). The app records any well-formed
label at its own entry, as before. A library page records no ad click: it
never reads, keeps or sends `gclid`, `gbraid`, `wbraid`, `fbclid` or
`oppref`, which would be a persistent identifier on pages children may read
(16 CFR 312.2). Once it has read the labels, it removes them and any click
identifier from its address with `history.replaceState`: no reload, no new
history entry.

Only `external` browsers count, less those linked to a staff account and less
scripted sessions. A scripted session has no campaign, no account, and a whole
recorded visit that ends in a Try it free press within three seconds of its
own clock. Our checks' leaked sessions took under one second; no browser
without a campaign took between two and ten (2026-11-09 to 2026-12-07). The
rule needs no marker, so it also cleans weeks recorded before checks marked
themselves. The `scripted` column shows what it removed. A `visit_unavailable`
alone is not a signature: a real visitor whose question timed out records one
too.

A browser that viewed the skill map (`/pathways`) signed out is in the
cohort like one that loaded the pitch, so an ad landing there shows under its
campaign; a signed-in learner's map view does not count. Browsers that never
loaded the pitch, the map signed out or a library page are outside the cohort,
for example a parent who goes straight from corpora.inc to an invoice page;
`invoice-funnel.sql` counts those.

`visit_unavailable` says why Try it free went to sign-up: `off` (the server
said visits are off), `timeout` (no answer within 2.5 seconds), `network` (the
request failed or came back unreadable). A visit already under way records
`unavailable` or `busy`. Before 2026-12-07 every Try it free refusal recorded
`unavailable`, and a question that timed out as the page loaded counted as off
for the rest of the page. Now only the server's answer is kept, and a failed
question is asked again when the button is pressed.

## Google Analytics traffic reports

The production marketing and parent purchase pages also send page views and a fixed set of purchase-flow actions to GA4. The shared Google tag is in `src/analytics/google-analytics.ts`; it contains a public measurement ID, not a credential. Preview domains, native apps, known staff browsers and WebDriver sessions are excluded. On the public site, Do Not Track and Global Privacy Control also turn GA off; in the app, Global Privacy Control denies ad storage and ad user data, and Do Not Track has no effect. Google advertising personalization and Google signals are disabled. Analytics storage defaults to denied in the EEA, UK and Switzerland.

Page titles use fixed public route labels, such as “Create Your Account | AMP” and “Arizona ESA | AMP”, from `src/analytics/page-titles.ts`. They never read arbitrary document titles or account data. Use the page-path dimension to distinguish older visits recorded with the generic title; new labels do not rewrite historical events. Browser titles for private app screens are separate from GA eligibility.

The same table sets the document title, so a public route's browser title is exactly the `page_title` GA receives. The signed-out pitch at `/` is “AMP: Adaptive Math Pathways, a complete math curriculum”. When its link names a listed funded program (`?program=ar-efa`, `az-esa` or `nh-efa`), the title names that program, for example “AMP: Adaptive Math Pathways for Arkansas EFA families”; any other value reads as the plain pitch. `/sign-up` is titled by the pitch choice in `?entry=` (“Try AMP Free”, “Get Your Free Workbook”, “Create Your Account to Buy”), else by `?return=free-practice` (“Try AMP Free”), else “Create Your Account”. Page locations still drop `program`, `entry` and `return`; the title and the `program` parameter carry them. The signed-in home at `/` is a learning screen: GA does not load there, and a document that reaches it stops sending, like assessment and practice routes.

`index.html` carries the plain pitch's title, description, Open Graph and Twitter card tags. The production build adds the generated 1200×630 share card (`scripts/build-public-pathways.ts`). Every other public page (`publicDocumentPaths`) has its own card: `scripts/lib/public-share-cards.ts` draws it in the same frame (`scripts/lib/share-card.ts`), `npm run build:share-cards` records its content-hashed address and alt text in `src/web/app/share-cards.json` (commit it; `npm run build` and `tests/share-cards.test.ts` fail when it is stale, and the test fails when a public page has no card), the route head writes it, and `scripts/build-public-documents.ts` fails the build if a prerendered page lacks its card. The router rewrites the title, description, social text and canonical link for each route (`src/web/app/route-head.ts`). Public routes get a canonical URL of the path alone, without campaign, click or program parameters; private routes get none. The static file has no canonical link because it is served for every route.

Keep Enhanced Measurement disabled in the GA4 web stream. The application explicitly sends one page view per public route transition; enabling automatic history, form, search or click measurement would bypass that event selection and could duplicate page views. Only approved public paths, validated campaign labels and Google Ads click IDs are retained in page locations. Referrers are reduced to origins. No learner, account, invoice, form or answer data is exported. After a loaded tag encounters assessment, practice, lessons or account pages, it stays disabled for the rest of that document. A fresh public document can resume collection. This prevents Google’s automatic engagement timer from attributing time spent learning to a later purchase screen. First-party reports continue across that boundary.

Use GA4 Traffic acquisition, Pages and screens, and Realtime for standard visitor reports. Use AMP engagement and funded-journey reports to inspect learning progression and authoritative payment outcomes. A `begin_checkout` event or a checkout return is not a purchase. Do not import these actions as primary Google Ads purchase conversions or add a second primary conversion for purchases already exported by the server.

### Pitch events

The first-party collector forwards a fixed list of actions to GA (`forwarded` in `src/analytics/google-analytics.ts`). Each GA event carries only the parameters below, rebuilt from validated values; other first-party props are dropped. Every forwarded event and page view on a URL with a listed `program` also carries `program`. The same privacy-signal, staff-browser, WebDriver, native-app and learning-route exclusions apply.

| First-party event           | GA event         | Parameters                                                                                         |
| --------------------------- | ---------------- | -------------------------------------------------------------------------------------------------- |
| `video_play`                | `video_start`    | none                                                                                               |
| `video_progress` 25, 50, 75 | `video_progress` | `video_percent`                                                                                    |
| `video_progress` 100        | `video_complete` | `video_percent` = 100                                                                              |
| `buy_click` card            | `buy_click`      | `payment_route` = `card`                                                                           |
| `buy_click` funded          | `buy_click`      | `payment_route` = the program id (`ar-efa`, `az-esa`, `nh-efa`), or `funded` if the URL names none |
| `try_click`                 | `try_click`      | none                                                                                               |
| `workbook_click`            | `workbook_click` | none                                                                                               |
| `invite_view` (free trial)  | `invite_view`    | `invite_at` = `map` or `workbook`                                                                  |
| `pitch_view`                | not sent         | GA's `page_view` with the pitch title records it                                                   |

A `buy_click` pressed inside the free trial also carries `from` = `trial-toolbar` or `trial-invite` (`pitch` on the pitch). Video events count each quarter once per tab. `buy_click` is a click on Buy, not a checkout or a purchase; it is never sent as `begin_checkout` or `purchase`.

### GA4 admin checklist

Registering parameters is an operator step in the GA4 property; deploying the code does not do it. Custom dimensions apply only from registration onward.

1. Admin → Data display → Custom definitions → Create custom dimension, scope **Event**, for each of:
   - “Payment route”, event parameter `payment_route`
   - “Funded program”, event parameter `program`
   - “Video percent”, event parameter `video_percent` (a dimension: its values are the fixed quarters)
   - “Buy place”, event parameter `from`
   - “Invitation”, event parameter `invite_at`
2. Admin → Data streams → the web stream → Enhanced measurement stays **off**.
3. After a day of traffic, confirm in Admin → Data display → Events that `video_start`, `video_progress`, `video_complete`, `buy_click`, `try_click`, `workbook_click` and `invite_view` appear. `buy_click` may be a GA key event for reporting. Never import it, or any other click, into Google Ads as a purchase conversion.
4. In Reports → Pages and screens, use the page title to separate the pitch, each funded-program pitch and each sign-up intent. Use Explore with “Funded program” and “Payment route” for Buy clicks by program.

`npm run test:google-analytics-ui` runs the real Google tag in Chromium and intercepts every collection request. It checks public SPA transitions, duplicate suppression, sanitized payloads, learning-route exclusion and GPC. It also drives the app's collector with the pitch's calls and checks the pitch and sign-up titles, the events and parameters above, the signed-in home exclusion, and that GPC and staff browsers never load the tag. No synthetic collection events are sent to Google by the test.

### Purchase attempts and errors

The first-party `purchase_attempt` event records a random attempt ID, fixed stage,
outcome and optional error category. It covers public invoice creation and claim,
signed-in funded request creation and status changes, ClassWallet checkout,
card checkout in both purchase interfaces, and paid-plan claim. Status polling
and learning requests are excluded. Events contain no form values, request URLs,
learner identifiers, request bodies, raw errors or payment amounts. The envelope
can carry a server-verified parent account scope.
They are not sent to Google Analytics or advertising platforms.

Started, succeeded, failed and cancelled are request outcomes. Succeeded means
an accepted response, with contract validation where the caller uses a response
schema; it does not mean the parent paid. Cancelled means the browser aborted
the request, not that a subscription or funding order was cancelled. Network,
validation, authentication, permission, service availability and response-contract
failures are reported separately. The acquisition report groups these outcomes
by first-touch source, medium, campaign and creative, excludes marked staff/test
browsers and deduplicates each attempt/outcome. Missing terminal events can mean
navigation or failed analytics delivery. Server-verified payment records remain
the authority for paid conversions.

Invoice download, funding-provider handoff, AMP setup and invoice-correction clicks
use the separate `purchase_action` event. It contains only a random action ID and
a fixed category. Repeated delivery counts once per browser/action ID. Download
clicks do not prove the file was saved, and opening ClassWallet does not prove
submission, approval or payment. Both public invoices and signed-in funded
purchase screens record these actions. They stay in first-party reporting.

## Individual journeys

`npm run report:visitor -- --email parent@example.test --days 30` reads an
operator-only timeline from the database configured by `AMP_DATABASE_URL`.
Use `--visitor <UUID>` instead of email to inspect a browser. Output contains
personal information and belongs in private operational storage, never public
issues, PRs, logs or artifacts. No public report endpoint exists.

The timeline combines authenticated browser milestones with account creation,
email verification, trial creation, generated problems, recorded answers and
skips, prepared invoices, funding requests, card checkouts, payment records and
follow-up provider acceptance. Current invoice/request status is labeled as a
snapshot; it does not supply a historical status-change timestamp. An invoice
created with an email is associated with that account only after email ownership
is verified, or after an authenticated claim.

Browser events carry a retry ID, document session, client timestamp and server
receipt timestamp. Authentication validates the account on every scoped batch.
Anonymous events remain anonymous; account switching never retroactively assigns
a browser's history to the next parent. The random browser ID supplies acquisition
context, not proof that every visit came from the same person. Cross-device
activity joins only while authenticated. Earlier day-only events and legacy
unowned trials cannot be reconstructed as exact account histories.

A successful problem request is separate from `problem_rendered`: the latter
fires after the workspace commits in a visible document and gets a paint
opportunity. It does not prove that someone read the problem. Learning requests
report fixed operation/outcome/error categories. Caught React errors and browser
errors report only their category and screen. No answer text, keystrokes,
screenshots, error messages, stack traces or raw URLs enter this stream.

Delivery does not block product requests or rendering. Events batch after two
seconds or 25 entries; the collector accepts at most 8 KB and shares a four-request
database concurrency limit. Storage writes are coalesced outside the interaction
call. A maximum of 200 queued events survives tab reloads for up to 24 hours.
Network, throttling and server errors retry with backoff up to one minute.
Navigation uses keepalive; idempotent insertion prevents retry inflation. Marketing actions start a nonblocking send on the click so navigation cannot cancel a pending batch timer.
Offline tab closure, blockers and privacy preferences can leave gaps. These
limits are preferable to delaying the product or accumulating an unbounded queue.

Account-linked detail is first-party only and expires after 90 days. Family data
exports include the account's events. Learning-data deletion erases that account's
diagnostic history and rotates a server-owned collection generation so old queued events cannot recreate it, even with an inaccurate device clock. The account keeps only that random generation marker after erasure; it contains no event history or activity date.
A document open during learning-data deletion stops contributing account diagnostics until its account context is refreshed or the page reloads. No account-linked journey or learning activity is sent to Google Analytics or
advertising platforms, apart from the configured Google milestone conversions (docs/signup-conversions.md), which carry only the click and the time. GA measures only approved public acquisition and purchase
routes; it retires when a document enters a learning/private route. First-party
measurement covers the later return to the paywall within that document.

Personal correspondence is recorded in the [acquisition pipeline](acquisition-pipeline.md).
The visitor report includes its sent receipts, replies, opt-outs and holds from
PostgreSQL. `--outreach-file` supports older private snapshots; use it only for
receipts not imported into the database. Provider acceptance and a sent receipt
do not prove delivery, opens, clicks or replies. Do not label an ordinary return
visit as an email conversion without corresponding evidence.

## Learning measurement

Learning measurement is separate from the engagement records above. It is each learner's own record, not analytics. Every learner is measured the same way: a school or family-class student (a child handed a parent's device is one), an adult practicing as themselves, a practice profile, and a trial's learner (migration `0144-every-learner-measured.sql`).

| What                                   | Where                                                                                                                                                                         | Written by                                                                          |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Every answer                           | `amp_attempts` (outcome: correct, assisted, evidence weight, `help` kinds)                                                                                                    | `/attempts`, workbook results                                                       |
| Answers per day and skill              | `amp_skill_days`: attempts, correct, independent, assisted, review, review independent, `with_hint`, `with_lesson`, `with_video`, `with_example`, `with_person`               | trigger `amp_update_skill_days`                                                     |
| Active time per day, surface and skill | `amp_active_days`: `active_ms` on `practice`, `lesson`, `feedback`, `map`, `other`, `hint`, `video`, `example`                                                                | heartbeat (`recordHeartbeat`, `recordLearnerActivity` in `src/schools/evidence.ts`) |
| Help opened                            | `amp_help_events` (lesson, hint by step, worked example, video, print), rolled into `amp_help_days`                                                                           | heartbeat; `recordPrint`                                                            |
| A week                                 | `amp_learner_weeks`: practice time (`active_ms`) and its help surfaces' own, answers, help counts, answers by help                                                            | triggers on the day rows                                                            |
| Level for a day                        | `amp_level_days`: the frontier and policy version                                                                                                                             | `saveLevelDay`, from a mixed batch or workbook results                              |
| A video played, and played to its end  | `amp_help_events`/`amp_help_days` kinds `video_play` and `video_complete` (once per opening, beside `video`, the opening); `amp_learner_weeks.video_plays`, `video_completes` | heartbeat, from `LessonVideo` and the film player                                   |
| An adult checking in                   | `amp_adult_checkins`: learner, `at`, `role` (`parent`, `teacher`, `aide`, `school_staff`), `kind` (`view`, `assign`, `score`)                                                 | `recordCheckin`, `recordStaffCheckin` (`src/learning/checkins.ts`)                  |
| Whose sign-in changed practice         | `amp_practice_changes.made_in`: `student` or `account`                                                                                                                        | `changePractice`                                                                    |

A learner's calendar day comes from one function, `amp_learner_zone`: the class roster's zone, else the learner's own (an adult's), else the family's, else the account's adult's, else America/New_York. The rollups key on `amp_learners.id`, which every learner has.

Active time and help ride on one heartbeat. A student session sends to `POST /api/v1/school/student/activity`, clocked by the student: when this sign-in was last seen or, if later, when another of their sign-ins was last credited (`amp_student_sessions.credited_at`), so two devices at once never count the same minute twice, and a sign-in that is only open takes nothing from one at work. One student's heartbeats take turns, so two that arrive together cannot both read the clock before either moves it. Time and help are credited to whoever the tab is. A child's are sent only from the child's own sign-in, which a hand-over ("Practice" on a parent's device) also is. An adult's sign-in sends only the adult's own, their adult practice or a practice profile, to `POST /api/v1/learners/:learnerId/activity`, clocked by `amp_learner_activity`; a parent reading a child's page, Pathways, a lesson or a film with that child chosen adds nothing to the child's record. The server holds the same line: a heartbeat on an adult's sign-in that names one of the account's children is answered (204) and nothing is written, so an older client cannot write a child's record. Each heartbeat claims at most the time since the last plus five seconds, and never more than a stretch of thought and the half minute between heartbeats (`HEARTBEAT_MAX_MS`, five and a half minutes), in deltas of 90 seconds at most. Choosing another learner first sends the time so far to the learner it was counted for. A student token cannot use the account route, so one device never counts its time twice. `POST /api/v1/me/practice/activity` remains for older clients and credits the adult's own learner.

An adult check-in is recorded when a parent reads a child's record (`/families/:family/children/:learner/progress`, its PDF, its time), when a teacher or a school's staff reads a student's record, its PDF, a skill, an answer, a term's evidence or a time sheet, when a school's parent link is opened, when a workbook is made for a child or a student, and when a parent scores a workbook or a teacher marks one. A row holds the role and nothing that names the adult or what they read. A view counts once per learner and role in 30 minutes: a screen refetching or a tab coming back into focus is the same look. A PDF counts only once it renders. In a family's class, its holder and second parent are parents; a tutor, or a school teacher whose own child is in their class, is a teacher. An adult's own learner and practice profiles are never checked in on, and a demo school's staff are not recorded. Class-wide screens (a class's map, standings, the workbook stack) are not counted as reading each student; the family's Today reads each child's week, so it is. On a family device the parent's sign-in is the child's too: a workbook made or scored under it is recorded as the parent's, and a practice change under it is `account`, which cannot say which of them made it.

**Practice time** is defined once, in `src/learning/practice-time.ts`: a problem on screen or its help (`practice`, `feedback`, `hint`, `example`, `lesson`, `video`), the page in front, and the learner there. A touch counts the minute after it; with practice on screen, the quiet time before a touch that goes on with the work counts too, up to five minutes, so a slow thinker's minutes count and a child who walked away adds one. `map` and `other` (the arcade's games, the market, the avatar studio and every other screen) are kept in `amp_active_days` as time in the app and are never practice time: every report, chart, mail, grade, payment and weekly rollup reads the practice surfaces through `practiceSurfaceSql` (`tests/practice-time.test.ts` fails on a reader that does not). Weeks stored before migration 0202 held every surface; `scripts/recompute-practice-weeks.ts` recomputes them from the days (a dry run unless told to apply).

Minutes watched are the `video` surface's active time: a video showing, counted while it plays or while it was touched within the minute.

Before migration 0144, only learners with a roster row (`amp_people`) or adults got the day rollups and level days. Only student sessions and adults practicing as themselves sent active time and help. The migration backfilled `amp_skill_days` and `amp_learner_weeks` from `amp_attempts`, for exactly the answers the old trigger skipped. Level days, active time and help events for that earlier practice were never recorded and cannot be recovered. The native app sends answers through its own session, so they roll up like every other answer; it sends no active-time or help heartbeat (`startLearnerActivity` is idle there).
