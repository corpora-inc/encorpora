// Gives Nx the project graph that `uni graph --json` finds. Nx loads plugins only as JavaScript; the
// logic is all in uni.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const name = "uni";

let last = { key: "", graph: undefined };

function read(root, key) {
  if (last.graph === undefined || last.key !== key) {
    const out = execFileSync("uni", ["--root", root, "graph", "--json"], { encoding: "utf8", maxBuffer: 1 << 28 });
    last = { key, graph: JSON.parse(out) };
  }
  return last.graph;
}

export const createNodesV2 = [
  "**/{Cargo.toml,package.json,pyproject.toml,project.json,PROVENANCE.toml}",
  (files, _options, { workspaceRoot }) => {
    const hash = createHash("sha256");
    for (const f of files) hash.update(f).update(readFileSync(join(workspaceRoot, f)));
    const { projects } = read(workspaceRoot, hash.digest("hex"));
    const manifest = new Map(files.filter((f) => !f.endsWith("PROVENANCE.toml")).map((f) => [dirname(f), f]));
    return projects
      .filter((p) => manifest.has(p.root))
      .map((p) => [manifest.get(p.root), { projects: { [p.root]: { name: p.name, tags: p.tags, targets: p.targets } } }]);
  },
];

export const createDependencies = (_options, context) => {
  // Source files state dependencies too, so ask again: a file changed or Nx would not be here.
  last.graph = undefined;
  const { dependencies } = read(context.workspaceRoot, "");
  return dependencies
    .filter((d) => context.projects[d.source] && context.projects[d.target])
    .map((d) => ({ ...d, type: "static" }));
};
