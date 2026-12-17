/** The education-funds programs AMP takes invoices for: their public
 * slug and path, their id in the offers and on the account
 * (account/program.ts), and their short names. Dependency-free, so a
 * screen that names a program reads it without the arrival code
 * (lib/funded-entry.ts re-exports it). */
export const fundedPrograms = {
  "arkansas-efa": {
    slug: "arkansas-efa",
    path: "/purchase/arkansas-efa",
    id: "ar-efa",
    jurisdiction: "AR",
    name: "Arkansas EFA",
    fund: "EFA",
    helpUrl: "https://corpora.inc/esa/arkansas-efa/",
  },
  "new-hampshire-efa": {
    slug: "new-hampshire-efa",
    path: "/purchase/new-hampshire-efa",
    id: "nh-efa",
    jurisdiction: "NH",
    name: "New Hampshire EFA",
    fund: "EFA",
    helpUrl: "https://corpora.inc/esa/new-hampshire-efa/",
  },
  "arizona-esa": {
    slug: "arizona-esa",
    path: "/purchase/arizona-esa",
    id: "az-esa",
    jurisdiction: "AZ",
    name: "Arizona ESA",
    fund: "ESA",
    helpUrl: "https://corpora.inc/esa/arizona-esa/",
  },
} as const;
