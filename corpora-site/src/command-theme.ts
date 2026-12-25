/** Corpora Command's look on its own page: navy ink and one action blue. The
 * values follow Command's theme in `ui/parts/src/themes/command.css`. They
 * replace AMP's color roles on `/command/` alone, in its share card and in the
 * browser's bar; no other page reads them. */
export const commandTheme: Readonly<Record<string, string>> = {
  "--color-surface": "#f6f8fb",
  "--color-on-surface": "#0c2340",
  "--color-surface-raised": "#ffffff",
  "--color-on-surface-raised": "#0c2340",
  "--color-surface-sunken": "#e9eef5",
  "--color-on-surface-sunken": "#0c2340",
  "--color-menu": "#ffffff",
  "--color-on-menu": "#0c2340",
  "--color-primary": "#00308f",
  "--color-on-primary": "#ffffff",
  "--color-secondary": "#e1e9f4",
  "--color-on-secondary": "#012169",
  "--color-selected": "#00308f",
  "--color-on-selected": "#ffffff",
  "--color-muted-text": "#475a70",
  "--color-subtle-text": "#475a70",
  "--color-border": "#c9d4e0",
  "--color-border-strong": "#6b7f95",
  "--color-focus-ring": "#00308f",
  "--color-scrim": "#0a162899",
  "--color-shadow": "#0c234024",
  "--color-figure-grid": "#d5deea",
};

/** The rule that carries the theme: it applies only under the page's mark. */
export const commandThemeCss = `:root[data-site-theme="command"] {\n${Object.entries(
  commandTheme,
)
  .map(([name, value]) => `  ${name}: ${value};`)
  .join("\n")}\n}\n`;
