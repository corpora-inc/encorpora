import React from "./react.js";
import { TRIAL_DAYS } from "../../amp/src/server/trials.js";
import { RETENTION } from "../../amp/src/privacy/retention-periods.js";
import { dataUse, effectiveLabel } from "../../amp/src/policy/data-use.js";
import type { SiteConfig } from "./config.js";
export const legalTitles = {
  terms: "Terms of use",
  privacy: "Privacy & children’s data",
  refund: "Refund policy",
  accessibility: "Accessibility",
} as const;
export type LegalPage = keyof typeof legalTitles;
export function Contact({ config }: { config: SiteConfig }) {
  return config.supportEmail ? (
    <a href={`mailto:${config.supportEmail}`}>{config.supportEmail}</a>
  ) : (
    <span>Contact details will be provided before this service opens.</span>
  );
}
export function Legal({
  page,
  config,
}: {
  page: LegalPage;
  config: SiteConfig;
}) {
  return (
    <div className="prose legal">
      {!config.legalReviewed && (
        <p className="notice">
          <strong>Draft for counsel review.</strong> These terms and notices are
          proposed for review before public launch.
        </p>
      )}
      {page === "terms" && (
        <>
          <p>Effective {effectiveLabel}.</p>
          <p>
            AMP Mathematics is a learning service from{" "}
            {config.operator?.legalName ?? "Corpora Inc"}. These terms cover the
            Corpora website, AMP practice, and materials supplied with a
            license.
          </p>
          <h2>Who may purchase</h2>
          <p>
            A parent or legal guardian must manage the account, purchase access,
            and complete the applicable consent process before adding a child’s
            name to their learning profile. Keep sign-in details private. Use a
            learner nickname rather than a full legal name.
          </p>
          <h2>What a license includes</h2>
          <p>
            A license provides one learner with the app and the printable
            materials offered with that plan for its stated term. You may print
            materials for that learner’s personal education. You may not resell
            materials, share account access outside your family, or redistribute
            the materials publicly.
          </p>
          <p>
            When your subscription expires, app access and new downloads end.
            You may continue using and printing worksheets you downloaded during
            that subscription for the licensed learner’s personal education. The
            restrictions on resale and public redistribution continue to apply.
          </p>
          <h2>Price, term, and renewal</h2>
          <p>
            The checkout shows the price, currency, taxes, access period, and
            whether the selected plan renews. An automatically renewing
            subscription continues until cancelled. Manage cancellation in the
            parent account’s billing portal. Cancelling stops future renewal; a
            refund is a separate request under the{" "}
            <a href="/legal/refund/">refund policy</a>. Education-fund purchases
            follow the approved program route and stated term. Program-funded
            renewals are not automatic unless the program expressly permits the
            process and the renewal has been authorized.
          </p>
          <h2>Learning and availability</h2>
          <p>
            AMP offers the{" "}
            <a href="/amp/#coverage">
              skills listed in its coverage description
            </a>
            . Placement is an estimate from a limited set of answers, not a
            diagnosis, accredited qualification, or guaranteed score. We don’t
            guarantee a particular learning result, grade placement or test
            score. Internet access and a supported modern browser are required
            for the web service.
          </p>
          <h2>{dataUse.terms.heading}</h2>
          <p>{dataUse.terms.paragraph}</p>
          <h2>Responsible use</h2>
          <p>
            Do not attempt unauthorized access, interfere with the service,
            automate abusive requests, or upload material you do not have
            permission to use. We may restrict access to protect accounts or the
            service. Contact support if you believe a restriction is mistaken.
          </p>
          <h2>Problems and changes</h2>
          <p>
            Report incorrect content or a service problem to{" "}
            <Contact config={config} />. We may update features and these terms.
            Material changes will be explained before they apply to an existing
            purchase where required. Nothing in these terms removes rights that
            applicable consumer law gives you.
          </p>
        </>
      )}
      {page === "privacy" && (
        <>
          <p>
            This notice describes the website and AMP’s learning service. A
            parent manages the family account; a learner uses a separate
            learning profile.
          </p>
          <h2>Who operates the service</h2>
          <p>
            {config.operator?.legalName ?? "Corpora Inc"}.{" "}
            <Contact config={config} />
          </p>
          {config.operator && (
            <p>
              {config.operator.postalAddress}
              <br />
              {config.operator.telephone}
            </p>
          )}
          <h2>This website</h2>
          <p>
            The site does not load advertising pixels or send learning answers
            to advertising platforms. Our own server measures categorized page
            visits, estimated active time, and actions such as starting an
            assessment, opening an invoice form, or selecting a support link. A
            random browser identifier connects this activity with visits to AMP.
            First-party cookies shared across corpora.inc and its subdomains
            retain this identifier, bounded entry-campaign labels, and an
            optional staff-testing marker for up to {RETENTION.funnelEventDays}{" "}
            days after use. Browser storage also retains the identifier. These
            records contain no name, email, learning answer, form contents, or
            full page URL. An invoice-form click does not establish an invoice
            request or purchase. We honor browser Global Privacy Control and Do
            Not Track signals for this measurement. Campaign labels may
            accompany the assessment link. Opening a worked example does not
            submit an answer. The hosting service can receive an IP address,
            requested URL, and browser information to deliver pages and protect
            the service. Links to the AMP app and external program websites take
            you to separate services.
          </p>
          <h2>Ad clicks, signups and purchases</h2>
          <p>
            When you follow an ad to AMP's home, signup or study page,
            overview, a comparison page or an education-funds page, our
            server may retain
            its Google or Meta click identifier, existing Meta browser
            identifiers, the observation time and fixed campaign labels for up
            to 90 days. A secure,
            host-only browser cookie contains a random reference, not the ad
            identifiers. It lets AMP associate the visit with the signed-in
            parent’s account, invoice, checkout or study join without adding a
            tracking step. These records are separate from learner profiles, assessment
            answers and progress. Ad identifiers are removed from the page’s
            address before links are shared. OpenAI ads can lead directly to
            AMP’s home or signup page, where the same process retains the
            original OpenAI click reference for signup and purchase attribution.
            Learning routes do not collect it.
          </p>
          <p>
            Global Privacy Control prevents this collection and clears the
            browser reference. AMP does not respond to Do Not Track signals for
            this collection. Identified purchase attribution appears
            in the parent’s data export. Withdrawing a provider’s
            purchase-sharing preference deletes that provider’s associated click
            evidence; learning-consent withdrawal and learning-data deletion
            remove all providers’ associated evidence. Unassociated visits
            expire after at most 90 days. Purchase sharing uses the separate
            permissions described below.
          </p>
          <p>
            For a new, verified account originating from a Google, Meta
            or OpenAI ad, AMP may send that provider the original ad identifier,
            signup time and a random event reference. Meta also receives the
            signup-page address and the browser’s user agent, which AMP retains
            for up to seven days. For the same accounts, AMP may also tell
            Google when the account holder adds a learner or creates an
            education-funds invoice, when someone on the account, or a student
            a tutor or co-op teaches through it, answers a first problem, and
            when they reach 20 answers within 30 days of signup, with the same
            ad identifier, the time and a random reference. In those 30 days
            AMP may also tell Google, in the same way, that someone on the
            account, or a student a tutor or co-op teaches through it,
            practiced on a second day, that five learners on the account,
            counting students a tutor or co-op teaches through it, have
            practiced, and that a teacher’s account made a class. Nothing
            about a student in a school’s class is ever part of these events.
            When an account holder tells AMP they are under 18, AMP reports
            none of these steps for that account. When someone who followed a Google ad to AMP joins the
            AMP study, AMP may tell Google that a study join happened, with
            that ad identifier, the time and a random reference. Each of these
            events says only that the step happened and when. All these events
            measure which ads lead to signups and later steps and help improve
            ad delivery. They contain no email, name, account or learner
            identifier, birth year, answer, score, level, study application or
            purchase value. Google and OpenAI
            events request no user-level ad personalization. Global Privacy
            Control and provider collection withdrawals stop future sharing.
            Removing the underlying click evidence removes its local delivery
            records; it does not recall information a provider has
            already received. Local delivery records expire after 90 days.
          </p>
          <h2>Free-account context and emails</h2>
          <p>
            AMP stores the account’s signup method, validated campaign or
            creative labels, associated click reference, selected funding
            program and the starting birth year chosen for a demonstration. A
            campaign’s target state and a demonstration year are context, not
            confirmed residence, eligibility or a child’s age. The signup page
            says that AMP will email the parent. Parents who sign up or sign in
            there may receive a personal welcome or follow-up from AMP’s
            founder. Parents can reply with feedback or ask to stop these
            messages. Optional product emails can also include math problems,
            tips, videos and product news. You can stop them through an
            unsubscribe link or by replying. Opting out does not affect account
            access or security and purchase messages.
          </p>
          <h2>Education-fund purchase documents</h2>
          <p>
            When a funding program requires a student name on an invoice, the
            parent supplies that name for the purchase document. It is stored
            with the funding request, included in the parent’s export, and
            retained with verified financial transactions. It does not change
            the learner’s profile or enter campaign reports. Unconverted
            requests are removed under the request-retention rules; linked
            invoices follow financial-record retention. The parent submits the
            invoice through the program’s payment service. A student name a
            parent saves for a card receipt, for a program that reimburses the
            purchase, is stored with that payment the same way and printed on
            its receipt.
          </p>
          <h2>Education-fund purchase measurement</h2>
          <p>
            When campaign labels accompany an Arkansas or Arizona funding
            purchase request, we retain the fixed campaign, source, medium and,
            when supplied, an allowlisted ad creative label with that request
            and count verified order, payment and refund transitions in daily
            totals. These totals contain no parent, learner or order identifier.
            Unconverted requests expire; linked request labels follow the
            financial-record retention period and appear in the parent’s family
            export. We do not send these records to an advertising platform.
            Global Privacy Control prevents capturing new campaign labels with a
            request.
          </p>
          <p>
            To resume an Arkansas purchase after parent-consent emails, AMP
            saves a pending purchase in this browser with a seven-day
            expiration, scoped to the signed-in parent account. It contains
            permitted campaign labels and an expiration time, not consent tokens
            or learner details. Preparing a quote or leaving that consent flow
            clears it. Global Privacy Control removes its campaign labels. This
            continuation works across tabs on the same device; it is not sent to
            an advertising platform.
          </p>
          <h2>Optional adult purchase sharing</h2>
          <p>
            In AMP’s Family privacy controls, an adult with a confirmed account
            email can independently allow Google, Meta or OpenAI purchase
            sharing. For Google, with that permission, AMP may share an encoded
            version of the adult’s email, a random purchase reference, purchase
            date, amount and currency. When available, this includes the saved
            Google ad click identifier. Google can match the click identifier
            and encoded email with its records; it is not anonymous. Learner
            names, ages, answers, lessons and progress are excluded. AMP
            requests measurement without ad personalization.
          </p>
          <p>
            For Meta (Facebook and Instagram), the separate permission covers an
            encoded version of the adult’s email, a random purchase reference,
            purchase date, amount and currency. An eligible website purchase
            also includes its purchase-page address and the browser’s user
            agent. When available, this includes saved Meta ad click and browser
            identifiers. Meta can match these identifiers and the email with its
            records and use this information for ad measurement, ad delivery and
            audience creation. Encoding does not make it anonymous. Learner
            names, ages, answers, lessons and progress are excluded.
          </p>
          <p>
            For OpenAI, separate permission covers the saved ad click reference,
            a random purchase reference, purchase date, amount and currency.
            OpenAI can match the click reference with its advertising records.
            No email, learner names, ages, answers, lessons or progress are
            sent. AMP requests measurement without future user-level
            personalization.
          </p>
          <p>
            Each optional permission lasts one year and does not affect pricing,
            purchasing or learning access. Each can be withdrawn independently.
            Withdrawal stops future sharing; it does not recall information
            already received by the provider. Learning-data deletion,
            learning-consent withdrawal, and Global Privacy Control received on
            an authenticated AMP request withdraw all preferences. AMP retains permission evidence for its duration and up
            to 90 days after withdrawal or expiry. A minimal opt-out setting
            stays until you change it, so expiry of that evidence cannot resume
            collection. The family export includes these settings and
            preferences without their email binding digests. Local
            purchase-measurement records are retained for up to 90 days after
            the purchase and included in the family export. Withdrawal cancels
            unsent preparations. Providers handle received information under
            their own privacy policies:{" "}
            <a href="https://policies.google.com/privacy">Google</a>,{" "}
            <a href="https://www.facebook.com/privacy/policy/">Meta</a> and{" "}
            <a href="https://openai.com/policies/privacy-policy/">OpenAI</a>.
          </p>
          <h2>Free practice</h2>
          <p>
            Each family or class learner can begin with a picture identity and
            birth year, without a name. AMP stores their random learner
            identifier, generated problems, answers, skips, skill estimates and
            workbooks to provide practice and let their parent or teacher follow
            their progress. These records are used to run AMP and to measure and
            improve how well it teaches, not to contact the child or target
            advertising. For an
            account that came from a Google ad, AMP may tell Google only
            when its learners first answered, when they reached 20 answers,
            that they practiced on a second day and that five of them have
            practiced (see Ad clicks, signups and purchases), never answers,
            skills or other practice records. Its learners here include
            students a tutor or co-op teaches through the account, and never a
            student in a school’s class. Student sessions do not load
            analytics or advertising scripts. Unnamed
            learners can report a problem using fixed choices, without free
            text.
          </p>
          <p>
            Each learner has 100 free online problems and five workbooks, all
            available immediately. Recording printed results does not use the
            online allowance. Payment and verified consent can be attached to
            the same learner, preserving their answers. The learner’s name is
            collected only through the applicable parental-consent or
            school-agreement process. Unnamed learner records follow the same
            learning-data retention schedule as named records; using up the
            allowance does not delete their work.
          </p>
          <p>
            A visitor can answer a few problems at /try-it before making an
            account. Nothing identifying is kept until they do: AMP's servers
            store none of these answers. The browser keeps them in its local
            storage for up to 14 days: where practice starts, a random visit
            identifier, the problems (sealed so their answers can't be read)
            and the answers as AMP checked them. Making a free account and
            saving them moves them to the new learner, whose records then follow
            the rules above. Starting over, signing in to an existing account in
            that browser, or 14 days passing clears them.
          </p>
          <p>
            The free assessment at /try provides a short placement followed by
            adaptive practice. It requires a parent account but no learner’s
            name. The app stores the supplied birth year, a derived
            starting-level estimate, a trial linked to the signed-in parent
            account, generated problems, answer history, and whether a hint or
            lesson was opened, to estimate levels, choose the next problem and
            resume on another device. Random identifiers and activity records
            can be personal information even without a name. Unclaimed placement
            sessions expire after {TRIAL_DAYS} days and are removed by the
            retention process. A parent may choose to use the trial answers when
            setting up a learner, or start fresh; saved learner answers then
            follow the family’s learning-data policy.
          </p>
          {config.privacy ? (
            <p>{config.privacy.placementBasis}</p>
          ) : (
            <p className="notice">
              Counsel review must establish the legal basis for collecting birth
              year, persistent identifiers, and answer history during unsaved
              placement, including use by children under 13. Family enrollment
              consent does not authorize that earlier collection. This draft
              does not establish an exception or permission to collect it.
            </p>
          )}
          <h2>Rewards and games in an account</h2>
          {/* The online notice says the practice as it is (16 CFR 312.4(d)).
              Where rewards start is `REWARDS_START` in amp/src/rewards/
              settings.ts; the parent's direct notice says the same. */}
          <p>
            A parent can turn rewards on or off for their family in Settings at
            any time. In a class another adult runs, that adult turns them on or
            off and sees the report. An adult learning for themselves can change
            their own setting. Rewards may start on in a family’s account and
            for an adult learning for themselves. In a school’s class, and for a
            child from another family in a family’s or a tutor’s class, they are
            off until the adult who runs the class turns them on. When rewards
            are on, AMP records the
            time a learner earns and spends, the avatar pieces they own and
            wear, what they buy inside a game with earned time, how long each
            visit to the market lasts and how much of it goes to games, and each
            game’s saved progress, such as a best score or a level. We use these
            records to run the rewards, keep to the limits the adult set and
            show the adult how the time was used, not for advertising. They
            follow the retention and deletion rules for the learner’s other
            learning records. A family’s export includes them; a school’s
            includes all but the avatar.
          </p>
          <h2>Free games without an account</h2>
          <p>
            AMP’s free games and avatar maker are made for children and need no
            account. They do not ask for a name, an age or an email, and nothing
            in them lets a child post or share anything publicly. Their pages
            carry no other company’s advertising and load nothing from another
            company’s site. They set one cookie, named GCLB, described below.
            Game progress, the avatar and the day’s play time are stored in the
            browser, not on our servers. When someone chooses to make an account
            from a game, a learner using that browser that day can start from
            its progress and avatar; what is then saved in the account is part
            of that learner’s records. Clearing the browser’s site data removes
            the browser’s copy.
          </p>
          <p>
            Google Cloud, which hosts AMP, sets the GCLB cookie on AMP’s web
            pages. It helps send a browser’s requests to the same web server, so
            that a page and the files it needs come from the same version of
            AMP. If that server is replaced, requests go to another. The cookie
            holds a routing code, which can differ from browser to browser, and
            no name or account. It expires one hour after it is set. We use it
            only for that routing. We do not write it to our logs, connect it to
            an account, or use it to contact anyone, build a profile or
            advertise.
          </p>
          <p>
            Our servers receive the visitor’s IP address, the address requested,
            the address of the page that led there, if the browser sends it, and
            browser information. On these pages we use them only to deliver the
            pages, fix faults, limit excessive requests and leave automated
            traffic out of our counts. Google Cloud keeps them in request logs
            for 30 days. Cookies from our other pages can arrive with a request.
            On these pages GCLB is used only for routing and an AMP sign-in only
            to limit requests; no other cookie is used. No cookie is written to
            the logs. To keep this information from being used to contact a
            child, build a profile or advertise, we keep the logs apart from
            account records, put no visitor identifier in our counts and let
            these pages connect only to our own site. The counts are daily
            totals of how often each page is opened and played, and how often
            each prompt for a grown-up is shown and chosen.
          </p>
          <p>
            A link can tell this website, corpora.inc, that it was followed from
            a game: its address ends in #from-games. A corpora.inc page opened
            that way does not load Google Analytics, does not read or create our
            visitor identifier, and sends us no record of the page view, a
            campaign or an ad click. The same is true of the corpora.inc pages
            opened after it in the same browser tab. The browser keeps that note
            for the tab only and does not send it to us. GitHub, which hosts
            corpora.inc, logs visitors’ IP addresses for security.
          </p>
          <h2>Trial milestones</h2>
          <p>
            AMP records its own trial milestones to understand how families move
            from starting practice to a purchase. Each record contains a random
            identifier, an event type, and a timestamp. The events are starting
            a trial, completing placement, opening the plan screen, and
            purchasing access. These are individual event records, not
            summarized totals.
          </p>
          <p>
            The trial record links that identifier to a learner while the record
            exists. Trial records and milestone events are scheduled for
            deletion {RETENTION.trialRecordDays} days after creation, including
            trials saved into a family account. Deleting a learner also removes
            its trial link. The shorter {TRIAL_DAYS}-day cleanup for unsaved
            placements does not itself delete milestone events; they follow the
            separate {RETENTION.trialRecordDays}-day schedule. Saved learning
            records follow the learning-data retention policy below.
          </p>
          <p>
            Removing a learner link is not the same as deleting an event record.
            Random identifiers and event histories are included in the privacy
            review even when they do not contain a learner’s name.
          </p>
          <h2>First-party practice and purchase measurement</h2>
          <p>
            AMP also measures practice and purchase steps using a random browser
            visitor identifier, fixed event types and counts, campaign source,
            referrer and device categories, grade band and coarse age band. It
            also records screen categories, their observed order across the
            marketing site and AMP, and cumulative visible and active time.
            Random page and session identifiers distinguish visits; staff and
            automated browser markers help exclude testing from customer
            reports. Raw URLs, keystrokes and form contents are not collected by
            this measurement. Detailed events retain the browser timestamp and
            server receipt time. Signed-in activity is linked to the
            authenticated parent account so we can understand where setup or
            practice stops. Anonymous browser history is not assigned
            retroactively to an account. Event properties contain no names,
            email addresses, learner identifiers, free-text answers or raw error
            messages. These records stay in AMP; they are not
            advertising-platform events. The few conversion events under Ad
            clicks, signups and purchases come from separate server records. Family exports include the account's
            activity records, and learning-data deletion erases that account's
            diagnostic history.
          </p>
          <p>
            Events, marketing actions and page-engagement records are deleted
            after {RETENTION.funnelEventDays} days; visitor records expire{" "}
            {RETENTION.funnelEventDays} days after their last event. The
            card-checkout link to a visitor is erased when the purchase is
            recorded or after {RETENTION.funnelEventDays} days. Converted visits
            leave monthly aggregate counts without visitor identifiers.
          </p>
          <p>
            Funded invoices and purchase requests can retain a link to the
            originating browser for up to {RETENTION.funnelEventDays} days after
            creation. This connects browsing activity with invoice preparation,
            parent-reported submission, verified payment and access
            provisioning. The link is identifiable operational data, kept
            separately from the detailed event history. Financial records and
            coarse purchase counts follow their separate retention policies.
          </p>
          <h2>Google Analytics</h2>
          <p>
            Our public marketing, signup and purchase pages use Google Analytics
            to measure visits, traffic sources, engagement, verified parent
            signups and purchase-flow actions. Google receives limited page and
            campaign information and uses browser cookies that expire after 90
            days. We do not send learner answers, learning records, names, email
            addresses, invoice identifiers or form contents to Google Analytics.
            Assessment, practice, lessons and family-account pages use our
            first-party measurement instead. Google advertising personalization
            is disabled for this measurement. On this website, Do Not Track and
            Global Privacy Control turn it off. In the AMP app, Global Privacy
            Control turns off its advertising use, and Do Not Track has no
            effect. See{" "}
            <a href="https://policies.google.com/technologies/partner-sites">
              how Google uses information from sites that use its services
            </a>
            .
          </p>
          <h2>Problem reports</h2>
          <p>
            “Report a problem” records selected reasons, the learner reference,
            the problem and recorded answer and outcome, software version,
            device type and viewport size so we can correct errors. Anonymous or
            unnamed learners and children under 13 choose fixed reasons only. A
            learner aged 13 or older in a consented family account may add a
            note of up to 280 characters. Reports stay in AMP and appear in
            parent exports.
          </p>
          <p>
            Notes are erased after {RETENTION.problemFlagNoteDays} days and
            reports are deleted after {RETENTION.problemFlagDays} days. Deleting
            learning data removes the learner link and erases notes sooner.
          </p>
          <h2>AI help</h2>
          <p>
            Live AI help is optional. A learner can tap a question about a
            problem, such as “Why is mine wrong?”, and read a reply written by
            AI. AMP sends the problem, its worked steps and the answer given. It
            sends no name, account, birth year or date. A learner taps; they
            can’t type to the AI. We keep the problem, the answer, the question
            and the reply for {RETENTION.aiReplyDays} days, without the
            learner’s name or account. The learner’s own record notes that an
            explanation was opened, as it does for a lesson. A parent can turn
            AI help off for each child in Settings, and a school can turn it off
            for its students.
          </p>
          <p>
            A parent can ask about their kids’ practice. AMP sends the question
            and the practice records it needs, with each child’s name replaced
            by a label such as “Student 1”. AMP doesn’t store the question or
            the answer. We count how many times each account uses AI help in a
            day.
          </p>
          <p>
            The AI runs at Amazon Web Services, under our account there. It is
            set to keep nothing AMP sends, and nothing AMP sends is used to
            train AI models.
          </p>
          <h2>Parent accounts and learning records</h2>
          <p>
            The account service processes a parent’s email, sign-in information,
            and sessions. Optional linked sign-in providers receive the
            information needed for their sign-in process. AMP stores learner
            nicknames, problems, answers, and derived skill estimates to provide
            practice, feedback, and family progress, and to measure and improve
            AMP; see Improving AMP and research. Consent records establish
            the permission that applies to collection.
          </p>
          <h2>Parent feedback</h2>
          <p>
            Parents and adult learners can voluntarily send written product
            feedback. We store the message, purchase-flow section and selected
            funding program to improve AMP. We do not attach account, learner,
            payment or advertising identifiers, or send these messages to
            advertising platforms. Please leave out names and other private
            information. For a reply or help with your account, contact{" "}
            <Contact config={config} />.
          </p>
          <h2>Payments and support</h2>
          <p>
            The payment processor handles card and billing details. AMP keeps
            order, license, refund, and receipt records. Payment references
            connect a purchase with access; they are not a substitute for
            parental consent. If you contact support, we use your message to
            address the request. Do not send passwords, full card details, or
            unnecessary information about a child.
          </p>
          <h2>{dataUse.notice.heading}</h2>
          {dataUse.notice.paragraphs.map((text) => (
            <p key={text}>{text}</p>
          ))}
          <p>{dataUse.notice.who.heading}</p>
          <ul>
            {dataUse.notice.who.items.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
          <p>{dataUse.notice.stop}</p>
          <h2>Research study</h2>
          <p>
            The AMP pilot study is separate and has its own permission. It adds
            free access and may add tests. If an adult on an account chooses to
            join it, AMP shares
            the practice records of the learners on that account (such as
            answers, time spent, help used and workbooks) with university
            researchers studying how AMP works. Shared records carry a study ID, never a name, email
            or other contact details. For a child under 13, records are shared
            only with verifiable parental consent. Joining is voluntary. Sharing
            with the study can be stopped at any time in Account, Privacy;
            stopping also ends free study access and does not change the
            research use described above. Records shared before then stay with the
            researchers. Free study access also lapses when no one on the
            account, or in an educator’s class, has practiced for 30 days. We
            write first, and a lapse ends free access only: sharing continues
            until it is stopped. Advertisers receive no study records; see Ad clicks,
            signups and purchases for what a join from a Google ad shares.
          </p>
          <h2>Children under 13 and COPPA</h2>
          <p>
            The Children’s Online Privacy Protection Act (COPPA) regulates
            collection of personal information from children under 13. The
            family enrollment process provides a direct notice to the parent and
            requires the applicable verified consent before adding a child’s
            name. An ordinary login, payment, or checkbox alone does not
            establish that consent. The unnamed learning and assessment records
            described above contain persistent identifiers and activity history;
            the absence of a name does not make them anonymous.
          </p>
          <p>
            Parents can review and export learning records, withdraw consent,
            and request learning-data deletion from the family’s privacy
            controls. Withdrawal stops further consent-dependent learning.
            Any parent, with or without an account, can contact{" "}
            <Contact config={config} /> to review or delete their child’s
            information or to refuse further collection or use.
            Learning-data deletion does not necessarily erase purchase records
            that must be retained for accounting, refunds, or legal obligations.
          </p>
          <h2>Providers, retention, and safeguards</h2>
          <p>
            Data is used to provide the service, measure and improve it, secure
            accounts, process purchases, respond to requests, and for research
            as described in Improving AMP and research and in Research study.
            Advertising-related
            collection and sharing are described above. Hosting,
            database, email, authentication, and payment providers may process
            data to perform their roles.
          </p>
          {config.privacy ? (
            <>
              <p>{config.privacy.retention}</p>
              <ul>
                {config.privacy.providers.map((p) => (
                  <li key={p.name}>
                    <strong>{p.name}:</strong> {p.purpose} {p.retention}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="notice">
              Before launch, the final notice must identify the deployed
              providers, their purposes and retention, and the actual schedules
              for account, learning, consent, support, log, and backup data.
              This draft does not certify deployment practices.
            </p>
          )}
          <h2>Changes and questions</h2>
          <p>
            This notice is effective {effectiveLabel}. We announce a material
            change in AMP to account holders. Material changes to children’s
            data practices require renewed notice and consent where applicable.
            Every change to how we use practice records is{" "}
            <a href={dataUse.history}>public on GitHub</a>. Questions or privacy requests:{" "}
            <Contact config={config} />
          </p>
          <p className="fine">
            For the legal requirements, see the{" "}
            <a href="https://www.ftc.gov/business-guidance/resources/childrens-online-privacy-protection-rule-six-step-compliance-plan-your-business">
              FTC’s COPPA guidance
            </a>
            . This notice does not assert certification by the FTC or a
            safe-harbor program.
          </p>
        </>
      )}
      {page === "refund" && (
        <>
          <p>
            Pay directly with your own money and request a full refund within 30
            days of payment for AMP access. You do not need to explain why.
            Purchases paid through an education program or marketplace may have
            different rules, explained below.
          </p>
          <h2>How to request it</h2>
          <p>
            Contact <Contact config={config} /> with the parent account email
            and order or receipt reference. Do not include card numbers or a
            child’s learning records. Tell us if you submitted the purchase to
            a scholarship program for reimbursement. We will confirm the
            request and process an eligible refund to the original payment
            method, or to the program as described below. Bank and
            payment-provider processing times vary.
          </p>
          <h2>Access and renewal</h2>
          <p>
            Refunded access ends when the refund is processed. Cancel any
            renewing plan through the parent billing portal to prevent another
            charge; requesting a refund and cancelling renewal are distinct
            actions. If you cannot access the portal, tell support to cancel
            renewal as part of your request.
          </p>
          <h2>Personal payments and reimbursement</h2>
          <p>
            Our 30-day full-refund policy applies when you pay personally,
            including when you later request or receive reimbursement. If a
            scholarship program reimbursed the purchase, the refund goes to that
            program, not to your card; we pay it to the program directly. If
            your claim is still pending, tell us and your program before we
            refund, and correct the claim. Do not retain reimbursement for a
            refunded purchase.
          </p>
          <h2>Arkansas EFA DirectPay purchases</h2>
          <p>
            For Arkansas EFA purchases paid through ClassWallet DirectPay,
            request a full refund within 30 days of payment; no reason is
            required. The full amount returns through the program to the
            original EFA funding source, not to you personally. We follow
            ClassWallet and Arkansas refund instructions. Required program
            refunds and applicable consumer rights continue to apply; processing
            times vary.
          </p>
          <h2>Arizona ESA purchases</h2>
          <p>
            For Arizona ESA purchases, request a refund of your purchase within
            30 days of payment; no reason is required. Arizona law does not
            allow ESA money to be refunded to a parent or student, so we return
            the amount we received by check to the Arizona Department of
            Education for your child’s ESA. Payment-platform fees may not be
            refundable. We follow ClassWallet and Arizona Department of
            Education refund instructions. Required program refunds and
            applicable consumer rights continue to apply; processing times vary.
          </p>
          <h2>New Hampshire EFA purchases</h2>
          <p>
            For New Hampshire EFA purchases paid through ClassWallet, request a
            full refund within 30 days of payment; no reason is required. The
            full amount returns to your child’s EFA wallet in ClassWallet, not
            to you personally, and is issued within 30 days, as the program
            requires. We follow ClassWallet and program refund instructions.
            Required program refunds and applicable consumer rights continue to
            apply; processing times vary.
          </p>
          <h2>Program and marketplace payments</h2>
          <p>
            For purchases paid directly through any other education program or
            marketplace, the administrator’s refund and cancellation rules
            disclosed for that purchase take precedence over our 30-day policy
            where they differ. A change-of-mind refund may not be available.
            Check those rules before ordering. Contact us for help with access
            or delivery problems and any required refund authorization.
          </p>
          <p>
            Approved refunds return through the original program payment route
            to the original funding source, never to a different personal
            account, cash, or unrelated credit. Administrator approval and
            processing times may apply.
          </p>
          <h2>Your purchase terms and rights</h2>
          <p>
            We honor the refund terms promised when you purchased. Later policy
            changes do not reduce those promises. Nothing in this policy limits
            your rights or remedies under applicable law.
          </p>
        </>
      )}
      {page === "accessibility" && (
        <>
          <p>
            We design the Corpora site for keyboard access, readable contrast,
            small screens, text zoom, and reduced motion. Figures have text
            descriptions; mathematical notation includes MathML for compatible
            assistive technology.
          </p>
          <h2>What to expect</h2>
          <p>
            Use Tab to move between links and controls, Enter or Space to open
            worked solutions, and the skip link to reach the main content. Pages
            reflow on narrow screens. Printable examples have a dedicated print
            layout and a text-based solution key.
          </p>
          <h2>Scope and limitations</h2>
          <p>
            Our target is{" "}
            <a href="https://www.w3.org/TR/WCAG22/">WCAG 2.2 Level AA</a>.
            Automated checks cover only part of accessibility. This is not a
            conformance certification. Mathematical figures, screen-reader
            pronunciation, printable PDFs, the AMP app, and third-party payment
            or sign-in pages may need different accommodations.
          </p>
          <h2>Report a barrier</h2>
          <p>
            Contact <Contact config={config} />. Include the page, the action
            you were trying to complete, and any browser or assistive technology
            details you want to share. Do not include private learner
            information. We will work with you on an accessible way to obtain
            the material or complete the task.
          </p>
        </>
      )}
    </div>
  );
}
