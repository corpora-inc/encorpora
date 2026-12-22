import { FeaturedVideo } from "./video-page.js";
import React from "../react.js";
import type { SiteConfig } from "../config.js";
import { areas, areaOf } from "../../../amp/src/curriculum/areas.js";
import {
  gradePath,
  levels,
  sampleFor,
  skillsFor,
  standardsFor,
  workbookPath,
  type Resource,
} from "./catalog.js";
import {
  appEntry,
  Breadcrumbs,
  LibraryCTA,
  LevelPicker,
  ProblemExample,
  ResourceHero,
  ResourceLinks,
} from "./shared.js";

export function GradePage({
  page,
  config,
}: {
  page: Extract<Resource, { kind: "grade" }>;
  config: SiteConfig;
}) {
  const { level, schoolGrade } = page;
  const prealgebra = page.path === "/courses/pre-algebra/";
  const introduction = schoolGrade
    ? `Grade ${schoolGrade} can mean different courses, depending on earlier work. Choose one below, or try this ${level.label.toLowerCase()} example.`
    : prealgebra
      ? "Pre-algebra brings arithmetic into a connected system: rational numbers, ratios, percentages, expressions and equations."
      : level.introduction;
  return (
    <article className="resource-page">
      <Breadcrumbs
        items={[
          { label: "Math by grade", path: "/grades/" },
          { label: page.label },
        ]}
      />
      <ResourceHero
        meta={page}
        visual={<ProblemExample problem={sampleFor(level)} />}
        actions={
          <>
            <a className="button" href={appEntry(config)}>
              Try this level in AMP <span aria-hidden="true">↗</span>
            </a>
            <a className="text-link" href={workbookPath(level)}>
              Get a free workbook ↓
            </a>
          </>
        }
      >
        <p>{introduction}</p>
      </ResourceHero>
      <LevelPicker current={schoolGrade ? undefined : level.slug} />
      {schoolGrade && (
        <section className="resource-section">
          <p className="eyebrow">A course follows preparation</p>
          <h2>Choose the mathematics that comes next.</h2>
          <div className="level-cards">
            {levels.slice(9).map((course) => (
              <a href={gradePath(course)} key={course.slug}>
                <span className="eyebrow">{course.label}</span>
                <h3>{course.headline}</h3>
                <p>{course.themes.join(" · ")}</p>
                <span className="text-link">Explore the course ↗</span>
              </a>
            ))}
          </div>
        </section>
      )}
      <section className="resource-section split-story">
        <div>
          <p className="eyebrow">The mathematical connection</p>
          <h2>
            {schoolGrade
              ? `${level.label} in focus.`
              : prealgebra
                ? "Give each new symbol a meaning."
                : "Understand how the ideas fit."}
          </h2>
          <p>{level.connection}</p>
        </div>
        <div className="theme-list">
          {level.themes.map((theme, i) => (
            <div key={theme}>
              <span>{String(i + 1).padStart(2, "0")}</span>
              <h3>{theme}</h3>
            </div>
          ))}
        </div>
      </section>
      <FeaturedVideo level={level} />
      <section className="resource-section">
        <h2>The skills.</h2>
        <div className="curriculum-areas">
          {areas.map((area) => {
            const list = skillsFor(level).filter(
              (skill) => areaOf(skill) === area.id,
            );
            return list.length ? (
              <details key={area.id}>
                <summary>
                  {area.title}
                  <span>{list.length} skills</span>
                </summary>
                <ul>
                  {list.map((skill) => (
                    <li key={skill.id}>
                      <a href={`https://amp.corpora.inc/pathways/${skill.id}`}>
                        {skill.title}
                      </a>
                      <p>{skill.description}</p>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null;
          })}
        </div>
        <details className="standards-list">
          <summary>Standards and curriculum connections</summary>
          <ul>
            {standardsFor(level).map((standard) => (
              <li key={standard.id}>
                <a href={standard.sourceUrl}>{standard.id}</a>
                <span>{standard.description}</span>
              </li>
            ))}
          </ul>
        </details>
      </section>
      <section className="resource-section">
        <h2>Read it. Print it. Try it.</h2>
        <ResourceLinks level={level} />
      </section>
      <LibraryCTA config={config} />
    </article>
  );
}
