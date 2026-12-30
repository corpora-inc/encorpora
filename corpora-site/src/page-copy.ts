// Page eyebrows and headings, shared by the rendered pages and their social
// cards so a shared link always previews the heading the reader will see.
export const pageCopy = {
  "/": { label: "Corpora", heading: "Any body of knowledge.", emphasis: "Any way of learning it." },
  "/amp/": { label: "AMP Mathematics", heading: "You put in the time. AMP does the rest." },
  "/corpan/": { label: "Languages", heading: "Every way into a language, in one app." },
  "/apps/": { label: "Products", heading: "Everything we make." },
  "/research/": { label: "Research", heading: "Registered before it starts.", emphasis: "Published whatever the result." },
  "/esa/": { label: "Education funds", heading: "Pay for AMP with education funds." },
  "/parents/": { label: "For parents", heading: "Know what you’re choosing." },
  "/schools/": { label: "Schools and districts", heading: "AMP for your school." },
  "/support/": { label: "Corpora support", heading: "Get help." },
  "/try/": { label: "Try AMP", heading: "Start with free practice." },
  "/samples/": { label: "AMP · Printable sample", heading: "Three problems. Space to think." },
} as const satisfies Record<string, { label: string; heading: string; emphasis?: string }>;
export type CopyRoute = keyof typeof pageCopy;

// Where "Work with us" leads: schools, agencies, researchers and funders write
// to the founder. Help with a product goes to the support address instead.
export const partnerEmail = "skylar@corpora.inc";
