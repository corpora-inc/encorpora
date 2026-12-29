/** Corpora's look, on every page of the site: ink on white, in one typeface.
 * The ground is neutral so each product's colours, in its pictures and in its
 * band, read as that product's. The values replace AMP's colour roles. */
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
  "--color-shadow": "#0e101424",
  "--color-scrim": "#0e101499",
};

export const companyThemeCss = `:root {\n${Object.entries(
  companyTheme,
)
  .map(([name, value]) => `  ${name}: ${value};`)
  .join("\n")}\n}\n`;

/** The pages that speak for the company and not for one product: their
 * header asks for work with us, where a product's page offers the product. */
export const companyRoute = (route: string) =>
  route === "/" ||
  route === "/apps/" ||
  route === "/corpan/" ||
  route === "/support/" ||
  route === "/404/" ||
  route.startsWith("/legal/");
