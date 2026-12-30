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

The words are `rr3-share-2026-12-v2` since 2026-12-29: the first version (`rr3-share-2026-12-v1`, 2026-12-13) with one paragraph added, "Free study access lasts while someone on the account, or in an educator’s class, practices at least once every 30 days. We write before access lapses. Sharing continues until you stop it." Every other word is the same. The page shows and sends v2. For the release that brings v2 the server accepts v1 as well: the page and the server are replaced a few minutes apart, so a page loaded just before sends v1, and nobody's join fails for it. v1 comes out of the accepted list in the next release.

The choice covers the account's own learners, now and later: its children and the adult's own practice, never a practice profile. A learner added while it is in force is enrolled as they are added, whatever route adds them (migration 0177's trigger on `amp_learners`). A tutor's or a school's students belong to other accounts (`school:`), so their own families decide for them.

**Stopping sharing** is in Account, Privacy, "Research study" (`features/privacy/ResearchPanel.tsx`, `POST /api/v1/research/join/stop`). It records `withdrawn_at` and withdraws every enrolled learner (`withdrawParticipant`), so no later extract holds them; extracts already made stay with the researchers. Free study access is part of taking part, so it ends too (founder, 2026-12-13): `endStudyAccess` ends the research gift and every grant it made, the children's and the adult's own practice, `STUDY_STOP_GRACE_MS` (10 minutes) from the stop, so a problem already open can still be answered. The gift is ended, not revoked. The account then has what any account without a license has: the free allowance it has left, and the ask to buy. Agreeing again restores sharing and study access (`grantStudyAccess`) while the study has a place free; stopping gave the place up. The confirmation says "Stop sharing? Free study access ends too. Records shared before today stay with the researchers." The under-18 stop below is the same stop: on a parent's account it ends study access for every learner on it.

## Places

The study has 1,000 places (`STUDY_PLACES`, `src/research/join-terms.ts`). The founder, 2026-12-29: "I think we maybe have 1000 slots ... We want 1000 active participants ... have ~1000 groups (we could count each family or educator or classroom as a group) that are actually active."

**A place is one account:** one family, one adult learning for themselves, or one educator with their class, however many learners. An account holds a place while its choice is in force and its study access is running (`src/research/places.ts`). Stopping sharing frees the place at once; so does study access ending or being revoked.

An educator's account is one place whatever it teaches. A class lives in the school model: its students are on accounts of their own (`school:`), so the educator's choice does not enrol them, and their access is the class's, not the educator's gift ([An educator's class](#an-educators-class)). Reading a class's practice as the educator's, for keeping the place, is part of the second change.

**The cap is in the join** (`joinStudy`, `mayTakePlace`), in the transaction that makes the choice and the gift:

- An account that holds a place is never turned away: joining again changes nothing, and a learner added later is covered without asking.
- Any other account takes the study's advisory lock (`study-places:rr3`, after its own account lock, held to commit) and counts the places taken: the study's choices in force (their own index, `amp_research_consents_study_in_force`) with one probe each for the gift. Two accounts can't take the last place between them. A lock that waits too long answers `join_busy`, and the page says to try again.
- With every place taken the join answers `{ full: true }`: no choice is recorded, nothing is enrolled or granted, no ad click is bound and no notice goes to the company mailbox. The application is kept, with the time the account first waited (`amp_research_applications.waiting_since`, migration 0209), which is the line for a place; a join clears it. The route answers 200 with `{ study, full: true, places }`, not an error, and the page says "All 1,000 places are taken. We’ll write when a place opens." with one button, "Open AMP", to the account's own AMP, where `/` would take it. It promises nothing about what is free there: a returning account may have used its free problems. The answer takes the top of the screen and the focus. The application stays in the browser, so the choice can be sent again another day. The page reads the route's answers with the server's own schemas (`joinAnswerSchema`).

The page does not show how many places are open: it is prerendered and public and asks the server nothing for a signed-out visitor, and a count there would be a query on every visit or a number that is out of date.

## Keeping a place

The rule (founder, 2026-12-29: a place is for an account that is using it; nobody's access is ended now; members are reminded and given time, new members are told up front, and a member's 30 days start from the first reminder):

- To keep a place, someone on the account practices at least once every 30 days (`STUDY_PRACTICE_DAYS`); for an educator, someone in their class counts too. One answered problem counts: the product's existing last activity (`LAST_ACTIVITY`, `src/parent-followup/audience.ts`).
- We write before a place lapses: a notice at least 14 days before, and nobody lapses without a sent notice.
- An account that joined before the release that enforces this is not ended by it: its 30 days start from its first notice.
- A lapse ends free study access only. Learners, answers and progress stay, and so does the choice to share until the account stops it. The account then has what any account without access has.
- A lapsed place can be taken back with one click while places remain.

**What is built.** Since 2026-12-29 the rule is stated where a person joins: the study page ("Keeping your place", `pilotPage.places`), the words a person agrees to (`rr3-share-2026-12-v2`) and the study member's welcome (`welcome-study-v2`, docs/parent-signup.md). The cap above is enforced. **Nothing ends anyone's access yet:** the notice, the lapse and the way to take a place back arrive in a second change, and until it ships no place lapses. The privacy notice says a lapse ends free study access when that change ships, not before: until then it would not be true.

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

The family export includes the application (`research-application`, with `waitingSince` when the account is waiting for a place) and every choice (`research-sharing`), and a join's Google conversion with the other milestones (`milestone-ad-measurement`). Deleting the account deletes all of them and the join's click binding; enrolment goes with the learners.
