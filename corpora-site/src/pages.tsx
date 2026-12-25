import { gradePath, levels, resources, resourceByPath, skillsFor } from "./resources/catalog.js";
import { apps, corpan, type App } from "./apps.js";
import { ResourcePage, resourceStructuredData } from "./resources/page.js";
import { PlansPage, plansMeta } from "./resources/plans-page.js";
import { articleByPath, libraryRoutes } from "./library/catalog.js";
import { ArticlePage, articleStructuredData } from "./library/page.js";
import { StateIdentity, stateNames } from "./state-identity.js";
import React from "./react.js";
import type { ReactNode } from "react";
import {
  Sample,
  SampleFigure,
  Math,
  product,
  samples,
  sampleLesson,
} from "./product.js";
import { pageCopy } from "./page-copy.js";
import { cardHeight, cardWidth } from "./social-card.js";
import { Contact, Legal, legalTitles, type LegalPage } from "./legal.js";
import { CommandPage, commandCopy, commandOrder, commandOrderLabel, commandPath } from "./command.js";
import { commandTheme } from "./command-theme.js";
import { formatPrice, reviewExpired, type SiteConfig } from "./config.js";
import {
  FundingPage,
  fundingForPath,
  fundingLabels,
  fundingPath,
  fundingStructuredData,
} from "./funding.js";
import { fromGamesScript } from "./from-games.js";
import { darkSurface, lightSurface, siteStructuredData } from "./icons.js";
export function RedirectPage({ destination, config }: { destination: string; config: SiteConfig }) {
  return <html lang="en"><head>
    <meta charSet="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>How AMP works · Corpora</title>
    {config.mode === "preview" && <meta name="robots" content="noindex, nofollow" />}
    {config.siteUrl && <link rel="canonical" href={new URL(destination, config.siteUrl).href} />}
    <script dangerouslySetInnerHTML={{ __html: `location.replace(${JSON.stringify(destination)} + location.search + location.hash);` }} />
    <meta httpEquiv="refresh" content={`0;url=${destination}`} />
    <link rel="stylesheet" href="/assets/site.css" />
  </head><body><main id="main"><div className="page-intro"><h1>How AMP works</h1><p><a href={destination}>Continue to the AMP guide →</a></p></div></main></body></html>;
}
export const routes = [
  "/",
  "/amp/",
  "/corpan/",
  "/apps/",
  "/esa/",
  "/parents/",
  "/schools/",
  "/support/",
  "/try/",
  "/samples/",
  ...libraryRoutes,
  ...resources.map(r=>r.path),
  plansMeta.path,
  ...Object.keys(legalTitles).map((p) => `/legal/${p}/`),
];
export const routesFor = (config: SiteConfig) => [
  ...routes,
  ...(config.command ? [commandPath] : []),
  ...config.funding.flatMap((r) => (r.page ? [fundingPath(r.page.slug)] : [])),
];
const titles: Record<string, string> = {
  "/404/": "Page not found · Corpora",
  "/": "Corpora · Learning software for math, languages and manuals",
  "/amp/": "AMP Mathematics · A complete math curriculum",
  "/corpan/": "Corpán · Learn more than 50 languages",
  "/apps/": "Apps · Corpora",
  "/esa/": "Pay with education funds · Corpora",
  "/parents/": "Parents’ questions · AMP Mathematics",
  "/schools/": "Mathematics curriculum for schools and districts · Corpora",
  "/support/": "Support · Corpora",
  "/try/": "Try AMP Mathematics",
  "/samples/": "AMP · Printable practice sample",
  [commandPath]: commandCopy.title,
};
/** What a search result says about each page, in the page's own words. */
const descriptions: Record<string, string> = {
  "/404/": "Find Corpora’s products, free math lessons and printable workbooks.",
  "/": "Corpora makes learning software: AMP, a complete math curriculum from counting to precalculus; Corpán, for more than 50 languages; and Corpora Command, for manuals.",
  "/amp/":
    "AMP moves at your child’s pace, from counting to precalculus: ahead as fast as they’re ready, back to fill every gap. Thirty minutes a day, nothing to plan.",
  "/corpan/":
    "Corpán teaches more than 50 languages with everyday sentences, audio, audiobooks, radio and games. For iPhone, iPad and Android.",
  "/apps/":
    "The apps Corpora makes for mathematics, languages, homeschooling and reflection, and where to get each one.",
  "/esa/":
    "Education savings accounts (ESAs), scholarships and family savings can pay for AMP. See each program’s route and rules.",
  "/parents/":
    "What the free assessment involves, what AMP covers, how problems are chosen, education funds, cancellation and refunds.",
  "/schools/":
    "AMP Mathematics for schools and districts: every student at their own level, from counting to precalculus. Start a class with a free 30-day pilot.",
  "/support/":
    "Get help with a Corpora product: access, billing, a mistake in the content, or an accessibility barrier.",
  "/try/":
    "Answer a few AMP problems before you sign up. Free assessment, adaptive practice and printable workbooks. No credit card.",
  "/samples/":
    "Three AMP practice problems to print and work on paper, with a separate solution key.",
  [commandPath]: commandCopy.description,
  "/legal/terms/": "The terms of use for AMP and Corpora.",
  "/legal/privacy/": "How Corpora handles privacy and children’s data in AMP.",
  "/legal/refund/":
    "AMP’s refund policy: the 30-day money-back guarantee, and how refunds work for education-fund purchases.",
  "/legal/accessibility/":
    "Corpora’s accessibility statement for AMP, and how to report a barrier.",
};
export const title = (route: string, config?: SiteConfig) => {
  const resource = resourceByPath.get(route);
  const article = articleByPath.get(route);
  if (article) return `${article.label} · AMP Mathematics`;
  if (resource) return `${resource.label} · AMP Mathematics`;
  if (route===plansMeta.path) return `${plansMeta.label} · Corpora`;
  const funding = config && fundingForPath(route, config);
  if (funding) {
    // Search results cut titles at about 60 characters: drop words, not meaning.
    const full = `${funding.program} and AMP Mathematics · Corpora`;
    const shorter = `${funding.program} and AMP`;
    return full.length <= 60
      ? full
      : shorter.length <= 60
        ? shorter
        : funding.program;
  }
  return (
    titles[route] ??
    `${legalTitles[route.split("/")[2] as LegalPage]} · Corpora`
  );
};
export const tryUrl = (config: SiteConfig) => config.appUrl ?? "/try/";
// Matches the supporting line under "Try it free" on AMP's pitch.
const tryFreeNote =
  "Free assessment, adaptive practice and printable workbooks. No credit card.";
function Try({
  config,
  label = "Try free",
}: {
  config: SiteConfig;
  label?: string;
}) {
  return (
    <a className="button" href={tryUrl(config)}>
      {label}
      <span aria-hidden="true">↗</span>
    </a>
  );
}
function Intro({
  label,
  heading,
  children,
}: {
  label: string;
  heading: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-intro">
      <p className="eyebrow">{label}</p>
      <h1>{heading}</h1>
      {children}
    </div>
  );
}
function Steps() {
  return (
    <ol className="steps">
      <li>
        <span className="step-number">01</span>
        <div>
          <h3>Find your child’s level.</h3>
          <p>
            Start with a few problems. AMP keeps a separate level in each area
            of math: ahead in one, catching up in another.
          </p>
        </div>
      </li>
      <li>
        <span className="step-number">02</span>
        <div>
          <h3>Work at the edge of understanding.</h3>
          <p>
            Each answer shapes the next problem. Earlier ideas come back until
            they stick.
          </p>
        </div>
      </li>
      <li>
        <span className="step-number">03</span>
        <div>
          <h3>See why it works.</h3>
          <p>
            Every problem has a hint, a lesson and a step-by-step explanation.
            Print a workbook made at your child’s level.
          </p>
        </div>
      </li>
    </ol>
  );
}
function Plans({ config }: { config: SiteConfig }) {
  return (
    <section className="section" id="plans">
      <div className="section-heading">
        <h2>Plans</h2>
        <p>
          Checkout confirms taxes, renewal and the full amount before you pay.
        </p>
      </div>
      <div className="plans">
        {config.plans.length ? (
          config.plans.map((plan) => (
            <article className="plan" key={plan.interval}>
              <h3>
                {plan.interval === "year" ? "Annual license" : "Monthly plan"}
              </h3>
              <p className="price">
                {formatPrice(plan)}
                <span> / {plan.interval}</span>
              </p>
              {/* Renewal terms stay: they must be disclosed before purchase
                  (ROSCA, 15 U.S.C. § 8403). */}
              <p>
                Per learner.{" "}
                {plan.renews
                  ? `Renews each ${plan.interval} until cancelled.`
                  : `One ${plan.interval} of access. Does not automatically renew.`}
              </p>
              <Try config={config} label="Start with free practice" />
            </article>
          ))
        ) : (
          <div className="plan">
            <h3>Explore before you purchase.</h3>
            <p>
              Available plans and current prices are shown in AMP before
              checkout.
            </p>
            <Try config={config} />
          </div>
        )}
        <aside className="plan-note">
          {/* Refund terms stay: programs dictate where refunded funds go.
              Citations: amp/src/funding-purchase/refund-terms.ts. */}
          <p>
            <strong>30-day full refund for personal payments.</strong>
            <br />
            Program and marketplace payment rules may differ. Refunds return
            through the original payment route.
          </p>
          <a href="/legal/refund/">
            {config.legalReviewed ? "Read the policy" : "Read the draft policy"}{" "}
            ↗
          </a>
          <p>Using education funds?</p>
          <a href="/esa/">Check your route ↗</a>
        </aside>
      </div>
    </section>
  );
}
const count = (value: number) => value.toLocaleString("en-US");
function Coverage() {
  return (
    <section className="section" id="coverage">
      <div className="section-heading">
        <h2>The full curriculum.</h2>
        <p>Open a level to see its skills, lessons and a free workbook.</p>
      </div>
      <div className="coverage-summary">
        <div>
          <strong>{count(product.skillsWithProblems)}</strong>
          <span>skills</span>
        </div>
        <div>
          <strong>{count(product.summary.templatesPresent)}</strong>
          <span>problem types</span>
        </div>
      </div>
      <ul className="coverage-levels">
        {levels.map((level) => (
          <li key={level.slug}>
            <a href={gradePath(level)}>{level.label}</a>
            <span>{count(skillsFor(level).length)} skills</span>
          </li>
        ))}
      </ul>
      <p>
        <a href="/coverage.json">Every problem type, as data</a>
      </p>
    </section>
  );
}
function StoreLinks({ app }: { app: App }) {
  return (
    <>
      {app.platforms.map(({ name, link }) => (
        <a key={name} href={link}>
          {name === "Web" ? "Open in a browser" : name === "iOS" ? "App Store" : name === "Android" ? "Google Play" : name}
          <span className="visually-hidden">: {app.name}</span>
        </a>
      ))}
    </>
  );
}
function Home({ config }: { config: SiteConfig }) {
  return (
    <>
      <section className="home-intro">
        <h1>
          {pageCopy["/"].heading} <em>{pageCopy["/"].emphasis}</em>
        </h1>
        <p className="lead">
          Corpora turns a curriculum, a language or a manual into lessons and
          practice.
        </p>
      </section>
      <section className="product-range" aria-label="Products">
        <article>
          <p className="eyebrow">Mathematics</p>
          <h2><a href="/amp/">AMP</a></h2>
          <p>
            A complete math curriculum, from counting to precalculus. It
            chooses each next problem and explains it.
          </p>
          <p className="fine">For families, adults, tutors and schools. On the web.</p>
        </article>
        <article>
          <p className="eyebrow">Languages</p>
          <h2><a href="/corpan/">Corpán</a></h2>
          <p>
            Everyday sentences in more than 50 languages, with audio. Study
            any of them from any other.
          </p>
          <p className="fine">For anyone learning a language. On iOS and Android.</p>
        </article>
        {config.command && (
          <article>
            <p className="eyebrow">Manuals</p>
            <h2><a href={commandPath}>Corpora Command</a></h2>
            <p>
              Your manuals, built into lessons and questions. Every statement
              is tied to its page.
            </p>
            <p className="fine">For organizations that train people. Early access.</p>
          </article>
        )}
      </section>
      <section className="section split home-amp">
        <div className="section-heading">
          <h2>Try a real AMP problem.</h2>
          <p>
            Every problem comes with a hint, a lesson and worked reasoning.
            Answer a few before you sign up.
          </p>
          <div className="actions">
            <Try config={config} label="Try AMP free" />
            <a className="text-link" href="/amp/">
              About AMP <span aria-hidden="true">→</span>
            </a>
          </div>
          <p className="fine">No credit card.</p>
        </div>
        <Sample />
      </section>
      <section className="section home-company">
        <h2>Corpora Inc</h2>
        <p>
          We also make <a href="/apps/">apps</a> for homeschooling, arithmetic
          and more. The source code for AMP and Corpán is{" "}
          <a href="https://github.com/corpora-inc/encorpora">public</a>.
          Questions go to <a href="/support/">support</a>.
        </p>
      </section>
    </>
  );
}
function Corpan() {
  return (
    <>
      <Intro
        label={pageCopy["/corpan/"].label}
        heading={pageCopy["/corpan/"].heading}
      >
        <p className="lead">
          Corpán teaches more than 50 languages with sentences people use in
          daily life, travel and work. Hear each one spoken, and read it beside
          the languages you know.
        </p>
        <div className="actions store-actions">
          <StoreLinks app={corpan} />
        </div>
        <p className="fine">Free to start. A subscription opens more content.</p>
      </Intro>
      <section className="prose">
        <ul>
          <li><strong>Sentences</strong> by topic and level. They work offline, and so does the audio once offline voices are installed.</li>
          <li><strong>Audiobooks</strong> read sentence by sentence, with the translation beside them.</li>
          <li><strong>Pronunciation feedback</strong> that runs on your device.</li>
          <li><strong>Live radio</strong> from around the world, and word games.</li>
        </ul>
        <p>The app itself is translated into every language it teaches.</p>
      </section>
    </>
  );
}
function Apps({ config }: { config: SiteConfig }) {
  return (
    <>
      <Intro label={pageCopy["/apps/"].label} heading={pageCopy["/apps/"].heading} />
      <ul className="app-list">
        {apps.map((app) => (
          <li key={app.id}>
            <img src={app.logo} alt="" width="64" height="64" />
            <div>
              <h2>{app.page ? <a href={app.page}>{app.name}</a> : app.name}</h2>
              <p>{app.line}</p>
              <div className="app-links"><StoreLinks app={app} /></div>
            </div>
          </li>
        ))}
      </ul>
      {config.command && (
        <p className="app-more">
          For organizations: <a href={commandPath}>Corpora Command</a> builds
          manuals into lessons and questions.
        </p>
      )}
    </>
  );
}
function Amp({ config }: { config: SiteConfig }) {
  return (
    <>
      <Intro
        label={pageCopy["/amp/"].label}
        heading={pageCopy["/amp/"].heading}
      >
        <p className="lead">
          A complete math curriculum, from counting to precalculus. AMP chooses
          each next problem, explains it, and makes infinite, personalized
          workbooks.
        </p>
        <Try config={config} />
        <p className="fine">{tryFreeNote}</p>
      </Intro>
      <section className="section split">
        <div className="section-heading">
          <h2>
            It starts where
            <br />
            your child is.
          </h2>
          <p>
            Children, adults, tutors and classes use the same curriculum.
          </p>
          <a href="/amp/how-it-works/">How AMP works →</a>
        </div>
        <Steps />
      </section>
      <section className="section" id="examples">
        <div className="section-heading">
          <h2>Look at the mathematics.</h2>
          <p>Three real AMP problems. Open the reasoning on any of them.</p>
        </div>
        <div className="sample-grid">
          {samples.map((_, index) => (
            <Sample index={index} key={index} />
          ))}
        </div>
        <p>
          <a href="/samples/">Print these examples</a>
        </p>
      </section>
      <section className="section split">
        <div className="section-heading">
          <h2>Every problem type has a lesson.</h2>
          <p>
            <a href="/lessons/">Read and watch more lessons</a>, or{" "}
            <a href="/workbooks/">print a free workbook</a>.
          </p>
        </div>
        <div className="lesson-excerpt" id="sample-lesson">
          <p className="eyebrow">Lesson excerpt · {sampleLesson.title}</p>
          <h3>{sampleLesson.sections[0]!.title}</h3>
          {sampleLesson.sections[0]!.paragraphs.map((p) => (
            <p key={p}>
              <Math text={p} />
            </p>
          ))}
        </div>
      </section>
      <Coverage />
      <Plans config={config} />
    </>
  );
}
function Esa({ config }: { config: SiteConfig }) {
  const groups = [...new Set(config.funding.map((r) => r.state))].sort();
  const states = groups.filter((state) => state !== "US");
  const orderedGroups = groups.includes("US") ? ["US", ...states] : states;
  return (
    <>
      <Intro
        label={pageCopy["/esa/"].label}
        heading={pageCopy["/esa/"].heading}
      >
        <p className="lead">
          Education savings accounts (ESAs), scholarships and family savings can
          pay for AMP. Find your program for its purchase steps, the documents to
          keep and AMP’s status.
        </p>
      </Intro>
      <section className="section">
        <h2>State programs and nationwide savings</h2>
        {orderedGroups.length ? (
          <>
            <nav
              className="state-links"
              aria-label="Funding and savings guidance"
            >
              {orderedGroups.map((s) => (
                <a href={`#state-${s}`} key={s}>
                  <StateIdentity state={s} compact />
                  <span>{stateNames[s] ?? s}<small>{config.funding.filter((r) => r.state === s).length} {config.funding.filter((r) => r.state === s).length === 1 ? "route" : "routes"}</small></span>
                </a>
              ))}
            </nav>
            <p className="directory-count">
              <strong>{config.funding.filter((r) => r.page).length} parent guides</strong>
              {states.length > 0 && <>{" · "}{states.length} {states.length === 1 ? "state" : "states"}</>}
              {groups.includes("US") && <> · Nationwide savings guidance</>}
            </p>
            {orderedGroups.map((state) => (
              <section className="state" id={`state-${state}`} key={state}>
                <h3 className="state-heading"><StateIdentity state={state} compact />{stateNames[state] ?? state}</h3>
                <div className="program-grid">
                {config.funding
                  .filter((r) => r.state === state)
                  .map((route, i) => (
                    <article className="program-card" key={i}>
                      <p className="eyebrow">{fundingLabels[route.kind]}</p>
                      <h4>
                        {route.page ? (
                          <a href={fundingPath(route.page.slug)}>
                            {route.program}
                          </a>
                        ) : (
                          route.program
                        )}
                      </h4>
                      {!route.page && <p>{route.instructions}</p>}
                      {route.page && <div className="program-card-status"><strong>AMP purchase status</strong><p>{route.page.ampStatus}</p></div>}
                      {route.page && (
                        <p>
                          <a href={fundingPath(route.page.slug)}>
                            Purchase steps and documents →
                          </a>
                        </p>
                      )}
                      <a href={route.sourceUrl}>
                        Official program requirements ↗
                      </a>
                      {/* Eligibility line stays: administrators, not vendors,
                          approve each purchase (amp/docs/funded-purchases.md). */}
                      <p className="fine">
                        {`${
                          !reviewExpired(route)
                            ? `Guidance review valid through ${route.reviewedUntil}. `
                            : route.page
                              ? `Guidance last reviewed ${route.page.reviewedOn}. `
                              : ""
                        }Your program decides eligibility.`}
                      </p>
                    </article>
                  ))}
                </div>
              </section>
            ))}
          </>
        ) : (
          <p>
            Funding guidance is not published here yet. Check the
            program’s official purchase rules before buying, or{" "}
            <a href="/support/">contact support</a> with your state and program
            name.
          </p>
        )}
        <div className="notice">
          <h3>Keep your documents.</h3>
          <p>
            Save the itemized receipt, service dates, and the program’s purchase
            instructions. Use the purchaser and student details your program
            requires. Send them through the program’s own secure channel.
          </p>
        </div>
        <a href={tryUrl(config)}>
          Open AMP to review available purchasing routes ↗
        </a>
      </section>
    </>
  );
}
const faq = [
  [
    "What happens in the free assessment?",
    "Your child answers a few problems and AMP shows where practice starts. You can do that before you sign up. A free parent account keeps the answers and refines a level in each area of math. No credit card.",
  ],
  [
    "What does AMP cover?",
    "AMP is a complete math curriculum, from counting to precalculus. The AMP page links to every level and its skills.",
  ],
  [
    "How are the next problems chosen?",
    "From your child’s answers. AMP keeps a level in each area of math, works at the edge of what they can do, and brings earlier ideas back until they stick.",
  ],
  [
    "Who manages the account?",
    "A parent or guardian signs in, adds children by first name or nickname, manages purchases and gives any consent the law requires.",
  ],
  // Program review stays: administrators, not vendors, approve each purchase
  // (amp/docs/funded-purchases.md).
  [
    "Can I use education funds?",
    "Yes, where your program allows it. Your state’s guide under Education funds gives the purchase route and the documents to keep. Each program reviews its own purchases, so check its rules before you pay.",
  ],
  // Refund terms stay: programs dictate where refunded funds go. Citations:
  // amp/src/funding-purchase/refund-terms.ts.
  [
    "How do cancellation and refunds work?",
    "Cancel renewal in the parent billing portal. For personal payments, request a full refund within 30 days, including if you later seek reimbursement. Direct program and marketplace payments follow the administrator’s disclosed rules where they differ. Refunds return through the original payment route. See the refund policy.",
  ],
  [
    "What device do we need?",
    "A phone, tablet or computer with a current web browser and internet access. A printer is optional.",
  ],
];
function Parents({ config }: { config: SiteConfig }) {
  return (
    <>
      <Intro label={pageCopy["/parents/"].label} heading={pageCopy["/parents/"].heading} />
      <section className="faq">
        {faq.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <section className="section closing">
        <h2>Start with the free assessment.</h2>
        <Try config={config} />
        <a href="/amp/#coverage">See the full curriculum</a>
      </section>
    </>
  );
}
function Schools({ config }: { config: SiteConfig }) {
  const subject = "AMP Mathematics school inquiry";
  const body = [
    "School or district:",
    "Your role:",
    "Grade range and mathematics topics:",
    "Approximate number of learners:",
    "Desired start date:",
    "Curriculum review or purchasing requirements:",
    "",
    "Please do not include student names or records.",
  ].join("\n");
  return (
    <>
      <Intro
        label={pageCopy["/schools/"].label}
        heading={pageCopy["/schools/"].heading}
      >
        <p className="lead">
          A complete math curriculum, from counting to precalculus. Every
          student works at their own level, and teachers see who needs help and
          decide every grade.
        </p>
        <div className="actions">
          {config.supportEmail ? (
            <a
              className="button"
              href={`mailto:${config.supportEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}
            >
              Ask about school licenses <span aria-hidden="true">↗</span>
            </a>
          ) : (
            <p>
              School inquiries will open when contact details are published.
            </p>
          )}
          {config.appUrl && (
            <a className="text-link" href={new URL("/schools", config.appUrl).href}>
              See AMP for schools <span aria-hidden="true">↗</span>
            </a>
          )}
        </div>
      </Intro>
      <section className="prose">
        <h2>Start with one class.</h2>
        <p>
          A teacher can set up a class with a free 30-day pilot. Import a
          roster, or connect through Clever. Students sign in with a class code
          or a printed card.
        </p>
        <h2>Review the curriculum.</h2>
        <p>
          See the <a href="/amp/#coverage">skills at every level</a>,{" "}
          <a href="/lessons/">sample lessons</a> and a{" "}
          <a href="/samples/">worksheet with its solution key</a>. For
          procurement, read the <a href="/legal/privacy/">privacy notice</a>,{" "}
          <a href="/legal/accessibility/">accessibility statement</a>,{" "}
          <a href="/legal/terms/">terms</a> and{" "}
          <a href="/legal/refund/">refund policy</a>.
        </p>
        <h2>Ask for a quote.</h2>
        <p>
          Send your school or district, grade range, number of learners, start
          date and any vendor forms. Leave out student names and records.
        </p>
        <Contact config={config} />
      </section>
    </>
  );
}
function Printable() {
  return (
    <>
      <Intro
        label={pageCopy["/samples/"].label}
        heading={pageCopy["/samples/"].heading}
      >
        <p>
          Work on paper, then check each answer with the separate solution key.
          In AMP, every workbook is made from where your child is.
        </p>
        <button type="button" data-print>
          Print practice & solutions
        </button>
      </Intro>
      <section className="worksheet">
        {samples.map((sample, i) => (
          <article className="worksheet-problem" key={i}>
            <h2>
              {i + 1}. {sample.title}
            </h2>
            <p>
              <Math text={sample.public.prompt} />
            </p>
            <div className="print-figure">
              <SampleFigure index={i} />
            </div>
            <div className="working-space" aria-hidden="true" />
          </article>
        ))}
      </section>
      <section className="answer-key">
        <h2>Solution key</h2>
        {samples.map((sample, i) => (
          <article key={i}>
            <h3>
              {i + 1}. {sample.title}
            </h3>
            <ol>
              {sample.explanation.map((step, j) => (
                <li key={j}>
                  <Math text={step} />
                </li>
              ))}
            </ol>
            <p>
              <strong>Answer: </strong>
              <Math text={sample.answer} />
            </p>
          </article>
        ))}
      </section>
    </>
  );
}
export type SocialImage = { path: string; alt: string };
export function Page({
  route,
  config,
  socialImage,
}: {
  route: string;
  config: SiteConfig;
  socialImage?: SocialImage;
}) {
  const funding = fundingForPath(route, config);
  const article = articleByPath.get(route);
  const resource = resourceByPath.get(route);
  const structuredData = resource ? resourceStructuredData(resource, config) : article ? articleStructuredData(article, config) : funding
    ? fundingStructuredData(funding, config)
    : route === "/"
      ? siteStructuredData(config)
      : undefined;
  const description =
    resource?.description ?? (route===plansMeta.path?plansMeta.description:undefined) ?? article?.description ?? funding?.page?.summary ?? descriptions[route] ?? descriptions["/"]!;
  let content: ReactNode;
  if (route === "/404/") content = <>
    <Intro label="Page not found" heading="This page isn’t here." />
    <div className="prose"><p>These may help.</p><ul>
      <li><a href="/">Corpora’s products</a></li>      <li><a href="/grades/">Math by grade and course</a></li><li><a href="/workbooks/">Free printable workbooks</a></li><li><a href="/lessons/">Video and written lessons</a></li><li><a href="/compare/">Compare math programs</a></li><li><a href="/support/">Contact Corpora</a></li>
    </ul></div>
  </>;
  else if (resource) content = <ResourcePage page={resource} config={config}/>;
  else if (route===plansMeta.path) content = <PlansPage config={config}/>;
  else if (article) content = <ArticlePage article={article} config={config} />;
  else if (route === commandPath) content = <CommandPage config={config} />;
  else if (route === "/") content = <Home config={config} />;
  else if (route === "/amp/") content = <Amp config={config} />;
  else if (route === "/corpan/") content = <Corpan />;
  else if (route === "/apps/") content = <Apps config={config} />;
  else if (route === "/esa/") content = <Esa config={config} />;
  else if (funding) content = <FundingPage funding={funding} supportEmail={config.supportEmail} appUrl={config.appUrl} plans={config.plans} />;
  else if (route === "/parents/") content = <Parents config={config} />;
  else if (route === "/schools/") content = <Schools config={config} />;
  else if (route === "/support/")
    content = (
      <>
        <Intro label={pageCopy["/support/"].label} heading={pageCopy["/support/"].heading}>
          <p className="lead">
            Write to <Contact config={config} />
          </p>
        </Intro>
        <div className="prose">
          <p>
            Name the product and page, what happened, and what you expected. For
            billing, include an order or receipt reference. Do not send
            passwords, full card numbers or a child’s full name.
          </p>
          <h2>Common requests</h2>
          <ul>
            <li>
              <a href="/parents/">AMP questions from parents</a>
            </li>
            <li>
              <a href="/legal/refund/">Request a refund</a>
            </li>
            <li>
              <a href="/legal/privacy/">
                Review or delete learning information
              </a>
            </li>
            <li>
              <a href="/legal/accessibility/">
                Report an accessibility barrier
              </a>
            </li>
          </ul>
        </div>
      </>
    );
  else if (route === "/try/")
    content = (
      <>
        <Intro label={pageCopy["/try/"].label} heading={pageCopy["/try/"].heading}>
          <p className="lead">
            Answer a few problems before you sign up. A free account keeps your
            place. {tryFreeNote}
          </p>
          {config.appUrl ? (
            <Try config={config} label="Open AMP" />
          ) : (
            <p className="notice">
              Practice is not available from this preview. You can explore
              worked examples and print the sample.
            </p>
          )}
        </Intro>
        <div className="actions">
          <a href="/amp/#examples">See examples</a>
          <a href="/samples/">Print a sample</a>
        </div>
      </>
    );
  else if (route === "/samples/") content = <Printable />;
  else {
    const page = route.split("/")[2] as LegalPage;
    content = (
      <>
        <Intro label="Corpora policies" heading={legalTitles[page]} />
        <Legal page={page} config={config} />
      </>
    );
  }
  // Command's page wears Command's look, and its header asks for an order.
  const onCommand = route === commandPath;
  const order = onCommand ? commandOrder(config) : undefined;
  return (
    <html lang="en" data-site-theme={onCommand ? "command" : undefined}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title(route, config)}</title>
        <meta name="description" content={description} />
        <meta
          name="theme-color"
          media="(prefers-color-scheme: light)"
          content={onCommand ? commandTheme["--color-surface"] : lightSurface}
        />
        <meta
          name="theme-color"
          media="(prefers-color-scheme: dark)"
          content={onCommand ? commandTheme["--color-surface"] : darkSurface}
        />
        <meta name="referrer" content="strict-origin-when-cross-origin" />
        <meta name="robots" content={config.mode === "preview" ? "noindex, nofollow" : route === "/404/" ? "noindex, follow" : "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"} />
        {config.mode === "production" && config.discovery?.googleSiteVerification && <meta name="google-site-verification" content={config.discovery.googleSiteVerification} />}
        {config.mode === "production" && config.discovery?.bingSiteVerification && <meta name="msvalidate.01" content={config.discovery.bingSiteVerification} />}
        {config.mode === "production" && <link rel="alternate" type="application/json" title="AMP public resources" href="/resource-catalog.json" />}
        {config.siteUrl && route !== "/404/" && (
          <link rel="canonical" href={new URL(route, config.siteUrl).href} />
        )}
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Corpora" />
        <meta property="og:title" content={title(route, config)} />
        <meta property="og:description" content={description} />
        {config.siteUrl && route !== "/404/" && (
          <meta property="og:url" content={new URL(route, config.siteUrl).href} />
        )}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={title(route, config)} />
        <meta name="twitter:description" content={description} />
        {/* Crawlers need an absolute image URL, so previews without a site origin omit it. */}
        {config.siteUrl && socialImage && (
          <>
            <meta
              property="og:image"
              content={new URL(socialImage.path, config.siteUrl).href}
            />
            <meta property="og:image:type" content="image/png" />
            <meta property="og:image:width" content={String(cardWidth)} />
            <meta property="og:image:height" content={String(cardHeight)} />
            <meta property="og:image:alt" content={socialImage.alt} />
            <meta
              name="twitter:image"
              content={new URL(socialImage.path, config.siteUrl).href}
            />
            <meta name="twitter:image:alt" content={socialImage.alt} />
          </>
        )}
        {structuredData && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify(structuredData)
                .replaceAll("<", "\\u003c")
                .replaceAll("\u2028", "\\u2028")
                .replaceAll("\u2029", "\\u2029"),
            }}
          />
        )}
        {/* Before every measurement script below: each asks it first. */}
        {config.mode === "production" && config.appUrl && <script dangerouslySetInnerHTML={{ __html: fromGamesScript }} />}
        {config.mode === "production" && config.appUrl && <script src="/assets/engagement.js" data-engagement-endpoint={new URL("/api/v1/site-events", config.appUrl).href} defer />}
        <link rel="icon" href="/favicon.ico" sizes="48x48" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/site.webmanifest" />
        <link rel="stylesheet" href="/assets/site.css" />
        <link rel="stylesheet" href="/assets/library.css" />
        <link rel="stylesheet" href="/assets/resources.css" />
        <link rel="stylesheet" href="/assets/katex.min.css" />
        {fundingForPath(route, config)?.page?.presentation?.invoiceForm && <script src="/assets/invoice.js" defer />}
        {route === "/samples/" && <script src="/assets/print.js" defer />}
        {config.mode === "production" && config.appUrl && ["/esa/arkansas-efa/", "/esa/arizona-esa/", "/esa/new-hampshire-efa/"].includes(route) && (
          <>
          <script src="/assets/campaign.js" data-campaign-endpoint={new URL("/api/v1/campaign-events", config.appUrl).href} defer />
          </>
        )}
        {/* Ad clicks land on the overview, the education-funds index and every guide the configuration publishes. */}
        {config.mode === "production" && config.appUrl && (route === "/amp/" || route === "/esa/" || fundingForPath(route, config)) && (
          <script src="/assets/acquisition.js" data-acquisition-endpoint={new URL("/api/v1/advertising/acquisition", config.appUrl).href} data-acquisition-source={route} defer />
        )}
      </head>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <header className="site-header">
          <a className="brand" href="/" aria-label="Corpora home">
            corpora<span aria-hidden="true">.</span>
          </a>
          <nav aria-label="Main navigation">
            {[
              ["/amp/", "AMP"],
              ["/corpan/", "Corpán"],
              ...(config.command ? [[commandPath, "Command"]] : []),
              ["/esa/", "Education funds"],
            ].map(([href, label]) => (
              <a className="nav-secondary" key={href} href={href} aria-current={route === href ? "page" : undefined}>{label}</a>
            ))}
            <details className="site-menu"><summary>Menu</summary><div className="site-menu-links">
              <p>Products</p>
              <a href="/amp/">AMP Mathematics</a><a href="/corpan/">Corpán</a>
              {config.command && <a href={commandPath}>Corpora Command</a>}
              <a href="/apps/">All apps</a>
              <p>AMP</p>
              <a href="/amp/how-it-works/">How AMP works</a><a href="/grades/">Math by grade</a>
              <a href="/resources/">Free lessons and workbooks</a><a href="/plans/">Plans</a>
              <a href="/esa/">Education funds</a><a href="/compare/">Compare programs</a>
              <p>For</p>
              <a href="/parents/">Parents</a><a href="/schools/">Schools</a>
              <a href="/tutors/">Tutors</a><a href="/adult-learners/">Adult learners</a>
            </div></details>
            {order ? (
              <a className="button" href={order}>{commandOrderLabel}<span aria-hidden="true">↗</span></a>
            ) : (
              <Try config={config} label="Try AMP free" />
            )}
          </nav>
        </header>
        <main id="main">{content}</main>
        <footer>
          <div className="footer-lead">
            <a className="brand" href="/">
              corpora.
            </a>
            {config.supportEmail && <p><a href={`mailto:${config.supportEmail}`}>{config.supportEmail}</a></p>}
          </div>
          <nav aria-label="Footer navigation">
            <div>
              <h2>Products</h2>
              <a href="/amp/">AMP Mathematics</a>
              <a href="/corpan/">Corpán</a>
              {config.command && <a href={commandPath}>Corpora Command</a>}
              <a href="/apps/">All apps</a>
            </div>
            <div>
              <h2>AMP</h2>
              <a href="/amp/how-it-works/">How AMP works</a>
              <a href="/science/">The science</a>
              <a href="/grades/">Math by grade</a>
              <a href="/lessons/">Lessons</a>
              <a href="/workbooks/">Free workbooks</a>
              <a href="/personalized-workbooks/">Personalized workbooks</a>
              <a href="/compare/">Compare programs</a>
            </div>
            <div>
              <h2>Get AMP</h2>
              <a href="/plans/">Plans</a>
              <a href="/esa/">Education funds</a>
              <a href="/parents/">Parents</a>
              <a href="/schools/">Schools</a>
              <a href="/tutors/">Tutors</a>
              <a href="/adult-learners/">Adult learners</a>
            </div>
            <div>
              <h2>Company</h2>
              <a href="/support/">Support</a>
              {Object.entries(legalTitles).map(([slug, label]) => (
                <a key={slug} href={`/legal/${slug}/`}>
                  {label}
                </a>
              ))}
            </div>
          </nav>
          <p className="fine">
            © {new Date().getUTCFullYear()}{" "}
            {config.operator?.legalName ?? "Corpora Inc"}
            {config.mode === "preview" ? " · Preview" : ""}
          </p>
        </footer>
      </body>
    </html>
  );
}
