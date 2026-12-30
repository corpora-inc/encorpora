# Joining the AMP study

`/research/pilot` is the way into the pilot study (RR-3, study code `rr3`): a person applies, makes or signs in to a free account, chooses to share practice records, gets study access, and lands where any new account starts. It replaced the interest list (#2499), which took a name and an address and did nothing else.

This is the pilot. The standing research use of practice records, study code `amp`, has its own basis, ask and switch ([data use](data-use.md)); an account can be in both, either or neither, and stopping one never changes the other. The under-18 stop below ends both.

## The page

The application starts on the first screen (founder, 2026-12-18): the title, one line ("Learners in the study use AMP free, starting today."), then the card with the application's first question, "I am", in full view at 320 × 568 and wider. What the study measures, when testing begins, what taking part means, how a place is kept ("Keeping your place", below) and the way in for a whole school follow the card: under it on a phone and a tablet, beside it from 1100 px. The card comes first in the markup too, so a keyboard and a screen reader meet it in the order it is seen. The words are `pilotPage` in `src/research/report.ts`; `features/research/__tests__/pilot-first-screen.test.tsx` checks the order on the prerendered first paint.

The application asks one thing at a time, in one card on one page (founder, 2026-12-18). Until "I am" is answered it is the only question. The answer opens, under it, only what that role is asked, in its words:

- **Parent:** how many children, grades, where they learn math, state, math tests they already take (optional), how they heard (optional), Continue.
- **Educator:** the same, counting students.
- **Learner:** their age. Under 18, the line sending them to a parent and nothing else; 18 or older, where you learn math, state, math tests you already take (optional), how you heard (optional), Continue.

A question not asked yet, or no longer asked, is folded away with its answer kept (`ui/Reveal`), so changing "I am" keeps every answer that still applies, and nothing above the question just answered moves. Continue waits faintly until every required answer is in; pressed early, each missing answer says so in its own line and the first takes the focus. The first paint (prerendered) and the app's first render are the same: "I am" alone. `features/research/__tests__/pilot-form-steps.test.tsx` checks what each role is asked, answers kept across a change of role and the funnel steps; `npm run test:research-join-ui` walks it in a browser.

## The steps

1. **Apply.** The application (`src/research/join-terms.ts`, `joinApplicationSchema`): who they are (parent or guardian, teacher or tutor, or the learner), how many children or students, their grades, where they learn, the state, any normed tests, and how they heard. No name or address: the account holds those. A learner gives their age instead of a count and grades. Sent, it is held in this browser (`features/research/join-draft.ts`, 14 days) and the person goes on.
2. **Account.** Signed out, the existing sign-up with `return=research` (`lib/funded-entry.ts`), its confirmation included; it comes back to `/research/pilot`. The sign-up says "Joining the study continues right after this." Signed in, this step is skipped.
3. **Share.** The data-sharing words (`researchConsent`) and one unticked box. Nothing is recorded or granted until the box is ticked and sent.
4. **Access and practice.** `POST /api/v1/research/join` records the application and the choice, enrols the account's learners and grants study access, in one transaction, when the study has a place for the account ([Places](#places)). The page then opens where a new account starts for who they said they are (`/start/parent`, `/start/myself`, `/start`), or an existing account's own place. A new account whose browser holds a visit's answers (`/try-it`, whose result offers the study) goes to `/start/keep` first, "Who answered these?", so the answers become the learner's and study access covers them (`features/research/destination.ts`; docs/parent-signup.md, "Answering before an account").

## The choice

`amp_research_consents` (migration 0177): one row per choice, with the account, the study, the words' `version`, the applicant's role, `consented_at` and `withdrawn_at`. A choice is never edited; joining again after stopping is a new row, and at most one is in force per account and study. The server refuses a new choice made to a version it does not accept (`consent_version_stale`; `ACCEPTED_CONSENT_VERSIONS`, `src/research/join-terms.ts`), and a new choice records the version it was sent with: the words that person was shown. A choice already in force keeps the version it was made to and stays in force; nothing reads a version to decide whether a choice counts, and nobody is asked to agree again.

The words are `rr3-share-2026-12-v2` since 2026-12-29: the first version (`rr3-share-2026-12-v1`, 2026-12-13) with one paragraph added, "Free study access lasts while someone on the account, or in an educator’s class, practices at least once every 30 days. We write before access lapses. Sharing continues until you stop it." Every other word is the same. The page shows and sends v2. The server still accepts v1 as well: v2 went live hours before the release that brings the place rule, and a page left open from before then sends the words it showed, so nobody's join is refused for it. v1 comes out of the accepted list (`ACCEPTED_CONSENT_VERSIONS`) in the release after that one. A choice made to v1 stays in force; the place rule gives such a member 30 days from their first notice, since the rule was not in the words they agreed to.

The choice covers the account's own learners, now and later: its children and the adult's own practice, never a practice profile. A learner added while it is in force is enrolled as they are added, whatever route adds them (migration 0177's trigger on `amp_learners`). A tutor's or a school's students belong to other accounts (`school:`), so their own families decide for them.

**Stopping sharing** is in Account, Privacy, "Research study" (`features/privacy/ResearchPanel.tsx`, `POST /api/v1/research/join/stop`). It records `withdrawn_at` and withdraws every enrolled learner (`withdrawParticipant`), so no later extract holds them; extracts already made stay with the researchers. Free study access is part of taking part, so it ends too (founder, 2026-12-13): `endStudyAccess` ends the research gift and every grant it made, the children's and the adult's own practice, `STUDY_STOP_GRACE_MS` (10 minutes) from the stop, so a problem already open can still be answered. The gift is ended, not revoked. The account then has what any account without a license has: the free allowance it has left, and the ask to buy. Agreeing again restores sharing and study access (`grantStudyAccess`) while the study has a place free; stopping gave the place up. The confirmation says "Stop sharing? Free study access ends too. Records shared before today stay with the researchers." The under-18 stop below is the same stop: on a parent's account it ends study access for every learner on it.

## Places

The study has 1,000 places (`STUDY_PLACES`, `src/research/join-terms.ts`). The founder, 2026-12-29: "I think we maybe have 1000 slots ... We want 1000 active participants ... have ~1000 groups (we could count each family or educator or classroom as a group) that are actually active."

**A place is one account:** one family, one adult learning for themselves, or one educator with their class, however many learners. An account holds a place while its choice is in force and its study access is running (`src/research/places.ts`). Stopping sharing frees the place at once; so does study access ending or being revoked.

An educator's account is one place whatever it teaches. A class lives in the school model: its students are on accounts of their own (`school:`), so the educator's choice does not enrol them, and their access is the class's, not the educator's gift ([An educator's class](#an-educators-class)). A class's practice counts as the educator's for keeping the place ([Keeping a place](#keeping-a-place)).

**The cap is in the join** (`joinStudy`, `mayTakePlace`), in the transaction that makes the choice and the gift:

- An account that holds a place is never turned away: joining again changes nothing, and a learner added later is covered without asking.
- Any other account takes the study's advisory lock (`study-places:rr3`, after its own account lock, held to commit) and counts the places taken: the study's choices in force (their own index, `amp_research_consents_study_in_force`) with one probe each for the gift. Two accounts can't take the last place between them. A lock that waits too long answers `join_busy`, and the page says to try again.
- With every place taken the join answers `{ full: true }`: no choice is recorded, nothing is enrolled or granted, no ad click is bound and no notice goes to the company mailbox. The application is kept, with the time the account first waited (`amp_research_applications.waiting_since`, migration 0209), which is the line for a place; a join clears it. The route answers 200 with `{ study, full: true, places }`, not an error, and the page says "All 1,000 places are taken. We’ll write when a place opens." with one button, "Open AMP", to the account's own AMP, where `/` would take it. It promises nothing about what is free there: a returning account may have used its free problems. The answer takes the top of the screen and the focus. The application stays in the browser, so the choice can be sent again another day. The page reads the route's answers with the server's own schemas (`joinAnswerSchema`).

The page does not show how many places are open: it is prerendered and public and asks the server nothing for a signed-out visitor, and a count there would be a query on every visit or a number that is out of date.

## Keeping a place

The rule (founder, 2026-12-29: "if you don't use it every 30 days you lose your license"; members are told first and given time, and a member from before the rule has their "30 day clock" start "from the first nag"). **It is built and it is off.** Nothing is told, mailed or lapsed until the follow-up job's `AMP_PARENT_FOLLOWUP_STAGES` names `study_lapse` and each of the three templates below has the founder's approval. Because it ends people's access, it is switched on only on the founder's word, after he has read the counts ([The counts](#the-counts)).

**At switch-on, the privacy notice gains one sentence** (`corpora-site/src/legal.tsx`, the research paragraph; the site republishes from `main` whatever the job's stages say, so the sentence is not there while the rule is off): "Free study access also lapses when no one on the account, or in an educator’s class, has practiced for 30 days. We tell the account first, by email where the address is confirmed, and a lapse ends free access only: sharing continues until it is stopped."

**The numbers** (one place: `src/research/join-terms.ts`, beside `STUDY_PLACES`):

|                                    |                                                                                              |
| ---------------------------------- | -------------------------------------------------------------------------------------------- |
| `STUDY_PRACTICE_DAYS` 30           | a place lapses after this many days without activity                                         |
| `PLACE_NOTICE_AFTER_DAYS` 16       | the notice goes after this many quiet days: 14 days ahead                                    |
| `PLACE_NOTICE_DAYS` 14             | from the notice to the earliest lapse, for a choice made to `rr3-share-2026-12-v2` or later  |
| `PLACE_NOTICE_DAYS_FIRST_WORDS` 30 | the same for a member who agreed to `rr3-share-2026-12-v1`, before the rule was in the words |
| `PLACE_REMINDER_DAYS` 3            | the last reminder goes this long before the lapse                                            |
| `PLACE_REMINDER_AHEAD_DAYS` 2      | no lapse sooner than this after the provider accepted the reminder                           |
| `PLACE_UNWRITTEN_LAPSE_DAYS` 44    | an account that can't be written to lapses no sooner than this after its last activity       |
| `PLACE_LAPSE_WINDOW_DAYS` 7        | a place lapses within this long after the day its notice named, or not on that notice        |
| `PLACE_EXPIRED_NOTICES` 2          | after this many notices in a row that ran out without a lapse, no more are written           |
| `PLACE_LAPSES_PER_DAY` 25          | the brake: no more lapses than this in any 24 hours                                          |
| `PLACE_RULE_FRESH_HOURS` 2         | the screens say "held until" only while a run had the rule on this recently                  |

**Activity** is `PLACE_ACTIVITY` (`src/parent-followup/audience.ts`), the newest of:

- the newest answer or skipped problem of any learner of the account. A practice profile (`simulation`) does not count.
- the newest answer or skipped problem of any student of **any class the account teaches or taught, given while it taught it**: a class it is enrolled in as a teacher, in a family org (a tutor's group), a "Just my class" school or a school with many teachers. A demo's class is none. An enrollment that has ended (the account left the school, or changed classes) still counts what was answered up to the day after its last day (`TAUGHT_UNTIL`); what ends is only what counts from then on. So a student's answer three days ago still keeps the place of a teacher who left two days ago, for 30 days from that answer.
- **a removal, on its own day** (below).

One answered problem counts. An account that never practiced counts from the day it took its place: the day it joined, or the day it last took a lapsed place back. The reminders' `LAST_ACTIVITY` is not changed by any of this.

**A removal counts as activity on the day it was done, and nothing of an answer is kept.** Removing a learner deletes that learner's problems and answers at once, and the school agreement and the delete screens say so; the rule keeps no time taken from them. A child who practiced yesterday and is removed today would otherwise leave the account looking as if nobody had ever practiced. So the rule reads what the product already records about a removal, which is when it was done:

- **For the account the removal was done on:** its line in the privacy activity log (`amp_privacy_events`: `learner.learning-deleted`, `account.learning-deleted`, `learner.retention-deleted`; written by `deleteLearningInside`, `src/family/repository.ts`, as before this rule). It holds the account, the action and the time, and goes after 90 days with the rest of that log.
- **For an account that taught the learner:** the roster's tombstone (`amp_people.deleted_at`). The roster's own trigger (migration 0086) sets it whichever path removed the learner or the link to it: a school's Remove student and its whole deletion, a tutor removing another family's child from the group, a parent deleting the child's data, the family's account being deleted, the retention job. For a class the account no longer teaches it counts no later than when that teaching ended.
- **For a place removed whole:** when a school's only admin, or a family's first parent, deletes the account, the school or family is removed with every row in it (`removeOrgTree`, `src/schools/org-delete.ts`), tombstones included, and another adult with a place in it (a co-teacher, a second parent) would be left with nothing to read. That removal writes one line to the privacy activity log for each such adult: `place.removed`, the account and the time (migration 0213). It is the one thing a deletion writes that it did not before. It is written inside a savepoint, takes no lock, and a failure to write it is logged and does not stop the removal. A demo writes none. It is in that account's export and goes with the account, or after 90 days.

A removal's own time can only be later than the answers it removed, so counting it only ever gives more time, never less. Deletions are otherwise untouched: no table, no lock and no step of the rule's is in any of them, with the rule on or off.

What each path leaves, and what the rule reads (each has a test through the product's own function unless it says otherwise):

| Path                                                                                                                                | Leaves                                          | The rule reads                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| A parent deletes one child's learning data, or all of it (`deleteLearning`)                                                         | a privacy log line; the roster tombstone        | both                                                                                             |
| A school removes a student (`removeStudent`), or deletes everything (`eraseBatch`)                                                  | the roster tombstone; the school's event        | the tombstone                                                                                    |
| A tutor removes another family's child (`removeApproval`)                                                                           | the tombstone; the answers stay with the family | the tombstone                                                                                    |
| The retention job purges a learner quiet for 24 months (`purgeInactiveLearners`)                                                    | a privacy log line; the tombstone               | both                                                                                             |
| An account is deleted and its school or family removed whole (`deleteAccount`, `removeOrgTree`)                                     | nothing of the place                            | `place.removed`, for each other adult in it                                                      |
| A teacher leaves or changes classes; a second parent is removed (`endStaff`, `setStaffClasses`, `removeSecondParent`)               | the enrollment, ended                           | answers up to the end (`TAUGHT_UNTIL`)                                                           |
| A student changes classes (`setStudentClasses`); a class is archived                                                                | every row                                       | the answers, as before                                                                           |
| A student changes campus (`transferCampus`), a year rolls over (`runRollover`), a roster sync ends a membership or archives a class | every row; an end date on an enrollment         | the answers, as before (no test of their own: the rows are the ones the three paths above leave) |

Two things count that are not a child's practice, both on the side of more time: removing a practice profile or a child added in setup writes the same privacy log line as removing a child, and so counts on its day; so does the retention job's purge.

**Activity is wider than the class hold, on purpose.** Study access holds a class open only in a school the account started as "Just my class" ([An educator's class](#an-educators-class)): that is access the study pays for, and a school with several teachers has a pilot or a license of its own. Keeping the place is a different question. The words a member agreed to say practice "in an educator’s class" keeps it, with no kind of class named, so every class the account teaches counts, whoever pays for that class.

**A parent is not a teacher.** Every family has a class of its own in the roster and its parent is enrolled as that class's teacher (`createFamily`, `src/family/family-class.ts`), so an enrollment says nothing about who is an educator. **`educator` is the member's own study role**: the role on the application the choice was made with (`amp_research_consents.role`). The report's `notice.educators` counts those. The mails say "in your class" only to an educator who teaches a class of others now (`in_class`: the role, and `TEACHES_OTHERS`: a class in a school, or the family's own class with another family's child approved into it); to everyone else, a parent above all, an educator with no class, and an educator whose only class is the family's own, they say "on your account". The sentence about the class's 14 days is said only where study access holds a class (`PLACE_CLASS_HELD`).

**The rule**, decided for one account by one pure function (`decidePlace`, `src/research/place-rule.ts`) that the job acts on and the report counts:

1. **Notice.** Quiet for 16 days, the account is told. A notice is one row (`amp_study_place_notices`, below) and, for an account with a confirmed address, one mail. An account without one is told by the card in the app, and its notice counts from when that card is first shown to it (below).
2. **A notice counts only if it was made after the last activity.** Practice after a notice closes it (`practiced`). The next quiet period needs a notice of its own.
3. **A notice counts from when the mail provider accepted it**: `noticed_at` is copied from the founder's ledger (`amp_acquisition_messages`, `status='sent'`). **An account whose notice was not accepted never lapses**, however long it waits: a mail held back, refused, or stopped unsent leaves the account `waiting`, and the report counts those by reason. So does a mail the provider accepted and then failed to send (`delivery-failed`, read back by `readback.ts`). When the provider could not be reached for a day (`retry-window-ended`, `attempts-exhausted`), the notice closes (`unsent`) and the account is told again with a notice of its own, at most `PLACE_NOTICE_TRIES` (3) times in 30 days; after that it waits.
4. **Lapse.** When 30 days have passed since the last activity, and the notice's days (14, or 30 for a first-words member) have passed since the notice, and **the calendar day the mail named is over everywhere on earth**: its midnight at UTC−12 (`dayOverEverywhere`). "Held until January 28" means through January 28 wherever the reader is. The zone the product holds is not trusted for this: every family org is made as US Eastern, whatever the reader's zone.
5. **Last reminder**, 3 days before, by mail, to an account with a confirmed address that has not stopped the optional mail. **Where one is due, no lapse without it**: the provider must have accepted it at least 2 days before (a reminder that then failed at the provider does not count). A reminder that goes late names a later day, two days on, and the place is held through that day.
6. **A lapse happens within 7 days after the day the notice named, or not on that notice at all.** If those days pass for any reason (the stage off, the job down, the operator's hold, the reminder unsent, the day's lapses spent), the notice is void: it closes (`expired`), and a later run tells the account afresh, with a new notice, a new mail and a new date at least 14 days out. A first-words member has 30 days on every notice, not only the first: the one number is kept on the side of more time.
7. **Fresh notices are bounded.** After two notices in a row that ran out without a lapse in the same quiet period (`PLACE_EXPIRED_NOTICES`), no third is written: with a reminder the provider always refuses, the notices would otherwise go on without end. The account is `stuck`: nothing more is written to it, **its place stays held**, no screen names a day, and the report lists it with the reason (`PLACE_EXPIRED_WHY`: `reminder-provider-422` and the like when the reminder stopped unsent, `reminder-not-sent` when it waited until the notice was void, `reminder-not-queued` when no run had the rule on in its days, `not-lapsed-in-time` when the reminder went and the place still did not lapse: the day's cap, the rule off or held) for a person to look at. Practice ends it, as it ends any notice; so does taking a lapsed place back, or joining again.

So switching the stage off and on again, or a job that was down for a month, lapses nobody on its first run back.

**Dates** are calendar days, never "in 14 days": the mails and the screens name the day in the best zone the product knows (the family's, else its adult learner's, else its school's; US Eastern when none is known; `dayIn`). The zone is kept on the notice from when it is made, so the mails, the screens and the rule read the same day whatever the account's zone becomes. The lapse itself waits for that day to end everywhere (4 above).

**Who the rule leaves alone** (no notice, no lapse; `placeSkip`), each counted by its reason in the report:

- `not-study-only`: the account bought, or was otherwise given, access (`STUDY_ONLY`). Its place costs nothing to keep.
- `internal`: the company's own accounts.
- `possibly-a-child`, `student`: no mail goes to them, so they are never lapsed.
- `undeliverable`, `suppressed`, `held`, `no-contact`, `email-changed`: a confirmed address that mail can't or mustn't reach. Never lapsed on a notice they could not get.
- A school's account (`school:`), a demo and an account that stopped sharing hold no place and are never read.

An account that leaves the rule's reach after its notice (it buys a plan, say) has the notice closed (`exempt`) and is not lapsed.

**Two cases, said plainly:**

- **No confirmed address.** The account gets no mail. It is told in the app alone (the card below), and **its notice counts from when the card is first shown to the signed-in account, never from when the row was made**: the card says so once it has itself been seen: most of it (`SHOWN_SHARE`, 60%) inside the window of a visible tab for a moment (`SHOWN_MS`, one second; `usePlaceShown`, `features/research/StudyPlaceCard.tsx`). A card further down the page than the reader has scrolled, or in a tab behind another, has not been shown; a browser that cannot say what is in view never counts it (`POST /api/v1/research/place/shown`, `placeShown`; Account, Privacy's line does the same), and only that sets `noticed_at`. Reading `/me` does not. Until then the account is `waiting` (`not-shown`) and **is never lapsed**, however long. From then it has the notice's own days (14, or 30 for a first-words member) and no less than 44 days from its last activity; the day the card names does not move once shown. The card is shown, and the call counts, only while the rule is at work (on, not held). The report counts these accounts on their own (`appOnly`: `shown`, `notYetShown`). If the account confirms an address later, the notice it has stays the app's.
- **Stopped the optional mail.** The account still gets the first notice and the lapse note, and not the last reminder. Those two are notices about the account's access, not marketing: a message whose primary purpose is to tell the recipient of a change in their standing in an ongoing relationship is a "transactional or relationship message" (CAN-SPAM, 15 U.S.C. 7702(17)(A)(iii)), which the opt-out duty of 15 U.S.C. 7704(a)(3)-(5) does not reach. They carry no offer, say why the person gets them, keep the postal address, and have no line that would stop them.

### The notice's key

`amp_study_place_notices` (migration 0212): one row per account and quiet period, `account_id, study, quiet_since, channel (mail|app), notice_days, zone, created_at, noticed_at, reminded_at, lapsed_at, restored_at, closed_at, closed_reason`. `noticed_at` is when the notice counts from: the provider accepted its mail, or, for a notice in the app, its card was first shown. A unique index holds an account to **one open row** (`closed_at IS NULL`); practice, taking the place back, stopping sharing, leaving the rule's reach, a mail that could not be sent or the days to lapse running out closes it (`practiced`, `restored`, `left`, `exempt`, `unsent`, `expired`), so a quiet period months later gets a new row.

Two small tables beside it hold no account: `amp_study_place_holds` (the operator's stop, below) and `amp_study_place_lane` (one row per study: when a run last had the rule on, and until when the lane's mail waits for the provider's next day).

Each mail is a row of the follow-up outbox with a stage of its own, `study-place-<notice|reminder|lapsed>-<the notice's id>`. The outbox's `UNIQUE(user_id, stage)` therefore holds each notice to one mail of each kind, and a later notice has stages of its own. A table of its own, not a period key squeezed into an existing stage name: the rule needs the notice's dates whether or not a mail exists (the app-only case), and the planner reads one table.

### The mail

Three templates, each approved on its own (`approve-template`, as every automatic mail): `study-place-notice-v1`, `study-place-reminder-v1`, `study-place-lapsed-v1` (`src/parent-followup/study-place/mail.ts`). The greeting is the notes' (`Hi Rosa,`). The notice has one sentence about practice, true in every case: "Nobody on your account has practiced in AMP since January 12." The day is the last activity as the rule counts it: an answer, a removal, or the day the account took its place. It never says nobody has practiced, and never says when anybody did. An educator with a class of others reads "in your class"; where study access holds a class of theirs open, the notice adds "Your class can keep practicing for 14 days after a lapse." and the lapse note "Your class can keep practicing for 14 more days." A first-words member's notice adds "This is new since you joined, so your 30 days start today." The link is the home page, plain, as the other automatic notes link it.

They go **through the follow-up worker, in a lane of their own** (`src/parent-followup/study-place/run.ts`), as the weekly does: the notes' worker never claims their rows; a send is the worker's (the address's lock, one provider key per row, one record in the founder's ledger); and for the notice and the lapse note the unsubscribe check is left out, for exactly those two stages (also where an unsubscribe stops queued rows, `repository.ts` `unsubscribe`). The product's other service mail (`accountEmail`: sign-in, purchase) is sent from request handlers and has no queue, ledger or retry, so it was not the path for a mail that a lapse depends on.

Other mail never cancels a first notice. Inside the 4-hour window after another message it waits; with 5 messages in 14 days, or a hand message in the last 3 days, it waits a day and asks again (`PLACE_NOTICE_WAIT_HOURS`). The account's days run from when it actually goes. The last reminder waits the same way and is not cancelled by other mail either, because a lapse depends on it: it goes late, names a later day, and stops only when it is too late to give two days' warning inside the notice's 7 days (the notice is then void, 6 above).

**A mail is written when it goes, and never names a past or wrong day.** The other lanes write a mail once and send those words on every try. A place mail names a day, so its words are written at each send from the notice as it stands then (`deliverOne`): a mail the provider refused for its rate limit or its spent day, and that then waited through the rule being off or held, goes with the day the rule holds the place through now, and the founder's ledger records the words that went. Right before it leaves, the words are written once more from a fresh read and must be the same, or the mail goes back to the queue (a mail written the minute before midnight where its reader is). One case keeps the first words: a try whose outcome is unknown (no answer from the provider) is repeated under the same key, and what goes is the mail as it was stored at that try, whole (markup and headers too, so a deploy in between cannot put other bytes under the key). If the words would be different by then, a notice or a reminder stops (`words-changed`), its notice closes (`unsent`) and the account is told afresh. A lapse note does not stop: the place has lapsed and the account must be told, so it goes in its current words, under a key made from those words (`lapseNoteKey`), and the ledger records what went. A fresh notice names a day 14 or 30 days on, a reminder a day two or more on, so no place mail names a day already past.

**Daily volume.** A run sends at most 20 of these mails (`PLACE_MAILS_PER_RUN`), after the automatic notes and the weekly, which go first in every run. On the provider's free plan (100 mails a day for everything, sign-in mail included) the lane sends only while less than half the day is used (`PLACE_PLAN_SHARE`, 50): the provider says how much is used with each accepted mail, and the mail that finds the day at 50 or more is the lane's last until the provider's next day (midnight UTC). The run logs `study-place-mail-paused` (`WARNING`, `free-plan-share`). If the provider refuses a mail because the quota is spent, the mail is kept for later, the lane stops the same way, the log line is an `ERROR` (`provider-quota`) and the job exits non-zero, as the weekly's does. So on the free plan the lane uses at most 50 mails a day less what everything else has already sent, and never the half kept for sign-in, purchase and the other notes. A paid plan reports no daily use and the lane's only limit is 20 a run. Mail that waits starts nobody's days: a notice counts from when it is accepted.

### The lapse

`lapsePlace`: under the account's lock, decided again (an answer since the run read the place keeps it), never while the operator's hold is on and never past the day's cap, then `endStudyAccess` (the research gift ends 10 minutes on, as when sharing stops, and with it the hold on the educator's class: the class has the 14 days of [An educator's class](#an-educators-class)), the notice gets `lapsed_at`, and the lapse note is queued. The card says "lapsed" from that moment, so the note's link finds it. **The choice to share stays in force** and the learners stay enrolled: sharing continues until the account stops it. Learners, answers and progress stay. The account then has what any account without access has, and its place is free for another.

### Taking a place back

One click, signed in: `POST /api/v1/research/place/restore` (`restorePlace`, `src/research/place.ts`). Nothing is agreed again. Study access is granted again through the same count joining uses (`mayTakePlace`), and the notice closes (`restored`). With every place taken the answer is `{ full: true }` and the card says what the study page says. Joining again on the study page does the same. There is no link that restores without signing in.

What the account sees, from `/me` (`research.place`): a card on its home (a family's Today, an adult's own record, an educator's class list and class Today, and the first question at `/start`, which is home to a member who never set up; `features/research/StudyPlaceCard.tsx`) and the same line in Account, Privacy (`ResearchPanel`):

- told, not lapsed: "Your study place is held until January 28. One answered problem keeps it." For an account told in the app alone, the first time this is on its screen is when it was told (above). Said only while it is true and the rule is at work: the last run had the rule on, within the last 2 hours, the operator's hold is off, and the day is not past. With the stage off or held nothing lapses, so no screen names a day: a run that finds the stage off clears the lane's clock at once (`amp_study_place_lane.ran_at`), the hold is read directly, and a job that stopped running is caught by the 2 hours.
- lapsed: "Your study place lapsed on January 29. Progress is kept." and **Take your place back**. It stays while the rule is off (the place did lapse, and the way back still works), and it is not shown to an account that has since bought or been given other access: it has nothing to take back.

The mails' link is the home page, so it lands on that card after sign-in.

### The job

The lane runs inside the follow-up job (`scripts/parent-followup.ts`), after the weekly. A run reads one of four slices of the holders (never more than about a quarter of the study's places; each account is read every few runs), acts on at most 300 accounts and sends at most 20 mails. Every step can be repeated: one open notice per account, one outbox row per notice and kind, a lapse decided again under the account's lock. Its counts are in the job's `parent-followup-delivery` line, under `places`: `state`, `read`, `noticed`, `reminded`, `lapsed`, `capped` (due to lapse and waiting on the day's cap), `mailPaused`, `waiting`, `stuck` (two notices ran out without a lapse; nothing more is written), `closed`, `sent`, `stopped`, `deferred`, `over`.

An account is told only after it is decided again under its lock (`tell`), as a lapse is: an answer, a plan bought or sharing stopped since the run read it means no notice. A mail queued before any of those stops unsent (`placeMailStop`: `practiced`, `not-study-only`, `notice-closed`).

Switched off again, nothing more is told or lapsed, and from the next run no screen says "held until"; mails already queued stay queued and are decided again when it is switched on, and a notice whose days to lapse ran out meanwhile is void. A send that was left without the provider's answer gives up its claim on the person while the rule is off, so no other mail to them waits on it.

### Stopping it

Two brakes, both without a deploy.

**The cap.** No more than 25 places lapse in any 24 hours (`PLACE_LAPSES_PER_DAY`), counted over the trailing 24 hours across all runs, under a lock of the study's own so two runs at once cannot both spend the last of it. The places that have waited longest go first. The rest wait for later runs; the job's line says how many (`places.capped`) and the report shows the same (`lapseCap`). A place that waits past its notice's 7 days is told afresh instead, so a backlog larger than about 175 does not lapse on old notices. The report says beforehand how many accounts that would be (`lapseCap.secondNotice`): each would get a second notice only because of the cap, and, if its second notice ran out the same way, would be `stuck` with its place held.

**The operator's hold.** One pipeline command stops notices, reminders, lapses, the lane's mail and the "held until" banner at once, in the middle of a run too (every act looks again under its lock):

```sh
echo '{"action":"hold-study-places","reason":"..."}' | node src/acquisition/cli.mjs apply
echo '{"action":"release-study-places","reason":"..."}' | node src/acquisition/cli.mjs apply
```

It names no account, is idempotent, and is read by every run (`amp_study_place_holds`, as the weekly's `hold-weekly`). The report shows it as `held`. Released, the rule goes on from where the accounts are now: a notice whose days ran out while held is void.

### The counts

```sh
node src/acquisition/cli.mjs study-places
```

Runs on plain node in an API pod (the bundled pipeline command). It reads and changes nothing, names no account, and works whether the rule is on or off: every account that holds a place, decided by the same function the job acts on. `notice`, `reminder` and `lapse` are what the job would do today (`notice.educators` of those told joined the study as educators: their own study role, not an enrollment); `told` are accounts told and not due today; `skipped` and `waiting` say who it would leave alone and why; `appOnly` are the accounts with no confirmed address whose notice is open, by whether its card has been `shown` or is `notYetShown` (those can't lapse); `stuck` are accounts for a person to look at, by reason: two notices in a row ran out without a lapse, nothing more is written to them and their places stay held; `toTellAgain` are accounts whose notice is void (unsent, or its days to lapse ran out) and who would be told afresh (an account is counted by what the next run does once it has closed the notice: one whose void notice is its second in a row is in `stuck`, one whose mail could not be sent a third time is in `waiting`); `ready` says whether every template is approved; `held` and `heldSince` say whether the operator's hold is on; `lastRun` is when the last run had the rule on (null while it is off); `lapseCap` is the brake: `perDay`, how many lapsed in the `last24h`, how many of `lapse` are `waiting` on it, and `secondNotice`: if nobody practices, how many accounts the brake alone would keep from lapsing inside their notice's 7 days, so that they would get a second notice (counted over every account told by mail or to be told by mail today, each lapsing as soon as it may, oldest first, 25 in any 24 hours). Above zero, more places come due at once than the brake lets through in a week: about 175. `taken` is the number the study page counts against the 1,000, by its own query. `accountedFor` says every place was read once and counted once: the counts add up to `holding`, and `holding` is `taken` less any place that lapsed in the last few minutes.

Read `lastDay` before switching on: if nobody practices, the last day each place is held, counted by day, for every account told and every account that would be told by mail today (an account to be told in the app has no day until it sees the card). It is how many places the rule can end, and when at the earliest. On the first day nobody has been told, so `lapse` is 0 and `notice` is everyone quiet for 16 days or more; nothing can lapse before the first day in `lastDay` is over everywhere, and never more than 25 in a day.

### Before switching on

The rule ends people's access, so each of these is true before `study_lapse` is named in `AMP_PARENT_FOLLOWUP_STAGES`:

1. **The findings of the two reviews are fixed and deployed** (the tests below hold each): a parent is not a teacher; a removal counts on its own day and keeps nothing of an answer; practice counts after a teaching ends; a mail is written when it goes; fresh notices are bounded and the stuck are reported; an account with no confirmed address is never lapsed on a card it has not seen. Earlier: any class counts, the named day is over everywhere, no lapse without the reminder, the 7-day window, the cap and the hold, the mail quota.
2. **The image that knows `study_lapse` is live everywhere the job and the API run, first.** An older image rejects a stage name it does not know and stops **all** automatic mail, not only this lane. So the order is: deploy, see it live, then add the name. A rollback goes the other way: **drop the name first**, then roll the image back.
3. **The mail provider's key can read delivery status.** The rule reads back whether a notice it was told was accepted then failed to send, bounced or drew a complaint (`readback.ts`); a key that can only send leaves those unread, and an account whose notice never arrived would count as told.
4. **The founder has read the three mails as they will go** (`npx tsx scripts/render-emails.ts <dir> study-place- --shots`: a family's, an educator's with a class, a first-words member's) **and approved each template**, and has read the counts (`node src/acquisition/cli.mjs study-places`): `accountedFor` true; `notice` and `lastDay` as expected; `lapseCap.secondNotice` 0, or a decision about the backlog it shows; `stuck` empty; `appOnly` and `skipped` understood.
5. **The privacy sentence is published that day** (the paragraph at the top of this section), not before: the site republishes from `main` whatever the job's stages say. The rule keeps nothing new about a learner, so that sentence needs no second one beside it.
6. **Expect one alert when the day's mail quota is spent.** On the provider's free plan the lane stops for the day at half the day's mail (`study-place-mail-paused`, a `WARNING`); if the provider itself refuses a mail for quota, the line is an `ERROR` and the job exits non-zero once. That is the brake working, not a fault: the mail waits for the provider's next day, and nobody's days run while it waits.
7. **Know the two stops**: `hold-study-places` (at once, no deploy) and removing the stage name. Either way nothing lapses on an old notice afterwards.

### Not built: writing when a place opens

The full card says "We’ll write when a place opens." Nothing writes yet. An account that met a full study keeps its place in the line (`amp_research_applications.waiting_since`). What it would take: when a place opens (a lapse, a stop), a mail to the longest-waiting account with a confirmed address, with a template and approval of its own; a rule for how long an opened place is kept for that account before the next is written to; and the same care about unsubscribed and unverified accounts as above.

Tests: `tests/study-place-rule.test.ts` (the decision, the forecast and the words), `tests/study-place.integration.ts` (over a database, through the product's own removal, staff and family paths), `src/web/features/research/__tests__/study-place-card.test.tsx` (the two banners, and the card saying it was shown only once it was in view).

## An educator's class

A class is free while its educator has a place (founder, 2026-12-29: the page says "one educator with their class", and the class is free during the study). Since migration 0211 this is how:

- **Which classes.** Every class in a school the educator's account started as "Just my class" (`amp_orgs.solo`, a school, not a demo; started by the account: `amp_school_starts.created_school`), a co-teacher's class there included. A school with several teachers (not `solo`) is not read at all: its classes have their pilot or their seats, in the study or not, at the cost they had before. A school that stops being `solo` stops being held at once, with no days after.
- **What holds them.** Such a class runs on its teacher's pilot: 30 days and 14 of grace (docs/schools.md). While the educator's study access runs, the pilot does not run out for these classes. Nothing is written when an educator joins or a class is made: the hold is read from the study access itself (`amp_class_study_end`), so a class made after joining, or before, is held the same way. A class that came without a pilot (a new school year's, an import's) is offered Start as any such class is, past the pilot's own days too, and is held once started.
- **One place decides a pilot's end for a class:** `amp_class_pilot_until(class, pilot)`, the latest of the pilot's grace, an operator's extension and the study's hold. The access check (`amp_school_pilot_until`), the teacher's screens (`classPilotState`), the teacher's own practice (`adultPracticeEnd`) and the next moment a class's practice can change (`classRecheckAt`) all read it (`classPilotUntilSql`, `src/schools/pilot-access.ts`).
- **When study access ends** (sharing stops, the place lapses, an operator revokes it), the class has the later of two dates: where its pilot, grace and extensions would have ended anyway, and 14 days after study access ended (`STUDY_CLASS_GRACE_DAYS`). So a class is never cut off the day its educator's place ends, and the study never shortens what a pilot gave. Joining again, or taking the place back, holds the class again from that moment.
- **What the teacher sees.** While the study holds a class, its screens show no pilot date, no days left and no ask for seats: "Free in the AMP study" under the class's name and where Start says what it runs to, and "Practice is free while this class is in the AMP study." in the class's settings (`PilotState.study`, `web/features/school/pilots/presentation.ts`). After study access ends the class reads as any class in its last days, with the date above. A buyer's page (the seats request link) is never told a class is in the study.

Tests: `tests/study-class-hold.integration.ts`.

## Who may agree

An adult agrees for the learners on their account: account holders are adults by the terms. A learner agrees only for themselves and only at 18 or older (`RESEARCH_CONSENT_MIN_AGE`): under 13, 13 to 17, or no age given, the page says "Under 18, a parent or guardian applies for you. Ask yours to apply here." and goes no further, and the server refuses (`adult_required`). The age answer is not stored. This is stricter than own practice, which starts at 13 (`OWN_PRACTICE_MIN_AGE`): research with a minor asks a parent's permission.

The box itself says "I'm 18 or older". AMP does not keep an adult's own birth year, so the one check after joining is at the moment it is given: starting their own practice, or changing its year, with a year that may be under 18 (`startAdultPractice`, `changeOwnStart`) stops the account's sharing, recorded as a stop, exactly as "Stop sharing" does (`stopSharingUnder18`). It runs before the age check, so a year under 13, which own practice refuses, stops sharing too. Like any stop, it ends study access for every learner on the account. A year given before joining is not kept, so it can't be checked then.

## Children under 13

Every existing gate stays. The choice is not COPPA consent and changes nothing about collection: a child who may be under 13 learns on the basis they already learn on (`learningConsentActive`). Sharing is a disclosure, and the privacy notice says a checkbox does not by itself establish verified parental consent. So the export (`src/research/export.ts`, `PARTICIPANTS`) includes a child who may be under 13 (no birth year, or one that may still be 12) only while the account has verified parental consent in force (`recordedConsentActiveSql`); the adult's own learner and a learner 13 or older by birth year are in on the choice alone. Until then the child is enrolled and practises free, and no extract holds them.

## Study access

Study access is an access gift (docs/complimentary-access.md) made out to the account, not an address: `source` `research`, `reference` `rr3:<account>`, `campaign` `rr3`, `covers` `family`, activated when it is made, with no `months` and no recipient (`grantStudyAccess`, `src/access-grants/repository.ts`). Its end is stored as `STUDY_ACCESS_ENDS` (2100-01-01) and no screen shows it: Billing, the plan sheet, Account's plan lines, a family's Today, a class's other-family rows and the approval page say "Study access" or show no date (`access-grants/study-end.ts`). No copy promises an end date; it lasts while the account keeps its place ([Keeping a place](#keeping-a-place)).

- Every live child gets a grant now, and a child added later gets one as they are added (`familyCover`; the starter now covers new children like every other route).
- The adult's own practice is covered directly (`adultPracticeEnd`).
- An account with study access sees no ask to buy (`accountAsks` is `none`), and automatic mail treats it as a purchased account (no sales lines, no free-start-finished note).
- It keeps nobody's data longer: the learner retention clock ignores study grants (`LEARNER_LAST_ACTIVE`), and a deleted learner's study grant, no purchase, goes at the next financial purge so their tombstone can go too.
- An operator revokes it with `npm run access:grant` (`{"action":"revoke","id":…}`); joining again then grants nothing (a stop only ends it, and agreeing again restores it). `research` is reserved: the operator command refuses it.

## The interest list

`amp_research_pilot_interest` stays, and its route stays for pages loaded before this change. Nobody on it is mailed by this change. To prepare a founder-approved invitation:

```sh
AMP_DATABASE_URL=… npm run research:pilot-list                     # counts only
AMP_DATABASE_URL=… npm run research:pilot-list -- --output new.json # entries, to a new private file
```

Each entry says whether an account with the same confirmed address has since joined, so the invitation can skip it.

## Measurement

`research_join` funnel events (`src/analytics/events.ts`): `start` (the application's first answer), `apply` (sent on), `account` (back signed in at the sharing step), `agree`, `ask-parent` (a learner under 18 sent to a parent), and `stop` (left before Continue). A `stop` carries `question`, the first required question still unanswered: `age`, `learners`, `grades`, `setting`, `state`, or `continue` when all were answered. It is the question's name, never an answer. It is sent when a started application is hidden or left, once per question, and never while the page is sending a learner under 18 to a parent. A person can come back and go on, so read a browser's latest step: it stopped there only if that step is `stop`. Each carries `campaign`, the known ad campaign the tab arrived from (none under GPC), so a join from the `research-search` ad counts as that ad's even when the visitor first came another way. The first answer is the activation milestone `first_answer`. `scripts/research-join-scorecard.sql` counts the browser steps by week and source, and from the durable records the accounts that joined each week, those that have answered since, and those still sharing.

A partner network's link to the study's page is `https://amp.corpora.inc/research/pilot?utm_campaign=aln-pilot`: a program-less campaign (`src/analytics/campaign-names.ts`), with no source or medium, since nothing on the way needs them. Its steps carry `aln-pilot`, a new visitor keeps it as their first campaign, and the link carries no click identifier. `scripts/research-join-by-campaign.sql` counts, for one campaign by week, the families (accounts) that joined having arrived with it, their learners, and those learners with an answer that week. A family is tied to the campaign by its browser's signed-in journey events, so the tie lasts while the funnel records do (90 days) and a family that opens the link on one device and joins on another is not counted; the script's header says exactly what is (`tests/research-join-campaign.integration.ts`).

A signed-out visitor's arrival is a `landing_view`, once per tab like the home page's. An account made on the way records its sign-up like any other (docs/signup-conversions.md, "Which sign-ups are recorded"); that screen shows no email line, so it records no newsletter opt-in.

A Google ad click that lands on `/research/pilot` is kept like one on the home page (docs/ad-click-attribution.md). A new join binds it (`amp_ad_study_join_attribution`, migration 0182) and Google can receive `study_joined`: the click, a random reference and the join's time, nothing about the application, the account or its learners (docs/signup-conversions.md#google-milestone-conversions). Under Global Privacy Control nothing is bound, and a join stopped before it is sent (the under-18 stop included) is never sent.

## Export and deletion

The family export includes the application (`research-application`, with `waitingSince` when the account is waiting for a place) and every choice (`research-sharing`), the place rule's notices (`research-place-notices`), and a join's Google conversion with the other milestones (`milestone-ad-measurement`). Deleting the account deletes all of them and the join's click binding; enrolment goes with the learners.
