import React from "./react.js";
import type { SiteConfig } from "./config.js";
import { figures } from "./figures.js";
import {
  CommandScreen,
  screenShown,
  type ScreenId,
} from "./command-screens.js";

/** Corpora Command: what it is and its list prices. The page exists only when
 * the build configuration carries the price list, so the figures stay out of
 * Git like every other price on this site. */
export const commandPath = "/command/";
export const commandCopy = {
  label: "Corpora Command",
  heading: "Take command of your corpora.",
  title: "Corpora Command · Take command of your corpora",
  description:
    "Corpora Command builds your manuals into modules that train your people and help them on the job, with every statement cited to its source. See the list prices.",
  cardLines: ["Corpus", "Module", "Training", "On the job"],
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
 * document built into modules. The first year includes pages of each kind, so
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

/** The order link: an email that asks for what a quote needs. */
export const commandOrderLabel = "Ask about an order";
export function commandOrder(config: SiteConfig) {
  if (!config.supportEmail) return undefined;
  const body = [
    "Organization:",
    "Your role:",
    "The material (title, format, page count, public or private):",
    "Approximate number of learners:",
    "Desired start date:",
    "",
    "Please do not send controlled or classified material by email.",
  ].join("\n");
  return `mailto:${config.supportEmail}?subject=${encodeURIComponent("Corpora Command order")}&body=${encodeURIComponent(body)}`;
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
    ? `The first year also includes standard setup and your first modules, built once from up to ${firstPages.join(" and ")}. Work quoted below is priced separately, even inside these pages.`
    : "The first year also includes standard setup.";
  // The first order in one line: the minimum, the learners it covers, and the
  // pages the first year builds. The count is the buyer's own material when
  // the list includes any; with public pages alone, the line says so.
  const firstBuilt = prices.includedPrivatePages
    ? `, your first ${count(prices.includedPrivatePages)} pages built into modules`
    : prices.includedOpenPages
      ? `, your first ${pages(prices.includedOpenPages, "public material")} built into modules`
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
  const order = commandOrder(config);
  const preview = config.mode === "preview";
  // Text takes the whole row when its picture is not on the page.
  const row = (name: string, id: ScreenId) =>
    screenShown(id, preview) ? name : `${name} command-row-alone`;
  return (
    <>
      <div className={row("command-row command-hero", "library")}>
        <div className="page-intro">
          <h1>{commandCopy.heading}</h1>
          <p className="lead">
            Corpora Command builds your corpus into a module you own. The module
            trains your people and helps them on the job, and every statement it
            teaches cites its source.
          </p>
          <div className="actions">
            <a className="button" href="#prices">
              See the prices
            </a>
          </div>
        </div>
        <CommandScreen id="library" preview={preview} first />
      </div>
      <section className="section">
        <div className="section-heading">
          <h2>One module, for training and for the job.</h2>
          <p>
            Your people have to learn what is in the manuals, find it again at
            work, and pass on what experience adds.
          </p>
        </div>
        <ul className="command-columns">
          <li>
            <h3>Your corpus.</h3>
            <p>
              Manuals, rules and procedures, as text PDF with tables and
              figures, HTML, Markdown, XML, or federal regulations from the
              eCFR. Databases, learning-system libraries and APIs are quoted.
            </p>
          </li>
          <li>
            <h3>Your module.</h3>
            <p>
              The manual’s own passages, with knowledge items built from them:
              explanations, examples and questions, each checked against the
              source. The format is open, documented JSON.
            </p>
          </li>
        </ul>
      </section>
      <section className={row("section command-row", "tutor")}>
        <div className="command-points">
          <h2>In training.</h2>
          <ul>
            <li>
              <strong>Lessons.</strong> Explanations and examples. The citation
              on each statement opens the manual’s own words.
            </li>
            <li>
              <strong>Adaptive practice.</strong> Corpora Command
              records the points each learner has shown and chooses what comes next. Practice uses
              recall and spaced review, the two methods rated highest of ten in{" "}
              <a href="https://www.psychologicalscience.org/news/releases/which-study-strategies-make-the-grade.html">
                a 2013 review of learning research
              </a>
              .
            </li>
            <li>
              <strong>Assessments.</strong> Closed questions, and typed answers
              marked against the manual’s points.
            </li>
            <li>
              <strong>The tutor.</strong> Teaches a chapter and answers
              questions, in text or on a live call.
            </li>
            <li>
              <strong>Listen.</strong> Reads a chapter aloud, with questions to
              answer.
            </li>
          </ul>
        </div>
        <CommandScreen id="tutor" preview={preview} />
      </section>
      <section className={row("section command-row", "job")}>
        <div className="command-points">
          <h2>On the job.</h2>
          <ul>
            <li>
              <strong>One question, every manual.</strong> With no network, a
              question searches every module on the device by its words. Corpora
              Command returns the exact passages, grouped by manual, each with its
              edition.
            </li>
            <li>
              <strong>Ask the manual.</strong> With a model, a question gets an
              answer that cites its passages. When the manual holds no answer,
              Corpora Command says so.
            </li>
            <li>
              <strong>Procedures.</strong> Where a module carries a procedure,
              Corpora Command goes through it step by step, each step with its citation.
            </li>
          </ul>
        </div>
        <CommandScreen id="job" preview={preview} />
      </section>
      <section className={row("section command-row", "note")}>
        <div className="command-points">
          <h2>What your people add.</h2>
          <ul>
            <li>
              <strong>Notes.</strong> A technician or an expert writes a note on
              a passage. A reviewer approves the note at the Sync Hub. The note
              then appears under its passage on every joined device, marked as
              not part of the manual. What experienced people write down stays
              with the manual when they move on.
            </li>
            <li>
              <strong>Expert review.</strong> Your experts can rate and comment
              on any knowledge item and, with a model, ask for one item to be
              rewritten from a note.
            </li>
            <li>
              <strong>Sync.</strong> Back at base, a device sends its records
              and notes to the hub and receives the approved notes.
            </li>
            <li>
              <strong>Progress.</strong> Leaders see their people’s progress by
              module and, with a model, ask about it in plain words. Learning
              records carry an ID in place of a name.
            </li>
          </ul>
        </div>
        <CommandScreen id="note" preview={preview} />
      </section>
      <section className="section">
        <div className="section-heading">
          <h2>Corpora Command runs where you work.</h2>
          <p>In a browser, or in the app on a device.</p>
        </div>
        <ul className="command-columns">
          <li>
            <h3>Hosted by Corpora.</h3>
            <p>We run Corpora Command for you. Hosting is quoted.</p>
          </li>
          <li>
            <h3>Self-hosted.</h3>
            <p>
              You run Corpora Command on your own servers. The Sync Hub is optional: a
              database and an API in containers, behind your own sign-in. The
              hub serves modules to browsers, holds the model key and collects
              records.
            </p>
          </li>
          <li>
            <h3>Air-gapped.</h3>
            <p>
              Corpora Command, its modules and an open-weight model can run entirely
              inside your own network. On a device with no network at all,
              it still teaches, tests and finds the passage.
            </p>
          </li>
          <li>
            <h3>Any model, or none.</h3>
            <p>
              Use a frontier model, or open-weight models on your own servers
              through any OpenAI-compatible server. The model marks typed
              answers, answers questions and gives the tutor its answers. With
              no model, lessons and closed questions still work, the learner
              marks a typed answer against the stored one, and a question on the
              job gets the exact passages that match its words.
            </p>
          </li>
          <li>
            <h3>Your other systems.</h3>
            <p>
              A module exports by chapter as SCORM 1.2 and 2004, QTI and Common
              Cartridge packages. A module also runs in SPARC and MoFaCTS, the
              open-source learning system from the University of Memphis.
            </p>
          </li>
        </ul>
      </section>
      <section className="section">
        <div className="section-heading">
          <h2>What Corpora has built.</h2>
          <p>
            Corpora has built more than ten modules from public manuals and
            publications of the Navy, the Army, the Air Force, the FAA, NIST,
            FEMA, OSHA and USCIS:
            more than {figures.commandChapters} chapters and more than{" "}
            {figures.commandItems} knowledge items. One is the Navy’s
            Hospital Corpsman manual, the public 2000 edition: 16 chapters and
            more than 4,900 knowledge items. No agency has reviewed or endorsed
            these modules.
          </p>
        </div>
      </section>
      <section className="section" id="prices">
        <div className="section-heading">
          <h2>
            {prices.listYear} list prices, for government and commercial buyers.
          </h2>
          <p>
            <strong>A first order.</strong> {firstOrderLine}
          </p>
          <p>
            Work particular to one contract, such as integration, authorization
            and special installs, is quoted for that contract.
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
                The app, the Sync Hub, every open module in the Corpora library,
                updates to the software, and support by email in US business
                hours. One license covers every feature, model option and way of
                running it. {included} You run it on your own machines and bring
                your own model, or run with none. On your own machines, Corpora
                charges no usage fees: nothing per answer or per model call.
              </td>
            </tr>
            <tr>
              <th scope="row">More modules, from public material</th>
              <td>{$(prices.openPerPageMinor)} per source page</td>
              <td>
                Unlimited rights to your module: use it, change it and share it.
                It also joins the Corpora library, and we may offer it to
                others.
              </td>
            </tr>
            <tr>
              <th scope="row">More modules, from your own material</th>
              <td>{$(prices.privatePerPageMinor)} per source page</td>
              <td>
                The module, yours alone. We do not reuse it or offer it to
                anyone else.
              </td>
            </tr>
            <tr>
              <th scope="row">A module update</th>
              <td>
                The same per-page rate, for each changed or added source page.
                We agree the count before work starts
              </td>
              <td>
                The module brought to the new edition, when you ask. An update
                compares the two editions, finds the passages that changed and
                rewrites the knowledge items they affect.
              </td>
            </tr>
          </tbody>
        </table>
        <div className="price-examples">
          <p>
            <strong>A learner</strong> is a named person given access to learn
            during the license year, counted once across modules and locations.
            Instructors and leaders are included at no added charge.{" "}
            <strong>The license year</strong> is twelve months from the start
            date on the order. <strong>The organization</strong> is the buyer
            named on the order. Its learners are counted together on that order,
            at every location. <strong>A source page</strong> is a page of the
            document as you supply it. We agree the page count before work
            starts. Pages the first year includes are counted once, and a
            module’s price is charged once. <strong>Public material</strong> is
            material anyone may reuse and adapt, such as a US Government
            publication released to the public without restriction. The modules
            your first year includes carry the same rights as the rows above.
          </p>
          <p>
            <strong>Corpora Command for a year.</strong>{" "}
            {exampleCounts(prices)
              .map((n) => `${count(n)} learners: ${$(licence(prices, n))}`)
              .join(". ")}
            .
          </p>
          <p>
            <strong>Two first orders,</strong> each with standard setup and
            Corpora Command for up to {count(learnersAtMinimum)} learners for a year.{" "}
            {orders.map((o) => `With ${o.what}: ${$(o.total)}.`).join(" ")}
            {limit && orders.every((o) => o.total < limit.amountMinor)
              ? ` Each is under the ${limit.name} of ${$(limit.amountMinor)} (${limit.source}), before any quoted work. Lower limits apply to some purchases, and your contracting office decides which applies.`
              : ""}
          </p>
          <p>
            Prices are in US dollars and exclude any taxes. A model you bring
            may carry its provider’s own charges. Corpora Command and our
            building tools remain Corpora’s. This page is a price list, not a contract: a
            written agreement sets the scope, the delivery date and the terms
            before any work starts.
          </p>
          <a className="button" href={order}>
            {commandOrderLabel}
          </a>
        </div>
      </section>
      <section className="section" id="quoted">
        <div className="section-heading">
          <h2>Work we quote.</h2>
        </div>
        <table className="price-list quoted-list">
          <thead>
            <tr>
              <th scope="col">The work</th>
              <th scope="col">How it is quoted</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">
                Other source formats: databases, learning-system libraries and
                APIs
              </th>
              <td>By the size and scope of the source.</td>
            </tr>
            <tr>
              <th scope="row">Controlled material</th>
              <td>
                At a fixed price, after confirming we can meet its handling
                rules. It is done inside your environment. We do not take
                controlled or classified material into our own systems.
              </td>
            </tr>
            <tr>
              <th scope="row">
                Scanned or messy sources, 3D models or video in a module
              </th>
              <td>At a fixed price, after a review of the material.</td>
            </tr>
            <tr>
              <th scope="row">
                Setup beyond the standard, hosting and a hosted model
              </th>
              <td>
                At a fixed price, after a review of your requirements. What
                raises a first setup: an accredited Government environment, an
                air-gapped install, smart-card sign-in, connections to records
                systems, authorization paperwork, installs at several sites, and
                on-site training. The quote names the work, what is covered and
                for how long, and who obtains any approval.
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </>
  );
}
