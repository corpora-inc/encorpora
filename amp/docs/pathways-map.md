# Pathways map

The web app’s `/pathways` screen shows the curriculum as a directed graph. Arrows run from prerequisite skills to the skills that build on them. Select a node, search by skill, or filter by grade or course to inspect its immediate prerequisites and next steps. Selected skills and search filters survive refresh and can be shared as links.

**Start learning** opens adaptive mixed practice. **Try a problem** opens one problem for the selected skill, then continues through the adaptive practice flow. Skills without an implemented problem family are labeled as practice in development. The graph describes the catalog; inclusion does not establish complete coverage of a standard or assessment.

A skill is earned at its first correct answer without help, and stays earned (`src/learning/earned.ts`). The map shows direct evidence only: success on an advanced problem earns nothing for its ancestors. Prerequisite links are editorial.

Progress attaches to stable skill IDs. Never rename or reuse an ID for a different skill.

Verify with `npm run test:pathways-ui`; screenshots are written to `artifacts/pathways/`. The browser check uses the real router, catalog and renderer with synthetic family/progress responses. It covers mobile and desktop layouts, selection-to-practice navigation, learner/account switching, refresh, failed progress loading, and WebGL fallback.
