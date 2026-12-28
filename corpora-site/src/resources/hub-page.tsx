import React from "../react.js";
import type { SiteConfig } from "../config.js";
import {
  levels,
  levelGuide,
  pathwaysFor,
  workbookFor,
  workbookPath,
  type Resource,
} from "./catalog.js";
import {
  Breadcrumbs,
  ResourceHero,
  LevelPicker,
  LibraryCTA,
} from "./shared.js";

/** The free workbooks, one card for each level. */
export function HubPage({
  page,
  config,
}: {
  page: Extract<Resource, { kind: "hub" }>;
  config: SiteConfig;
}) {
  return (
    <article className="resource-page">
      <Breadcrumbs items={[{ label: page.label }]} />
      <ResourceHero meta={page}>
        <p>{page.description}</p>
      </ResourceHero>
      <LevelPicker />
      <section className="feature-band">
        <p>
          Mixed practice with a complete worked key. The edition date is beside
          each download. For work at one learner’s levels, see{" "}
          <a href="/personalized-workbooks/">personalized workbooks</a>.
        </p>
      </section>
      <div className="level-cards resource-directory">
        {levels.map((level) => (
          <section id={level.slug} key={level.slug} className="level-card">
            <p className="eyebrow">{level.label}</p>
            <h2>
              <a href={workbookPath(level)}>{level.headline}</a>
            </h2>
            <a href={workbookPath(level)} className="cover-link">
              <img
                src={workbookFor(level).preview}
                alt={`Preview of ${level.label.toLowerCase()} practice`}
                width="850"
                height="1100"
                loading="lazy"
              />
            </a>
            <div className="level-card-actions">
              <a href={workbookPath(level)}>Print a free workbook ↗</a>
              <a href={levelGuide(level)}>Explore {level.label} ↗</a>
              {pathwaysFor(level).map((pathway) => (
                <a href={pathway.to} key={pathway.to}>
                  Read: {pathway.label} ↗
                </a>
              ))}
            </div>
          </section>
        ))}
      </div>
      <LibraryCTA config={config} />
    </article>
  );
}
