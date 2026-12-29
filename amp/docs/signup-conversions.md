# Verified signup conversions

A signup conversion means a new parent account with a verified email address and eligible original ad-click evidence. A returning sign-in, button click, trial answer or invoice request is not a signup conversion. Purchases have separate workers and revenue records.

Google uses the Google signup worker. Meta and OpenAI use `src/advertising/provider-signups.ts`, called by their existing measurement workers. Set `signupEnabled: true` in the provider’s external measurement configuration to enable collection and delivery. Both the provider’s `enabled` setting and `signupEnabled` must be true. The default is disabled. `report` includes signup counts separately from purchases.

Meta receives `CompleteRegistration`, the original click/browser identifiers, an opaque event ID, timestamp, fixed signup URL and actual signup browser user agent. OpenAI receives `registration_completed` with the original `oppref`, opaque event ID, timestamp, fixed signup URL and `customer_action` data. OpenAI events set `opt_out: true`. Neither receives an email, account ID, learner data or revenue value.

The server captures Meta browser context during successful signup, when real Meta click evidence is attached. Missing browser context makes an event ineligible. Context expires after seven days. Both providers require signup events within seven days and click evidence preceding verification by no more than 30 days. Workers recheck account verification, email identity, evidence ownership, expiry and provider withdrawal under a dedicated sharing lock before sending. Ordinary account reads and learning operations do not acquire this sharing lock. Withdrawal acquires it exclusively, so a completed withdrawal cannot be followed by an older in-flight export. No provider request runs in the signup or practice request path.

The outbox allows one event per account and provider. Concurrent workers claim a lease; uncertain delivery retries the same event ID and content. A destination change stops pending delivery for review. Provider acceptance means receipt, not confirmed matching or attribution. Inspect rejected, exhausted and stopped rows before diagnosing missing conversions. Repeated logins do not create another event.

Deleting click evidence cascades to its signup context and delivery record. Account deletion also cascades; parent data exports include local signup context and delivery status. The retention worker removes expired browser context and signup intents, and delivery rows older than 90 days. It runs independently of optional email delivery.

Validate OpenAI payloads with `validate_only` before enabling a destination. Meta’s `test_event_code` is not an isolated sink: test events can be used for advertising measurement. Do not manufacture a production signup to test the integration. Use intercepted transport tests and inspect the receipt for the first eligible real signup. Configure campaign conversion goals separately; changing an event export does not change campaign bidding or budgets.

Provider references: [OpenAI supported events](https://developers.openai.com/ads/supported-events), [OpenAI Conversions API](https://developers.openai.com/ads/conversions-api), [Meta customer information](https://developers.facebook.com/documentation/ads-commerce/conversions-api/parameters/customer-information-parameters/), and [Meta test events](https://developers.facebook.com/documentation/ads-commerce/conversions-api/using-the-api#testEvents).

## Which sign-ups are recorded

The sign-up screen records an intent before it makes an account
(`POST /api/v1/parent-followup/intent`; `src/web/features/auth/signup-intent.ts`).
The intent binds the browser's ad journey to the new account. Without it the
account still gets its follow-up row, but no journey, so the signup and the
account's milestones can never be eligible. Every sign-up records one, whatever
page sent the person: the pitch, the study (`return=research`), `/schools`, a
comparison, an invoice, a place's link or a plain `/sign-up`.

| Sign-up screen | Notice recorded | Newsletter opt-in |
| --- | --- | --- |
| shows the email line (the pitch, `return=free-practice`) | `free-parent-account-v2` | yes |
| does not show it (every other way in) | `account-signup-v1` | no; the server refuses one |

Three ways in record nothing: a family's approval, a school's invitation and a
return to Security. On the sign-in screen only the pitch's intent is recorded, as before.

An `account-signup-v1` intent applies only to an account it finds new. When a
person with an account signs in from the sign-up screen, their row, opt-in and
attribution stay as they were, and no conversion follows. Global Privacy Control
drops the intent's labels and its journey, and a provider withdrawal deletes the
click, as for any sign-up.

Someone who follows an ad to the study, creates an account and joins is one
signup and one `study_joined`, each to its own conversion action and each once.
`/schools` does not itself keep an ad click (docs/ad-click-attribution.md), so a
sign-up from it is eligible only when the browser holds a click from a page
that does.

The intent also keeps the arrival's campaign label when the campaign has no
funding program (`arrivalCampaignSchema`, `src/parent-followup/contracts.ts`), in
the follow-up row's `campaign`. Funded attribution still reads only funded
campaigns, and no label goes to an ad provider.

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

Google can also receive later conversions through the same Data Manager path. Each goes to its own conversion action. Which ones a campaign bids on is set in Google Ads, not here: a nationwide Performance Max bids on a weighted goal of the verified signup, the engaged learner and the study join (2026-12-15); `first_answer` is for observation, so set its action as secondary.

No event carries a value. Each action's value is fixed on the action in Google Ads, as a weight for bidding. The weights of 2026-12-29, which change freely there without a release: signup 10, 20 answers 20, study join 10, second day 30, five learners 50, teacher made a class 100.

| Event             | Meaning                                                                                   | Source of truth                                                                                        | Event time                   | Count            |
| ----------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------- | ---------------- |
| `learner_added`   | The account holder added a child or student.                                              | `amp_activation_milestones`, step `learner_added` (the funnel reports' step)                           | the milestone's `first_at`   | one per account  |
| `invoice_started` | An education-funds invoice was created for the account.                                   | the account's first `amp_funding_requests` row; an invoice made on the public form counts once claimed | that row's `created_at`      | one per account  |
| `first_answer`    | The account's learners answered their first problem.                                      | `amp_activation_milestones`, step `first_answer`                                                       | the milestone's `first_at`   | one per account  |
| `answers_20`      | The account's learners reached 20 answers in total, within 30 days of the verified signup. | `amp_activation_milestones`, step `answers_20`                                                         | when the 20th answer was recorded | one per account  |
| `study_joined`    | Someone joined the AMP study (`/research/pilot`, docs/research-join.md).                  | `amp_research_consents`, with its click in `amp_ad_study_join_attribution`                             | the choice's `consented_at`  | one per join     |
| `second_day`      | A family account's learners, taken together, answered on two different calendar dates, within 30 days of the verified signup. | `amp_activation_milestones`, step `second_day`                                | the first answer on the second date | one per account  |
| `learners_5`      | Five learners on a family's account have each answered a problem, within 30 days of the verified signup. | `amp_activation_milestones`, step `learners_5`                                                         | the fifth learner's first answer | one per account  |
| `class_made`      | A teacher's account made its first class, within 30 days of the verified signup.          | `amp_activation_milestones`, step `class_made`                                                         | the class's creation         | one per account  |

**No student of a school's class is part of any event.** The Student data agreement a school accepts (`src/schools/agreement.ts`, section 2) says "Corpora does not use student data for targeted or behavioral advertising, or for any other advertising", and student data is what a student creates by using AMP through the school, answers included. That holds in a teacher's own "just my class" school as in a district's. So no event reads a school class's roster, enrollments or answers: the learner steps (`first_answer`, `answers_20`, `second_day`, `learners_5`) count family learners only, a teacher's step is the teacher's own act of making a class, and the steps that do read a school class's answers (`class_first_answer`, `class_answers_20`) are never sent and cannot be configured. A learner on a school's roster counts for no family account either, even one that owns them (`ELSEWHERE`, `src/analytics/activation.ts`); no screen makes that state today, and the rule holds if one ever does. A new event must keep to this.

**No step of an account whose holder AMP knows to be under 18.** Where AMP knows an account holder is under 18, it reports none of their steps to an advertising platform (compare Cal. Civ. Code 1798.120(c), which bars sharing a known under-16 consumer's personal information for cross-context advertising without opt-in). AMP knows when a holder gives their own birth year for their own practice and it shows they may be under 18, or applies to the study as a learner under 18. It already keeps that fact for research use, as a `barred` row with no age in it, for as long as the account (docs/data-use.md, migration 0197), and the milestones read the same mark (`KNOWN_UNDER_18`, `src/advertising/milestone-measurement.ts`): a marked account is no candidate for any milestone, and a row already queued for it stops unsent as `attribution-withdrawn`. The stop applies from this release, to every milestone, old and new; it covers accounts marked before it, since the mark was already kept. Nothing is asked of anyone to find out an age, and the signup event, sent before any age is given, is unchanged.

**Someone who signed up under an earlier notice keeps what it said.** The notice before 2026-12-29 listed the steps AMP may tell Google, and `second_day`, `learners_5` and `class_made` were not among them. So each of those three is reported only for an account whose signup was verified on or after that step's own `notBefore`, the time the notice naming it went public (`NAMED_AFTER_SIGNUPS`). The steps named earlier keep their rule: the event, not the signup, must be on or after the start.

**Every event but the study join** uses the signup export's eligibility: a new account with a signup record (a parent's, a teacher's or an adult learner's alike) whose verified email is still its sign-in email, an unexpired ad journey owned by the account, Google click evidence observed before verification, and no Google collection withdrawal. The milestone must come after that click, within 90 days of it, and less than 89 days ago. `answers_20`, `second_day`, `learners_5` and `class_made` must also come no more than 30 days after the verified signup. `second_day`, `learners_5` and `class_made` also need the signup itself verified on or after the step's start (above). A teacher who signed in some other way, as most do, has no signup record or stored click, and nothing is sent. So a run backfills only milestones still inside Google's window, and only for accounts eligible now. Delivery rechecks the account, the withdrawal and the milestone's own record at the exported time. If learning-data deletion or retention has erased that record, the row stops unsent; a later invoice does not stand in for an erased first one. `first_answer` and `answers_20` are account milestones: any of the account's learners, the adult's own practice included, and the server writes them where the answer is saved. A visit's answers before an account (`/try-it`) count only once kept, since the server keeps no record of a visit (docs/parent-signup.md).

**A second day and five learners** (`LATER_MILESTONES`, `src/analytics/activation.ts`) are written where the answer is saved, for every sign-in account the answer counts for the family way, each once however many ways it counts:

- **Who counts:** the account's own learners (a parent's children, an adult's own practice), and the students of a family's live class the account teaches (a tutor's or co-op's students, who are not the account's own children), as `first_answer` and `answers_20` count them. The notice says so in those words. Never a school's class: its students' answers open neither step for its teacher, and a learner on a school's roster is left out even if a family's account owns them. A learner counts once for an account, whether they are its own, in its class, or both. A tutor's student whose parent approved them is the parent's learner and still counts for the tutor while enrolled in the class. Simulated learners, deleted learners and demo orgs never count.
- **What an answer is:** a saved answer (a row of `amp_attempts`), as for `answers_20`. A result entered from a printed workbook is one, at the time it was entered; a skipped problem is none. An answer counts for an account from when the account was made, and a class student's from when they joined the class.
- **`second_day`:** the dates are calendar dates where the learner who answered first is (`amp_learner_zone`, migration 0144), so two answers either side of midnight UTC on one evening are one day, and so are two learners in different zones who answer minutes apart. The step's time is the first answer after that first date ends.
- **`learners_5`:** a large family, a co-op, or a tutor's students. The step's time is the fifth learner's first answer.
- **Time and once:** the row's `first_at` is that answer's time, not the time of writing. An account that passed a step before this was measured gets its row at its next answer, with the time the step really happened, so a step from before the notice named it is never sent; nothing is filled in for accounts that do not answer again. An account is counted for the 90 days a milestone row lives after the account was made; later nothing is counted, so a row the retention run removed is never written again, and an answer for such an account runs no statement for these steps. Two first answers saved at the same moment do not see each other; the step is then written at the account's next answer, with the same time.
- **What an answer costs:** the statement that writes `first_answer` and `answers_20` also names the accounts that can still reach one of these two steps, and only for those does a second statement run (inside a transaction: a savepoint, the statement and its release). An account past its 90 days, or with both steps, costs nothing more than index probes. An account with its second day and fewer than five learners who could count costs the same and a count of at most five learners: that is nearly every family from its second day of practice on. The second statement runs for an account still on its first day of practice, and for one with five or more learners until five have answered.
- **Age:** no step asks for an age. An account whose holder AMP knows to be under 18 is reported for none (above).

**A class made** (`recordClassMade`, `src/analytics/activation.ts`) is written in the transaction that makes the class, where an account makes a class in a real school and is enrolled as its teacher: "Start a class" (`startSchoolClass`), a school's setup, and a new class on the school's screens by someone who teaches there. It reads the class's own row (its id, org and creation time), that org's root (never a demo's or a family's) and the maker's person row for the sign-in account. It reads no roster, no enrollment, no student count and no answer, and a class with no student at all is one. It is the account's first class: an account that already had a class (`class_created`, which also counts a class an admin or a roster sync gave it) does not reach the step with a later one, so nothing is filled in for teachers from before the step existed. `class_created` itself is not sent, because the account did not always make that class.

**A study join** needs no signup record: teachers and schools join too, often with accounts made elsewhere. `POST /api/v1/research/join` binds the click when the choice is new, in the join's own transaction and under the account's lock (`bindAdClickToStudyJoin`, `src/advertising/click-evidence.ts`): the last Google click observed before the join on the browser's journey (the acquisition cookie), else on the account's signup journey. A journey bound to another account is never used, and the browser's journey becomes the account's, as an order's does. Nothing is bound under Global Privacy Control or while Google collection is withdrawn, and a failed binding never fails the join. Joining again after stopping is a new join with its own binding; joining while already sharing is not. When queued and again when sent, the join must still be in force (a stop, including the stop for a birth year under 18, means it is never sent), its own click must sit on an unexpired journey the account owns, the address must be confirmed, and Google collection must not be withdrawn. Removing the click (withdrawal, expiry, deletion) removes the binding and its row.

An event carries the original Google click identifier, a random transaction reference (`amp_<event>_` and 32 hex digits), the event time and denied ad personalization. Nothing else: no email, name, account id, learner id, birth year, grade, answer, score, level, study application or value. The request schema refuses any other field. Other learning activity (`workbook_opened`, the class steps, mastery, levels) has no event, and the configuration refuses its names.

The privacy notice's "Ad clicks, signups and purchases" section named `learner_added` and `invoice_started` from 2026-12-06T22:45:00Z, names `first_answer`, `answers_20` and `study_joined` from its next publication after 2026-12-15, and names `second_day`, `learners_5` and `class_made` from its next publication after 2026-12-29, where it also says that nothing about a student in a school's class is part of these events. Events before a notice named them are never sent: production sets `notBefore` to the first time, and each later event's own `notBefore` to the time its notice went public (see Configuration).

### Order of release

1. **Code and migration first**, live on the image the scheduled job runs. An image older than a key refuses the whole file and runs no milestones.
2. **Then the notice**, public on corpora.inc (`curl -sI https://corpora.inc/legal/privacy/` shows its publication time).
3. **Then the configuration**: each new key, with `notBefore` set to that publication time. A key added before its code is live, or a `notBefore` more than a day ahead, stops every milestone, not only the new one.

**Rolling back:** restore the earlier configuration before rolling the image back. An image that does not know a key in the file refuses the file, and all milestone reporting stops until one or the other is put right. Nothing is lost while it is stopped: a later run queues what is still inside the windows.

### Delivery

Delivery matches the signup export and shares its code (`src/advertising/google-account-conversions.ts`). The outbox `amp_google_milestone_exports` (migrations 0170, 0182 and 0210) holds one row per account, event and destination, and for a study join one per join (`occurrence`, the choice's id). Its rows go with the sign-in account. A worker leases a row, takes the account's privacy lock, rechecks eligibility and sends. A failed or uncertain send retries the same transaction reference 15 minutes later; Google deduplicates it. Stop reasons: `attribution-withdrawn`, `milestone-removed`, `before-not-before` (queued before `notBefore` was set), `attempts-exhausted` (after eight tries) and `event-expired` (89 days). Accepted means Google returned a receipt, not that it matched a click. Removing the click evidence (withdrawal, expiry, learning-consent withdrawal, learning-data deletion) removes the rows; account deletion does too. The family export lists them as `milestone-ad-measurement`.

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
  },
  "answers_20": {
    "conversionCustomerId": "1234567890",
    "conversionActionId": "333",
    "notBefore": "2026-12-16T00:00:00Z"
  }
}
```

`notBefore` is a UTC instant (`YYYY-MM-DDTHH:MM:SSZ`). At the top it applies to every event; inside an event it applies to that event, and the later of the two wins. An event earlier than its start is never queued, sent or counted by `dry-run`, and a row queued before the start was set stops unsent. `first_answer`, `answers_20`, `study_joined`, `second_day`, `learners_5` and `class_made` require their own `notBefore`: set it to when the privacy notice naming them went public on corpora.inc (`curl -sI https://corpora.inc/legal/privacy/` after the publisher ran), never to a merge time. Without one, `learner_added` and `invoice_started` would backfill the last 89 days. Production uses `2026-12-06T22:45:00Z` at the top, when the notice first named those two. The job refuses a value that is not such an instant or is more than a day ahead. Moving it earlier admits events not yet queued that are now on or after it; rows already stopped stay stopped. An image older than a key refuses the file and runs no milestones, so deploy the code before the configuration.

`loginCustomerId` is optional, as in the signup destination. Each event needs its own conversion action, separate from the signup's and the purchase's. The job refuses two events sharing an action, and an event sharing the signup's action when `AMP_GOOGLE_SIGNUP_CONFIG` is also set (the scheduled signup job always has it). It cannot check the purchase action; keep it distinct by hand. Create each as a click-import (`UPLOAD_CLICKS`) action counting one conversion per click. The event sends no value; any value is the action's own default, set in Google Ads.

The scheduled `npm run advertising:signup` also runs the milestones when `AMP_GOOGLE_MILESTONE_CONFIG` is set. It uses the same `AMP_DATABASE_URL` and `AMP_GOOGLE_MEASUREMENT_CREDENTIALS`, and logs a separate `milestone-measurement` line of counts. The signup configuration's `enabled: false` does not pause milestones; remove a key, or the variable, to stop one. Operators can run it alone from `amp/`:

```sh
npm run advertising:milestones -- report       # queue rows by event and state; works unconfigured
npm run advertising:milestones -- dry-run      # reached and eligible counts; writes and sends nothing
npm run advertising:milestones -- run          # collect, deliver up to 20 per event, diagnose
npm run advertising:milestones -- diagnostics  # Google's processing status of accepted events
```

`report` and `dry-run` also print each event's start (`starts`). Output is counts only: no payloads, emails, account ids, click ids or receipts.
