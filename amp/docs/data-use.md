# Data use: improving AMP and research

What AMP may do with practice records, and the code that enforces it. The words people see and the version the server records are one file, `src/policy/data-use.ts`: the public notice, the terms clause, the in-app ask and the switch all read it.

AMP uses practice records to run the service and to measure and improve how well it teaches. It also shares de-identified records with researchers who study how people learn math. That second use is the standing study, code `amp`, beside the pilot `rr3` ([joining the pilot](research-join.md)).

## Who is in a standing-study extract

A learner is in `--study amp` when all of these hold (`src/research/export.ts`, `STANDING_*`):

1. **A family's or an adult's own account.** Never a student owned by a `school:` account, whose school's agreement applies ([34 CFR 99.31](https://www.ecfr.gov/current/title-34/subtitle-A/part-99/subpart-D/section-99.31)); never a school staff account (a staff role in a real school and no child of its own); never a practice profile, a demo student or a deleted learner.
2. **Research use is on.** An adult can turn it off at any time in Account, Privacy. Off is also a parent's right to refuse further use ([16 CFR 312.6(a)(2)](https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312/section-312.6)).
3. **A basis.** One of:
   - `terms`: the account opened on or after the effective date, from a sign-up screen that showed the terms that say so. Records count from the moment it opened, or from when the terms its screen showed arrived if that was later (an account made from a page that showed none, signing in later on one that does).
   - `choice`: an adult said yes in AMP. On an account opened before the effective date, earlier records count too. On one opened since, records count from the moment it opened, whatever was turned off and on.

   Any other account that has not said yes contributes nothing. Applying a changed policy to information collected under the earlier one, without consent, is an unfair practice (FTC Act section 5(a), [15 U.S.C. 45(a)](https://www.law.cornell.edu/uscode/text/15/45); In re Gateway Learning Corp., FTC File No. 042 3047, complaint paragraph 13 (2004); FTC, Protecting Consumer Privacy in an Era of Rapid Change (2012): affirmative express consent before using data in a materially different manner than claimed when it was collected).
4. **A child who may be under 13:** only while verified parental consent is in force ([16 CFR 312.5(a)(1)](https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312/section-312.5)), and only when the parent was told of this use: by the ask, to which an adult said yes, or by the direct notice they consented under ([16 CFR 312.4(c)(1)(iii)](https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312/section-312.4)). `RESEARCH_NOTICES` (`src/research/data-use.ts`) lists the notice versions whose text states it. It is empty, so today only a yes includes such a child; the terms basis alone never does. Without verified consent the records are held under 16 CFR 312.5(c)(7) to support AMP's internal operations. Section 312.2 defines those by purpose, measuring and improving how AMP works among them, and the records may not be used or disclosed "for any other purpose". A researcher's own study of how people learn is another purpose, so these children are in no research file. A service provider running AMP for Corpora, such as its host, supports internal operations and is not a research disclosure.
5. **De-identified,** as [the export](research-export.md) does it: study IDs and instructional weeks; no names, emails, birth dates or account IDs. The notice commits that AMP does not try to identify anyone, and a researcher agrees in writing not to try ([the agreement](research-data-agreement.md)). Those are the three conditions of the FTC's 2012 report.

A learner another account held before starts at the day they joined this one: earlier records were made under a school's agreement or another family's permission. That day is on the learner (`amp_learners.account_since`), set at every change of account except adopting a trial, which was the same family's from the start; deleting the class doesn't lose it. A learner transferred and whose approval was deleted before migration 0197 is not always detectable; none existed in production on 2026-12-21.

The floor holds in every file. Time and help start the first whole day after it, and an answer's `learner_level` comes only from such a day, empty until there is one. A level is worked out from all of a learner's answers, so later levels still reflect earlier practice.

## Where it is kept

Migration 0197 extends the pilot's tables:

- `amp_research_consents`: `basis` (`terms`; `choice`; `declined`, a no that is kept so the ask is not shown again; or `barred`, below) and `covers_from`, the earliest record covered.
- `amp_research_participants`: `records_from`, the first record of that learner an extract may hold. Null, as on every pilot row, means `enrolled_at`.

When the sign-up or sign-in screen shows the terms line, that tab keeps the version (`lib/terms-shown.ts`, session storage; a provider's redirect in the same tab keeps it). Once signed in, the app sends it to `POST /api/v1/research/data-use/terms` and forgets it. The server records the `terms` basis if the account opened on or after the effective date, the version is the current one, it isn't a school staff account, and it has answered nothing. A sign-up that finishes in another tab or browser (an emailed link), or on an older page, carries nothing, so that account is asked: the stricter case. A yes over the `terms` basis replaces it with `choice`, from the same day. The trigger of 0177 enrols each learner as they are added.

## The ask and the switch

An account with no basis and no answer sees one card, once, on the family's Today or the adult's own record (`features/research/DataUseAsk.tsx`). It needs a learner to ask about, and never shows to a student or a school staff account, or on a device handed to a child. Either answer ends it. After a yes, when a child may be under 13 and there is no verified consent, one line leads to the consent step.

Account, Privacy, "Practice records and research" has the switch (`features/privacy/DataUsePanel.tsx`). Both send `POST /api/v1/research/data-use`. Turning it off withdraws the account's learners from `amp` and leaves the pilot and its free access alone; stopping the pilot leaves this alone.

An account holder whose own birth year shows they may be under 18 is not the adult that either basis rests on, so giving that year, or applying to the pilot as a learner under 18, ends the standing use for good: the account gets a `barred` row, with no age in it, and then has no ask and no switch, the server refuses a yes, and no extract holds anyone on it.

## Changing the words

A change to any word is a new `version`; no migration goes with it. A material change does not reach records already collected without a new yes. The effective date must not be earlier than the day both the notice on the site and the line on the sign-up screen are live.
