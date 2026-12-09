# Verified signup conversions

A signup conversion means a new parent account with a verified email address and eligible original ad-click evidence. The click may have landed on any page listed in [where a click is recorded](ad-click-attribution.md#where-a-click-is-recorded), including the open library's lesson and film pages: the browser's acquisition cookie carries it to sign-up. A returning sign-in, button click, trial answer or invoice request is not a signup conversion. Purchases have separate workers and revenue records.

Google uses the Google signup worker. Meta and OpenAI use `src/advertising/provider-signups.ts`, called by their existing measurement workers. Set `signupEnabled: true` in the provider’s external measurement configuration to enable collection and delivery. Both the provider’s `enabled` setting and `signupEnabled` must be true. The default is disabled. `report` includes signup counts separately from purchases.

Meta receives `CompleteRegistration`, the original click/browser identifiers, an opaque event ID, timestamp, fixed signup URL and actual signup browser user agent. OpenAI receives `registration_completed` with the original `oppref`, opaque event ID, timestamp, fixed signup URL and `customer_action` data. OpenAI events set `opt_out: true`. Neither receives an email, account ID, learner data or revenue value.

The server captures Meta browser context during successful signup, when real Meta click evidence is attached. Missing browser context makes an event ineligible. Context expires after seven days. Both providers require signup events within seven days and click evidence preceding verification by no more than 30 days. Workers recheck account verification, email identity, evidence ownership, expiry and provider withdrawal under a dedicated sharing lock before sending. Ordinary account reads and learning operations do not acquire this sharing lock. Withdrawal acquires it exclusively, so a completed withdrawal cannot be followed by an older in-flight export. No provider request runs in the signup or practice request path.

The outbox allows one event per account and provider. Concurrent workers claim a lease; uncertain delivery retries the same event ID and content. A destination change stops pending delivery for review. Provider acceptance means receipt, not confirmed matching or attribution. Inspect rejected, exhausted and stopped rows before diagnosing missing conversions. Repeated logins do not create another event.

Deleting click evidence cascades to its signup context and delivery record. Account deletion also cascades; parent data exports include local signup context and delivery status. The retention worker removes expired browser context and signup intents, and delivery rows older than 90 days. It runs independently of optional email delivery.

Validate OpenAI payloads with `validate_only` before enabling a destination. Meta’s `test_event_code` is not an isolated sink: test events can be used for advertising measurement. Do not manufacture a production signup to test the integration. Use intercepted transport tests and inspect the receipt for the first eligible real signup. Configure campaign conversion goals separately; changing an event export does not change campaign bidding or budgets.

Provider references: [OpenAI supported events](https://developers.openai.com/ads/supported-events), [OpenAI Conversions API](https://developers.openai.com/ads/conversions-api), [Meta customer information](https://developers.facebook.com/documentation/ads-commerce/conversions-api/parameters/customer-information-parameters/), and [Meta test events](https://developers.facebook.com/documentation/ads-commerce/conversions-api/using-the-api#testEvents).

## GA4 signup key event

The web signup context uses the existing Google tag's client and session IDs
only when its analytics cookie exists and browser privacy settings allow it.
Signup never waits for the tag. A blocked tag, internal visit, automation, or
missing context produces no GA4 signup export. The signup intent passes that
context to the server; email and account identifiers never enter GA4.

`npm run analytics:signup -- deliver` sends `sign_up` through Measurement
Protocol after the server observes a new, verified parent account. Returning
logins and repeated callbacks cannot enqueue another event. Run this command in
a background worker with `AMP_DATABASE_URL` and `AMP_GA_SIGNUP_CONFIG` pointing
to a private JSON file containing `enabled`, the public `measurementId`, and
an `apiSecret` from that web stream. Configure `sign_up` as a GA4 key event;
do not import it as another primary Google Ads conversion alongside the
existing verified-signup action.

Exports require verification and delivery within 24 hours of the signup
context. Google applies the consent state from the matching web interaction;
ad user data and personalization are explicitly denied. Learning screens and
learning activity remain outside GA4. GPC and Google-sharing withdrawal
prevent export. Browser identifiers are cleared after dispatch or expiry;
account export/deletion includes the remaining receipt, which expires after
90 days.

`npm run analytics:signup -- report` returns receipt counts. `accepted` means
HTTP acceptance, not proven appearance or attribution in GA4. A timeout or
worker crash becomes `uncertain` and requires reconciliation; automatically
retrying could double-count a key event. Validate payload changes with Google's
Measurement Protocol debug endpoint, which does not ingest test events, and
confirm reporting against a subsequent real signup.

First-party `auth_request` events identify configuration, preparation, provider
handoff, password, passkey, and session failures. The `screen` stage records
visible auth controls after rendering; a route arrival alone does not establish
that the form appeared. A completed handoff request does not establish a
completed login. If the browser stays on AMP or restores a pending form, AMP
checks the session and either continues or releases the controls with a retry
message. These events use the existing asynchronous first-party batch. Runtime diagnostics contain fixed
error categories and app bundle coordinates, never error messages, stacks,
form values, or private URLs. Passkey failures also record the delay before the
prompt and whether browser user activation was available; a `NotAllowedError`
does not establish that the person deliberately cancelled.

React errors and unhandled promise rejections retain the first same-origin
hashed JavaScript bundle location found within a bounded stack scan. Only the
public asset basename, line and column leave the browser. React's numeric
production error code is retained when present. Render events distinguish
caught and uncaught errors; a caught error does not prove the visitor recovered.

## Google milestone conversions

Google can also receive two later milestones for the same ad-attributed accounts, through the same Data Manager path. Each goes to its own conversion action. They are for observation: campaigns keep bidding on the verified signup, so set these actions as secondary in Google Ads.

| Event             | Meaning                                                 | Source of truth                                                                                        | Event time                 |
| ----------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------- |
| `learner_added`   | The account holder added a child or student.            | `amp_activation_milestones`, step `learner_added` (the funnel reports' step)                           | the milestone's `first_at` |
| `invoice_started` | An education-funds invoice was created for the account. | the account's first `amp_funding_requests` row; an invoice made on the public form counts once claimed | that row's `created_at`    |

Eligibility is the signup export's: a new parent account whose verified email is still its sign-in email, an unexpired ad journey owned by the account, Google click evidence observed before verification, and no Google collection withdrawal. The milestone must come after that click, within 90 days of it, and less than 89 days ago. So a run backfills only milestones still inside Google's window, and only for accounts eligible now. Delivery rechecks the account, the withdrawal and the milestone's own record at the exported time. If learning-data deletion or retention has erased that record, the row stops unsent; a later invoice does not stand in for an erased first one.

An event carries the original Google click identifier, a random transaction reference (`amp_<event>_` and 32 hex digits), the milestone time and denied ad personalization. Nothing else: no email, account id, learner id, name, birth year, grade, answer, progress or value. The request schema refuses any other field.

Learner activity is not reported. `first_answer`, `answers_20`, `workbook_opened` and the class steps are learning activity and progress. The privacy notice says ad events "contain no email, birth year, learner name, answer, progress or purchase value", and AMP's measurement docs say no learner activity goes to an advertising platform. The configuration refuses these names. Reporting them would take a notice change first, then code.

The privacy notice's "Ad clicks, signups and purchases" section names these two events from 2026-12-06T22:45:00Z. Events before then happened under a notice that did not name them, so production sets `notBefore` to that time (see Configuration).

### Delivery

Delivery matches the signup export and shares its code (`src/advertising/google-account-conversions.ts`). The outbox `amp_google_milestone_exports` (migration 0170) holds one row per account, event and destination. A worker leases a row, takes the account's privacy lock, rechecks eligibility and sends. A failed or uncertain send retries the same transaction reference 15 minutes later; Google deduplicates it. Stop reasons: `attribution-withdrawn`, `milestone-removed`, `before-not-before` (queued before `notBefore` was set), `attempts-exhausted` (after eight tries) and `event-expired` (89 days). Accepted means Google returned a receipt, not that it matched a click. Removing the click evidence (withdrawal, expiry, learning-consent withdrawal, learning-data deletion) removes the rows; account deletion does too. The family export lists them as `milestone-ad-measurement`.

### Configuration

Off by default. Set `AMP_GOOGLE_MILESTONE_CONFIG` to a private JSON file (mode `0600`, like the signup configuration). Each key is optional. A missing key means that event is neither collected nor sent. Adding one later is configuration only.

```json
{
  "notBefore": "2026-12-06T22:45:00Z",
  "learner_added": {
    "conversionCustomerId": "1234567890",
    "conversionActionId": "111"
  },
  "invoice_started": {
    "conversionCustomerId": "1234567890",
    "loginCustomerId": "2345678901",
    "conversionActionId": "222"
  }
}
```

`notBefore` is optional: a UTC instant (`YYYY-MM-DDTHH:MM:SSZ`). An event earlier than it is never queued, sent or counted by `dry-run`, and a row queued before it was set stops unsent. Without it a first run backfills the last 89 days. Production uses `2026-12-06T22:45:00Z`, when the privacy notice first named these events. The job refuses a value that is not such an instant or is more than a day ahead. Moving it earlier admits events not yet queued that are now on or after it; rows already stopped stay stopped. An image older than this key refuses the file and runs no milestones.

`loginCustomerId` is optional, as in the signup destination. Each event needs its own conversion action, separate from the signup's and the purchase's. The job refuses two events sharing an action, and an event sharing the signup's action when `AMP_GOOGLE_SIGNUP_CONFIG` is also set (the scheduled signup job always has it). It cannot check the purchase action; keep it distinct by hand. Create each as a click-import (`UPLOAD_CLICKS`) action counting one conversion per click, without a value.

The scheduled `npm run advertising:signup` also runs the milestones when `AMP_GOOGLE_MILESTONE_CONFIG` is set. It uses the same `AMP_DATABASE_URL` and `AMP_GOOGLE_MEASUREMENT_CREDENTIALS`, and logs a separate `milestone-measurement` line of counts. The signup configuration's `enabled: false` does not pause milestones; remove a key, or the variable, to stop one. Operators can run it alone from `amp/`:

```sh
npm run advertising:milestones -- report       # queue rows by event and state; works unconfigured
npm run advertising:milestones -- dry-run      # reached and eligible counts; writes and sends nothing
npm run advertising:milestones -- run          # collect, deliver up to 20 per event, diagnose
npm run advertising:milestones -- diagnostics  # Google's processing status of accepted events
```

Output is counts only: no payloads, emails, account ids, click ids or receipts.
