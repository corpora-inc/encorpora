# Corpora website

Static, server-rendered HTML for all of Corpora’s products. AMP is the largest section. Marketing describes AMP as a complete math curriculum from counting to precalculus (#1996). Coverage audits are internal engineering tools for finding and closing gaps in the product, not limits on marketing copy. Never add self-undermining caveats; keep only qualifiers that a funding program or the law requires. Reuse AMP's figures and theme tokens at build time; do not copy or edit curriculum content here.

Keep merchant prices, operational identifiers and deployment configuration out of Git. The external build configuration contains only an allowlisted public presentation subset. Preview builds have no purchase route. Production builds require complete contact information and an explicit acknowledgement that legal drafts have been reviewed; that flag is not evidence of legal compliance.

Validate `npm test`, `npm run tsc`, `npm run build`, `npm run test:ui`, and `npm run test:house` (the house's interface rules, [`../ui`](../ui/README.md), over the pages in `tests/house-screens.json`; add a page there when it is a new kind of page). Look at the pages too: a footer whose links had run together passed every rule. Browser checks use an operating-system-assigned port and require no AMP server or database. Keep every job inside the existing `ci-gate` aggregate.
