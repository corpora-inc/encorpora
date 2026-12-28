/** Corpora's own look, on the company's pages: ink on white, in one typeface.
 * A product's pages wear that product's look (AMP's green, Corpora Command's
 * navy); the company's ground is neutral so each product's colours read as
 * that product's. The values replace AMP's colour roles on these pages only. */
export const companyTheme: Readonly<Record<string, string>> = {
  "--color-surface": "#ffffff",
  "--color-on-surface": "#0e1014",
  "--color-surface-raised": "#ffffff",
  "--color-on-surface-raised": "#0e1014",
  "--color-surface-sunken": "#f2f3f5",
  "--color-on-surface-sunken": "#0e1014",
  "--color-menu": "#ffffff",
  "--color-on-menu": "#0e1014",
  "--color-primary": "#0e1014",
  "--color-on-primary": "#ffffff",
  "--color-secondary": "#eceef1",
  "--color-on-secondary": "#2e323a",
  "--color-selected": "#0e1014",
  "--color-on-selected": "#ffffff",
  "--color-muted-text": "#555a63",
  "--color-subtle-text": "#555a63",
  "--color-border": "#dcdfe4",
  "--color-border-strong": "#8a909a",
  "--color-focus-ring": "#0e1014",
  "--color-figure-grid": "#dcdfe4",
};

export const companyThemeCss = `:root[data-site-theme="company"] {\n${Object.entries(
  companyTheme,
)
  .map(([name, value]) => `  ${name}: ${value};`)
  .join("\n")}\n}\n`;

/** The pages that speak for the company and not for one product. */
export const companyRoute = (route: string) =>
  route === "/" ||
  route === "/apps/" ||
  route === "/corpan/" ||
  route === "/support/" ||
  route === "/404/" ||
  route.startsWith("/legal/");
