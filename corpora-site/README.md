# Corpora website

The site for Corpora Inc: the home page, a page for each main product (`/amp/`, `/corpan/`, `/command/`), the list of shipped apps (`/apps/`), and AMP’s free workbooks, education-fund guides and policies. AMP’s comparisons, lesson films, written lessons and worksheets by grade are on AMP’s own site, https://amp.corpora.inc; the pages that held them here are retired and each old address redirects (see “Retired pages”).

The output is static HTML and local assets. It needs no running AMP server or database to build or preview. There is no client framework bundle or external font request. Production pages use the existing AMP first-party engagement and Google Analytics integrations. A small first-party script opens the browser print dialog on the printable page; native disclosure controls work without JavaScript.

## Build and preview

Use Node 22 and install both packages from the repository root:

```sh
npm ci --prefix amp
npm ci --prefix corpora-site
cd corpora-site
npm test
npm run tsc
npm run build
npm run preview
```

The preview server listens only on loopback and chooses an available port. Build output is `dist/`. Deploy that directory through the project's approved hosting workflow with directory-index routing. The preview server is a development utility, not a production server. Hosting credentials, domain configuration, and operational instructions belong in the private infrastructure repository.

## Product sources

`src/product.tsx` imports AMP's deterministic problem generator, lesson content, figure components, and mathematical typesetting. These execute at build time. Samples deliberately include their solutions; they are public worked examples, not live assessment payloads. No grading engine or active assessment secrets are shipped as browser code.

Each page also gets a 1200 × 630 share card at `/assets/social/<page>-<hash>.png`, rendered at build time by `src/social-card.tsx` with resvg, the site's colours over AMP's theme tokens, and KaTeX's fonts. Cards repeat the page's eyebrow and heading from `src/page-copy.ts` beside a real AMP problem (or the state outline on funding guides). Open Graph and Twitter image tags need an absolute URL, so they appear only when `siteUrl` is configured. A character the card fonts cannot draw fails the build; overlong configured headlines shrink and then end in an ellipsis.

The build extracts the `:root` token block from `amp/src/web/ui/tokens.css` and copies local KaTeX assets. `coverage.json` and the coverage section are computed from the AMP curriculum and content audit, and publish the curriculum's breadth: skills by level and problem types by grade band. The audit's workflow counters stay internal; gaps it finds get closed in the product, not disclaimed in copy (#1996). CI rebuilds the site when `corpora-site/` or its imported AMP source and dependency files change and reports through the existing `ci-gate` aggregate.

`src/apps.ts` lists the shipped apps. Platforms, store links and logos come from `web/io/data/apps.json`, which encorpora.io also uses.

## Public presentation configuration

Without configuration, the build produces a non-indexable preview with legal drafts, no merchant prices, and no claim that a funding route is approved. The Try free link opens a local availability page. Set `CORPORA_SITE_CONFIG` to an external JSON file to supply the public presentation subset. Never commit actual commercial amounts, account/resource identifiers, credentials, or operational files.

The strict schema in `src/config.ts` rejects unknown keys. Its fields are:

| Field               | Meaning                                                                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mode`              | `preview` (default) or `production`                                                                                                               |
| `siteUrl`, `appUrl` | HTTPS site origin and AMP entry URL; Try free opens the app, where the visitor selects its account-free practice flow                             |
| `supportEmail`      | Published support and privacy contact                                                                                                             |
| `operator`          | Public legal name, postal address, telephone                                                                                                      |
| `legalReviewed`     | Operator acknowledgement that these drafts were reviewed against actual practices; not a compliance certification                                 |
| `privacy`           | Reviewed placement collection basis (`placementBasis`), concrete retention description, and provider list (`name`, `purpose`, `retention`)        |
| `plans`             | At most one annual and one monthly entry, each with `interval` (`year`/`month`), `amountMinor`, two-decimal ISO `currency`, and explicit `renews` |
| `funding`           | State guidance: `state`, `program`, `kind` (`marketplace`/`reimbursement`/`tax-benefit`/`school-purchase`/`information`), `instructions`, official `sourceUrl`, and `reviewedUntil` (ISO date)  |
| `command`           | The Corpora Command list: `currency` (`USD`), `listYear`, `firstDeliveries`, and amounts in cents: `openPerPageMinor`, `privatePerPageMinor`, `includedPrivatePages` and `includedOpenPages` (source pages built once as part of the first year), an optional `purchaseLimit` (`amountMinor`, `name`, `source`) named beside first orders that fall under it, `learnerBands` (a list of `{ learners, perLearnerMinor }`: each rate applies only to the learners in its band, and the last band has no `learners`), `licenceMinimumMinor`. The `/command/` page and its footer link exist only when this is set; it needs `supportEmail` |

Production mode requires the two URLs, operator contacts, privacy details, and the legal acknowledgement. The configured prices are presentation data, not checkout authority: keep them synchronized with the merchant's active offer. AMP checkout is authoritative. Missing prices send visitors to AMP to review plans. An expired review date never stops the build: it prints one warning per entry (a GitHub `::warning::` annotation in Actions), and that entry's pages say when its guide was last reviewed (an entry without a guide shows no date) instead of how long it is valid. A `reviewedOn` after the build date is a data error and fails the build. Renew review dates in the configuration; static output does not update itself. An empty funding list states that guidance is unavailable and makes no eligibility claim.

Production engagement uses fixed page categories and actions, with a build-compiled allowlist of public page paths and titles for Google Analytics. Workbook downloads are measured without learner records or form contents. Browser validation uses Zod Mini to keep server validation machinery out of the public bundle.

A page opened with the fragment `#from-games` (a link from AMP’s free games, which are made for children) loads no analytics, reads or creates no visitor identifier and sends no attribution, nor do later pages in that tab. `src/from-games.ts` keeps the flag in session storage and every measurement script asks it first; the privacy notice describes it, and `npm run test:ui` checks it. A new measurement script must ask it too. A redirect page asks it as well, and sends `#from-games` on to the new address.

## Validation

```sh
node ../amp/scripts/install-browser.mjs
npm run test:ui
```

The browser suite starts its own ephemeral loopback server. It checks every page at 320, 390, 768 and 1280 pixels for overflow, broken internal links and JavaScript errors. It scans every page for automated accessibility violations at 320 pixels and repeats representative page families at the other widths. It checks keyboard disclosure and skip-link access, produces screenshots and a printable PDF, and records mobile Lighthouse reports for the home and AMP pages. Lighthouse scores are advisory because shared-runner timing varies; deterministic layout, accessibility, and link checks are required. The product target is at least 95 in each Lighthouse category. Lighthouse uses a separate production build with synthetic configuration; this checks indexing without publishing real merchant data. Actual production indexing needs separate deployment verification. Reports are written to ignored `artifacts/`.

Automated checks are not an accessibility certification. Review screen-reader math, browser zoom, print output, and the deployed app separately.

## Legal drafts and launch boundary

The refund policy offers a full refund within 30 days for personal payments, including purchases later submitted for reimbursement. Direct program and marketplace payments follow the administrator’s disclosed rules where they differ. Refunds return through the original payment route; purchase-time promises and applicable legal rights are preserved. The privacy draft distinguishes the static site, free placement identifiers and activity, parent authentication, consented learner records, commerce, and support. Trial milestone records contain a random identifier, event type and timestamp. Trial records and milestone events are scheduled for deletion 90 days after creation, including saved trials. Unsaved placement sessions have a separate 14-day expiry; deleting the placement link does not itself delete the event rows. Learning records saved to an account follow the learning-data schedule. The page imports the implemented trial retention period to keep its description aligned with the service. Privacy claims must be checked against the deployed providers, logs, retention jobs, and support operations before publication. A boolean acknowledgement cannot establish compliance or authorize a deployment.

Primary references used when drafting: [FTC COPPA compliance plan](https://www.ftc.gov/business-guidance/resources/childrens-online-privacy-protection-rule-six-step-compliance-plan-your-business), [FTC amended COPPA rule](https://www.ftc.gov/legal-library/browse/rules/childrens-online-privacy-protection-rule-coppa), and [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/). AMP's implementation boundary is documented in `amp/docs/parent-consent.md`; account-free placement and consented enrollment are distinct flows.

This package supplies a reviewable site and build artifact. It does not configure DNS, publish a public domain, create merchant products, enable child-data collection, or establish program approval.

## Individual funding guides

A funding entry may include a `page` object to publish `/esa/<slug>/`. Entries without a page appear only in the funding index. Each page requires:

- `slug`: a unique lowercase path segment containing letters, numbers and single hyphens.
- `summary`: a description of at most 240 characters, also used in search metadata.
- `eligibility`, `ampStatus`: who can use the program and the verified status of AMP purchases. Program existence does not establish AMP eligibility.
- `steps`, `receiptChecklist`: ordered purchase/submission steps and documents to retain.
- `sources`: official references, each with `title` and HTTPS `url`.
- `reviewedOn`: the date the sources were checked, no later than `reviewedUntil` or the build date.
- Optional `restrictions` and `questions` (each with `question` and `answer`).

Use program-specific facts and distinguish tax benefits from reimbursement or direct payment. Do not publish a purchase recommendation while eligibility is unresolved. Omit unsupported outcomes and approval claims. All text is rendered as plain text, not HTML. Program pages include canonical URLs, descriptive titles, WebPage and breadcrumb structured data, and sitemap entries. This makes the information accessible to readers and crawlers; it does not guarantee indexing or search placement.

The funding directory groups program cards by state and displays the number of published parent guides separately from AMP purchase-status text. Inclusion in the directory does not imply vendor approval. Each card shows its guide’s purchase status so readers see unresolved eligibility before following a purchase route. State navigation and program links work without JavaScript.

## Retired pages

`src/retired.ts` lists every address this site no longer publishes and where its reader goes: a page here, or one on AMP’s site. The build writes a small page at each old address with the new address as its canonical link, an instant refresh, a script and a visible link. GitHub Pages cannot answer with a 301. The script keeps the query the reader arrived with. A section named by the new address wins over the one the old link named. A tab that came from AMP’s free games carries `#from-games` on, in place of any section, so the next page does not measure the visit. Redirect pages are indexable and are not in the sitemap. The build stops if an old address is still a page or a new one is neither a page here nor on AMP’s site.

To retire a page, remove it and add its address to `retired`. Link to the new address directly from the pages that stay; a test fails on a link to a retired address. `redirects` in `src/navigation.ts` is for a guide that moved within the site and keeps its analytics category; it stays one to one.

## Free workbooks

`src/resources/catalog.ts` connects the workbook pages to AMP’s curriculum, and to each level’s skills, lesson film and written lessons on AMP’s site.

The public workbook manifest records the edition date, grade/course, actual duration estimate, page counts and SHA-256 for each Letter/A4 PDF. Downloads are anonymous and include a blank name line plus worked answers. Date-stamped URLs identify an immutable edition. The initial files live under `public/workbooks/`; they are actual outputs from the same composer and renderer used by AMP. To prepare another edition, run from `amp/`:

```sh
npx tsx --tsconfig tsconfig.json scripts/regenerate-free-workbooks.ts --out /path/to/output --date YYYY-MM-DD --minutes 45
```

The generator validates pagination, prompt/answer correspondence and named-grade coverage before recording a PDF. Review representative output when changing its sources; routine daily editions use the same validation checks. It uses no learner accounts or database.

Product screenshots use synthetic data. `amp/scripts/capture-public-site-assets.ts` captures actual AMP components with a local fixture and no live account. The public image manifest records dimensions and source revision. Operational media paths, storage access and publication receipts stay outside this repository.

## Daily editions and discovery

The website publisher checks for a complete UTC-dated workbook edition on each hourly run. `scripts/refresh-workbooks.ts` generates all thirteen levels through AMP’s composer, validates both paper formats and their worked keys, and captures the actual cover and practice pages. It uploads content-addressed files, verifies their CDN bytes, publishes an immutable manifest, and advances `latest.json` last. A failed refresh retains the last verified edition, with its original date; the workflow reports the failure after publishing the retained edition. The reviewed repository PDFs are the initial fallback.

`CORPORA_WORKBOOK_MANIFEST` selects a schema-validated edition file for a build. Deployment credentials and storage configuration belong in the publisher’s external configuration. No learner account or database participates in public workbook generation. Changes to the composer or public grade mapping should be checked across all thirteen levels before publication; failed pagination or answer correspondence prevents that daily release.

Production builds publish `/sitemap.xml`, `/resource-catalog.json`, `/workbook-editions.json` and `/llms.txt`. These describe the same visible resources and canonical pages. The text index is an optional reading aid, not a requirement for AI search or a ranking promise. Google’s [AI search guidance](https://developers.google.com/search/docs/appearance/ai-features) uses ordinary crawling, indexing and content-quality requirements. Public crawler access remains open in `robots.txt`; account information lives in the separate application.

Optional `discovery` configuration accepts `indexNowKey`, `googleSiteVerification` and `bingSiteVerification`. Verification values come from the respective webmaster account. The public IndexNow ownership file is generated at the site root. After a successful deployment, `scripts/submit-indexnow.mjs` compares live document hashes with the preceding submission and sends only changed or removed URLs. Its HTTP 200/202 receipt records submission to participating engines; it does not assert that a URL is indexed. [IndexNow documentation](https://www.indexnow.org/documentation) describes those responses.

`404.html` provides useful resource links, a noindex directive and no canonical; GitHub Pages serves it with HTTP 404. It is excluded from the sitemap and submission catalog.
