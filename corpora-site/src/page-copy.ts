// Page eyebrows and headings, shared by the rendered pages and their social
// cards so a shared link always previews the heading the reader will see.
export const pageCopy = {
  "/": { label: "Corpora", heading: "Learning software", emphasis: "built from a body of knowledge." },
  "/amp/": { label: "AMP Mathematics", heading: "You put in the time. AMP does the rest." },
  "/corpan/": { label: "Languages", heading: "Learn languages from real sentences." },
  "/apps/": { label: "Apps", heading: "Our apps." },
  "/esa/": { label: "Education funds", heading: "Pay for AMP with education funds." },
  "/parents/": { label: "For parents", heading: "Know what you’re choosing." },
  "/schools/": { label: "Schools and districts", heading: "AMP for your school." },
  "/support/": { label: "Corpora support", heading: "Get help." },
  "/try/": { label: "Try AMP", heading: "Start with free practice." },
  "/samples/": { label: "AMP · Printable sample", heading: "Three problems. Space to think." },
} as const satisfies Record<string, { label: string; heading: string; emphasis?: string }>;
export type CopyRoute = keyof typeof pageCopy;
