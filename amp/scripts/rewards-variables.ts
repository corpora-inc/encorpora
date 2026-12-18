import { rewardPolicies } from "../src/rewards/policy.js";
import { registryRows, type VariableId } from "../src/rewards/variables.js";

/** Prints every reward variable (src/rewards/variables.ts) as a Markdown
 * table, then each published policy's values where they differ from the
 * defaults: `npm run rewards:variables`. For docs/rewards.md and for
 * researchers. `-- --json` prints the rows as JSON. */
const rows = registryRows();
if (process.argv.includes("--json")) {
  console.log(
    JSON.stringify(
      {
        variables: rows,
        policies: [...rewardPolicies.values()].map((policy) => ({
          version: policy.version,
          description: policy.description,
          values: policy.values,
        })),
      },
      null,
      2,
    ),
  );
} else {
  const cell = (text: string) => text.replaceAll("|", "\\|");
  console.log(
    "| Variable | Default | Range | Unit | Set by | In effect | What it is |",
  );
  console.log("| --- | --- | --- | --- | --- | --- | --- |");
  for (const row of rows)
    console.log(
      `| \`${row.id}\` | ${cell(row.default)} | ${cell(row.range)} | ${row.unit} | ${row.setBy} | ${row.inEffect ? "yes" : "not yet"} | ${cell(row.description)} |`,
    );
  console.log("");
  console.log("| Policy | What it is for | Differs from the defaults |");
  console.log("| --- | --- | --- |");
  const defaults = new Map(rows.map((row) => [row.id, row.default]));
  for (const policy of rewardPolicies.values()) {
    const changed = Object.entries(policy.values)
      .filter(([id, value]) => {
        const shown =
          value === null
            ? defaults.get(id as VariableId)
            : typeof value === "boolean"
              ? value
                ? "yes"
                : "no"
              : String(value);
        return shown !== defaults.get(id as VariableId);
      })
      .map(([id, value]) => `\`${id}\` ${String(value)}`);
    console.log(
      `| \`${policy.version}\` | ${cell(policy.description)} | ${changed.join(", ") || "none"} |`,
    );
  }
}
