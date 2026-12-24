import React from "./react.js";
import type { SiteConfig } from "./config.js";

/** Corpora Command: what it is and its list prices. The page exists only when
 * the build configuration carries the price list, so the figures stay out of
 * Git like every other price on this site. */
export const commandPath = "/command/";
export const commandCopy = {
  label: "Corpora Command",
  heading: "Take command of your corpora.",
  title: "Corpora Command · Take command of your corpora",
  description:
    "Corpora Command turns your manuals into courses and teaches them to mastery, with every statement tied to its page. See what it does and its list prices.",
  cardLines: ["Corpus", "Course", "Command", "Library"],
} as const;

export type CommandPrices = NonNullable<SiteConfig["command"]>;

function money(minor: number, currency: string) {
  const whole = minor % 100 === 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(minor / 100);
}
const count = (value: number) => value.toLocaleString("en-US");

/** A year's licence for an organization. Each band's rate applies only to the
 * learners inside that band, so a larger count never costs less in total, and
 * the total is never under the minimum. */
export function licence(prices: CommandPrices, learners: number) {
  let left = learners;
  let total = 0;
  for (const band of prices.learnerBands) {
    const inBand = Math.min(left, band.learners ?? left);
    total += inBand * band.perLearnerMinor;
    left -= inBand;
  }
  return Math.max(total, prices.licenceMinimumMinor);
}
/** Where each band ends, counted from the first learner. */
export function bandEnds(prices: CommandPrices) {
  const ends: number[] = [];
  for (const band of prices.learnerBands)
    if (band.learners) ends.push((ends.at(-1) ?? 0) + band.learners);
  return ends;
}
/** The counts worked as examples: what the minimum covers, three and five
 * times that, the end of each band, and twice the last band's end. */
export function exampleCounts(prices: CommandPrices) {
  const atMinimum = Math.floor(
    prices.licenceMinimumMinor / prices.learnerBands[0]!.perLearnerMinor,
  );
  const ends = bandEnds(prices);
  return [
    atMinimum,
    atMinimum * 3,
    atMinimum * 5,
    ...ends,
    ...(ends.length ? [ends.at(-1)! * 2] : []),
  ]
    .filter((n, i, all) => all.indexOf(n) === i)
    .sort((x, y) => x - y);
}
/** A first order worked from the list: a year at the minimum, and one
 * document built into courses. The first year includes pages of each kind, so
 * only the pages beyond them are charged. */
export function firstOrder(
  prices: CommandPrices,
  pages: number,
  kind: "open" | "private",
) {
  const perPage =
    kind === "open" ? prices.openPerPageMinor : prices.privatePerPageMinor;
  const included =
    kind === "open" ? prices.includedOpenPages : prices.includedPrivatePages;
  return prices.licenceMinimumMinor + Math.max(0, pages - included) * perPage;
}

export function CommandPage({ config }: { config: SiteConfig }) {
  const prices = config.command;
  if (!prices) throw new Error("The Command page needs its price list");
  const $ = (minor: number) => money(minor, prices.currency);
  const learnersAtMinimum = Math.floor(
    prices.licenceMinimumMinor / prices.learnerBands[0]!.perLearnerMinor,
  );
  const ends = bandEnds(prices);
  const bands = prices.learnerBands
    .map((band, i) =>
      i === 0
        ? band.learners
          ? `${$(band.perLearnerMinor)} for each of the first ${count(band.learners)} learners`
          : `${$(band.perLearnerMinor)} for each learner`
        : band.learners
          ? `${$(band.perLearnerMinor)} for each of the next ${count(band.learners)}`
          : `${$(band.perLearnerMinor)} for each learner beyond ${count(ends.at(-1)!)}`,
    )
    .reduce(
      (all, part, i, parts) =>
        all + (i === 0 ? "" : i === parts.length - 1 ? " and " : ", ") + part,
      "",
    );
  const pages = (n: number, kind: string) =>
    `${count(n)} ${n === 1 ? "page" : "pages"} of ${kind}`;
  const firstPages = [
    ...(prices.includedPrivatePages
      ? [pages(prices.includedPrivatePages, "your own material")]
      : []),
    ...(prices.includedOpenPages
      ? [pages(prices.includedOpenPages, "public material")]
      : []),
  ];
  const included = firstPages.length
    ? `The first year also includes standard setup and your first courses, built once from up to ${firstPages.join(" and ")}. Work quoted below is priced separately, even inside these pages.`
    : "The first year also includes standard setup.";
  // The first order in one line: the minimum, the learners it covers, and the
  // pages the first year builds. The count is the buyer's own material when
  // the list includes any; with public pages alone, the line says so.
  const firstBuilt = prices.includedPrivatePages
    ? `, your first ${count(prices.includedPrivatePages)} pages built into courses`
    : prices.includedOpenPages
      ? `, your first ${pages(prices.includedOpenPages, "public material")} built into courses`
      : "";
  const firstOrderLine = `${$(prices.licenceMinimumMinor)}: ${count(learnersAtMinimum)} learners, one year${firstBuilt}.`;
  const orders = [
    {
      what: "one 1,000-page public manual",
      total: firstOrder(prices, 1000, "open"),
    },
    {
      what: "300 pages of your own material",
      total: firstOrder(prices, 300, "private"),
    },
  ];
  const limit = prices.purchaseLimit;
  const subject = "Corpora Command order";
  const body = [
    "Organization:",
    "Your role:",
    "The material (title, page count, public or private):",
    "Approximate number of learners:",
    "Desired start date:",
    "",
    "Please do not send controlled or classified material by email.",
  ].join("\n");
  const order = config.supportEmail
    ? `mailto:${config.supportEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    : undefined;
  return (
    <>
      <div className="page-intro">
        <p className="eyebrow">{commandCopy.label}</p>
        <h1>{commandCopy.heading}</h1>
        <p className="lead">
          Corpora Command turns your manuals into courses and teaches them to
          mastery. Every statement is tied to its page.
        </p>
        <div className="actions">
          {order ? (
            <a className="button" href={order}>
              Ask about an order <span aria-hidden="true">↗</span>
            </a>
          ) : (
            <p>Orders will open when contact details are published.</p>
          )}
          <a className="text-link" href="#prices">
            See the prices →
          </a>
        </div>
      </div>
      <section className="section">
        <div className="section-heading">
          <p className="eyebrow">How it works</p>
          <h2>Corpus, course, Command, library.</h2>
        </div>
        <ol className="steps">
          <li>
            <span className="step-number">01</span>
            <div>
              <h3>Corpus.</h3>
              <p>Your manuals, rules or course material.</p>
            </div>
          </li>
          <li>
            <span className="step-number">02</span>
            <div>
              <h3>Course.</h3>
              <p>
                Knowledge items built from your document ahead of time:
                explanations, examples and questions. Each knowledge item is
                checked against the source, and every statement is tied to its
                page. The format is documented.
              </p>
            </div>
          </li>
          <li>
            <span className="step-number">03</span>
            <div>
              <h3>Command.</h3>
              <p>
                The app that teaches courses. It records the points each
                learner has shown and schedules review, with the manual’s own
                words beside every statement.
              </p>
            </div>
          </li>
          <li>
            <span className="step-number">04</span>
            <div>
              <h3>Library.</h3>
              <p>
                Every course you have, in one place. Open courses in the Corpora
                library come with Command.
              </p>
            </div>
          </li>
        </ol>
      </section>
      <section className="section prose command-prose">
        <h2>What Command does.</h2>
        <ul>
          <li>
            <strong>Ask the manual.</strong> A learner asks a question and gets
            an answer with its source passage. When Command finds no answer in
            the manual, Command says so.
          </li>
          <li>
            <strong>The tutor.</strong> A tutor teaches a chapter and answers
            the learner’s questions, in text or on a live call.
          </li>
          <li>
            <strong>Listen.</strong> Command reads a course chapter aloud:
            explanations, examples, the manual’s own words, and questions to
            answer.
          </li>
          <li>
            <strong>Updates.</strong> When a manual changes, Command finds the
            passages that changed and rewrites the knowledge items they affect.
            The rest of the course stands.
          </li>
          <li>
            <strong>Exports.</strong> Command exports a course, chapter by
            chapter, as SCORM, QTI and Common Cartridge packages.
          </li>
        </ul>
        <h2>You choose the model.</h2>
        <p>
          With a model, Command marks a typed answer against the manual’s
          points, answers a question from cited passages and gives the tutor
          its answers. The model is an open-weight model on your own server, or
          a hosted model. With no model, lessons and closed questions work as
          before, the learner marks a typed answer against the stored one, and
          a question gets the nearest passages from the manual.
        </p>
        <h2>The Sync Hub is optional.</h2>
        <p>
          It is a database and an API in containers on your own server, for
          course delivery, the model key and records. Leaders see their people’s
          progress in every course and, with a model, ask about it in plain
          words. It sits behind your own sign-in and stores IDs, not names.
          Command runs without it.
        </p>
        <h2>The library.</h2>
        <p>
          The Corpora library holds eleven courses built from public manuals
          and publications of the Navy, the Army, the Air Force, the FAA, NIST,
          FEMA, OSHA and USCIS: 144 chapters and more than 30,000 knowledge
          items. One is the Navy’s Hospital Corpsman manual, the public 2000
          edition: 16 chapters and more than 4,900 knowledge items. Corpora
          built each course from the public text. No agency has reviewed or
          endorsed these courses.
        </p>
        <h2>Where it stands.</h2>
        <p>
          <strong>Working today:</strong> course building, the Command app in a
          browser, Ask the manual, the tutor in text and on a live call, Listen,
          course updates, the three exports, open-weight models on your own
          server, and the Sync Hub with its view for leaders.
        </p>
      </section>
      <section className="section" id="prices">
        <div className="section-heading">
          <p className="eyebrow">{prices.listYear} list prices</p>
          <h2>One list, for government and commercial buyers.</h2>
          <p>
            <strong>A first order.</strong> {firstOrderLine}
          </p>
          <p>
            The list covers learners, standard setup and course building. Work
            particular to one contract, such as integration, authorization and
            special installs, is quoted for that contract.
          </p>
          <p>
            Early access. First deliveries are planned for{" "}
            {prices.firstDeliveries}.
          </p>
        </div>
        <table className="price-list">
          <thead>
            <tr>
              <th scope="col">What you buy</th>
              <th scope="col">Price</th>
              <th scope="col">What you get</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Corpora Command, per named learner, per year</th>
              <td>
                {bands}.
                {prices.learnerBands.length > 1
                  ? " Each rate applies only to the learners in its band. "
                  : " "}
                {$(prices.licenceMinimumMinor)} a year minimum, which covers up
                to {count(learnersAtMinimum)} learners
              </td>
              <td>
                The app, the Sync Hub, every open course in the Corpora library,
                updates to the software, and support by email in US business
                hours. One license covers every feature, model option and way of
                running it. {included} You run it on your own machines and bring
                your own model, or run with none. On your own machines, Corpora
                charges no usage fees: nothing per answer or per model call.
              </td>
            </tr>
            <tr>
              <th scope="row">More courses, from public material</th>
              <td>{$(prices.openPerPageMinor)} per source page</td>
              <td>
                Unlimited rights to your course: use it, change it and share it.
                It also joins the Corpora library, and we may offer it to
                others.
              </td>
            </tr>
            <tr>
              <th scope="row">More courses, from your own material</th>
              <td>{$(prices.privatePerPageMinor)} per source page</td>
              <td>
                The course, yours alone. We do not reuse it or offer it to
                anyone else.
              </td>
            </tr>
            <tr>
              <th scope="row">A course update</th>
              <td>
                The same per-page rate, for each changed or added source page.
                We agree the count before work starts
              </td>
              <td>The course brought to the new edition, when you ask.</td>
            </tr>
            <tr>
              <th scope="row">
                Controlled material, scanned or messy sources, 3D models or
                video in a course
              </th>
              <td>Quoted at a fixed price, after a review of the material</td>
              <td>
                We quote work on controlled material after confirming we can
                meet its handling rules. It is done inside your environment. We
                do not take controlled or classified material into our own
                systems.
              </td>
            </tr>
            <tr>
              <th scope="row">
                Setup beyond the standard, hosting and hosted AI
              </th>
              <td>
                Quoted at a fixed price, after a review of your requirements
              </td>
              <td>
                What raises a first setup: an accredited Government environment,
                an air-gapped install, smart-card sign-in, connections to
                records systems, authorization paperwork, installs at several
                sites, and on-site training. The quote names the work, what is
                covered and for how long, and who obtains any approval.
              </td>
            </tr>
          </tbody>
        </table>
        <div className="price-examples">
          <p>
            <strong>A learner</strong> is a named person given access to learn
            during the license year, counted once across courses and locations.
            Instructors and leaders are included at no added charge.{" "}
            <strong>The license year</strong> is twelve months from the start
            date on the order. <strong>The organization</strong> is the buyer
            named on the order. Its learners are counted together on that order,
            at every location. <strong>A source page</strong> is a page of the
            document as you supply it. We agree the page count before work
            starts. Pages the first year includes are counted once, and a
            course’s price is charged once. <strong>Public material</strong> is
            material anyone may reuse and adapt, such as a US Government
            publication released to the public without restriction. The courses
            your first year includes carry the same rights as the rows above.
          </p>
          <p>
            <strong>Command for a year.</strong>{" "}
            {exampleCounts(prices)
              .map((n) => `${count(n)} learners: ${$(licence(prices, n))}`)
              .join(". ")}
            .
          </p>
          <p>
            <strong>Two first orders,</strong> each with standard setup and
            Command for up to {count(learnersAtMinimum)} learners for a year.{" "}
            {orders.map((o) => `With ${o.what}: ${$(o.total)}.`).join(" ")}{" "}
            Quoted work, if any, is extra.
            {limit && orders.every((o) => o.total < limit.amountMinor)
              ? ` Each is under the ${limit.name} of ${$(limit.amountMinor)} (${limit.source}), before any quoted work. Lower limits apply to some purchases, and your contracting office decides which applies.`
              : ""}
          </p>
          <p>
            Prices are in US dollars and exclude any taxes. A model you bring
            may carry its provider’s own charges. Command and our building tools
            remain Corpora’s. This page is a price list, not a contract: a
            written agreement sets the scope, the delivery date and the terms
            before any work starts.
          </p>
          {order ? (
            <p>
              Orders start by email: <a href={order}>{config.supportEmail}</a>.
            </p>
          ) : null}
        </div>
      </section>
    </>
  );
}
