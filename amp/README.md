# AMP Mathematics

AMP (Adaptive Math Pathways) is a complete mathematics curriculum from counting through precalculus, with SAT Math preparation, for families, adults and schools. It runs in the browser at <https://amp.corpora.inc>.

- **Practice** is adaptive and mixed. The server generates each problem deterministically, grades it exactly, and picks the next one from the learner's record.
- **Teaching** comes with the problem: hints, worked solutions, written lessons, narrated films and printable workbooks with answer keys.
- **Accounts:** parents and other adults sign in with email and password, a passkey, Google, Apple, Microsoft or GitHub. Children join a class with a code and pictures or a printed card, or sign in through their school.
- **Rosters:** paste, CSV, spreadsheet or OneRoster import, [Clever](docs/clever-onboarding.md) and [Google Classroom](docs/google-classroom-verification.md).
- **Purchases:** card subscriptions through [Stripe](docs/stripe.md), invoices for [education funds](docs/funded-purchases.md), and school licenses.
- **AI help** explains a problem to a learner and answers a parent's or teacher's questions ([AI help](docs/ai-help.md)). It never generates or grades problems.

Right answers earn time for avatars and the [arcade's](../arcade) games ([rewards](docs/rewards.md)). Where a deployment offers rewards (`AMP_REWARDS`), a family's own children and an adult learning for themselves start with them on, and turn them off in Settings; a school's class starts with them off. [`mobile/`](mobile/README.md) is a native preview, not a released app.

The public [scope and sequence](https://amp.corpora.inc/schools/scope-and-sequence) computes the numbers of objectives, problem types and lessons from the catalog (`src/schools/scope-and-sequence.ts`). For the current counts:

```sh
curl -s https://amp.corpora.inc/api/v1/schools/curriculum
```

## Run locally

You need Node 22 or newer, Python 3.10 or newer, Docker and npm. From `amp/`:

```sh
npm ci
docker compose -p amp-foundation up -d database
export AMP_DATABASE_URL=postgres://amp:amp@127.0.0.1:55439/amp
export AMP_AUTH_MODE=development
npm run db:migrate
npm run dev:api
```

In a second terminal in `amp/`, run `npm run dev`, then open <http://127.0.0.1:4310>. Development mode uses one household, bypasses licensing and consent, and binds the API to loopback. Never expose it through a tunnel or reverse proxy.

The database volume keeps practice between runs; `docker compose -p amp-foundation stop` stops the database without deleting it. If port 55439 is taken, set `AMP_DB_PORT` and use that port in the database URL.

- **Accounts, schools and seeded people:** `scripts/design-preview.sh` runs the real sign-in with sample families and classes. Its header lists the commands and settings.
- **Lesson pages and library search:** run `npm run build`, then `VITE_AMP_PREVIEW_LIBRARY=1 npm run dev` with the API running. They are served from `dist/`, so rebuild after changing content.
- **One problem type at a time:** `npm run dev:content`, then <http://127.0.0.1:4312> (`AMP_REVIEW_PORT` changes the port). It draws the real generators, figures and lessons with no database. The address keeps the problem type and seed, so it reproduces a problem exactly.

## Check a change

```sh
npm run tsc
npm run test:core
```

Then run the database tests or browser scripts for what you changed. [AGENTS.md](AGENTS.md) says what CI runs, and when.

| Command | What it runs |
| --- | --- |
| `npm run test:core` | Unit tests |
| `npm run test:content` | Whole-catalog content sweeps: grammar, typography, hints, lessons, publications |
| `npm run test:inventory` | Independent Python solvers against every problem type ([math review](docs/review.md)) |
| `npm test` | All three |
| `npm run test:db` | Database integration tests; needs `AMP_TEST_DATABASE_URL` |
| `npm run test:ui` | A long chain of browser checks. `package.json` lists each one |
| `npm run build` | Type check, lint, web build, public pages and bundle budgets |
| `npm run audit` | Catalog and coverage audit |

Database and browser tests need a disposable database, never the `amp` development one:

```sh
docker compose -p amp-foundation exec -T database createdb -U amp amp_test
export AMP_TEST_DATABASE_URL=postgres://amp:amp@127.0.0.1:55439/amp_test
node scripts/install-browser.mjs
```

`npm run publications` writes the printable lessons, workbooks and solutions to `artifacts/publications/`.

## Releases

Green `main` deploys by itself. To see what is live and what would ship next:

```sh
scripts/release-status.sh
curl https://amp.corpora.inc/api/v1/health   # the API's commit
curl https://amp.corpora.inc/version.json    # the web's commit
```

The rules, and how to force or undo a release, are in [deployment](docs/deployment.md#releases).

## Where things are

| Path | Holds |
| --- | --- |
| `src/math`, `src/families` | Problem generators, figures and exact grading |
| `src/curriculum`, `src/content`, `src/glossary` | Skills, standards, lessons, facet mappings, terms |
| `src/learning` | The learner model and next-problem selection ([how it works](docs/pathway-selection.md)) |
| `src/server` | The API, authorization and persistence |
| `src/web` | The web app ([architecture](docs/architecture/web-app.md)) |
| `src/schools`, `src/family` | Classes, rosters, grades, families ([schools](docs/schools.md), [families](docs/families.md)) |
| `src/billing`, `src/commerce`, `src/funding-purchase` | Card payments, the license ledger, education-fund purchases ([commerce](docs/commerce.md)) |
| `src/workbook`, `src/publishing`, `books/` | Workbooks and books |
| `src/ai` | AI help |
| `src/research` | Study enrolment and the [research export](docs/research-export.md) |
| `film/` | The lesson-film kit ([README](film/README.md)) |
| `migrations/`, `infra/`, `docker/`, `deploy/` | Database, external configuration, images, job templates |

Start with [the product model](docs/product-model.md) for who does what, and [screens](docs/design/ia.md) for where it goes.
