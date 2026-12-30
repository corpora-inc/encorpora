# Dynawalla — Store

App Store and Google Play bootstrap, compliance posture, and what is automatable.

**No credential value ever appears in this repository.** Secrets are referenced by their
GitHub secret **name** or their AWS Secrets Manager **path** only — never a key id, an
issuer id, a provisioning-profile UUID, a keystore password, a `.p8`, or a
service-account JSON. The repository is public (`G-11`).

## Identity

| | Value |
|---|---|
| Bundle id / applicationId | `inc.corpora.dynawalla` (founder decision #6 — note `inc.`, not `com.`) |
| Product name | **Dynawalla** — ratified 2026-07-27, [ADR-0016](DECISIONS/ADR-0016-app-store-product-name.md). The App Store SKU is immutable and is now set. |
| iOS deployment target | 16.0, `ITSAppUsesNonExemptEncryption: false` |
| Android | `minSdk 26`, `compileSdk 36`, `targetSdk 36` |

**Two bundle-id conventions now coexist permanently.** `com.corpora.corpan` is immutable
in both stores. Any tooling deriving paths, keychain entries, `os_log` subsystems or
store lookups from a bundle-id prefix must take it as a **parameter** — a `corpan`
literal already appears in 7+ Rust/Swift/Kotlin sites (RISKS R-40).

> ## ⚠ The single most expensive mistake available in this document
>
> **The Play package name is locked FOREVER by the first uploaded AAB.** Not until the
> first release — by the first *upload*. It cannot be changed afterwards without Google
> support, and in practice it cannot be changed at all.
>
> **Read the generated Gradle `applicationId` with your own eyes and confirm it is
> exactly `inc.corpora.dynawalla` before that file is uploaded.** A Tauri-template
> default or a `com.corpora.dynawalla` typo ends the naming convention for that app
> record permanently. `X-03` exists for this reason alone (RISKS R-36).

**Android target API 36 is mandatory for new apps from 2026-08-31.** Dynawalla targets 36.

## Credentials

Account topology is [ADR-0015](DECISIONS/ADR-0015-developer-account-topology.md):
**same Corpora accounts as Corpán**, decided 2026-07-25. The matrix below was verified
live by GET-only API calls on that date.

| Credential | Reused or new |
|---|---|
| Apple Distribution certificate | **Reused** — `Apple Distribution: Corpora Inc`, expires 2027-04-16, team-wide. |
| Apple Team ID | **Reused** — `F9AV5HKF6N`. |
| iOS provisioning profile | **New.** Profiles bind to one explicit bundle id; no wildcard spans both `com.corpora.*` and `inc.corpora.*`, and **wildcards cannot carry IAP**. |
| Android upload keystore | **New**, deliberately separate, so one compromised key does not risk two shipping apps. |
| Play App Signing | **New enrolment.** |
| Play service account | **Identity reused; access is not.** It needs an **explicit per-app permission grant** on the new app record (`G-09`). **Proven:** the SA returns **403** on `com.corpora.homeschool` and `com.pako.app` — two sibling apps on the same account are already invisible to it. |
| ASC API key | **Reused as-is.** It is a Team key with Admin scope. |
| ASC / Play tooling | **Reused** — `corpan/infra/asc/asc_monetization.py` and `corpan/infra/play/play_monetization.py` are already parameterized by bundle id / package name. |
| AWS secret | **New** path `dynawalla/store/credentials`. Do **not** widen `corpan/content-packs/verify` — a live purchase-verify lambda reads it. |

**Do not copy any provisioning-profile UUID out of another product's setup document into
Dynawalla's configuration.** A profile bound to a different bundle id produces an
unsignable App Store build.

## What is automatable, and what is not

Drive both stores by API. The browser is for the two things that have no API.

**Automatable** (reusing the existing parameterized ASC and Play tooling under
`corpan/infra/asc/` and `corpan/infra/play/`, both already keyed off a bundle-id /
package-name variable):

- Bundle ids, capabilities, certificates, provisioning profiles.
- Category, age-rating declaration including `kidsAgeBand`.
- Beta groups and TestFlight distribution.
- Store listings, screenshots, descriptions.
- Play Data safety declaration.
- IAP products and subscription groups, per
  [ADR-0024](DECISIONS/ADR-0024-day-pass-not-subscription.md): three products, ids fixed in
  that ADR and **immutable once submitted**. Day and lifetime are non-consumables; the
  month is a subscription in store terms even though the product is not marketed as one.
- Build uploads, track promotion, release notes.

**Not automatable, for any new app:**

1. **Creating the App Store Connect app record.** There is no app-create operation in the
   API. Verified against Apple's OpenAPI spec 4.4.1: 966 paths, **no `apps_createInstance`
   operation**; `POST /v1/apps` 404s. Apple's own documentation says it outright:
   *"Don't use this API to create new apps; instead, create new apps on the App Store
   Connect website."* Stop looking for the endpoint.
2. **Creating the Play app record.** `androidpublisher` v3 has **no method to create your
   own app record.**
   **Trap — and note this is a *Google* method, not an Apple one:** the same API does
   contain `appstoreappsreview.createappstorehostedapp`
   (`POST .../androidpublisher/v3/appstore/{appStorePackageName}/apps:create`). It reads
   exactly like the endpoint you want. It is the pipeline for **third-party Android app
   stores** to register apps they host, not for publishing your own app to Google Play.
   Do not call it.
3. **The first Play release publish.** On a never-published app the API can only create
   **draft** releases. This is Google's anti-abuse gate, not a code bug, and should not be
   debugged as one — budget one Console-side publish (`G-10`).
4. **Play promo codes**, if ever needed.

**Operational findings, 2026-07-25:**

- The **Play Developer Reporting API is disabled** on GCP project `corpora1`, so the
  account's apps cannot be enumerated by API — they can only be probed by known package
  name. Any tooling that wants a list must be given one.

## Compliance posture

The decision is [ADR-0001](DECISIONS/ADR-0001-kids-category-posture.md). Electing Apple's
Kids Category is a one-way door: Guideline 1.3 keeps binding later updates even if the
category is deselected. The API field `isOrEverWasMadeForKids` on `/v1/apps/{id}` is the
permanent record of it; read it before changing the category or the age band. Apple's
band is exactly one of 5-and-under, 6-8 or 9-11, while Play's age declaration can cover
a range.

The strict engineering posture is **Accepted unconditionally** as of 2026-07-25,
independent of the election, so nothing below waits on it:

- **No third-party analytics or advertising SDK, and no third-party crash reporter**
  (Crashlytics, Sentry, Bugsnag), in either bundle. Guideline 1.3 names *device
  information* explicitly. Every dependency added is a compliance decision.
  `release-dynawalla.yml` reads the finished builds and fails on tracking APIs and on
  the forbidden Android permissions.
- **Play's hard identifier list for child-directed apps**, none of which may ever be
  transmitted: **AAID, SIM Serial, Build Serial, BSSID, MAC, SSID, IMEI, IMSI**. Never
  request the phone number via `TelephonyManager`. **No location permissions at all** —
  not coarse, not "only while using" (`G-06`).
- **All instrumentation is on-device.** There is no server profile, no account, and no
  telemetry endpoint. The practical consequence is that the product's feel **cannot be
  A/B tested remotely**, which is why direct observation is the binding instrument
  rather than a supplement ([PLAYTEST-PROTOCOL.md](PLAYTEST-PROTOCOL.md)).
- **A parental gate stands in front of every link-out and every purchase flow** (`G-08`).
  **The challenge is never arithmetic** — Apple's canonical gate is a maths problem, which
  is exactly why it is useless *here*: a grade-4 child beats their parent to `6 × 7`.
  (Apple permits arithmetic gates; this is our judgement, not a store rule.)
  Reading load is the real barrier. Randomized, non-persistent across sessions, one
  component used on both platforms (Play mandates no general gate). Full design
  constraints in [ADR-0005](DECISIONS/ADR-0005-shell-and-routing.md); guarded surfaces in
  [ADR-0001](DECISIONS/ADR-0001-kids-category-posture.md).
- **No nudge techniques.** The UK Children's Code Standard 13 restricts them and
  Standard 5 cautions against using children's data to keep them on a platform. The
  forbidden mechanics list in [MISSION.md](MISSION.md) is stricter than either.
- **The privacy policy ships in-app and in both listings** — required by both stores
  regardless of what is collected, and it must describe **retention and deletion**. Render
  the in-app copy as a **screen, not an external URL**: an external URL needs a parental
  gate in front of it, an in-app screen does not.

Apple age rating and Play target-audience/content-rating declarations must be **complete
and consistent with actual behaviour and with the CI audit** (`G-07`) — an inconsistency
between the declaration and the bundle is a review rejection at best.

### The disclosure posture this buys

Both stores define "collect" as **transmitting off-device**. Local-first therefore yields
**Apple "Data Not Collected"** and **Play "no data collected, no data shared"** — the
strongest declarations either store offers, and they are earned by the architecture rather
than argued for.

**Exactly two things break it**, and both are choices this program has already made
against:

1. **A third-party crash SDK** → a Diagnostics disclosure.
2. **A receipt-validation backend** → a Purchases disclosure. This is the live one:
   [ADR-0024](DECISIONS/ADR-0024-day-pass-not-subscription.md) wires a day pass, so
   **keep entitlements local** or the declaration changes. It does keep them local — the
   pass lives in device storage and no server is involved — but the constraint binds any
   future change to how a purchase is verified.

### Do not plan on adding ads later

**Play's Families Self-Certified Ads SDK program is currently not accepting new
applicants**; Google says the application window will reopen, on no stated date. "Ship
clean now, monetize with ads if the subscription underperforms" is **not an available
fallback** — it depends on a window that is shut today and may or may not be open when
we want it. Price that uncertainty into R-45.

## Release

Triggers, concurrency and build numbers: [RELEASE_ENGINEERING.md](RELEASE_ENGINEERING.md).
