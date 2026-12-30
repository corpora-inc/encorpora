/**
 * Every email AMP sends, in one branded layout (founder, 2026-11-17: "We
 * always want a really attractive HTML version of all of the emails we send
 * going forward"). A sender writes its content once, as blocks; `renderEmail`
 * turns the same blocks into the HTML part and the plain-text part, so the two
 * never drift. There are no per-email templates.
 *
 * The HTML is built for mail clients, not browsers: table layout, inline
 * styles, one `<style>` block that only enhances (dark mode, phone padding),
 * no external CSS, no script, no web fonts, and no images: the AMP mark is a
 * table cell with a wave character in it, so opening a mail fetches nothing.
 * The one exception is AMP Weekly's lead picture (`image`), the same file for
 * every reader. Nothing in a mail measures the reader: no tracking pixel, no
 * redirecting links, no analytics parameters. (The weekly's links name the
 * issue, `utm_campaign`, never the reader.)
 */
import { brand, brandTitle } from "../brand.js";
import type { AreaId } from "../curriculum/areas.js";

/** A link the reader acts on: `label` in HTML, the URL itself in plain text. */
export interface EmailLink {
  label: string;
  url: string;
}

/**
 * One piece of an email. In plain text, blocks are separated by a blank line.
 *
 * - A string is a paragraph. A line break stays a line break; URLs and email
 *   addresses in it are linked, the address always shown as text. An empty
 *   string is a blank line in plain text and nothing in HTML.
 * - `button` is the email's main action; `link` is a quieter one. In plain
 *   text each is its `lead` (if any) and the URL, on the next line or, with
 *   `sameLine`, after a space. HTML shows the lead with the control, without
 *   repeating the label (see `leadBefore`).
 * - `code` is a code to type, large and selectable.
 * - `lines` keeps its lines together (an address, a signature).
 * - `list` is a bulleted list; in plain text each item is "- item".
 * - `section` opens a part of a longer email: a rule, a small kicker and a
 *   serif title (optional). In plain text, the kicker in capitals over the
 *   title.
 * - `rows` is a list of named links ("More about AMP"): a bold label, one
 *   line and the link's label. In plain text, "Label: line" and the URL. A
 *   row may have no link, or its label may be the link (`url`).
 * - `image` is one hosted picture across the column, linked where it says.
 *   Its `alt` stands in for it with images off. In plain text, the alt text
 *   and the link.
 * - `links` is one quiet line of links. In plain text, each on its own line.
 * - `stats` is a strip of large numbers, each with a small label and an
 *   optional second line. In plain text, a list of each one's `text`.
 * - `levels` is the level by area as a picture (`EmailLevels`): one bar per
 *   area on a shared grade axis, drawn with table cells so it shows with
 *   images off. In plain text, and to a screen reader, each row's `words`.
 */
export type EmailBlock =
  | string
  | { button: EmailLink; lead?: string; sameLine?: boolean }
  | { link: EmailLink; lead?: string; sameLine?: boolean }
  | { code: string }
  | { lines: readonly string[] }
  | { list: readonly string[] }
  | { section: { kicker: string; title?: string } }
  | { rows: readonly EmailRow[] }
  | { image: EmailImage }
  | { links: readonly EmailLink[]; lead?: string }
  | { stats: readonly EmailStat[] }
  | { levels: EmailLevels };

/** One number in a `stats` strip: "52" over "answers" and "41 right". */
export interface EmailStat {
  value: string;
  label: string;
  note?: string;
  /** The stat in plain text: "52 answers, 41 right". */
  text: string;
}

/**
 * The level by area, as the app's level by area draws it
 * (web features/learners/AreaRows.tsx): each area's likely range as a band
 * in the area's hue and the best guess as a mark, on one grade axis. Every
 * position is a fraction of the axis, 0 to 1; the caller fits the scale.
 */
export interface EmailLevels {
  rows: readonly EmailLevelRow[];
  /** The axis's grade labels, under the bars. */
  ticks: readonly { at: number; label: string }[];
}
export interface EmailLevelRow {
  area: AreaId;
  title: string;
  /** The level in words, at the row's right: "Grade 4". */
  level: string;
  /** A small line under it: "up from Grade 3". */
  note?: string;
  /** The likely range's band. */
  range: readonly [from: number, to: number];
  /** The best guess. */
  at: number;
  /** An earlier level, drawn as a quiet mark. */
  then?: number;
  /** Too few answers behind it: band and mark drawn hollow, as the app
   * draws an estimate. */
  estimated: boolean;
  /** The row in words: the plain text and the screen reader's label. */
  words: string;
}

/** One named link in a `rows` block. */
export interface EmailRow {
  label: string;
  line: string;
  link?: EmailLink;
  /** The label itself goes here, in place of a link after the line. */
  url?: string;
}

/** One hosted picture (`src`, https), and where a click on it goes. */
export interface EmailImage {
  src: string;
  alt: string;
  url: string;
}

/**
 * The opening band of a longer email (the welcome): a kicker, a serif title
 * and a few paragraphs on the brand's deep green, with the email's one button.
 * In plain text the kicker and title are left out (the subject carries them),
 * the paragraphs stay, and the button is its label and URL.
 */
export interface EmailHero {
  kicker: string;
  title: string;
  body: readonly string[];
  button?: EmailLink;
}

export interface EmailContent {
  /** The AMP origin the mail is sent from. The layout loads nothing from it. */
  origin: string;
  subject: string;
  /** A heading above the body, HTML only (the subject already carries it in
   * plain text). Omit when the first paragraph already says it. */
  heading?: string;
  /** An opening band in place of `heading` (see `EmailHero`). */
  hero?: EmailHero;
  /** The inbox preview line. Defaults to the first paragraph. */
  preheader?: string;
  body: readonly EmailBlock[];
  /** Small print under the body: contact, postal address, opt-out. */
  footer?: readonly EmailBlock[];
}

/** What every send path hands its provider: both parts, always. */
export interface Email {
  subject: string;
  html: string;
  text: string;
}

/**
 * The layout's colours, each one an AMP role token from
 * `src/web/ui/tokens.css` (tests/email.test.ts holds them equal). The page is
 * the sunken surface and the card the raised one, as in the app.
 */
export const EMAIL_TOKENS = {
  page: { light: "surface-sunken", dark: "surface" },
  card: { light: "surface-raised", dark: "surface-sunken" },
  ink: { light: "on-surface", dark: "on-surface" },
  muted: { light: "muted-text", dark: "muted-text" },
  border: { light: "border", dark: "border" },
  button: { light: "primary", dark: "primary" },
  onButton: { light: "on-primary", dark: "on-primary" },
  link: { light: "primary", dark: "primary" },
  code: { light: "answer", dark: "answer" },
  codeBorder: { light: "answer-border", dark: "answer-border" },
  // The hero band: deep green in both themes, its kicker a lighter green, and
  // its button the reverse of the band.
  hero: { light: "primary", dark: "success" },
  onHero: { light: "on-primary", dark: "on-success" },
  heroAccent: { light: "secondary", dark: "success-accent" },
  heroButton: { light: "on-primary", dark: "primary" },
  onHeroButton: { light: "primary", dark: "on-primary" },
} as const;
type Role = keyof typeof EMAIL_TOKENS;
export const EMAIL_COLORS: Record<"light" | "dark", Record<Role, string>> = {
  light: {
    page: "#efeee5",
    card: "#f7f6f0",
    ink: "#183e3a",
    muted: "#4c625b",
    border: "#e2e5da",
    button: "#1f5f55",
    onButton: "#fffefa",
    link: "#1f5f55",
    code: "#ffffff",
    codeBorder: "#78887f",
    hero: "#1f5f55",
    onHero: "#fffefa",
    heroAccent: "#e3eee8",
    heroButton: "#fffefa",
    onHeroButton: "#1f5f55",
  },
  dark: {
    page: "#122522",
    card: "#233c36",
    ink: "#e9f0e8",
    muted: "#b6c9bd",
    border: "#365148",
    button: "#8bd1b5",
    onButton: "#102320",
    link: "#8bd1b5",
    code: "#122522",
    codeBorder: "#6f8c80",
    hero: "#1f4630",
    onHero: "#d3f2dd",
    heroAccent: "#91d6ac",
    heroButton: "#8bd1b5",
    onHeroButton: "#102320",
  },
};

/**
 * Each area's hue in the level picture: the app's `[data-strand=<area>]`
 * colour (web theme.css, `AreaRows`), from `src/web/ui/tokens.css`
 * (tests/email.test.ts holds them equal). Literal hex: a mail has no CSS
 * variables.
 */
export const EMAIL_AREA_TOKENS: Record<AreaId, string> = {
  number: "strand-number",
  algebra: "strand-algebra",
  geometry: "strand-geometry",
  measurement: "strand-measurement",
  data: "strand-data",
};
export const EMAIL_AREA_COLORS: Record<
  "light" | "dark",
  Record<AreaId, string>
> = {
  light: {
    number: "#3f6fa8",
    algebra: "#1f5f55",
    geometry: "#3a8569",
    measurement: "#5f8228",
    data: "#2a8080",
  },
  dark: {
    number: "#86ade3",
    algebra: "#8bd1b5",
    geometry: "#83cdac",
    measurement: "#abcb6e",
    data: "#70cccc",
  },
};

/** `a` over `b` at `t` (0 to 1), as CSS `color-mix(in srgb, a t, b)`. */
function mix(a: string, b: string, t: number) {
  const channel = (hex: string, i: number) =>
    parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `#${[0, 1, 2]
    .map((i) =>
      Math.round(channel(a, i) * t + channel(b, i) * (1 - t))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** The level picture's fills in one theme, mixed over the card as the app's
 * bar mixes over its surface (ui/level-range/LevelRange.module.css): the
 * rail a whisper of ink, the band the area's hue at 40%, the mark the hue,
 * an earlier level's mark the muted text at 50%. */
function chartColors(theme: "light" | "dark") {
  const c = EMAIL_COLORS[theme];
  const hues = EMAIL_AREA_COLORS[theme];
  return {
    rail: mix(c.ink, c.card, theme === "light" ? 0.08 : 0.12),
    then: mix(c.muted, c.card, 0.5),
    band: (area: AreaId) => mix(hues[area], c.card, 0.4),
    mark: (area: AreaId) => hues[area],
  };
}

/** The app's type: system sans for reading, the display serif for headings
 * (`--font-display`), and a monospace for codes. */
const SANS =
  "system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const SERIF = "'Iowan Old Style','Palatino Linotype',Palatino,Georgia,serif";
const MONO = "ui-monospace,'SF Mono',Menlo,Consolas,'Courier New',monospace";

/**
 * The AMP mark (`public/favicon.svg`) drawn without an image: Gmail shows no
 * `data:` image or inline SVG, so it is a 36 px cell in the mark's deep green
 * with a tilde in its mint. Each colour is the midpoint of the matching
 * gradient in favicon.svg (tests/email.test.ts holds them equal); they do not
 * change in dark mode, as the mark does not. The tilde is ASCII, so every font
 * has it; Verdana's is the round, even wave closest to the mark's.
 */
export const EMAIL_MARK = {
  ground: "#114c49",
  wave: "#b9f3e0",
  font: "Verdana,'DejaVu Sans',Tahoma,sans-serif",
} as const;

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const escape = (value: string) => value.replace(/[&<>"']/g, (c) => ESCAPES[c]!);

/** A button or link goes to a web page, never a `javascript:` or other URL.
 * (In paragraphs, only web URLs and mail addresses are linked at all.) */
function safeUrl(url: string) {
  const { protocol } = new URL(url);
  if (protocol !== "https:" && protocol !== "http:")
    throw new Error(`Email links must be http(s): ${protocol}`);
  return url;
}

const INLINE =
  /(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)'’”]|[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})/g;

/** Escaped text with its URLs and addresses linked and line breaks kept. */
function rich(text: string, color: string, linkClass = "amp-link") {
  let html = "";
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    const value = match[0];
    html += escape(text.slice(last, match.index));
    const href = value.includes("://") ? value : `mailto:${value}`;
    html += `<a href="${escape(href)}" class="${linkClass}" style="color:${color};text-decoration:underline;word-break:break-word;">${escape(value)}</a>`;
    last = match.index + value.length;
  }
  html += escape(text.slice(last));
  return html.replace(/\n/g, "<br>");
}

const PARAGRAPH = `margin:0 0 16px;font-family:${SANS};font-size:16px;line-height:1.6;`;

function textOf(block: EmailBlock): string {
  if (typeof block === "string") return block;
  if ("button" in block || "link" in block) {
    const { url } = "button" in block ? block.button : block.link;
    return block.lead
      ? `${block.lead}${block.sameLine ? " " : "\n"}${url}`
      : url;
  }
  if ("code" in block) return block.code;
  if ("lines" in block) return block.lines.join("\n");
  if ("section" in block)
    return [block.section.kicker.toUpperCase(), block.section.title]
      .filter(Boolean)
      .join("\n");
  if ("rows" in block)
    return block.rows
      .map(
        ({ label, line, link, url }) =>
          `${label}: ${line}${(url ?? link?.url) ? `\n${url ?? link!.url}` : ""}`,
      )
      .join("\n\n");
  if ("image" in block) return `${block.image.alt}\n${block.image.url}`;
  if ("links" in block)
    return [
      ...(block.lead ? [block.lead] : []),
      ...block.links.map(({ label, url }) => `${label}: ${url}`),
    ].join("\n");
  if ("stats" in block)
    return block.stats.map(({ text }) => `- ${text}`).join("\n\n");
  if ("levels" in block)
    return block.levels.rows.map(({ words }) => `- ${words}`).join("\n\n");
  return block.list.map((item) => `- ${item}`).join("\n\n");
}

/** The hero's plain text: its paragraphs, then the button's label and URL. */
function heroText(hero: EmailHero): string[] {
  return [
    ...hero.body,
    ...(hero.button ? [`${hero.button.label}:\n${hero.button.url}`] : []),
  ];
}

const KICKER = `margin:0 0 8px;font-family:${SANS};font-size:12px;line-height:16px;letter-spacing:2px;text-transform:uppercase;font-weight:600;`;

/** The last two words held together, so a hero line never ends on one. */
const noWidow = (html: string) => html.replace(/ (\S+)$/, "&nbsp;$1");

/** The hero band, its own row above the card. */
function heroHtml(hero: EmailHero): string {
  const c = EMAIL_COLORS.light;
  const button = hero.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 8px;border-collapse:separate;"><tr><td class="amp-hero-button" align="center" bgcolor="${c.heroButton}" style="border-radius:10px;background-color:${c.heroButton};mso-padding-alt:14px 24px;"><a href="${escape(safeUrl(hero.button.url))}" class="amp-on-hero-button" style="display:inline-block;padding:14px 24px;font-family:${SANS};font-size:16px;font-weight:600;line-height:20px;color:${c.onHeroButton};text-decoration:none;border-radius:10px;">${escape(hero.button.label)}</a></td></tr></table>`
    : "";
  return `<tr><td class="amp-hero amp-hero-pad" bgcolor="${c.hero}" style="padding:32px 32px 28px;background-color:${c.hero};border-radius:16px 16px 0 0;word-break:break-word;overflow-wrap:anywhere;">
<p class="amp-hero-accent" style="${KICKER}color:${c.heroAccent};">${escape(hero.kicker)}</p>
<h1 class="amp-on-hero" style="margin:0 0 16px;font-family:${SERIF};font-size:30px;line-height:1.2;font-weight:600;color:${c.onHero};">${escape(hero.title)}</h1>
${hero.body.map((text) => `<p class="amp-on-hero" style="${PARAGRAPH}color:${c.onHero};">${noWidow(escape(text)).replace(/\n/g, "<br>")}</p>`).join("\n")}
${button}
</td></tr>`;
}

/** What HTML shows of a lead: nothing when it only repeats the label
 * ("Sign in:" above "Sign in"), and without the label when it ends with it
 * ("... Stop optional emails:" before the "Stop optional emails" link). */
function leadBefore(lead: string | undefined, label: string) {
  const bare = (lead ?? "").replace(/[\s:]+$/, "");
  return bare.toLowerCase().endsWith(label.toLowerCase())
    ? bare.slice(0, bare.length - label.length)
    : (lead ?? "");
}

function htmlOf(block: EmailBlock, small: boolean, first = false): string {
  const c = EMAIL_COLORS.light;
  const ink = small ? "amp-muted" : "amp-ink";
  const color = small ? c.muted : c.ink;
  const size = small ? "font-size:13px;line-height:1.55;" : "";
  const p = (inner: string) =>
    `<p class="${ink}" style="${PARAGRAPH}${size}color:${color};">${inner}</p>`;
  if (block === "") return "";
  if (typeof block === "string") return p(rich(block, c.link));
  if ("button" in block) {
    const { label, url } = block.button;
    const href = escape(safeUrl(url));
    const lead = leadBefore(block.lead, label).trim();
    return `${lead ? p(rich(lead, c.link)) : ""}<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;border-collapse:separate;"><tr><td class="amp-button" align="center" bgcolor="${c.button}" style="border-radius:10px;background-color:${c.button};mso-padding-alt:14px 24px;"><a href="${href}" class="amp-on-button" style="display:inline-block;padding:14px 24px;font-family:${SANS};font-size:16px;font-weight:600;line-height:20px;color:${c.onButton};text-decoration:none;border-radius:10px;">${escape(label)}</a></td></tr></table>`;
  }
  if ("link" in block) {
    const { label, url } = block.link;
    const href = escape(safeUrl(url));
    const anchor = `<a href="${href}" class="amp-link" style="color:${c.link};font-weight:600;text-decoration:underline;">${escape(label)}</a>`;
    const lead = leadBefore(block.lead, label);
    // A lead that ended with the label runs into the link; any other sits
    // above it.
    return p(
      !lead.trim()
        ? anchor
        : lead === block.lead
          ? `${rich(lead, c.link)}<br>${anchor}`
          : `${rich(lead, c.link)}${anchor}`,
    );
  }
  if ("code" in block)
    return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;border-collapse:separate;"><tr><td class="amp-code" style="padding:14px 22px;border:1px solid ${c.codeBorder};border-radius:12px;background-color:${c.code};"><span class="amp-ink" style="font-family:${MONO};font-size:34px;line-height:40px;font-weight:600;letter-spacing:6px;color:${c.ink};-webkit-user-select:all;user-select:all;">${escape(block.code)}</span></td></tr></table>`;
  if ("lines" in block) return p(rich(block.lines.join("\n"), c.link));
  if ("section" in block)
    // The first section needs no rule: the card's top edge is one.
    return `${first ? "" : `<div class="amp-rule" style="height:0;margin:8px 0 24px;border-top:1px solid ${c.border};font-size:0;line-height:0;">&nbsp;</div>\n`}<p class="amp-link" style="${KICKER}color:${c.link};${block.section.title ? "" : "margin-bottom:12px;"}">${escape(block.section.kicker)}</p>${block.section.title ? `\n<h2 class="amp-ink" style="margin:0 0 12px;font-family:${SERIF};font-size:22px;line-height:1.3;font-weight:600;color:${c.ink};">${escape(block.section.title)}</h2>` : ""}`;
  if ("rows" in block)
    return block.rows
      .map(({ label, line, link, url }) =>
        url
          ? `<p class="amp-ink" style="margin:0 0 14px;font-family:${SANS};font-size:15px;line-height:1.55;color:${c.ink};"><a href="${escape(safeUrl(url))}" class="amp-link" style="color:${c.link};font-weight:600;text-decoration:underline;">${escape(label)}</a><br>${escape(line)}</p>`
          : `<p class="amp-ink" style="margin:0 0 14px;font-family:${SANS};font-size:15px;line-height:1.55;color:${c.ink};"><strong>${escape(label)}</strong> &middot; ${escape(line)}${link ? ` <a href="${escape(safeUrl(link.url))}" class="amp-link" style="color:${c.link};font-weight:600;text-decoration:underline;white-space:nowrap;">${escape(link.label)}</a>` : ""}</p>`,
      )
      .join("\n");
  if ("image" in block) {
    const { src, alt, url } = block.image;
    if (new URL(src).protocol !== "https:")
      throw new Error("An email's image must be https");
    // Its size in the column (600 less the card's padding and border); the
    // file itself is twice that or more, for sharp screens.
    return `<p style="margin:0 0 24px;font-family:${SANS};font-size:16px;line-height:1.5;"><a href="${escape(safeUrl(url))}" class="amp-link" style="color:${c.link};font-weight:600;"><img src="${escape(src)}" width="534" alt="${escape(alt)}" style="display:block;width:100%;max-width:534px;height:auto;border:0;border-radius:12px;"></a></p>`;
  }
  if ("links" in block)
    return p(
      `${block.lead ? `${rich(block.lead, c.link)}<br>` : ""}${block.links
        .map(
          ({ label, url }) =>
            `<a href="${escape(safeUrl(url))}" class="amp-link" style="color:${c.link};font-weight:600;text-decoration:underline;white-space:nowrap;">${escape(label)}</a>`,
        )
        .join(" &nbsp; ")}`,
    );
  if ("stats" in block) return statsHtml(block.stats);
  if ("levels" in block) return levelsHtml(block.levels);
  return `<ul class="${ink}" style="margin:0 0 16px;padding:0 0 0 22px;font-family:${SANS};font-size:${small ? 13 : 16}px;line-height:1.6;color:${color};">${block.list
    .map((item) => `<li style="margin:0 0 8px;">${rich(item, c.link)}</li>`)
    .join("")}</ul>`;
}

/** The stats strip: one cell per number, its label and note under it. */
function statsHtml(stats: readonly EmailStat[]): string {
  const c = EMAIL_COLORS.light;
  const width = `${Math.floor(100 / stats.length)}%`;
  const cells = stats
    .map(
      ({ value, label, note }, i) =>
        `<td width="${width}" valign="top" style="width:${width};padding:0 ${i === stats.length - 1 ? 0 : 12}px 0 0;vertical-align:top;"><p class="amp-ink" style="margin:0;font-family:${SERIF};font-size:32px;line-height:38px;font-weight:600;color:${c.ink};">${escape(value)}</p><p class="amp-ink" style="margin:2px 0 0;font-family:${SANS};font-size:14px;line-height:19px;color:${c.ink};">${escape(label)}</p>${note ? `<p class="amp-muted" style="margin:0;font-family:${SANS};font-size:13px;line-height:18px;color:${c.muted};">${escape(note)}</p>` : ""}</td>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:4px 0 20px;border-collapse:separate;"><tr>${cells}</tr></table>`;
}

/** The best guess's mark, as a share of the axis: about 8 px at 320 and
 * 16 px at 600, the app's dot. Never past an end. */
const MARK = 0.03;
const markAt = (at: number) => {
  const from = Math.min(1 - MARK, Math.max(0, at - MARK / 2));
  return [from, from + MARK] as const;
};
const pct = (share: number) => `${(share * 100).toFixed(2)}%`;
/** A cell exactly `px` tall in every client, Outlook's line box included. */
const tall = (px: number) =>
  `height:${px}px;font-size:1px;line-height:${px}px;mso-line-height-rule:exactly;`;

type Fill = "none" | "rail" | "band" | "mark" | "then";

/** One area's bar: three rows of cells over one set of columns. The middle
 * row is the rail with the band; the marks run through all three, so they
 * stand above and below the rail as the app's dot does. */
function levelBar(row: EmailLevelRow): string {
  const k = chartColors("light");
  const c = EMAIL_COLORS.light;
  const a = row.area;
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  const [from, to] = [clamp(row.range[0]), clamp(row.range[1])];
  const mark = markAt(row.at);
  const then = row.then === undefined ? null : markAt(row.then);
  const inside = (x: number, [lo, hi]: readonly [number, number]) =>
    x > lo && x < hi;
  const cuts = [
    ...new Set(
      [0, 1, from, to, ...mark, ...(then ?? [])].map(
        (x) => Math.round(clamp(x) * 10_000) / 10_000,
      ),
    ),
  ].sort((x, y) => x - y);
  const columns: { width: number; fill: Fill }[] = [];
  for (let i = 1; i < cuts.length; i++) {
    const width = cuts[i]! - cuts[i - 1]!;
    if (width < 0.0005) continue;
    const mid = (cuts[i]! + cuts[i - 1]!) / 2;
    const fill: Fill = inside(mid, mark)
      ? "mark"
      : then && inside(mid, then)
        ? "then"
        : inside(mid, [from, to])
          ? "band"
          : "rail";
    const last = columns.at(-1);
    if (last && last.fill === fill && fill !== "band") last.width += width;
    else columns.push({ width, fill });
  }
  // Whole hundredths of a percent that add up to exactly 100%.
  let used = 0;
  const widths = columns.map(({ width }, i) => {
    const share =
      i === columns.length - 1 ? 1 - used : Math.round(width * 10_000) / 10_000;
    used += share;
    return pct(share);
  });
  const hollow = row.estimated;
  const edge = `2px solid ${k.mark(a)}`;
  const last = columns.length - 1;
  const firstBand = columns.findIndex(({ fill }) => fill === "band");
  const lastBand =
    columns.length -
    1 -
    [...columns].reverse().findIndex(({ fill }) => fill === "band");
  // The middle row: every column, with its width.
  const middle = columns
    .map(({ fill }, i) => {
      const round =
        i === 0 && i === last
          ? "border-radius:5px;"
          : i === 0
            ? "border-radius:5px 0 0 5px;"
            : i === last
              ? "border-radius:0 5px 5px 0;"
              : "";
      const w = `width="${widths[i]}"`;
      const ws = `width:${widths[i]};`;
      if (fill === "rail" || fill === "then")
        return `<td ${w} class="amp-c-${fill}" bgcolor="${k[fill]}" style="${ws}${tall(10)}background-color:${k[fill]};${round}">&nbsp;</td>`;
      if (fill === "band")
        return hollow
          ? `<td ${w} class="amp-c-dash-${a}" bgcolor="${c.card}" style="${ws}${tall(6)}background-color:${c.card};border-top:2px dashed ${k.mark(a)};border-bottom:2px dashed ${k.mark(a)};${i === firstBand ? `border-left:2px solid ${k.mark(a)};` : ""}${i === lastBand ? `border-right:2px solid ${k.mark(a)};` : ""}">&nbsp;</td>`
          : `<td ${w} class="amp-c-band-${a}" bgcolor="${k.band(a)}" style="${ws}${tall(10)}background-color:${k.band(a)};${round}">&nbsp;</td>`;
      return hollow
        ? `<td ${w} class="amp-c-hollow-${a}" bgcolor="${c.card}" style="${ws}${tall(10)}background-color:${c.card};border-left:${edge};border-right:${edge};">&nbsp;</td>`
        : `<td ${w} class="amp-c-mark-${a}" bgcolor="${k.mark(a)}" style="${ws}${tall(10)}background-color:${k.mark(a)};">&nbsp;</td>`;
    })
    .join("");
  // The rows above and below: the marks' ends, the rest one empty cell.
  const cap = (top: boolean) => {
    const cells: string[] = [];
    let empty = 0;
    const flush = () => {
      if (empty)
        cells.push(
          `<td${empty > 1 ? ` colspan="${empty}"` : ""} style="${tall(4)}">&nbsp;</td>`,
        );
      empty = 0;
    };
    for (const { fill } of columns) {
      if (fill !== "mark" && fill !== "then") {
        empty += 1;
        continue;
      }
      flush();
      const round = top
        ? "border-radius:4px 4px 0 0;"
        : "border-radius:0 0 4px 4px;";
      if (fill === "then")
        cells.push(
          `<td class="amp-c-then" bgcolor="${k.then}" style="${tall(4)}background-color:${k.then};${round}">&nbsp;</td>`,
        );
      else if (hollow)
        cells.push(
          `<td class="amp-c-hollow-${a}" bgcolor="${c.card}" style="${tall(2)}background-color:${c.card};border-left:${edge};border-right:${edge};${top ? `border-top:${edge};` : `border-bottom:${edge};`}${round}">&nbsp;</td>`,
        );
      else
        cells.push(
          `<td class="amp-c-mark-${a}" bgcolor="${k.mark(a)}" style="${tall(4)}background-color:${k.mark(a)};${round}">&nbsp;</td>`,
        );
    }
    flush();
    return `<tr>${cells.join("")}</tr>`;
  };
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:separate;">${cap(true)}<tr>${middle}</tr>${cap(false)}</table>`;
}

/** The grade labels under the bars: each centred on its grade in a cell
 * of its own, the ends held to the edges, empty cells between. */
function levelAxis(ticks: EmailLevels["ticks"]): string {
  const c = EMAIL_COLORS.light;
  const sorted = [...ticks].sort((x, y) => x.at - y.at);
  const cells: { from: number; to: number; label?: string; align?: string }[] =
    [];
  let at = 0;
  sorted.forEach(({ at: p, label }, i) => {
    const gaps = [sorted[i - 1], sorted[i + 1]]
      .filter((t) => t !== undefined)
      .map((t) => Math.abs(t.at - p));
    const half = Math.min(0.12, ...gaps.map((g) => g / 2));
    const align = p <= 0.001 ? "left" : p >= 0.999 ? "right" : "center";
    const from = align === "left" ? 0 : align === "right" ? 1 - half : p - half;
    const to = align === "left" ? half : align === "right" ? 1 : p + half;
    if (from > at + 0.0005) cells.push({ from: at, to: from });
    cells.push({ from, to, label, align });
    at = to;
  });
  if (at < 0.9995) cells.push({ from: at, to: 1 });
  let used = 0;
  return `<table role="presentation" aria-hidden="true" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 20px;border-collapse:separate;"><tr>${cells
    .map(({ from, to, label, align }, i) => {
      const share =
        i === cells.length - 1
          ? 1 - used
          : Math.round((to - from) * 10_000) / 10_000;
      used += share;
      const w = pct(share);
      return label === undefined
        ? `<td width="${w}" style="width:${w};font-size:1px;line-height:1px;">&nbsp;</td>`
        : `<td width="${w}" align="${align}" class="amp-muted" style="width:${w};padding:0;font-family:${SANS};font-size:12px;line-height:16px;font-weight:600;color:${c.muted};text-align:${align};white-space:nowrap;">${escape(label)}</td>`;
    })
    .join("")}</tr></table>`;
}

/** The level by area: a row per area (its name, its level in words, its
 * bar), then the axis. Each row reads to a screen reader as its words. */
function levelsHtml({ rows, ticks }: EmailLevels): string {
  const c = EMAIL_COLORS.light;
  const head = `font-family:${SANS};font-size:15px;line-height:20px;font-weight:600;color:${c.ink};vertical-align:top;`;
  return `${rows
    .map(
      (row) =>
        `<table role="img" aria-label="${escape(row.words)}" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 12px;border-collapse:separate;"><tr><td class="amp-ink" style="padding:0 12px 4px 0;${head}">${escape(row.title)}</td><td class="amp-ink" align="right" style="padding:0 0 4px;${head}text-align:right;white-space:nowrap;">${escape(row.level)}${row.note ? `<br><span class="amp-muted" style="font-size:12px;line-height:16px;font-weight:400;color:${c.muted};">${escape(row.note)}</span>` : ""}</td></tr><tr><td colspan="2" style="padding:0;">${levelBar(row)}</td></tr></table>`,
    )
    .join("\n")}\n${levelAxis(ticks)}`;
}

/** The level picture's dark fills, for the areas a mail draws, the same
 * three ways `styleSheet` reaches dark mode. Only a mail with a picture
 * carries them, so every other mail's bytes are unchanged. */
function chartSheet(areas: readonly AreaId[]) {
  const d = EMAIL_COLORS.dark;
  const k = chartColors("dark");
  const fills: [string, string][] = [
    [".amp-c-rail", k.rail],
    [".amp-c-then", k.then],
    ...areas.flatMap((a): [string, string][] => [
      [`.amp-c-band-${a}`, k.band(a)],
      [`.amp-c-mark-${a}`, k.mark(a)],
      [`.amp-c-dash-${a}`, d.card],
      [`.amp-c-hollow-${a}`, d.card],
    ]),
  ];
  const edges = areas.map(
    (a) =>
      `.amp-c-dash-${a},.amp-c-hollow-${a}{border-color:${k.mark(a)}!important;}`,
  );
  const dark = fills
    .map(([cls, fill]) => `${cls}{background-color:${fill}!important;}`)
    .join("");
  return [
    `@media (prefers-color-scheme:dark){${dark}${edges.join("")}}`,
    edges.map((rule) => `[data-ogsc] ${rule}`).join(""),
    fills
      .map(
        ([cls, fill]) =>
          `[data-ogsb] ${cls}{background-color:${fill}!important;}`,
      )
      .join(""),
  ].join("\n");
}

/** Dark mode where the client honours it (Apple Mail, iOS Mail, Outlook for
 * Mac); Outlook.com marks its dark mode with `data-ogsc`/`data-ogsb`. Clients
 * that invert colours themselves (the Gmail app) get a layout whose every
 * colour is a solid fill, which inverts cleanly. Phone padding for clients
 * that read media queries: the gutter, the card and the mail app's own margin
 * add up, so the first two stay thin there. */
function styleSheet(extra: string) {
  const d = EMAIL_COLORS.dark;
  const dark = (prefix: string) =>
    [
      `${prefix}.amp-page{background-color:${d.page}!important;}`,
      `${prefix}.amp-card{background-color:${d.card}!important;border-color:${d.border}!important;}`,
      `${prefix}.amp-ink{color:${d.ink}!important;}`,
      `${prefix}.amp-muted{color:${d.muted}!important;}`,
      `${prefix}.amp-link{color:${d.link}!important;}`,
      `${prefix}.amp-button{background-color:${d.button}!important;}`,
      `${prefix}.amp-on-button{color:${d.onButton}!important;}`,
      `${prefix}.amp-code{background-color:${d.code}!important;border-color:${d.codeBorder}!important;}`,
      `${prefix}.amp-rule{border-color:${d.border}!important;}`,
      `${prefix}.amp-hero{background-color:${d.hero}!important;}`,
      `${prefix}.amp-on-hero{color:${d.onHero}!important;}`,
      `${prefix}.amp-hero-accent{color:${d.heroAccent}!important;}`,
      `${prefix}.amp-hero-button{background-color:${d.heroButton}!important;}`,
      `${prefix}.amp-on-hero-button{color:${d.onHeroButton}!important;}`,
    ].join("");
  return [
    ":root{color-scheme:light dark;supported-color-schemes:light dark;}",
    "body{margin:0!important;padding:0!important;width:100%!important;}",
    "a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important;}",
    `@media (prefers-color-scheme:dark){${dark("")}}`,
    dark("[data-ogsc] ").replace(/background-color:[^!]+!important;/g, ""),
    `[data-ogsb] .amp-page{background-color:${d.page}!important;}[data-ogsb] .amp-card{background-color:${d.card}!important;}[data-ogsb] .amp-button{background-color:${d.button}!important;}[data-ogsb] .amp-code{background-color:${d.code}!important;}[data-ogsb] .amp-hero{background-color:${d.hero}!important;}[data-ogsb] .amp-hero-button{background-color:${d.heroButton}!important;}`,
    "@media (max-width:480px){.amp-gutter{padding:12px 4px!important;}.amp-inner{padding:20px 16px 4px!important;}.amp-hero-pad{padding:24px 16px 20px!important;}}",
    ...(extra ? [extra] : []),
  ].join("\n");
}

/** Both parts of an email from one content. */
export function renderEmail(content: EmailContent): Email {
  const { subject, heading, hero, body, footer = [] } = content;
  if (/[\r\n]/.test(subject)) throw new Error("Email subject has a line break");
  if (hero && heading) throw new Error("An email has a hero or a heading");
  const c = EMAIL_COLORS.light;
  // The areas any level picture draws, for its dark fills.
  const pictures = body.flatMap((block) =>
    typeof block === "object" && "levels" in block ? [block.levels] : [],
  );
  const charted = [
    ...new Set(pictures.flatMap(({ rows }) => rows.map(({ area }) => area))),
  ];
  const preheader = (
    content.preheader ??
    hero?.body[0] ??
    body.find((block): block is string => typeof block === "string") ??
    ""
  )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
  const text = [
    ...(hero ? heroText(hero) : []),
    ...[...body, ...footer].map(textOf),
  ].join("\n\n");
  const html = `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escape(subject)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>
${styleSheet(pictures.length ? chartSheet(charted) : "")}
</style>
</head>
<body class="amp-page" style="margin:0;padding:0;width:100%;background-color:${c.page};-webkit-text-size-adjust:100%;text-size-adjust:100%;">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;">${escape(preheader)}${"&#8199;&#65279;&#847; ".repeat(40)}</div>
<table role="presentation" class="amp-page" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${c.page}" style="width:100%;background-color:${c.page};">
<tr><td class="amp-gutter" align="center" style="padding:32px 8px;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
<tr><td style="padding:0 4px 16px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td aria-hidden="true" style="padding:0 12px 0 0;vertical-align:middle;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="36" align="center" bgcolor="${EMAIL_MARK.ground}" style="width:36px;height:32px;padding:0 0 4px;background-color:${EMAIL_MARK.ground};border-radius:9px;font-family:${EMAIL_MARK.font};font-size:42px;line-height:32px;mso-line-height-rule:exactly;font-weight:400;color:${EMAIL_MARK.wave};text-align:center;vertical-align:middle;">~</td></tr></table></td>
<td class="amp-ink" style="vertical-align:middle;font-family:${SERIF};font-size:19px;line-height:24px;color:${c.ink};">${escape(brand.expansion)}</td>
</tr></table>
</td></tr>
${hero ? `${heroHtml(hero)}\n` : ""}<tr><td class="amp-card amp-inner" bgcolor="${c.card}" style="padding:32px 32px 16px;background-color:${c.card};border:1px solid ${c.border};${hero ? "border-top:0;border-radius:0 0 16px 16px;" : "border-radius:16px;"}word-break:break-word;overflow-wrap:anywhere;">
${heading ? `<h1 class="amp-ink" style="margin:0 0 16px;font-family:${SERIF};font-size:26px;line-height:1.25;font-weight:600;color:${c.ink};">${escape(heading)}</h1>\n` : ""}${body.map((block, i) => htmlOf(block, false, i === 0)).join("\n")}
</td></tr>
${
  footer.length
    ? `<tr><td style="padding:24px 4px 0;word-break:break-word;overflow-wrap:anywhere;">
${footer.map((block) => htmlOf(block, true)).join("\n")}
</td></tr>`
    : ""
}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>
`;
  return { subject, html, text };
}

/** An email with its HTML part removed: what a delivery retry resends when its
 * first attempt was made before AMP's mail carried HTML. */
export type TextOnlyRetry<M extends Email> = Omit<M, "html"> & {
  html?: undefined;
};

/**
 * The payload a delivery attempt must send. A provider idempotency key is
 * bound to the payload it was first used with, and the provider refuses a
 * changed one, so an outbox row first dispatched before this mail carried
 * HTML (an ambiguous attempt from before the 2026-11-17 deploy) resends its
 * text-only payload. `boundTo` says whether a payload is the row's recorded
 * binding. New rows always send both parts.
 */
export function retryPayload<M extends Email>(
  mail: M,
  boundTo: (payload: M | TextOnlyRetry<M>) => boolean,
): M | TextOnlyRetry<M> {
  const { html: _html, ...textOnly } = mail;
  return !boundTo(mail) && boundTo(textOnly) ? textOnly : mail;
}

/**
 * Account mail (sign-in, invitations, school requests): the content with the
 * product's name as its quiet footer, as account mail has always ended.
 */
export function accountEmail(
  origin: string,
  content: Omit<EmailContent, "origin" | "footer">,
): Email {
  return renderEmail({ ...content, origin, footer: [brandTitle] });
}

/** One-link account mail: the text (blank-line separated paragraphs), then
 * its link as a button named `action` ("Accept invitation"). */
export interface LinkedMessage {
  subject: string;
  text: string;
  url: string;
  action: string;
}

/** The account mail path for one-link mail (src/server/accounts.ts). */
export type AccountMail = (to: string, message: LinkedMessage) => Promise<void>;

/** One-link account mail: the text's paragraphs, then its link as a button.
 * The plain text is the text, the link and the product's name, as account
 * mail has always been. */
export function linkedEmail(origin: string, message: LinkedMessage): Email {
  return accountEmail(origin, {
    subject: message.subject,
    body: [
      ...message.text.split(/\n{2,}/),
      { button: { label: message.action, url: message.url } },
    ],
  });
}

/** Refuses a payload missing either part. Every account send passes it. */
export function deliverable<M extends Email>(mail: M): M {
  if (!mail.text.trim() || !mail.html.startsWith("<!doctype html>"))
    throw new Error("An email needs both its HTML and plain-text parts");
  return mail;
}

/**
 * The sign-up code email: the code large and selectable, no link needed.
 * `expiresInMinutes` says how long it lasts when the sender knows. Send it
 * through the account mail path: `send(email, signUpCodeEmail({...}))`.
 */
export function signUpCodeEmail(input: {
  code: string;
  origin: string;
  expiresInMinutes?: number;
}): Email {
  if (!/^\d{6}$/.test(input.code))
    throw new Error("A sign-up code is six digits");
  const expires = input.expiresInMinutes
    ? ` It expires in ${input.expiresInMinutes} minutes.`
    : "";
  return accountEmail(input.origin, {
    subject: `${input.code} is your ${brand.name} sign-up code`,
    heading: "Your sign-up code",
    preheader: `Enter ${input.code} to finish signing up for ${brand.name}.`,
    body: [
      `Enter this code to finish signing up for ${brand.name}.`,
      { code: input.code },
      `If you did not ask for it, ignore this email.${expires}`,
    ],
  });
}
