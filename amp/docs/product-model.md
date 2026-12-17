# AMP product model: people, places, sign-in and screens

AMP organizes adaptive practice around people, places and access. This document describes the product rules for anyone changing its screens. For the details, see the [schools design](schools.md), [families, classes and adult learners](families.md), [Stripe](stripe.md), and [the web architecture](architecture/web-app.md).

The practice loop (one problem at a time, adaptive across strands) is the product, and none of this changes it. Everything below decides who practices, who watches, and who pays.

## Principles behind every screen

- **The best and the most expensive.** AMP is sold as a premium product, the best math program on the market, and every screen should feel that way. The [interface acceptance rules](../AGENTS.md#interface-acceptance) are not optional: no layout shift, no button that can't succeed, one error pattern, designed controls, a real URL for every screen, and a guided first run.
- **Scale up and down.** The same screens serve one parent with one child, a tutor, a 100-student school and a 10,000-student district. Small places collapse; nothing is a separate product.
- **Few options, rational defaults.** A teacher or parent decides the things that matter (a final grade, whether standings are on) and nothing else needs configuring.
- **Children are not account holders.** Adults have accounts. Children join a class.

## People and sign-in

| Who                           | Signs in with                                                                                                                                 | Practices as                                  |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Parent, teacher, tutor, admin | An account: email and password, passkey, Google, Microsoft, Apple, or a verified Clever staff identity                                        | Their own **adult learner**, if they have one |
| Child                         | A class: class code → their name (or "Child 2") → 3 of 16 pictures; or a printed card's QR; or Google, Microsoft or Clever through the school | Their one learner                             |

- **Adults hold several places at once.** A person can be a parent, a teacher at a school, the head of a district and their own learner. The **place switcher**, one shared menu in the app drawer and setup, moves between them. `/` opens the family for a parent returning from personal practice, or the school when they last worked there. With nothing remembered, it opens the family side if they have learners or a family class, and the school if they are staff only. An account with no place yet answers "What brings you to AMP?" first. A school setup in progress never takes over `/`.
- **Sign-in and sign-up resume the same account.** Google and the other sign-in methods return an existing person to their usual place, even when they entered through “Try it free”. Only an account without a place answers the setup question. “Add a place” is the explicit way to start another role; marketing entry labels do not choose a role or force setup.
- **A child's session is bound to their one learner.** On a shared device (the default) it lives in session storage and signs out after 30 idle minutes. On a personal device it lasts until the teacher revokes it. Parent-only routes refuse a child's session even when a parent cookie is present. A child's session never reaches a sibling's learner. **One tab is one person:** a tab keeps who it is for its whole life, a reload included. A child signing in on another tab never changes a parent's tab or a sibling's; only a sign-in, a sign-out or a hand-over in that tab does. A browser that remembers a child (a personal device) opens its next new tab as that child (`src/web/lib/student-device.ts`).
- **Family navigation.** Today, Progress and Settings are the main destinations. Progress opens the child’s record directly in a one-child family; several children share a comparison with a visible link to each record. On Today each child’s block ends with their own links: Workbooks, Reports, Skills by grade and Practice on another device. Practice time and report cards are related records within Progress. People and sharing are under Settings.
- **Family practice.** Each child has a primary **Practice** action on the family's Today page and their own page. Curriculum opened from a child's record starts that child directly with the selected area, skill or problem type. **Back to family** and browser Back return to the parent's originating screen. Browser Forward resumes the same child’s practice. The optional **You** row below the children starts the adult's own practice with a separate learning record; it does not change the family's default home. Simulations belong in secondary tools, outside the family's primary actions.
- **Practice profiles:** any adult who practices can practice as someone else: a grade K–12 at a pace (behind, on level, ahead), adjusted strand by strand and saved under a name, or a one-time copy of a student's levels from their record. Nobody's record changes. A profile is the adult's own learner marked as a simulation, left out of every list a real learner counts in; the account's access covers it, and otherwise it has its own free allowance ([families](families.md#practicing-as-someone-else-practice-profiles)).
- **Adult learners** are marked adult, have no birth year and need no parental consent. A school-age birth year sets the nearest starting level. Without a school-age year or an explicit start, adults begin at middle school, grade 7 (pre-algebra), matching the children’s 6–8 band. Explicit starts range from Counting through Precalculus. Adults always see their levels. In their class, a teacher's adult learner appears on standings as a separate "Teacher" line. It sits in place by value with no rank number, is never counted in grades, seats, rosters, exports or Today, and the teacher can hide it per class. The class map shows students only; the teacher's own level is on `/me`.

## Places

- **Org tree:** `amp_orgs` with `kind` family, school, network or district. Every child learns in a class, and every class belongs to an org.
- **A family** is the smallest org: one class, whose parent is its admin and teacher. The class can mix grades: with no course band, each child works at their own level. A child's learner stays owned by the parent's account, so purchases, consent and family settings stay where they were. Every family that existed was converted to this model on 2026-11-08.
- **A child from another family** can begin in a tutor’s class with the tutor's nickname or initials for them (or "Student 3"). An emailed parent approval names and transfers that same learner to the parent (after verified consent for a child under 13), preserving answers, class membership and the free balance. A new invitation collects only the parent’s email address; the parent supplies the child’s name after consent. The teacher sees the child’s work in the class and nothing of the other family’s account.
- **A school** can begin with a teacher's own class at `/school/start`, without payment, a card or operator approval. The teacher confirms classroom data authority and imports or enters the roster. They receive classroom authority, not school administration. A verified Clever district administrator can connect an institution at `/school/connect`. Existing school pilots join a district through an explicitly approved adoption, preserving learner and evidence IDs. A school with "Just my class" collapses around that class.
- **A district** is the same screens rolled up, with policy it can set and lock.
- **A demo class or school** ([demo places](schools.md#demo-places)) lets a teacher or school leader explore AMP fully alive before any agreement or payment: made-up students marked "Demo", twelve weeks of practice, and "Practice as" any of them. It is never billed, counted or mailed, goes after 30 idle days, and is never converted: the real class comes from the real onboarding.
- **An adult on their own,** for example an 18-year-old preparing for the SAT, buys a license for themselves. Their home is their own progress record, and adding a child later makes them a family.

## Licenses and prices

- **Family:** $599 a year or $59 a month covers one child, and both parents practice free: the account holder and one second parent they invite. Each additional child is $399 a year or $39 a month. Prices show only from the server's offer and are never written into a screen.
- **Free adult practice:** every teaching adult practices free. That means any parent with a paid child, the family's second parent included, and any teacher at a licensed school.
- **Existing subscriptions** keep the price they bought.
- **Funded programs** (education savings accounts and similar): Arkansas, Arizona and New Hampshire sell at the public prices, $599 a year or $59 a month, paid from the program account by invoice. A family pays for a child; an adult student can pay for her own learner, with no parental consent ([funded purchases](funded-purchases.md#an-adult-buying-for-herself)). A month paid early starts when the current one ends.
- **Schools:** a teacher's first real class starts one 30-day pilot, followed by 14 days of full-access grace. A district that connects through Clever starts one pilot of its own for every class in it ([Clever onboarding](clever-onboarding.md#pilot-and-purchase-lifecycle)). Later classes share those dates; co-teachers and reconnects do not restart an activated class. Paid licenses can cover selected classes, a school or a district, with each learner taking one school seat. Negotiated purchases activate the existing records. Teachers share an aggregate buyer link; it gives no student information or administrative rights.
- **Free allowance:** family, individual and demo learners have 100 online answers or skips and five separate workbooks. All five workbooks are available immediately. Recording printed results spends neither allowance. Paid activity preserves the unused free balance.
- **Access:** after checking ownership and learning permission, real school learners need an active pilot or valid grant. Other learners use `canPractice = hasAccess || freeRemaining > 0`. An active grant also covers new workbooks; otherwise the separate workbook allowance applies. Issued workbooks and result entry stay available after either allowance is exhausted.
- **Children's names** ([parent consent](parent-consent.md#childrens-names)): a parent enters their own child's first name or nickname, optional, with no consent step; the add step says "You’re adding your own children as their parent or guardian", and the learner records that basis. A tutor gives a nickname or initials; the child's own parent names them through the approval link. Schools name students under their data agreement. Without a name a child is "Child 2" in a family or "Student 3" in a tutor's class, never a picture. Children's practice data is used only to run AMP. Consent withdrawal or an ended school agreement stops further learning; a grant does not replace consent.
- **One product:** trying AMP and paying for it use the same app and learning records. School pilot expiry pauses new online practice and workbook creation; reports, exports, issued materials and entry of their paper results stay available. An audited extension or another valid grant can continue access.
- **Starting:** a new account answers one question, "What brings you to AMP?" (`/start`), and the answer creates only the place it needs, in one call (`POST /api/v1/start`, `src/account/starter.ts`):
  - **Myself:** the adult's own learner; home is `/me`.
  - **Parent:** the family class with 1–6 children, each with a name (optional) and a birth year; home is the class's Today.
  - **Tutor or co-op:** the family class with students owned by their roster person, each with a nickname or initials (optional) and a birth year, so each one's own parent names them by an approval link; home is the class's Today.
  - **Teacher:** start a real class, connect through Clever, or explore a demo. Real onboarding confirms classroom data authority before importing student names.
  - **School:** start a class, connect the institution, explore a demo school, or contact AMP.
    Asking again for a place the account already has opens it. Anyone can add another place from the place switcher's "Add a place".
- **When the allowance ends:** the screen in use shows one pause (`features/continue/AllowancePause.tsx`) naming the learner and the fact, with the one action that works for whoever is looking. A parent or an adult continues with AMP for that learner (`/continue/<learner>`: the plan, with the parent notice when no consent is recorded yet, then Stripe, then back to the same screen with access active, then an optional "Add Child 2's name" for a child still going by their number). A class's teacher, a tutor or a school talks to us. A student on their own device is told their grown-up can continue. On a parent's device handed to their child ("Practice", or the child's practice opened by its address) the grown-up is the one holding it, so the pause there says what the parent's says and offers "Continue with AMP": the one tap takes the device back to the parent and opens the plan over the child's page, where paying returns, with the name offered and Practice beside it.

Media, videos and ads carry no price; they lead to the Buy button.

## Screens by person (each is a URL)

- **Anyone:**
  - `/`: the parent pitch.
  - `/schools`: the school page. "Talk to us" goes to an inline form on the page, `#talk`.
  - `/schools/scope-and-sequence` and `/schools/trust`.
  - `/p/…`: a family progress link a teacher shares.
- **Footer of the public pages:** the support address in full with a Copy button, and links to Instagram, YouTube, TikTok, Facebook and X. Nothing on these pages opens a mail app.
- **New account:**
  - `/sign-up`, then `/start` and `/start/<choice>`: "What brings you to AMP?", on the app frame.
  - `/continue/<learner>`: Continue with AMP for one learner.
  - `/start/purchase`: Stripe's return for a purchase made before consent was recorded.
  - `/start/plan`, `/start/name` and `/start/birth-year` remain only for a parent approving another family's child, a funded program, a gift, or a paid purchase no learner holds yet. `/start/verify-email` confirms the address a gift or funded invoice was made out to. `/start/consent` is only for a funded parent who withdrew consent and adds a child.
  - `/purchase` and `/access`.
  - `/try` and `/try/…`, from older links: signed out, `/sign-up`; signed in, `/`.
- **Parent:**
  - The family class: Today lists the parent's children, each with access dates or the free problems left and "Practice" (or "Continue with AMP" once those are used), plus a "From other families" list with a tutor's students and "Send to their parent".
  - "Add a second parent": one per family, invited by email with a copyable link, accepted only with that address. She teaches the class, sees the children's progress read-only, lets them practice on her device and practices free; buying, consent, names, deletion and inviting stay the account holder's. Also in Account → Family.
  - "Invite a co-teacher", with a copyable link. A co-teacher teaches the class but doesn't invite other families or buy access.
  - The full class screens, as for any teacher (below), plus Calendar in the class tab row and Family in the drawer for learners, purchases, consent and privacy.
  - `/family/…`: settings, consent and billing.
  - `/learners/$id/workbooks`: the learner’s workbooks: My practice's Workbooks tab for the adult's own; a child’s keep the family tabs with Progress marked. The URL names the learner, and arriving there chooses them, so the group's other tabs are theirs too. A day's workbook opens in a sheet over the list (its own URL): the workbook as paper, then its options.
  - `/family/approvals/$id`: a parent approving another family's class.
- **Adult practice:**
  - `/me/start`: give a birth year to set the starting estimate; adults past school age begin at grade 7.
  - `/me/level`: "Practice at a level", a grade and pace (`?grade=4&pace=behind`) and straight into practice, nothing saved about anyone (one reusable level profile). `/me/profiles/new`: "New profile", the same choice adjusted by strand and saved under a name; `/me/profiles/$id`: one profile's levels, name and Delete. Practice at a level is in the place switcher's Practice group, the Me drawer and `/me`. A student's record adds "Try problems as this student".
  - `/me`: their own practice, mathematics first and never their name: one centred column titled "Where you are" (the free count quietly beside it on a wide screen), then the level view (best guess, likely range, every strand under its area of math with its error bar, and how the range narrowed once it really has). Before the first problem, the starting estimate and Start practicing, which stands in for the bar's Practice; after, the bar's Practice is the one. Then "This week" as a line (the 12-week strip from two weeks), objectives gained (kept once earned) and recent work, each once it has something. Cmd+P prints it as a report. My practice's tabs are Overview, Pathways, Inventory and Workbooks; "Practice as someone else" is in the drawer.
  - `/practice` and `/pathways`.
- **Child:**
  - `/join`, `/join/$code` and `/join/$code/$person`: sign-in.
  - `/c/…`: a printed card.
  - `/practice`.
  - `/standings`: only when their class turns standings on.
- **Teacher:** `/school/$org/classes/$class/` has Today, Map, Grades (`gradebook`), Time, Workbooks, Students (`roster`) and Settings tabs in the shared app bar. Today’s **Start class** action opens the code and QR board (`start`). The Map shows each learner whole (every area on one shared K–12 scale, with a grade line) in a class of six or fewer, and a row per student with one area at a time in a larger class; a student opens in a sheet over the map at `map/<student>`, so the class's tabs stay. Grades opens `report-cards`; Students opens sign-in `cards` and student-experience settings (`experience`). Student records use `/school/$org/students/$student`. Past classes keep Grades and Time.
- **Admin and district:**
  - `/school/$org`: the overview. The shared bar has Overview, Classes, Staff, Calendar, License, Privacy and Activity tabs, filtered by the person’s access. Districts and networks also have a Schools tab. A one-class solo school omits Overview, Staff and Activity. Classes opens students, imports and student-experience settings; Staff opens sign-in help and integrations; Calendar opens year rollover.
  - `staff`, `calendar`, `experience`, `import`, `integrations`, `license`, `privacy`, `activity`, and `schools` for districts.
  - `/school/start`: self-service classroom setup. `/school/connect`: Clever and AnySchool connection. `/school/adopt`: reviewed adoption of an existing school into a district. `/school/new?org=…`: assisted setup from an administrator invitation.

Screenshots of most of these, at 390 and 1280 px in light and dark, are under `docs/reviews/`. The relevant folders are `schools-public`, `school-setup`, `school-places`, `school-classroom`, `school-teacher`, `school-org`, `adult-practice`, `teacher-in-class`, `family-class`, `family-approval`, `second-parent`, `extra-child-price` and `practice-profiles`.

## Settled decisions to keep

- **Grades:** the teacher decides every grade. AMP suggests a range from course progress, growth, practice and retention, and every grade opens to its evidence.
- **Defaults for schools and families:** levels hidden from students, standings off, shared devices. A higher level can lock a setting, and the screen says who set it.
- **Standings:** independent work only. A board shows the top 10 plus your own line, never a list down to last place.
- **Contact:** show the address with a Copy button; don't open a mail app.
- **No operator UI:** negotiated licenses and operational follow-up use operator commands (`npm run school:admin -- create-school | issue-license | set-seats | delete-org …`, `npm run family:convert`) and the API, not by admin screens.
- **Student data:** students get no analytics or ad measurement, and staff get no marketing collection.

## Not built yet

- **Google sign-in for students:** the Google console's redirect addresses are still to be added. Microsoft student sign-in is configured.
- **Teacher-paid access for another family's child:** this needs that child's parent to give verified consent without buying. Today a purchase is the verified method.
- **Moving a child who already has their own account into a parent's family class.**
- **Self-serve seat packs** for co-ops and tutors.
- **ClassLink, SAML and gradebook passback** to student information systems. Clever production launch requires provider enablement and certification; see [Clever onboarding](clever-onboarding.md).
