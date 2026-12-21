// The linker also matches the other forms of each named entry, including
// plurals and “link” for an edge. Keep this list local to network problems.
const networks = new Set([
  "dm-vertex-degree",
  "dm-degree-total",
  "dm-edge-trails",
  "dm-route-cost",
  "dm-spanning-cost",
  "fd-link-count",
  "fd-arc-table",
  "fd-prim-cut",
  "fd-tour-gap",
  "fd-conflict-plan",
  "fd-directed-links",
  "fd-reachable",
  "fd-cycle-skip",
  "fd-tree-count",
  "fd-decision-leaves",
  "fd-planar-faces",
  "fd-bipartite",
  "fd-circuit",
  "fd-color-ring",
  "fd-route-via",
  "fd-forest-step",
]);

export function discreteSenses(id: string): Record<string, string> {
  if (id === "dm-project-slack" || id === "fd-critical-join") {
    return {
      "critical path": "critical-path",
      slack: "project-slack",
      "gantt chart": "gantt-chart",
    };
  }
  if (id === "fd-equivalence-proof") return { symmetry: "relation-symmetry" };
  if (id === "fd-runoff-change")
    return {
      "independence of irrelevant alternatives": "irrelevant-alternatives",
    };
  if (id === "dm-share-envy")
    return { "proportional share": "proportional-share" };
  if (!networks.has(id)) return {};
  const senses: Record<string, string> = {
    graph: "graph-network",
    vertex: "graph-vertex",
    edge: "graph-edge",
    degree: "graph-degree",
    neighbor: "graph-neighbor",
    path: "graph-path",
    cycle: "graph-cycle",
    component: "graph-component",
    tree: "graph-tree",
    "spanning tree": "spanning-tree",
    "minimum spanning tree": "minimum-spanning-tree",
    weight: "graph-weight",
  };
  switch (id) {
    case "dm-vertex-degree":
      senses.distance = "graph-distance";
      break;
    case "dm-edge-trails":
      // Here “trail” is a trip. In the parks problems it names one road.
      senses.trail = "graph-trail";
      senses.leaf = "graph-leaf";
      break;
    case "fd-directed-links":
      senses["in-degree"] = "graph-in-degree";
      senses["out-degree"] = "graph-out-degree";
      break;
    case "fd-forest-step":
    case "fd-cycle-skip":
      senses.forest = "graph-forest";
      break;
    case "fd-tree-count":
      senses.bridge = "graph-bridge";
      break;
    case "fd-decision-leaves":
      senses.tree = "decision-tree";
      senses["answer sequence"] = "answer-sequence";
      senses.leaf = "decision-leaf";
      break;
    case "fd-planar-faces":
      senses.face = "graph-face";
      break;
    case "fd-circuit":
      senses["hamiltonian cycle"] = "hamiltonian-cycle";
      senses["euler circuit"] = "euler-circuit";
      break;
    case "fd-conflict-plan":
    case "fd-color-ring":
      senses.clique = "graph-clique";
      senses["graph coloring"] = "graph-coloring";
      break;
  }
  return senses;
}

// The same words name unrelated concepts in other strands. A vote has
// a weight without being heavy, and a candidate can withdraw without
// taking money from an account. Apply these exclusions to print and play.
const ordinaryForms: Record<string, string[]> = {
  "dm-ballot-score": ["point", "points"],
  "dm-equal-cut": ["point", "points"],
  "dm-share-envy": ["point", "points", "proportional", "benchmark"],
  "dm-edge-trails": ["line", "lines"],
  "dm-vertex-degree": ["line", "lines"],
  "fd-directed-links": ["point", "points"],
  "fd-induction-step": ["point"],
  "fd-pivotal": ["weight", "weights"],
  "fd-repeated-deposit": ["point", "points"],
  "fd-runoff-change": ["withdrawal", "withdrawals"],
  "fd-separating-value": ["point"],
  "fd-supply-cost": ["supply"],
  "fd-translate-logic": ["points"],
};

export function discreteNoLink(id: string): string[] | undefined {
  return ordinaryForms[id];
}
