/** A difficulty coordinate makes a problem reachable. It does not add
 * an elective requirement to a learner’s assigned grade. */
export const discreteExtensions: ReadonlySet<string> = new Set([
  "paired-records",
  "graph-links",
  "graph-components",
  "graph-cycles",
  "graph-traversal",
  "graph-coloring",
  "tree-counting",
  "rooted-trees",
  "route-length",
  "spanning-trees",
  "project-timing",
  "critical-paths",
  "logic-statements",
  "logic-equivalence",
  "logic-inference",
  "logic-proof",
  "logic-induction",
  "finite-sets",
  "set-operations",
  "set-relations",
  "set-equivalence",
  "set-identities",
  "discrete-counting",
  "discrete-feasibility",
  "discrete-optimization",
  "discrete-sequences",
  "discrete-recursion",
  "discrete-iteration",
  "discrete-symmetry",
  "election-tallies",
  "election-fairness",
  "voting-power",
  "allocation-bounds",
]);

/** A course spans grade bands. Include shared skills by their Discrete
 * problem types, without adding their other lessons to the course. */
export const isDiscreteType = (id: string) => /^(dm|fd)-/.test(id);
