import React from "../react.js";
import type { ReactNode } from "react";
import type { SiteConfig } from "../config.js";
import {
  filmFor,
  levelGuide,
  levels,
  pathwaysFor,
  workbookPath,
  type ResourceMeta,
} from "./catalog.js";
import type { Level } from "./levels.js";

export const appEntry = (config: SiteConfig) => config.appUrl ?? "/try/";
export function Breadcrumbs({
  items,
}: {
  items: { label: string; path?: string }[];
}) {
  return (
    <nav className="breadcrumbs" aria-label="Breadcrumb">
      <a href="/">Home</a>
      {items.map((item, i) => (
        <React.Fragment key={i}>
          <span aria-hidden="true">/</span>
          {item.path ? (
            <a href={item.path}>{item.label}</a>
          ) : (
            <span>{item.label}</span>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}
export function ResourceHero({
  meta,
  children,
  visual,
  actions,
}: {
  meta: ResourceMeta;
  children: ReactNode;
  visual?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className={`resource-hero ${visual ? "with-visual" : ""}`}>
      <div>
        <p className="eyebrow">{meta.label}</p>
        <h1>{meta.title}</h1>
        <div className="article-deck">{children}</div>
        {actions && <div className="actions">{actions}</div>}
      </div>
      {visual && <div className="resource-hero-visual">{visual}</div>}
    </header>
  );
}
/** Each level's free workbook. */
export function LevelPicker({ current }: { current?: string }) {
  return (
    <nav className="level-picker" aria-label="Choose a math level">
      {levels.map((level) => (
        <a
          href={workbookPath(level)}
          aria-current={current === level.slug ? "page" : undefined}
          key={level.slug}
        >
          {level.label}
        </a>
      ))}
    </nav>
  );
}
/** More for a level, on AMP's own site. */
export function ResourceLinks({ level }: { level: Level }) {
  const film = filmFor(level);
  return (
    <div className="resource-links">
      <a href={film.to}>
        <span>Watch a video lesson</span>
        <strong>{film.label}</strong>
        <span aria-hidden="true">↗</span>
      </a>
      <a href={levelGuide(level)}>
        <span>Explore the curriculum</span>
        <strong>{level.label} mathematics</strong>
        <span aria-hidden="true">↗</span>
      </a>
      {pathwaysFor(level).map((pathway) => (
        <a href={pathway.to} key={pathway.to}>
          <span>Read a lesson</span>
          <strong>{pathway.label}</strong>
          <span aria-hidden="true">↗</span>
        </a>
      ))}
    </div>
  );
}
export function LibraryCTA({
  config,
  title = "Try AMP free.",
  text = "A complete math curriculum, from counting to precalculus. No credit card.",
}: {
  config: SiteConfig;
  title?: string;
  text?: string;
}) {
  return (
    <section className="library-cta">
      <div>
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
      <a className="button" href={appEntry(config)}>
        Start <span aria-hidden="true">↗</span>
      </a>
    </section>
  );
}
