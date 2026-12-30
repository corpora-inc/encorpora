# Hosted deployment requirements

The hosted API requires PostgreSQL, a configured OIDC issuer, and a same-origin HTTPS reverse proxy for the browser application and `/api`. Development authentication must never be exposed publicly. Run migrations before starting a deployment; applied migrations have checksums and must not be edited.

## Database connection budget

`AMP_DATABASE_POOL_MAX` sets the maximum connections for each API or job process. It must be an integer of at least 2. When omitted, it defaults to 6 if `NODE_ENV=production` or `AMP_AUTH_MODE` is `accounts` or `oidc`; otherwise it defaults to 10 for local development. An explicit value overrides either default. Invalid values stop startup. Parents sign up before the assessment; see [parent signup and follow-up](parent-signup.md). Set it explicitly in hosted deployments, for example `AMP_DATABASE_POOL_MAX=3`.

The API shares one pool across learning, accounts, family exports, consent, billing, funding and payment evidence. A single API process configured with `6` therefore holds at most six database connections in total, and keeps one open while idle so the next request does not reconnect. Migrations, imports, consent delivery, billing workers and retention jobs each run with their own pool and read the same setting. They are additional processes: budget their connections alongside every API replica and rolling-deployment overlap. This setting is not a deployment-wide cap; enforce a database role connection limit as an additional boundary when sharing a database server.

## Identity and enrollment

### AMP accounts (`AMP_AUTH_MODE=accounts`)

Parent accounts are stored in AMP's own database: migration `0016-accounts.sql`, implemented with Better Auth (`src/server/accounts.ts`). They support email and password, passkeys, TOTP two-factor with backup codes, and Google, Apple, Microsoft and GitHub sign-in, with linked logins. Web sessions use an HttpOnly cookie. The session token also works as `Authorization: Bearer` for the API and native apps. An account id is `amp|<user id>`.

**Required settings**

- `AMP_ACCOUNTS_URL`: the public HTTPS origin. Loopback HTTP is allowed outside production.
- `AMP_ACCOUNTS_SECRET`: at least 32 random characters. It signs session cookies and links and encrypts authenticator secrets and backup codes.

**Rotating the secret.** `AMP_ACCOUNTS_SECRET_VERSION` numbers the current secret (default `1`, the one AMP has always run with). `AMP_ACCOUNTS_PREVIOUS_SECRETS` lists retired ones as `<version>:<secret>`, comma-separated. They only decrypt what their version encrypted, so an authenticator enrolled before a rotation keeps working. Steps are in [incident response](incident-response.md#rotate-amp_accounts_secret).

**Email.** `AMP_MAIL_RESEND_API_KEY` and `AMP_MAIL_FROM` send verification and reset emails.

- In production without mail, email and password sign-in is off.
- With mail, new password accounts must confirm their email before signing in.
- A new parent can instead create the account with a passkey and sign in at once; the email is confirmed later, before consent or purchase ([account security](account-security.md#passkey-sign-up)). Passkey sign-up needs mail (or development) and a domain origin: WebAuthn rejects IP-address origins, so use `localhost`, not `127.0.0.1`, to try it locally.
- In development, links are printed to the server log.

**Providers.** Each provider is enabled only when all of its settings are present. `/api/v1/auth-config` lists the enabled providers, and the sign-in screens show a button only for those.

- Google: `AMP_GOOGLE_CLIENT_ID` and `AMP_GOOGLE_CLIENT_SECRET`.
- GitHub: `AMP_GITHUB_CLIENT_ID` and `AMP_GITHUB_CLIENT_SECRET`.
- Microsoft: `AMP_MICROSOFT_CLIENT_ID` and `AMP_MICROSOFT_CLIENT_SECRET`, plus optional `AMP_MICROSOFT_TENANT_ID` (default `common`). The ID token must carry the optional claims `email` and `xms_edov`. Microsoft's `email` claim alone does not prove ownership, so AMP treats it as verified only when `xms_edov` is true or the address is listed in `verified_primary_email` or `verified_secondary_email`.
- Apple: `AMP_APPLE_CLIENT_ID` (the Services ID), `AMP_APPLE_TEAM_ID`, `AMP_APPLE_KEY_ID` and `AMP_APPLE_PRIVATE_KEY` (the .p8 PEM; `\n` escapes are accepted), plus optional `AMP_APPLE_BUNDLE_ID`. The Apple client secret is minted at startup and is valid for 150 days, so a deploy refreshes it.
- Register each provider's redirect URI as `<AMP_ACCOUNTS_URL>/api/auth/callback/<google|apple|microsoft|github>`. Each environment (production, stage, local) has its own URI; a GitHub OAuth App accepts one callback URL, so each environment needs its own GitHub app. Apple accepts only HTTPS return URLs, so Apple cannot be tested on a loopback origin.
- Apple's private relay addresses (`…@privaterelay.appleid.com`) receive mail only from senders registered for Sign in with Apple's email relay. Register the domain of `AMP_MAIL_FROM`.
- Apple sends the parent's name only on the first authorization. AMP stores it then and never requires it.
- The authorization request uses `state` and, where the provider supports it, PKCE (S256); Better Auth stores both server-side.

`AMP_ACCOUNTS_TRUSTED_ORIGINS` lists extra allowed origins, such as native app schemes.

**Linking.**

- A provider sign-in links to an existing parent with the same email only when the provider verified that email and the parent's own address is confirmed. No provider is trusted past its verification flag.
- A parent who removed that identity, or who protects password sign-in with an authenticator, links it from **Security** instead (migration `0023`).
- A signed-in parent may link a login that uses a different email.
- Each provider identity belongs to one account.

**New parents.** A provider sign-up creates the account with the provider's verified email and continues at `/start`, the same guided first run as an email or passkey sign-up: no consent, plan or learner step is skipped. A provider that has not verified the email cannot create an account.

**Rate limits.** Sign-in attempts are throttled per client. The server uses the client address that `AMP_TRUSTED_PROXIES` resolves and ignores forwarded headers from untrusted peers.

### External OIDC (`AMP_AUTH_MODE=oidc`)

Set `AMP_AUTH_MODE=oidc`, `AMP_DATABASE_URL`, `AMP_OIDC_ISSUER`, `AMP_OIDC_AUDIENCE`, and `AMP_OIDC_JWKS_URL`. The audience is the API resource, not the browser client. Signed access tokens require issuer, audience, subject, issued-at, and expiration. The default token profile requires `typ=at+jwt`; `AMP_OIDC_TOKEN_PROFILE=token-use-access` instead requires the signed `token_use=access` claim while retaining API audience validation. ID tokens are not API credentials.

Hosted invitation, approval and school buyer links require one stable signing secret across replicas and restarts. Set `AMP_LINK_SECRET` to at least 32 random characters in protected configuration, or use the existing `AMP_ACCOUNTS_SECRET` fallback. AMP accounts deployments already supply that fallback; external OIDC deployments must supply one of these values. An explicit invalid override stops startup. Rotating the chosen secret invalidates outstanding links; close and replace buyer requests and reissue invitations and approvals. Only loopback development may omit both secrets and use transient signatures. Browser share controls resolve relative buyer-link URLs against the app origin. External OIDC mode does not configure AMP account mail delivery.

Build the browser with `VITE_AMP_AUTHORITY`, `VITE_AMP_CLIENT_ID`, and the API-authorized `VITE_AMP_SCOPES`. Set `VITE_AMP_RESOURCE` when the issuer supports resource indicators. Register the exact HTTPS origin callback. The browser uses a public authorization-code/PKCE client; never embed a client secret.

Hosted mode refuses to start without `AMP_HOSTED_PILOT_READY=true`. This is an operator readiness acknowledgement, not consent or proof of legal compliance. Before setting it, configure support, privacy notices, the verified-parent enrollment procedure, and protected hosting. A valid access token alone does not authorize child profiles: every private learner route requires effective parent consent. Email-plus records also require the exact enabled, current reviewed policy and completed request evidence.

For a supervised pilot, an authorized operator records a completed parent verification using `npx tsx scripts/parent-consent.ts <private-record.json>`. The record contains `accountId`, `policyVersion`, `verificationMethod`, `evidenceReference`, and optional `withdraw`. Evidence references point to protected records; do not put actual identity documents or private evidence in this public repository. This command records the result of verification; it does not perform it. Learning writes acquire a shared account lock and check consent inside their database transaction. Withdrawal and learning-data deletion acquire the exclusive account lock, then any learner locks in a stable order. A learning write already holding the shared lock commits before withdrawal completes; after withdrawal commits, new learning writes fail. This ordering also applies to checkout creation and the operator consent command. Requests do not retain write permission merely because their access token was accepted earlier.

Authenticated parents can export family records, rename learners, withdraw consent, and delete learning data through [family controls](family-controls.md), including after consent withdrawal. Financially linked learners become anonymous billing-reference tombstones; deletion does not cancel subscriptions or erase transaction records. Billing management stays available. The parent workspace links Family → Privacy → Learning consent to the conditional [email-plus enrollment workflow](parent-consent.md). The API registers that workflow without installing policy. Optional `AMP_CONSENT_POLICY_FILE` and `AMP_CONSENT_SECRET_BASE64` supply private configuration; the secret must be canonical base64 encoding of exactly 32 random bytes. The opt-in Resend adapter requires explicit production sender, credential and tracking configuration; delivery is disabled by default. A separately scheduled bounded worker sends notices. Transport configuration does not install or approve the reviewed policy. Existing effective consent can be reviewed when new enrollment is unavailable. A reviewed method appropriate to the actual data practices, an operational verified delivery adapter, and acceptance testing are public-launch requirements; the operator command is not a substitute for performing verification.

## Access and commerce

Hosted practice and document downloads require an active student grant. Import reviewed commerce events using the admin-only command documented in [commerce](commerce.md). Client-supplied receipts, order submissions, and marketplace account creation cannot activate access. Live Stripe, Apple, Google, and ESA adapters require verified credentials, provider contracts, notification authentication, and sandbox acceptance before activation.

The preview catalog exposes its reference lessons for exploration. A commercial content-release policy and authenticated paid library must be established before replacing reference content with the paid curriculum.

## Releases

A merge to `main` that changes a directory the release images are built from becomes deployable after its CI checks pass. `amp/release-inputs.txt` lists those directories: `amp/`, the build context of every image, and `arcade/` and `dynawalla/`, which the `api` image builds the arcade's games from. It is the only list: the deploy poll, the hosting pipeline's image build and `release-status.sh` all read it, and `tests/release-inputs.test.ts` holds it to the Dockerfile. A commit that changes one of them is a release commit. The automatic deploy poll is scheduled every five minutes; GitHub may delay scheduled runs. An authorized operator can dispatch deployment immediately after CI succeeds. The routine merge-to-live target is under eight minutes, including queue and scheduler delays. Scheduled polling alone cannot guarantee that target; measure a real release and report any remaining delay.

1. **Merge.** CI runs on the `main` commit.
2. **Green.** Some run of the `CI` workflow on that commit concluded `amp` and `ci-gate` successful, at their latest attempt. A failed, cancelled, skipped or missing check is not green. CI runs `amp` only for a push that changes what AMP's checks cover; a game commit is green by another rule ("Games release like the app", below). A run cancelled because a newer push superseded it is not green either. One commit is judged by another: the merge queue lands a group of pull requests in one push, and `CI` runs on push only for the push's head, over the whole push. A commit with no `CI` result and no push run of its own takes the verdict of the head of its push: the nearest later `main` commit with a push run, if its pull request merged at the same moment, every listed directory's tree is the same, and both hold the list as `main` has it. Another push never judges it: its `CI` chose tests by its own changes. Logs say so: `newest bb5c417f1879 is green (via b68d85f51ed4, same amp/ arcade/ dynawalla/ trees)`. A red or pending commit keeps its own verdict. PRs and queue candidates run fast checks; broad affected regression checks run asynchronously on main, with failures fixed forward. Selected unit, database and build jobs run in parallel behind `amp`. Browser and inventory checks run separately in `AMP deep checks`; scheduled and manual deep runs cover the complete suites. Deep-check failures open a follow-up issue and do not hold the routine release.
3. **Deploy.** Every five minutes the hosting repository's deploy workflow (`deploy-corpora-amp`, outside this repository) deploys the newest green release commit on `main` wherever it is not already live. It reads the list from `amp/release-inputs.txt` on `main` each time. When the newest commit is red or still running, it deploys the newest earlier green one, and its log says so: `newest X is red (amp failure); deploying last green Y`. The poll only moves forward: it never replaces a live release with an older commit, so a CI re-run cannot bring back a replaced release. A poll with nothing new succeeds quietly. Stage and production deploy in parallel. Each must pass smoke checks, including that `/api/v1/health` reports the commit just deployed, or it rolls back automatically.
   **Games release like the app.** The `api` image builds the arcade's games (`arcade-shelf` in the Dockerfile), so a commit that changes only `arcade/` or `dynawalla/` is a release of its own: the poll deploys it with no change to `amp/`. CI runs no `amp` for such a push: its own jobs (`arcade`, `arcade-accept`, the Dynawalla jobs) report into `ci-gate`. A push run that passed `ci-gate` and ran no `amp` is **skipped**: CI passed the commit and said nothing about the app. A skipped commit that leaves `amp/` alone is green when `amp` passed the last time it ran. The release commits before it are asked, newest first and at most 30, each for its push's run (its own, or the head of its push), and the first run that speaks decides. `amp` passed there: green, and the log says `newest X is green (amp passed in Y)`. `amp` failed, the run is still going, or it never finished: **held**, and the newest earlier green commit deploys: `newest X is held (amp failed in Y)`. The run finished with a verdict and ran no `amp`: on another game, green or red, the commit before it is asked; on a commit that changes `amp/` (a film lesson: nothing AMP's checks cover), held, because CI checked nothing for a change to the app. So a commit whose `amp` failed is never released by a later game, wherever it is: CI also runs `amp` for a change to the arcade kit. And a game's fix is not held by the red game it fixes. A film lesson is no release itself, as before; a game merged after one waits for the next commit that runs `amp`. A red game commit is passed over like any red commit. A later green release commit ships the game as `main` holds it, so fix a red game forward.
   **A directory newly given to the image build** (another build context, or another directory in the `arcade` one) is added to `amp/release-inputs.txt` in the same change. `tests/release-inputs.test.ts` holds the list to the Dockerfile's contexts and to the files the module keys read. The hosting pipeline refuses to build a commit whose list names a directory it does not give the build.

The validation plan is produced by `.github/scripts/amp_ci_plan.py` and recorded in the AMP job summary. The same path classification drives routine and deep checks:

| Change | PR and merge queue | Main |
| --- | --- | --- |
| Isolated unit/database test | Changed entrypoints and typecheck | Same entrypoints; no unrelated build or deep sweep |
| Browser verification entrypoint | Typecheck | That browser script in the deep workflow |
| Application screens (`src/web/app`, `src/web/features`) | Build and contract smoke tests | Full core tests, build and browser checks; no database or print inventory |
| Shared runtime/server code | Build, contract smoke tests, changed tests; focused database checks for API and protected paths | Full core/database checks; affected browser/content suites |
| Helpers, fixtures, migrations, dependencies, unknown inputs | Build and smoke tests; focused database checks for migrations | Broad validation, with fresh content checks |
| Documentation | No expensive validation jobs | No expensive validation jobs |

Every PR and queue candidate also runs the repo-wide source guards for whatever they scan (`SOURCE_GUARDS` in `.github/scripts/amp_ci_plan.py`). The grant-reader inventory runs for code or SQL under `src`, `scripts` or `migrations`. Page layout runs for any web stylesheet or component, and button hover and the danger color for any web stylesheet. Email previews run for code under `src` or `scripts`, auth stubs for `scripts` or `src/web/auth.ts`, funnel events for migrations or `src/analytics`, and the family index for `src/families`. Together they take about 6 seconds. Without them, a change could pass its PR and the queue and then fail on main.

A deleted test falls back to broad main validation. Test catalogs are discovered from the filesystem, so new tests join their suite automatically. A selected job must succeed; only jobs the planner deliberately omitted may be skipped. The required statuses are `ci-gate` and `hygiene`. The AMP summary is named `amp-quick` on PRs and queue candidates; only main/manual runs report `amp`, so a quick queue success cannot authorize deployment before main validation.

Routine main runs use a separate concurrency group per commit, so a later documentation edit cannot displace a pending runtime regression run. PR runs still cancel superseded revisions. Deep checks retain their shared queue and can coalesce pending pushes; nightly and full manual runs provide exhaustive coverage.

For launch acceptance, dispatch both `CI` and `AMP deep checks` on the candidate commit. These full runs bypass narrow selection; manual deep checks also bypass content-result reuse. Routine main CI must pass before automatic deployment, even though broad tests do not block feature merges.

**What is live.** `amp/scripts/release-status.sh` prints `main`'s newest release commit and its CI verdict, the newest green one, the commit stage and production run, and how many release commits production is behind `main` and behind green. It uses only the public GitHub API and the health endpoints. Directly:

- `curl https://amp.corpora.inc/api/v1/health` returns `commit` (the full source commit) and `builtAt` (UTC);
- the web serves the same at `/version.json`.

Both are `null` for an image built without the pipeline's `SOURCE_COMMIT` and `BUILT_AT` build arguments.

**Stall alarm.** Each run of `.github/workflows/amp-production-check.yml` asks `.github/scripts/amp_pipeline_stall.py` two questions. Is production behind green: the newest green commit went green over 60 minutes ago and production runs an older one? (Green to live took 21 to 44 minutes on 2026-12-18.) Is the merge queue rejecting green changes: in the last 24 hours it removed a pull request for a reason other than a failed check, a conflict or a person, such as `branch_protection_failure`, and nothing has merged since? Only a merge clears that one. While either holds, one open issue titled "AMP release pipeline stalled" (label `bug`) says which, since when, the evidence, the first command to run and when the check last looked. When both clear, the next run comments and closes it. The workflow runs after each `main` CI run and on its own schedule (:17 and :47), but GitHub's schedule is best effort: it starts about twice a day (#2947), and a stuck queue completes no `main` CI. A machine job that dispatches the workflow every 30 minutes with `poll=true` (`gh workflow run amp-production-check.yml --ref main -f poll=true`) is what makes the alarm timely: such a dispatch, like the schedule, loads production's pages once per release, and always runs the stall check. A manual dispatch without `poll` loads the pages every time. Each newly checked release's merge-to-live time is in that run's summary.

**Production is held** when no recent commit is green, so the poll deploys nothing. Fix `main` forward until CI is green; the next poll deploys it. A commit that failed its deploy (rollout or smoke checks) is rolled back and held until a newer green commit arrives.

**Force or roll back.** Run the deploy workflow manually with an explicit `ref` (a commit, short commit, branch or tag). An explicit ref deploys exactly that commit, green or not; this is the founder's override, and it works even when CI status cannot be read. It also holds the poll's current candidate, so the poll does not immediately replace the forced release; the next green commit resumes normal deploys. With `ref` empty, a manual run deploys the newest green commit. To undo a change for good, revert it on `main`; the revert ships when it is green.

## Operations

Serve `dist/` and proxy `/api` to the application. `Dockerfile` builds three images: target `api` (the server, migrations and scheduled jobs; non-root, read-only root filesystem compatible) target `web` (nginx serving `dist/` with a single-page fallback, `docker/nginx.conf`), and target `render`, the internal workbook PDF service ([below](#workbook-render-service)). Each listens on port 8080. Deployment configuration for a particular host lives outside this repository. The API defaults to loopback; set `AMP_HOST` deliberately for container networking only in hosted mode. Set up TLS, database backups and restore drills, secret storage, monitoring, and alerting before external availability. Security incidents follow [incident response](incident-response.md). Keep the database and object storage private. The API image includes immutable, catalog-matched PDFs generated in a separate Docker build stage. Lesson, workbook, and solution downloads include Letter and A4 editions; book downloads include their validated Letter edition. The build stage installs Chromium and Poppler, renders the current catalog, verifies publication hashes and book content/page-count manifests, and copies only delivery files into the API image. Browser binaries and development dependencies are excluded from the runtime. Publication PDFs are keyed per document by the SHA-256 of their print HTML and a renderer fingerprint. The HTML embeds its styles and the KaTeX math fonts; the fingerprint covers what it does not: Node, `package-lock.json` (Chromium), `Dockerfile`, the print options in `scripts/publication-render.ts`, and the installed OS packages (the system fonts the page CSS names, fontconfig, FreeType and HarfBuzz). A document is reused when both match a prior build and its PDF bytes still match the recorded hash; the rest render in parallel (`AMP_PDF_CONCURRENCY`, default the CPU count up to 4). Prior builds are the locked BuildKit cache and the image named by build argument `PDF_SEED` (a previous `api` image or PDF module; the deploy pipeline passes the last one), so a content change renders only the documents it changed, and a renderer change renders all of them. Books rebuild when their source/toolchain fingerprint changes. Download routes retain parent authentication, consent, learner ownership, and active-license checks; no public PDF directory or external storage mount is required. A later object-storage adapter must preserve those checks and bind files to the deployed content version.

A release must never strand a visitor who arrived just before it. The `web` image keeps serving the hashed files of the releases before it (the last 8, at most 3 days): build argument `WEB_SEED` names the live `web` image the build replaces, and `scripts/carry-web-assets.mjs` copies its files that are still in that window, listed in `/usr/share/amp-web/releases.json`. A tab opened before a deploy, or a page an old pod served mid-rollout, then still finds every file its release names. Without `WEB_SEED` the image carries nothing. When a file is still missing, the app reloads once and then says so in place with a Reload button (`src/web/lib/chunk-recovery.ts`). If the app's own entry file fails, or the browser can't run it, the entry guard (`public/entry-guard.js`, the one script that runs before the app) does the same. `.github/workflows/amp-production-check.yml` loads `/` and `/sign-up` on production in real browsers after each web release.

The `api` image carries the arcade's games (the shelf, [rewards](rewards.md#games)) in `/app/arcade-shelf`, and sets `AMP_ARCADE_SHELF` to it. Its build context is `amp/`, which cannot see the games, so the build is given the named context `arcade`: a directory laid out as the repository, holding `arcade/` and `dynawalla/` (code the games import) and nothing of `amp/`. From the repository root: `git archive HEAD arcade dynawalla | tar -x -C <dir>`, then `docker build --target api --build-context arcade=<dir> amp`. The deploy pipeline passes one, and stores the built shelf as a module ([below](#modules)). Without it the shelf has no games, and every other build works as before. The server reads the shelf only where rewards are offered (`AMP_REWARDS`) or the [public arcade](public-arcade.md) is on; otherwise nothing changes. Each image carries only its own build of each game. During a rollout, a pod of the other release answers 404 for a game's files when that game changed, until the rollout ends; the page reads the shelf again and tries again ([rewards](rewards.md#games), "A game that doesn't answer").

`AMP_FREE_PROBLEMS` sets how many free problems a signed-in parent can try before the paywall: placement (a fifth of the allowance, at most 20), then adaptive practice with lessons, hints and review. It must be a whole number from 1 to 1000 and defaults to 100. Invalid values stop startup. The free run offers one printable workbook immediately, then another every 20 problems, up to five, within the allowance ([daily workbooks](daily-workbooks.md#free-workbooks-in-the-assessment)).

Requests with credentials are limited per credential (600 a minute), so one household or co-op behind a single address is not limited as one client. Anonymous requests, including trial creation (20 an hour), are limited per client address. The client address is by default the direct peer, and `X-Forwarded-For` is ignored. Behind a load balancer, set `AMP_TRUSTED_PROXIES` to a comma-separated list of the proxy CIDRs. On Google Cloud that means the load-balancer ranges `35.191.0.0/16` and `130.211.0.0/22` plus the ingress address as a `/32`. Each visitor then has their own limit instead of all visitors sharing one bucket. A forged leading `X-Forwarded-For` entry does not change the client address (`tests/trusted-proxy.test.ts`). List only addresses that are actually proxies.

Learner attempts are append-only through the application. Duplicate submissions return the recorded result, and another submission cannot award additional credit for the same problem. Adaptation and progress use durable per-skill evidence projections updated in the same transaction as each immutable attempt. Indexed recency queries provide bounded recent attempts; monotonic ingestion sequence preserves order when timestamps coincide. Historical replay constructs those projections from available facts without inferring ancestor mastery. These mechanisms do not establish production capacity: large deployments require representative load tests, query-plan checks and measured contention, latency and storage growth.

Retention policy must cover profiles, attempts, consent evidence, generated instances, backups, and financial records separately. Commerce events contain account and learner identifiers and are append-only for the application: deleting a learner does not erase those transaction records until financial retention ends. Family deletion removes live learning records and profile names, while retaining necessary billing records, consent records, and minimal privacy audit events. A student name required on an invoice linked to a verified order remains with that invoice until financial retention ends; unconverted invoice requests are deleted. Identity-provider accounts, payment-processor records, and backups have separate retention and deletion procedures. Do not describe learning-data deletion as complete account erasure.

Schedule `npm run privacy:retention` daily with `AMP_DATABASE_URL` in protected job configuration. The job enforces the [retention schedule](parent-consent.md#retention): inactive learners' learning data, trial records, consent and funding records, offline packs, privacy events, export tickets and, after 7 years, financial records. `tests/retention.integration.ts` runs the actual purges against each period boundary. Monitor job failures and verify restored backups reapply deletion and consent restrictions before serving requests.

### Modules

A module is a part of the `api` image built from its own inputs: the publication and book PDFs (`publications`) and the arcade's games (`shelf`). Each is a Dockerfile target, `module-<name>`, an otherwise empty image holding only its output where the `api` image keeps it. The `api` stage copies it whole (`COPY --link --from=module-<name> / /`), so the image's layer is the module's own: an unchanged module adds nothing new to push or pull.

A module's key is the SHA-256 of its inputs. `node scripts/module-key.mjs <name>` prints it, and `--list` prints the inputs. Directories count the files git tracks; `--files disk` counts the files on disk instead and needs no git. On a fresh checkout the two give the same key. `node_modules` and `.git` never count. The deploy pipeline runs it with `--files disk` in a container with only Node, no network and no credentials, before installing anything.

- `publications`: every file the PDF release build imports or opens with `new URL("…", import.meta.url)`, followed from `scripts/build-pdf-release.ts`, `scripts/publications.ts` and `scripts/publish-book.ts`; `books/` and `src/publishing/` whole (each book's `validation.json` hashes them); `package.json` (but its npm scripts: the image runs none to build the PDFs), `package-lock.json`, `tsconfig.json`, `.dockerignore`, `browser-security.mjs` and `scripts/install-browser.mjs`; and the Dockerfile stages the target reaches.
- `shelf`: the files of `arcade/`, each directory the caller adds with `--with` (the pipeline adds `dynawalla/`, the code the games import), and the Dockerfile stages the target reaches.

Paths, executable bits and bytes are hashed in a fixed order, never times. Type-only imports are not followed. An import the script can't follow (a computed `import()`, `require()` or `new URL`) fails the key rather than leave an input out.

The deploy pipeline (`free2z/tuzi`) looks up each key before the `api` build. A stored module is not built: the build gets it as the named context `module-<name>`, which replaces the stage of that name, so none of its stages runs and no PDF seed is pulled. A missing one is built once with `--target module-<name>` and stored. A change to rewards, the app's screens or the server builds neither. Without the contexts, `docker build --target api amp` builds both in place, as before.

`tests/module-key.test.ts` holds the PDFs' key to the real build: every file esbuild finds the build importing, every file the PDF stages copy from the context, and every file that opens another by a computed path (listed there, with why the key covers it) must be in it. Rewards, the app's screens and the server must not.

To add a module:

1. Add a target `module-<name>`: `FROM scratch`, then a COPY of only the output, at the path the `api` image serves it from. Name it `module-…`: a stage named like a word in the PDF stages joins the renderer fingerprint and renders every PDF again.
2. In the `api` stage, `COPY --link --from=module-<name> / /`.
3. Add its inputs to `modules` in `scripts/module-key.mjs`, with tests that a change to each input changes the key and a change elsewhere does not. A missing input ships a stale output; an extra one only rebuilds. When unsure, include it.
4. Add its name to the pipeline's list of modules.

### Insights report

`npm run report:insights` reads the production database and reports, for a window (`--days`, default 30):

- per problem family: served, answered, right, wrong, skipped, served-and-left, helped by a hint or lesson, median seconds from serving to the answer, and reports with their top reasons;
- per strand and skill: learners practicing and review-ready;
- the free trial: how many trials answered at least 1, 5, 10, 20, 30, 50, 75 and 100 problems, and how many reached placement, the paywall and a family;
- placed grade bands, family starting points and the newest reports (problem, seed, outcome, answer and reasons).

Output is plain text, `--json`, or one CSV per section with `--csv <dir>`. It carries counts and generated content only: no names, account, learner or trial identifiers, or report notes. `--notes` adds notes to the newest reports for the operator. It runs only in an interactive terminal or with `--csv`, so notes never go to log storage.

There is no web page or route for it. Run it as a one-off job from the `api` image (the same image and protected `AMP_DATABASE_URL` configuration as `privacy:retention`) and read the job's output. For notes, run it in an interactive session in that image. `npm run report:funnel` remains the anonymous visitor funnel.

Family exports stream bounded cursor batches with a two-minute limit. The shared API pool requires at least two connections so a snapshot export can hold one while other requests use another. Export audit writes use the snapshot connection before and after its read-only transaction. Concurrent exports can occupy the entire pool and queue other requests; production capacity requires a bounded global concurrency quota plus per-account request quotas. The existing peer-address limiter does not establish that capacity. Browser exports use a one-time, 60-second capability held only in memory and submitted in a native POST form body, never a URL or ambient cookie. Account and component-generation guards suppress stale download responses. Downloads already delivered to the browser cannot be recalled.

Native app distribution, store purchasing, automated provider onboarding, public hosting, and complete curriculum certification are separate release requirements. Local browser tests and PDF generation do not establish those outcomes.

Optional [finite offline packs](offline-packs.md) require separately provisioned signing and identity-binding keys. Their server API records provisional activity without independent progress credit. Native pack storage, local practice and synchronization are not implemented by that API.

### PDF image acceptance

Build the API target, then run its delivery check without network or database access:

```sh
docker build --target api -t amp-api:pdf-check amp
docker run --rm --network none --read-only --tmpfs /tmp amp-api:pdf-check \
  node_modules/.bin/tsx scripts/verify-pdf-delivery.ts
```

The check runs as the image’s unprivileged user. It validates the complete catalog’s artifact inventory and hashes, requests representative Letter/A4 publications and every book through the actual Fastify routes, and checks authentication, consent, license, and ownership rejection using synthetic in-memory fixtures. It does not create a listener or access learner records. The publisher logs PDF counts, byte totals, cache status, and elapsed generation time.

### Lesson search model

`GET /api/v1/search` blends a lexical index with nearest neighbours from a small sentence-embedding model (all-MiniLM-L6-v2, int8 ONNX, 23 MB) that runs in the API process on one CPU thread. Its files are pinned by revision and SHA-256 in `src/search/model.json`. The `search-model` Docker stage fetches them once (`scripts/fetch-search-model.mjs`), and that layer is reused until a pin changes. The build stage then embeds every lesson, problem type, skill, glossary term and lesson film (`npm run build:search`, no network) into `models/search/index`. The API image keeps only this platform's onnxruntime binaries, and it runs `scripts/verify-search.ts` with no network.

The API never downloads the model. Without the model or the vectors it answers lexically and logs why. If a document's vectors are missing or out of date, as in local development after a content change, it embeds that document in the background. Search adds about 90 MB of resident memory, 80 MB of it the model. A query takes about 5 ms.

A skill's document is everything it holds, not its title alone: its description, its strand and area ("Reasoning and proof, Geometry"), the titles of its problem types and the lessons that teach them. Its embedding reads the title, description, strand, area and first six problem types. The blend scales lexical hits to their group's best hit. A neighbour counts only above the floor (cosine 0.4) and within 0.16 of the query's best neighbour anywhere, so a group whose documents are all far from the query gets nothing from vectors rather than its least-bad document on top. A group ends at a tenth of its best score. Inventory and Pathways share the one field, hook and result list (`src/web/features/search/SiteSearch.tsx`).

Run `npm run build:search` locally (it fetches the model the first time), then `npm run search:relevance` to score the fixed relevance set and the skill queries (hit in the Skills group's first three, precision of its first five). On 2026-11-16: 31 of 32 hit@3 by group and skill queries 12 of 12 hit, 82% precision (before: 30 of 32, and 10 of 12 at 63%, "logic" showing one unrelated skill). Measured locally, a warm request takes 6 ms (p50) and 20 ms at most, round trip.

### The open library's search

Signed-out visitors search the library in the browser; no query reaches the API. `build-library.tsx` writes one static index (`src/library/search/build-index.ts`): the 634 pages (skill pages and film watch pages), a BM25 word index with title boosts, the synonyms, and for each word and named phrase its nearest pages by meaning, from the same model and vectors, so the browser never runs a model. The image build runs `build:search` first and sets `AMP_LIBRARY_SEARCH_SEMANTIC=required`; a machine without the model builds a words-only index and says so. The index and its script (`src/web/library-search.ts`) are fetched only when a visitor reaches for search, and `check-bundle-budget.ts` holds them to 134 KB and 8 KB gzip. A search's address is `/find/<words>` (one static document, `noindex`). `/films` (`src/library/films-page.tsx`) shows every film and searches films alone at `/films/find/<words>` (its own static document, `noindex`), in an index that holds every word of their narration, then the narration itself, so a phrase finds its film by the order of its words. Results show before the narration arrives; `check-bundle-budget.ts` holds the two files to 140 KB and 400 KB gzip. `npm run test:library-search-relevance` scores it beside the server's blend; `npm run test:library-search-ui` checks it in a browser.

### Demo school terms

The shared demo school ([schools](schools.md#demo-places)) is written each night from one simulated term per weekday. Simulating a weekday's term is the production planner and estimator over about 60,000 answers: 700 to 900 CPU seconds, with several hundred megabytes for each thread that loads the engine (6.6 GB peak with eight threads). That is too much for an API pod (it was an out-of-memory kill) and for the image build: the seven weekdays are about 100 CPU minutes, at least 50 minutes of a two-CPU builder on every version change. So the terms are made on a developer machine (`npm run demo:terms`) and checked in under `src/schools/demo/terms/`: about 14 MB for the seven weekdays, in the API image as part of `src`. The build computes nothing for them, and the server bundle contains no simulation (`tests/demo-terms.test.ts`).

A pod reads a weekday's term only to write that day's school, in one transaction, twelve students at a time, and holds nothing between writes. Measured on Linux with the heap limit Node sets under a 768 MiB limit, the write adds about 130 MiB at peak to an idle API process (decompressed text about 38 MB, the rest batch work); the warmer's first run waits a minute after boot, so it never adds to the boot's own peak. Reading the manifest and checking every file at boot takes about 17 ms and 20 MB. `AMP_DEMO_WARM` controls only that nightly write: on by default in production, `off` to stop it (the first demo request then writes the school). A deployment that set `AMP_DEMO_WARM=off` to keep pods from simulating terms under an earlier release should remove it once this release is live. If an image lacks a current term, the API logs an error at boot and on each demo request, and the demo answers `503 demo_preparing`; it never computes one.

### Workbook render service

Workbook PDFs are rendered on request, so they need a browser, and the API image has none. The `render` image (`docker build --target render`, `src/render-service/`) is a small internal service: HTML in, PDF out, through headless Chromium. The API checks the parent's access, builds the document and posts it with a shared secret. Rendered PDFs are not stored anywhere: each download renders afresh (about 0.4–1 s) and streams to the parent. Only the workbook spec, which is practice data, is kept.

The same service prints every other document that names a learner, in the workbooks' type and colors (`src/reports/`): the progress report (`GET /api/v1/me/practice/report.pdf` and `GET /api/v1/school/students/:student/record.pdf`), a term's report cards (`GET /api/v1/school/classes/:class/report-cards.pdf?term=&student=`) and sign-in cards (`POST /api/v1/school/classes/:class/cards.pdf`). Each takes `format=Letter|A4`. They are rendered for the request, sent `no-store`, and never kept. Sign-in cards carry live card tokens: the screen posts back the cards it was just given, and the API prints a card only while its token is still that student's working card in that class, with the name from the roster, never from the request. No screen calls `window.print()`.

| Setting | Where | Value |
| --- | --- | --- |
| `AMP_RENDER_URL` | API | The service's internal URL, for example `http://amp-render:8080`. Never public |
| `AMP_RENDER_TOKEN` | API and render | Shared secret of at least 32 characters, from secret storage |
| `AMP_RENDER_CONCURRENCY` | render | Documents rendered at once, default 2. About 150 MB and one CPU per concurrent render |
| `AMP_RENDER_QUEUE` | render | Requests waiting beyond that before a 503, default 16 |
| `AMP_RENDER_TIMEOUT_MS` | render | Per-document limit, default 20000 |
| `AMP_RENDER_MAX_BYTES` | render | Largest request body, default 8 MiB (a workbook is about 1 MB) |

- The service listens on port 8080 (`AMP_RENDER_HOST`/`AMP_RENDER_PORT`).
- `GET /healthz` answers 200 while the browser is connected; the image declares it as its health check.
- It runs as UID 65532 and writes only to `/tmp`. Give it a read-only root with a tmpfs at `/tmp` (256 MB is plenty), no capabilities and no inbound route from the internet.
- Pages render offline with every network request blocked, so a document cannot fetch anything. Scripts run only so a document can compose its own pages: a workbook (`<html data-compose>`) is printed once it reports `data-layout="ready"`, and refused with 422 if it reports an error.
- Logs are one JSON object per line: render time, size and format, or the failure. They never include document content.
- Sizing: 1 vCPU and 1 GB of memory serve the default concurrency of 2. A 45-minute workbook renders in about 0.5 to 1 s on one CPU.

If `AMP_RENDER_URL` is not set in hosted mode, the API logs a warning at startup. Workbook history then reports `pdf: false`, and downloads fall back to the printable HTML document, which the parent prints from the browser; no download button fails. When the service is configured but unreachable or failing, a PDF request is logged and answers 503: "Your workbook is being prepared; try again in a minute." The screen then downloads the printable document instead, so the parent still gets a workbook to print. Requests waiting longer than `AMP_RENDER_TIMEOUT_MS` for a free slot get 503, and a request whose caller has gone is not rendered. Development without `AMP_RENDER_URL` renders in the API process with the pinned Chrome for Testing installation (`node scripts/install-browser.mjs`). See [browser tooling security](browser-security.md) for the required Linux sandbox profile and browser update policy.

Acceptance for a render image:

```bash
docker build --target render -t amp-render:check amp
docker run --rm -d --name amp-render-check --read-only --tmpfs /tmp \
  --cap-drop ALL --security-opt no-new-privileges \
  --security-opt seccomp=amp/docker/chromium-seccomp.json -e AMP_RENDER_TOKEN="$(openssl rand -hex 24)" -p 127.0.0.1:8090:8080 amp-render:check
curl -f http://127.0.0.1:8090/healthz
```

