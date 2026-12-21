import React from "./react.js";
import type { SiteConfig } from "./config.js";

/** Corpora Command: what it is and its list prices. The page exists only when
 * the build configuration carries the price list, so the figures stay out of
 * Git like every other price on this site. */
export const commandPath = "/command/";
export const commandCopy = {
  label: "Corpora Command",
  heading: "Your manuals, taught to mastery.",
  title: "Corpora Command · Your manuals, taught to mastery",
  description:
    "Corpora Command turns your manuals into modules and teaches them to mastery, with every statement tied to its page. See what it does and its list prices.",
  cardLines: ["Corpus", "Module", "Command", "Library"],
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

/** One site's licence for a year: the first tier's rate up to its limit, the
 * lower rate after it, and never less than the site minimum. */
export function siteLicence(prices: CommandPrices, learners: number) {
  const first = Math.min(learners, prices.learnerTierLimit);
  const rest = Math.max(learners - prices.learnerTierLimit, 0);
  return Math.max(first * prices.learnerPerYearMinor + rest * prices.learnerAfterTierMinor, prices.siteMinimumMinor);
}
/** A first order worked from the list: one module and one site for a year. */
export function firstOrder(prices: CommandPrices, pages: number, kind: "open" | "private") {
  const perPage = kind === "open" ? prices.openPerPageMinor : prices.privatePerPageMinor;
  const minimum = kind === "open" ? prices.openMinimumMinor : prices.privateMinimumMinor;
  return Math.max(pages * perPage, minimum) + prices.siteMinimumMinor;
}

export function CommandPage({ config }: { config: SiteConfig }) {
  const prices = config.command;
  if (!prices) throw new Error("The Command page needs its price list");
  const $ = (minor: number) => money(minor, prices.currency);
  const learnersAtMinimum = Math.floor(prices.siteMinimumMinor / prices.learnerPerYearMinor);
  const subject = "Corpora Command order";
  const body = [
    "Organization:",
    "Your role:",
    "The material (title, page count, public or private):",
    "Approximate number of learners and sites:",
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
          Corpora Command turns your manuals into modules and teaches them to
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
          <h2>Corpus, module, Command, library.</h2>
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
              <h3>Module.</h3>
              <p>
                Lessons, examples and questions built from your document ahead
                of time. Each one is checked against the source, and every
                statement is tied to its page. The format is documented.
              </p>
            </div>
          </li>
          <li>
            <span className="step-number">03</span>
            <div>
              <h3>Command.</h3>
              <p>
                The app that runs modules. It keeps each idea open until the
                learner has shown its points, with the manual’s own words
                beside every statement.
              </p>
            </div>
          </li>
          <li>
            <span className="step-number">04</span>
            <div>
              <h3>Library.</h3>
              <p>
                Every module you have, in one place. Open modules in the
                Corpora library come with Command.
              </p>
            </div>
          </li>
        </ol>
      </section>
      <section className="section prose command-prose">
        <h2>Live AI is an option.</h2>
        <p>
          With a model, Command grades a typed answer against the manual’s
          points, and answers a question from cited passages. You choose the
          model. Hosted models work today, and open weights on your own
          servers are in early access. With no model, lessons and closed
          questions work as before, the learner marks a typed answer against
          the stored one, and a free question waits for a model.
        </p>
        <h2>The Sync Hub is being built.</h2>
        <p>
          It will be a database and an API in containers on your own server,
          for sign-in, module delivery, the model key and records, with a view
          for leaders. It is optional: Command runs without it.
        </p>
        <h2>An example.</h2>
        <p>
          The Navy’s Hospital Corpsman manual, the public 2000 edition, as a
          module: 16 chapters, 565 ideas and 4,930 items. Corpora built it from
          the public manual. The Navy has not reviewed or endorsed it.
        </p>
        <h2>Where it stands.</h2>
        <ul>
          <li>
            <strong>Working today:</strong> module building, the Command app in
            a browser, live grading and questions with a model you bring, and
            the example module.
          </li>
          <li>
            <strong>In early access:</strong> open weights on your own
            servers, and the Sync Hub with its view for leaders, which is
            being built.
          </li>
        </ul>
      </section>
      <section className="section" id="prices">
        <div className="section-heading">
          <p className="eyebrow">{prices.listYear} list prices</p>
          <h2>One list, for government and commercial buyers.</h2>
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
              <th scope="row">An open module, from public material</th>
              <td>
                {$(prices.openPerPageMinor)} per source page,{" "}
                {$(prices.openMinimumMinor)} minimum
              </td>
              <td>
                Unlimited rights to your module: use it, change it and share
                it. It also joins the Corpora library, and we may offer it to
                others.
              </td>
            </tr>
            <tr>
              <th scope="row">A private module, from your own material</th>
              <td>
                {$(prices.privatePerPageMinor)} per source page,{" "}
                {$(prices.privateMinimumMinor)} minimum
              </td>
              <td>
                The module, yours alone. We do not reuse it or offer it to
                anyone else.
              </td>
            </tr>
            <tr>
              <th scope="row">A module update</th>
              <td>The same rate, per changed or added source page</td>
              <td>The module rebuilt when your document changes.</td>
            </tr>
            <tr>
              <th scope="row">Corpora Command, per site, per year</th>
              <td>
                {$(prices.learnerPerYearMinor)} per learner for the first{" "}
                {count(prices.learnerTierLimit)} learners, then{" "}
                {$(prices.learnerAfterTierMinor)} for each learner after that.{" "}
                {$(prices.siteMinimumMinor)} minimum, which covers up to{" "}
                {count(learnersAtMinimum)} learners
              </td>
              <td>
                The app, the Sync Hub when it ships, every open module in the
                Corpora library, updates to the software, and support by email
                in US business hours. You run it on your own machines and
                bring your own model, or run with none. Corpora charges no
                usage fees.
              </td>
            </tr>
            <tr>
              <th scope="row">
                Controlled material, air-gapped or accredited installs
              </th>
              <td>Quoted at a fixed price, after a review of your requirements</td>
              <td>
                Built and installed inside your environment. We do not take
                controlled or classified material into our own systems.
              </td>
            </tr>
          </tbody>
        </table>
        <div className="price-examples">
          <p>
            <strong>A site</strong> is one organization at one location,
            running one Sync Hub. A schoolhouse, a unit, a depot, a ship or a
            plant each counts as one. <strong>A learner</strong> is a person
            who opens a module during the licence year, counted once.{" "}
            <strong>Public material</strong> is material anyone may reuse,
            such as a US Government publication approved for public release.
          </p>
          <p>
            <strong>One site for a year.</strong>{" "}
            {[learnersAtMinimum, prices.learnerTierLimit, 1000]
              .filter((n, i, all) => all.indexOf(n) === i)
              .sort((x, y) => x - y)
              .map((n) => `${count(n)} learners: ${$(siteLicence(prices, n))}`)
              .join(". ")}
            .
          </p>
          <p>
            <strong>Two first orders,</strong> each with one site of up to{" "}
            {count(learnersAtMinimum)} learners for a year. With one
            1,000-page public manual: {$(firstOrder(prices, 1000, "open"))}.
            With 300 pages of private material:{" "}
            {$(firstOrder(prices, 300, "private"))}.
          </p>
          <p>
            Prices are in US dollars and exclude any taxes. A model you bring
            may carry its provider’s own charges. Command and our building
            tools remain Corpora’s. This page is a price list, not a contract:
            a written agreement sets the scope, the delivery date and the terms
            before any work starts.
          </p>
          {order ? (
            <p>
              Orders start by email:{" "}
              <a href={order}>{config.supportEmail}</a>.
            </p>
          ) : null}
        </div>
      </section>
    </>
  );
}
