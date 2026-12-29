import React from "./react.js";
import type { SiteConfig } from "./config.js";
import { report, researchPage } from "../../amp/src/research/report.js";
import { figures } from "./figures.js";
import { pageCopy } from "./page-copy.js";

/** `/research/`: Corpora's research, for researchers, funders and schools.
 * What it says about AMP's studies is AMP's own published account
 * (`amp/src/research/report.ts`), so the two never disagree. */

/** People and groups who work with Corpora on research and have agreed to be
 * named here. A name goes in when its owner says yes, in the words they
 * approved, and not before: a proposal, a talk or an interest is not consent. */
export const collaborators: readonly {
  name: string;
  /** Their role and institution, as they gave it. */
  line: string;
  href?: string;
}[] = [];

type Row = { name: string; line: string; links?: { label: string; href: string }[] };

export function Research({ config }: { config: SiteConfig }) {
  const amp = config.appUrl?.replace(/\/$/, "");
  const groups: { title: string; rows: Row[] }[] = [
    {
      title: "How we work",
      rows: [
        {
          name: "Registered first",
          line: "A study’s question, its measures and its analysis are registered before it starts.",
        },
        {
          name: "Published whatever the result",
          line: "Every study is published, whether or not the result favors what we sell.",
        },
        {
          name: "Open to check",
          line: "Every statement in our reports about what AMP does links to AMP’s public source code at a fixed version. Every statement about learning cites published research.",
        },
        {
          name: "Measured from outside",
          line: "The outcome is a nationally normed test that a learner already takes, not a score of our own.",
        },
      ],
    },
    {
      title: "Published",
      rows: [
        {
          name: report.title,
          line: `${report.series}, ${report.publishedLabel}, ${report.pages} pages. The logic model behind AMP, the published research behind each of its links, the outcomes it predicts and how each will be measured.`,
          links: amp
            ? [
                { label: "Read the report (PDF)", href: `${amp}${report.pdf}` },
                { label: "The research behind AMP", href: `${amp}/research` },
              ]
            : undefined,
        },
      ],
    },
    {
      title: "Studies",
      rows: researchPage.testing.phases.map((phase, index) => ({
        name: phase.name,
        line: `${phase.when}. ${phase.what}`,
        links:
          amp && index === 0
            ? [
                { label: "Join the pilot study", href: `${amp}/research/pilot` },
                { label: "For a school or district", href: `${amp}/schools/study` },
              ]
            : undefined,
      })),
    },
    {
      title: "For researchers",
      rows: [
        {
          name: "Bring a question",
          line: `AMP records every answer a learner gives, across more than ${figures.problemTypes} problem types from counting to precalculus. Tell us what you want to know about how people learn mathematics.`,
        },
        {
          name: "The data",
          line: "Practice records of learners who gave permission, under study IDs, with a codebook: the problem, why it was chosen, the outcome, the seconds taken and the learner’s level at the time. They hold no names, emails, birth dates or account IDs, and come under a short data-use agreement.",
        },
        {
          name: "Write to us",
          line: "Say what you study and what you would measure.",
          links: [{ label: researchPage.contact, href: `mailto:${researchPage.contact}` }],
        },
      ],
    },
    {
      title: "Collaborators",
      rows: collaborators.length
        ? collaborators.map(({ name, line, href }) => ({
            name,
            line,
            links: href ? [{ label: "Their page", href }] : undefined,
          }))
        : [
            {
              name: "Named when they agree",
              line: "Researchers at several universities are working with us on studies and proposals. Each is named here once they have agreed to be.",
            },
          ],
    },
  ];
  const id = (title: string) => `research-${title.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <>
      <div className="company-intro">
        {/* One sentence to a line, at every width. */}
        <h1>
          {pageCopy["/research/"].heading}
          <br />
          {pageCopy["/research/"].emphasis}
        </h1>
        <p className="company-lead">
          What helps people learn, and what makes them want to? We study both
          in our own products, beginning with AMP, where growth on a national
          test can be set against hours of use.
        </p>
      </div>
      {groups.map((group) => (
        <section className="catalogue" key={group.title} aria-labelledby={id(group.title)}>
          <h2 id={id(group.title)}>{group.title}</h2>
          <ul>
            {group.rows.map((row) => (
              <li key={row.name}>
                <h3>{row.name}</h3>
                <p>{row.line}</p>
                {row.links && (
                  <div className="catalogue-links">
                    {row.links.map((link) => (
                      <a key={link.href} href={link.href}>
                        {link.label}
                        <span className="visually-hidden">: {row.name}</span>
                      </a>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section className="company-note">
        <p>
          Corpora develops and sells what it studies, and has a financial
          interest in the results. So each study is registered first, measured
          from outside and published whatever it shows.
        </p>
      </section>
    </>
  );
}
