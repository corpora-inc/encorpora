import React from "../react.js";
import type { SiteConfig } from "../config.js";
import type { Resource, Workbook } from "./catalog.js";
import {
  Breadcrumbs,
  ResourceHero,
  LevelPicker,
  ResourceLinks,
  LibraryCTA,
  appEntry,
} from "./shared.js";

export function DownloadButtons({ workbook }: { workbook: Workbook }) {
  return (
    <div className="download-options">
      {workbook.files.map((file) => (
        <a
          className="button"
          href={file.url}
          download
          data-resource-action="workbook_download"
          data-resource-level={workbook.grade}
          data-resource-format={file.paper}
          key={file.paper}
        >
          Download {file.paper === "a4" ? "A4" : "US Letter"}
          <span className="download-detail">PDF · {file.pages} pages</span>
        </a>
      ))}
    </div>
  );
}
export function WorkbookPage({
  page,
  config,
}: {
  page: Extract<Resource, { kind: "workbook" }>;
  config: SiteConfig;
}) {
  const { workbook, level } = page;
  const date = new Date(`${workbook.date}T12:00:00Z`).toLocaleDateString(
    "en-US",
    { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" },
  );
  return (
    <article className="resource-page">
      <Breadcrumbs
        items={[
          { label: "Free workbooks", path: "/workbooks/" },
          { label: level.label },
        ]}
      />
      <ResourceHero
        meta={page}
        visual={
          <figure className="paper-preview">
            <img
              src={workbook.preview}
              alt={`${level.label} workbook page showing actual questions and working space`}
              width="850"
              height="1100"
              fetchPriority="high"
            />
            <figcaption>
              Actual page from this edition. The download includes a worked
              answer key.
            </figcaption>
          </figure>
        }
        actions={<DownloadButtons workbook={workbook} />}
      >
        <p>
          Mixed {level.label.toLowerCase()} practice with room to work and
          worked answers. No account or email.
        </p>
        <p className="edition-date">
          Edition: <time dateTime={workbook.date}>{date}</time> · About 45
          minutes
        </p>
      </ResourceHero>
      <LevelPicker current={level.slug} purpose="workbook" />
      <section className="resource-section split-story">
        <div>
          <h2>
            {workbook.problems} problems across {workbook.areas.length} areas.
          </h2>
          <p>
            Print at actual size. Keep the answer key separate until the learner
            has tried the questions.
          </p>
        </div>
        <ul className="topic-list">
          {workbook.topics.map((topic) => (
            <li key={topic}>{topic}</li>
          ))}
        </ul>
      </section>
      <section className="resource-section feature-band">
        <h2>Infinite, personalized workbooks.</h2>
        <p>
          AMP makes workbooks from a learner’s own levels. A free account makes
          five. Paid access makes as many as you want.
        </p>
        <div className="actions">
          <a className="button" href={appEntry(config)}>
            Make a workbook for my learner ↗
          </a>
          <a href="/personalized-workbooks/">See personalized workbooks</a>
        </div>
      </section>
      <section className="resource-section">
        <h2>Keep the ideas connected.</h2>
        <ResourceLinks level={level} />
      </section>
      <LibraryCTA config={config} />
    </article>
  );
}
