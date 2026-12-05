# Parent signup and assessment emails

Parents create a free AMP account before the assessment. Google, Microsoft, GitHub and Apple appear when configured; passkey and email options provide alternatives. No payment is required. The next screen asks for a starting birth year, then opens adaptive practice with the configured free allowance (100 problems by default).

Use `/sign-up?return=free-practice&program=ar-efa` for Arkansas ads and `program=az-esa` for Arizona. The signup page explains the free assessment, funding availability and email follow-up. Authentication preserves validated campaign labels and the funding program. Device practice resumes after signup; saving progress to a learner profile uses the parent-consent and adoption flow.

Ads can also land on `/`, keeping the same `program` and campaign labels. Signed out, `/` is the parent pitch: a product video, Buy (the program's no-account invoice when `program` names a funded program with a live offer, otherwise the card plans through sign-up to checkout), and two free paths, a problem and a workbook, that sign up first. Each pitch path carries a fixed entry label, `pitch-try`, `pitch-workbook` or `pitch-buy`, which names the sign-up heading, sends the parent to the screen they chose and records the same follow-up intent as `return=free-practice`. Unlike ad labels, a pitch label is kept when the browser declines measurement; the server still drops it from the stored intent then. The pitch video comes from `src/web/features/pitch/video.ts`; without production media the page shows no player. Funnel events: `pitch_view`, `video_play`, `video_progress` (25/50/75/100, once each per tab), `buy_click` (`funded` or `card`), `try_click` and `workbook_click`; `npm run report:funnel` lists them under "Pitch step".

Ads targeting both states can use the fixed entry labels `openai-math-path` and `openai-math-plans`. These identify the creative without assigning a state. A campaign's target state is acquisition context, not proof of the parent's residence or funding eligibility.

The parent’s verified identity owns the acquisition record. Original ad click references remain in the existing first-party attribution store. A later purchase can use that reference when the parent returns without the original browser cookie. Signup method comes from the completed authentication flow. A selected starting birth year is a parent’s demo choice, not a verified household age. Learner answers and progress are not included in signup measurement.

## Answering before an account

Where the server has visit keys, Try it free opens `/try-it` instead of sign-up. The visitor answers "Where should practice start?" (K to 2nd grade, 3rd to 5th, 6th to 8th, Algebra 1, Geometry, Algebra 2, Precalculus, or Not sure), then eight problems on the practice screen itself, then the result: the level by area with grades, what comes next, and "Keep this result". It is the first session a new learner answers: the same planner, grader, hints and written lessons (`src/server/practice-serve.ts`, driven by `VisitTransaction` in `src/server/visit/transaction.ts`). Films, Skip, workbooks and more than eight answers need an account.

**Nothing is stored before the account.** The server keeps no row of any kind for a visit. The browser holds it (`amp.visit.v1` in local storage, `src/web/features/try/visit-store.ts`): where it started, a random visit name with its start time, each problem sealed (AES-256-GCM, so its answer can't be read), and each answer as the server signed it (HMAC-SHA-256, chained in order, so answers can't be changed, reordered, moved between visits or made up). It goes at 14 days, when the visitor starts over, when it is kept, and when an existing account signs in on that browser.

**Keys.** `src/server/visit/seal.ts` derives the sealing and signing keys with HKDF and fixed labels from the link secret (`AMP_LINK_SECRET`, else `AMP_ACCOUNTS_SECRET`), so no new secret is needed. `AMP_VISIT_KEYS` overrides it: `id:secret` pairs, comma-separated, the first current and the rest still accepted, for rotation. With neither, `GET /api/v1/visit` answers 503 `visit_unavailable` and Try it free goes to sign-up as before, with nothing shown.

**Limits.** The visit routes count requests by the connection's address only (never a header a client sends): 900 per address in ten minutes, about fifty whole visits, so a classroom behind one address finishes; and 1,500 a minute per pod from everyone. A refusal (429 `visit_busy`) sends the visitor to sign-up, with nothing shown.

**Keeping it.** "Create a free account" goes to sign-up. The new account's destination is `/start/keep`, "Who answered these?", in place of "What brings you to AMP?": "I did" makes the account's own practice (with the birth year, as the Myself step asks it), "A child" makes the family with that child (birth year, optional name). `POST /api/v1/start/keep` checks the visit, makes that place with the starter's own code, and writes the eight answers to the learner as if answered there. The learner keeps the visit's start (`amp_learners.visit_start`, migration 0164) ahead of its birth year, so its level is exactly the result's; the answers count against the 100 free problems. `visit_digest` names the visit once, so a retry returns the learner it made and no second account can keep it. A tutor or teacher adds their setup afterwards from the place switcher's "Add a place" (`/start`). An existing account that signs in keeps nothing, and a sign-up with a destination already (an invoice, a gift) goes there; `/start/keep` waits for it.

Funnel events: `visit_start` (the start), `visit_answer` (count 1–8), `visit_result_view`, `visit_keep_click`, `visit_sign_in_click`, `visit_resume`, `visit_unavailable` (`unavailable` or `busy`) and `visit_carried` (count, `myself` or `parent`). None carries an answer. With Global Privacy Control on, practice works and no event is sent.

## Email choices

The signup page shows one line under the form: “We’ll email you about AMP. Unsubscribe anytime.” with a link to the privacy policy. Signing up, or signing in from that page without an earlier follow-up record, opts the parent in to the welcome email, one come-back nudge, the first-session note and occasional math problems, tips, videos and AMP news. There is no checkbox. The intent records notice `free-parent-account-v2`; records from the earlier unchecked-box page keep `free-parent-account-v1`. Opting in does not start a bulk mailing or grant a scholarship. A scholarship invitation requires an actual license grant.

A later sign-in never re-subscribes a parent who unsubscribed. Only an explicit v1 checkbox opt-in, sent by a page loaded before the change, can do that.

Only verified addresses receive mail. Unsubscribe links stop every automatic mail without changing learning access or account-security messages. Repeated sign-ins never queue or restart anything. Unknown delivery outcomes retry the same immutable message with the same provider idempotency key; unresolved outcomes stop before that key expires.

## Automatic mail

Three mails run themselves, queued by `planFollowups` (`src/parent-followup/planner.ts`) in the follow-up job and sent by `deliverParentFollowup` (`worker.ts`). Each is one template version (`TEMPLATE_VERSIONS` in `contracts.ts`), rendered by `followupMail` (`mail.ts`) through `renderEmail`, with reply-to and the one visible contact `support@corpora.inc`, the postal address and the one-click opt-out.

- **Welcome**, once: when the first run is done, 10 minutes after "What brings you to AMP?" was answered, or 30 minutes after verification for an account that never answered. It leads with the persona's next step, then the proof (ESSA Tier 4 and the research page; the funded programs' vendor line, or for teachers and schools the `/schools` Clever line; the library), and last, for a prospect whose program is known (`accountProgram`, `program.ts`), "Have Arizona ESA funds? They can pay for AMP." Only the parent persona says "your child".
- **Nudge**, once: 23 hours after the last answer, or after the welcome when nothing was answered, while the account's learners have fewer than 5 answers. A teacher's asks for the class. None for the school persona, none within 3 days of a hand follow-up.
- **First-result note**, once per account: when a learner first reaches 8 answers, or 30 quiet minutes after a first session of 5 or more. Answers, minutes, the starting level in each strand answered ("From 8 answers. It sharpens with practice."), a link back and the workbook when one is left to print. Parent and "myself" accounts only. A child's numbers go in the mail only when the consent notice in force names Resend (`disclosesResend`; production: `SELECT policy->'notice'->'processors' FROM amp_consent_policy`); otherwise the note says the session is done and the numbers stay in AMP.

No automatic mail goes to an internal account, a school student, a school address that never said it teaches, or an account that is possibly a child's own: its first answer was "myself" and it has no adult learner of its own (`POSSIBLY_A_CHILD`, the starter's under-13 path). Paying, family and staff accounts get the same mail without the funds line. Each row has a `send_by` deadline (6 hours, 3, 24) and the planner only queues recent moments, so switching sending on never reaches back. Every row that does not send stops with its reason.

Each send lands in the founder's record, `amp_acquisition_messages` (channel `app`, intents `welcome`, `nudge`, `first-result`): `sending` with the template's approval as its approval reference when leased, `sent` with the provider's id on acceptance, `cancelled` when stopped before dispatch or refused. A hand welcome already there means no automatic one, and an automatic one refuses a later hand import of the same intent.

### Going live

Merged: migration 0167 dropped the 0072 trigger `amp_suppress_acquisition_followup`, and `ACQUISITION_MAIL_LIVE` in `worker.ts` is true. Two steps remain before anything sends. The founder reads the rendered previews (`npx tsx scripts/render-emails.ts <dir> followup-`), then:

1. Record each approval with the pipeline's `apply`: `{"action":"approve-template","templateVersion":"welcome-v1","reference":"<where and when he said go>"}`, and the same for `nudge-v1` and `first-result-v1`. Until then a row of that template stops unsent (`template-not-approved`).
2. Give the follow-up job's schedule the variables under Operations and unsuspend it.

Setting `ACQUISITION_MAIL_LIVE` back to false stops every automatic mail at its next row (`founder-managed`).

Bounces and complaints are not read back yet. A provider refusal (400, 409, 422) stops the row. A 401 or 403 means our key or sending setup is wrong: the row is not stopped and retries under its usual limits, and the run ends at once.

## Operations

Set `AMP_PARENT_FOLLOWUP=enabled`, the existing `AMP_ACCOUNTS_URL`, `AMP_MAIL_FROM`, `AMP_MAIL_RESEND_API_KEY`, and the company’s deliverable `AMP_PARENT_FOLLOWUP_POSTAL_ADDRESS` in private runtime configuration. Schedule `npm run parent:followup` every minute. The job queues what is due, sends at most 20 due messages per run and removes expired signup intents. Its log line counts rows sent, unclear and stopped by reason. A 401 or 403 from the provider ends the run with an error line naming the status (`parent-followup-provider-setup`) and the job exits 1. Run only one production schedule; stage uses synthetic recipients and transport stubs.

Google signup measurement uses `npm run advertising:signup` with private `AMP_GOOGLE_SIGNUP_CONFIG` and the existing `AMP_GOOGLE_MEASUREMENT_CREDENTIALS`. The signup destination must be a separate registration conversion action, with no purchase value. The job records new, verified parent registrations only, deduplicates them, retries with a stable transaction reference and checks provider processing status. Accepted ingestion is not proof of ad attribution. Ad collection withdrawals and expiry remove the associated export payloads. Purchases keep their separate measurement path.

The optional newsletter is a stored preference. This implementation does not send newsletters, problems, scholarship offers or social videos automatically.
