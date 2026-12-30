/** Corpora's look, on every page of the site: navy ink on cool paper, one
 * action blue, in one typeface. The values are Corpora Command's
 * (`ui/parts/src/themes/command.css`); they replace AMP's colour roles. A
 * product's own colours live in its pictures and in its band on the home page. */
export const companyTheme: Readonly<Record<string, string>> = {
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
  "--color-figure-grid": "#d5deea",
  "--color-shadow": "#0c234024",
  "--color-scrim": "#0a162899",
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
  route === "/research/" ||
  route === "/support/" ||
  route === "/404/" ||
  route.startsWith("/legal/");
