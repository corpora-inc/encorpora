# Family purchase and account experience

AMP sells a learning relationship: a parent can see what one learner can practice, what the learner has mastered, what access costs, and what happens when access ends. Payment screens belong in the parent area. Practice must not interrupt a child with prices, billing failures, marketplace applications or requests to ask a parent to pay.

This document defines the intended experience and its release acceptance. The repository includes an optional annual Stripe server adapter, a channel-independent commerce ledger and a research inventory of funding programs. It does not establish approved ESA vendor/SKU listings, a completed parent purchase UI, native store billing or a public-launch-ready family lifecycle.

## Choosing access

A parent sees the released curriculum coverage, included printable materials, supported devices and annual term before a price. “K–12” must not imply unavailable topics. Coverage links show what is available, what has been reviewed, and what is outside the offering. Do not promise a perfect SAT score or guaranteed mastery.

The offer identifies one learner, one annual license, the actual price and currency, applicable tax treatment, whether it renews, the renewal date or date calculation, and the cancellation/refund policy. “Annual” is a term, not a disguised monthly installment. If a monthly equivalent is shown, the actual annual charge is at least as prominent. Download retention rights must be decided and displayed; entitlement expiry and permission to retain an already downloaded book are separate questions.

A learner with current access gets an “Access through [date]” summary and a parent billing-management action. Do not offer a second overlapping license as the default. Multiple learners get separate explicit rows with names, terms, and prices; the parent never discovers an extra learner charge at the payment provider. The implemented Stripe adapter purchases one learner at a time; a family cart requires a separately tested fulfillment policy.

The choice between card payment and education funding must not imply that every family qualifies for funding. Education funding starts with a state/program selector, the program's actual operating status, and whether Corpora's vendor, SKU and payment route are approved. Unapproved channels show a preparation checklist and support contact, not a funded checkout button. A platform logo is not approval evidence.

## Asking

The app asks a trial account to buy at moments the person has just seen what AMP does, never as a pop-up and never where a child is looking (`src/web/features/ask/rule.ts` is the one rule). The one exception is the grown-up view of a family's child's result sheet: an adult asked to see it, so it shows the plan and its price. The child's own view never shows a price or a grade number, and a school class's student has no result sheet.

- "Choose your plan" (the pay sheet, `src/web/features/pay`) is the one place a plan is chosen. Every way in opens it, for the learner it means (`features/pay/paths.ts` `planSheetHref`): Plans in a trial account's menu, every ask card's See plans, "Choose a plan" in Settings, the pause's Continue with AMP, a learner's own link, and an older `<screen>/plans` address (one hop, `app/legacy-aliases.ts`). It is an overlay over the screen it was opened from when that screen holds overlays, else over the account's settings. Top to bottom: who it is for; the learner's free problems left; what a plan adds in three short lines (unlimited practice, a workbook every day, the 30-day guarantee with the refund policy one tap away); then the first choice, Card | Education funds. It opens on Education funds when the account has a program (or the tab arrived with one), else on Card, and nothing of the other way to pay shows. Card is the plans and Stripe. Education funds is a three-step wizard, Program, Plan, Name, under a line that says how it goes (create the invoice, start right away, the program pays); its Name step says full access starts as soon as the invoice is created. The program is the account's alone (`/me` `fundedProgram`, `src/account/program.ts`): the Program step saves the choice there, the wizard opens past Program, shown done, whenever the account has one, a done step is a tap back to it, and no program is ever shown as chosen that the person didn't choose (one program on sale is still theirs to tap). The tab and the step are the pay store's (`features/pay/store.ts`), kept for the tab, so a refresh restores them. There is no Back, and nothing in the sheet opens a dialog over it.
- A small card (`AskCard`) at the first result (the eighth answer), after the first workbook, and at each checkpoint after the first result.
- Checkpoints (`src/learning/checkpoints.ts`): practice pauses at the natural break after every tenth free problem on the free meter (answers and skips), at 20, 30 … 90, in the first result's sheet over practice, after the answer or skip that reaches it, with the next problem already behind it. It is compact (a phone held upright, no scrolling): what moved since the last checkpoint in at most two lines (`GET /api/v1/learners/:id/checkpoints/:at`, `src/server/checkpoint.ts`: a rise in an area's level on enough answers, never a fall; a skill learned without help; the answers right without help when they were most of them; what was practiced; else the problems done), the workbook (one made from the answers so far at 20, 40, 60 and 80 while free workbooks are left; the others say how many are left; a family's five free workbooks are there from the start), the plan's part for the adult the asks speak to, and "Keep practicing" first. Each checkpoint's plan line says one true thing, never the same twice ("With a plan" only where a plan changes it: unlimited practice, a workbook every day, both parents' practice); the price under it is the offers' alone, without a lead-in. A child reads their own lines with no grade and no price; "Show a grown-up" turns the sheet to the grown-up view (below). Paying learners have no checkpoints.
- A child's view of the first result and of each checkpoint has one action beside Keep going: "Show a grown-up". It turns the sheet to the grown-up view (`FirstResult.tsx` `GrownUpView`), for the adult the child hands the screen to, who may never have heard of AMP. In order: the title, "{Name}’s math so far"; one sentence, "AMP finds {Name}’s level in each part of math and picks every next problem from it."; the levels by area with grade names (above the fold on a phone held upright, with the title and the sentence); at a checkpoint, what moved since the last one, in the adult's words; a workbook from these answers, with Download, while free workbooks are left; the plan (`features/ask/GrownUpPlan.tsx`), with that moment's plan line and the bare price from the live offers, or the program's invoice price when the family pays with one; Keep practicing, held at the sheet's foot, back to the child's practice; and "Send a link". How the plan is reached depends on the device (`rule.ts` `grownUpOffer`). On the parent's device handed to the child, See plans takes the device back to the parent and opens the pay sheet over the child's page (`features/pay/take-back.ts` `takeBackToPay`, the same path as the pause's "Continue with AMP"); a parent whose sign-in ended by then signs in on the way and comes back to it. On the child's own sign-in there is no adult session on the device, so no pay button: "Plans are on your own AMP page at amp.corpora.inc.", and the foot's link reads "Send me a link". A covered learner, or a family the operator marked for no asks, gets the view without a plan. The family's program and asks reach the child's `/me` for this view only (`src/schools/student-me.ts`).
- "Send a link" (`src/web/features/level/SendLink.tsx`) passes on one fixed message about AMP, "AMP finds a learner’s level in each part of math and picks every next problem from it. https://amp.corpora.inc/", with no result, level, name or price (`grown-up-message.ts`), so a grown-up who isn't in the room can still be told: the child taps Show a grown-up, then Send a link. Where the device has a share sheet it opens with that message; elsewhere a panel opens in place with the message, Copy ("Copied." in the button's own size) and Open email, a draft in the device's own mail app (subject "AMP math practice", no address). Nothing is typed and AMP learns no address or app, so it never says "Sent". It is not a collection or disclosure under [16 CFR 312.2](https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312/section-312.2): nothing from the child reaches AMP, and what leaves is AMP's fixed words, not the child's information. Collecting a grown-up's address from a child to mail them would be a consent request under 312.5(c)(1), with the 312.4(c)(1) notice and deletion, and could not carry the result; it is not built. Nothing is recorded either: a child's practice runs in a student's session (an adult's device is handed over when it opens a child's practice), and a student's session sends no funnel events.
- The checkpoint cards show only on screens an adult reads: the parent's Today, a child's page in the parent's session, and the adult's own record: the first result's from the eighth answer, then the latest checkpoint's, with its first progress line about the learner. The card is read whole before it shows (its price, program and progress), so it never grows on screen. "Not now" sets a checkpoint's ask aside on that device until the next checkpoint (the progress still shows in the sheet there); the workbook's ask comes back the next day.
- The allowance pause at 100 adds, for the adult who can pay, a recap, the offer line, the guarantee (or the program's refund terms) and, under Continue with AMP (which opens "Choose your plan"), "Cost in the way? Write to us." without a program (scholarships: `docs/complimentary-access.md`). A child's own view stays without prices.
- A teacher in a pilot sees one school card ("Bring AMP to your school."), never in a demo. It opens the two doors on `/schools` (`#ways`): a quote, or an application to the study ([schools](schools.md#two-ways-in)).

No ask before an account's first result. Accounts classified internal or friends-and-family see none; school staff see only the school card. A paying family and a family's second parent are not asked. A tutor's students' parents continue from their own page: a tutor's seat for a student (the "extra" tier) is not offered while its purchase cannot complete from the app. Every price is an offer's; a program is named as how the account pays, never as approval. Each ask records `ask_view`, `ask_click` and `ask_dismiss` with its moment and persona (a checkpoint's moment is its number); the checkpoints record `checkpoint_view`, `checkpoint_print` and `checkpoint_keep_going` with their number; "Choose your plan" records `pay_open` (how it was opened, the tab it showed first), `pay_method` (a tab chosen), `pay_step` (each education-funds step shown), then `checkout_start` or the invoice's `purchase_attempt` (docs/engagement-measurement.md).

## Family onboarding

The parent creates or signs into their own account, receives a plain explanation of learner data use, and completes the applicable consent flow. Do not make a child accept parental terms. Collect only information required to create the learner and operate the service. A learner's public display name must not be sent as payment metadata.

After consent, the parent creates a learner, confirms the selected learner for the license, and chooses a route to access. Where a trial or sample exists, show its real scope and end condition. A trial must not silently become a paid subscription; the implemented Stripe adapter does not create trials.

Account recovery must restore the same parent, learners and subscriptions. An email spelling change is not a new purchase. Recovery screens acknowledge receipt without exposing whether another family has an account. A second device must show the existing learner license after authentication, without requiring a repeat payment.

## Card purchase states

1. **Ready:** Show the learner, annual subtotal, currency, tax disclosure, auto-renewal notice and “Continue to secure checkout.” Keep the final payment action in hosted Checkout. Retain a stable request UUID for repeated clicks and network retries.
2. **Opening checkout:** Disable duplicate activation, show progress in the same button footprint, and retain the learner/price summary. If opening fails, keep context and offer “Try again”; reuse the request UUID.
3. **Hosted payment:** Use the configured merchant customer and product. Do not accept customer IDs or prices from browser input. A parent may cancel without losing their learner account or prior learning work.
4. **Payment processing:** A redirect back to AMP says “We’re confirming your payment.” Poll authenticated entitlement status with bounded backoff and a visible support route. Never show a paid success badge from a URL query string. Navigating away does not lose the purchase.
5. **Access confirmed:** Show “Access through [date]” and the selected learner. Offer “Start learning” as the primary action and receipt/billing management as secondary actions. The learner enters a quiet, stable practice workspace; there is no sales celebration in the problem area.
6. **Delayed confirmation:** Preserve the account and learner. Explain that payment confirmation can be delayed and provide a safe reference, support contact and “Check again.” Do not invite the parent to pay a second time.
7. **Expired checkout:** Explain that the payment session expired before completion and offer a new session. The server must confirm expiry and close the old reservation before creating another purchase.
8. **Uncertain creation:** If an external request may have succeeded but cannot be safely retried, present a support/reconciliation state. The adapter stops automatic creation after the idempotency safety window; uncertainty must not turn into a duplicate charge.

The server adapter provides Checkout, portal and durable payment reconciliation. The parent UI, receipt presentation, status polling and replacement-subscription recovery described here require implementation and browser acceptance before release.

## Education funding states

Education funding has four distinct facts: whether the vendor/SKU is approved; whether a particular purchase is approved; whether materials/access were delivered; and whether funds settled. The parent timeline must label these facts separately.

An order may display “Submitted for approval,” “Approved—awaiting fulfillment,” “Access delivered—payment processing,” or “Paid.” The program contract determines whether access can begin after purchase approval or only after settlement. Do not display “Paid” for an award balance, parent submission, reserved amount, approved invoice or fulfilled order.

Before submission, show the exact eligible SKU, learner, term, line items, approved price, program/year, required parent steps and expected route: marketplace purchase, direct payment, permitted reimbursement, school/provider purchasing, or a tax benefit. A tax deduction or credit is not a wallet balance. A school-tuition scholarship is not a direct software reimbursement program.

Rejected or incomplete orders preserve the parent’s information and identify the actionable reason without promising reimbursement. If the family must purchase first under an authorized reimbursement route, state that requirement and risk before card entry. Do not substitute an ordinary card purchase when an ESA approval is delayed. Do not automatically renew publicly funded access unless that program and the specific authorization permit it.

A fulfillment record identifies delivered access dates and materials. Refunds return through the original authorized channel and reconcile the license; they must not become a cash rebate to a parent when program rules prohibit that. An operator can trace an order from external reference through approval, delivery, settlement and refund without searching child practice data.

## Parent controls and cancellation

The parent area has a single account summary with each learner's access source, term, renewal state and management action. Payment details stay with the payment provider. “Cancel renewal” must be distinct from “End access immediately” and “Delete learner data.” Show the date through which paid access continues before and after cancellation.

Consent withdrawal must not hide billing management or make renewal cancellation impossible. Account deletion must resolve active renewals and legally required financial records before erasing the identity mapping that enables cancellation or refunds. Explain the concrete retention/deletion result before final confirmation; never describe retained financial records as deleted.

For Stripe annual licenses, a failed renewal creates no new term. Full successful refunds revoke the corresponding invoice's access; pending refunds do not. Partial refunds preserve access and require financial reconciliation under the implemented policy. Refund initiation is an authorized support operation, not a public API. Display refund status using confirmed provider evidence, not an agent's promise or a pending request.

## Card purchases a program reimburses

Some programs have the family pay first and reimburse a paid receipt: Utah's Carson Smith Opportunity Scholarship through Children First Education Fund (CFEF), Utah Fits All and Wyoming's ESA through Odyssey, and Florida through Step Up. These families buy through card checkout. They are not funded offers: do not add these programs to `fundedPrograms` or the funded-invoice route, whose screens say the program pays.

The paid receipt is what the family submits ([payment records](payment-records.md)). It prints the student name the parent saved once for that payment, the invoice number, the card transaction ID, the item, the term and the amount, and it is the same document on every download. A parent who needs a different student name asks support.

### Refunds after reimbursement

A refund of a reimbursed purchase belongs to the program, not to the parent. CFEF's provider attestation: "any refunds will be returned directly to the Children First Education Fund." Stripe can refund only to the card, and AMP cannot see a family's claim, so support asks first:

1. Before any refund of a card purchase, ask whether it was submitted to a program for reimbursement, or reimbursed.
2. **Reimbursed:** pay the refund to the program directly, by its refund instructions, citing the student name and invoice number. Do not refund the card.
3. **Submitted, not yet paid:** ask the program how to proceed before refunding.
4. **Never submitted:** refund the card as usual.

Record which case applied with the refund. Parents read the rule in the guarantee's footnote (`REIMBURSED_REFUND_RULE`, `src/web/features/billing/guarantee.ts`) and on the [refund policy](https://corpora.inc/legal/refund/).

## Native purchases

An iOS or Android purchase must use the applicable store purchase route when required, with server verification, durable transaction identity, renewal/refund notifications, restoration, and account linking. Display store-managed subscriptions and the correct store management action. A browser subscription must not masquerade as a restored store purchase. Do not create a second subscription because a parent changed devices or platforms.

The native shell does not implement store purchases or a complete native authentication flow. Native purchase buttons, restore controls and subscription marketing must remain unavailable until those flows pass real sandbox acceptance on supported devices. Store review, signing, products and release account setup are separate operational requirements.

## Error recovery and support

Every recoverable screen retains learner and purchase context, explains the next action, and provides one primary action. Avoid generic “Something went wrong” when the system knows that consent is missing, the session expired, access already exists, or confirmation is pending. Do not expose raw Stripe errors, tokens, database messages or internal account identifiers.

Keyboard focus stays on the changed status or next action after a transition. Status text is announced once to assistive technology. Buttons have visible focus, adequate target sizes and readable contrast; status must not depend on color. Screens work at 200% text scaling and in a narrow phone viewport. Payment forms belong in the parent flow and must not displace an active learner's problem or answer dock.

Support can locate a purchase with an opaque reference and authenticated parent context. A support reply states what was verified, what action was taken, and when to check again. The operator interface needs event age, retry status, source order, learner binding, grant dates and refund state; it must not require unrestricted access to payment or learner records. Alerts cover delayed fulfillment and failed reconciliation, not merely server uptime.

## Release acceptance

A release candidate must demonstrate all applicable journeys with test merchant/store/program credentials and synthetic families:

- Two clicks, a timed-out request, refresh, second device and duplicate webhook each result in one intended purchase and one grant per paid invoice.
- Returning before the webhook shows processing; returning after it shows confirmed access; closing the browser does not lose fulfillment.
- A current learner license prevents accidental overlapping checkout. Sibling selection cannot grant the wrong learner or reveal another family's data.
- Missing or withdrawn consent blocks a new purchase; withdrawal does not block cancellation or confirmed refund reconciliation. The concurrent withdrawal/purchase case is tested at the transaction boundary.
- Paid renewal grants exactly the verified next term. Failed renewal does not remove the current paid term. Cancellation shows the retained access date and prevents unintended renewal.
- Full refund before payment delivery never grants temporary access. Refund after activation revokes exactly that invoice. Pending and partial refunds follow the displayed policy.
- Each supported ESA program demonstrates its own approval, delivery, payment and refund sequence against the actual approved SKU and contract. Unsupported routes cannot be selected as if available.
- Screens remain understandable with keyboard-only navigation, screen reader status announcements, reduced motion, large text and supported phone dimensions. Purchase confirmation does not become an unsolicited learner celebration.
- Support recovers an uncertain purchase without a duplicate charge, and operations can detect a stalled worker before parents discover missing access.
- Native purchase release includes device sandbox purchase, restore, renewal, refund, cancellation, account recovery and cross-device entitlement tests. Passing web tests does not satisfy native acceptance.

Each supported route requires recorded acceptance evidence and an operational owner. A passing ledger test, approved product application, successful hosted checkout, or attractive screenshot alone is not completion of the family experience.
