#!/usr/bin/env node
// ui-check <screens.json> [--url <where the product runs> | --serve <built directory>]
//          [--only rule,rule] [--sizes 360x740,...] [--screens name,...] [--jobs n] [--shots dir] [--json file]
//          [--repeat n] [--rules]

import { mkdir, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { render, renderSteadiness, steadiness, verdict } from "../src/report.ts";
import { RULES, type RuleId, SIZES } from "../src/rules.ts";
import { check, type Report } from "../src/run.ts";
import { readProduct } from "../src/screens.ts";
import { serve } from "../src/serve.ts";

function list(value: string | undefined): string[] | undefined {
  return value === undefined ? undefined : value.split(",").map((part) => part.trim()).filter(Boolean);
}

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      url: { type: "string" },
      serve: { type: "string" },
      only: { type: "string" },
      sizes: { type: "string" },
      screens: { type: "string" },
      jobs: { type: "string" },
      shots: { type: "string" },
      json: { type: "string" },
      repeat: { type: "string" },
      rules: { type: "boolean" },
    },
  });
  if (values.rules) {
    for (const rule of RULES) console.log(`${rule.id}\n    ${rule.fails}`);
    console.log(`\nsizes: ${SIZES.map((s) => `${s.name}${s.touch ? "" : " (mouse)"}`).join(", ")}`);
    return 0;
  }
  const file = positionals[0];
  if (!file) {
    console.error("ui-check <screens.json> [--url <url> | --serve <dir>] [--only rule,rule] [--sizes 360x740,...] [--screens name,...] [--jobs n] [--shots dir] [--json file] [--repeat n] [--rules]");
    return 2;
  }
  const { product, dir } = await readProduct(file);
  const only = list(values.only);
  for (const rule of only ?? []) if (!RULES.some((known) => known.id === rule)) throw new Error(`no rule ${rule}: one of ${RULES.map((r) => r.id).join(", ")}`);
  const jobs = values.jobs === undefined ? undefined : Number(values.jobs);
  if (jobs !== undefined && !(Number.isSafeInteger(jobs) && jobs > 0)) throw new Error(`--jobs ${values.jobs}: a whole number, 1 or more`);
  const repeat = values.repeat === undefined ? 1 : Number(values.repeat);
  if (!(Number.isSafeInteger(repeat) && repeat > 0)) throw new Error(`--repeat ${values.repeat}: a whole number, 1 or more`);
  const served = values.serve ? await serve(values.serve) : null;
  const url = values.url ?? served?.url ?? product.url;
  if (!url) throw new Error("say where the product runs: --url <url>, --serve <built directory>, or `url` in the list of screens");
  if (values.shots) await mkdir(values.shots, { recursive: true });
  try {
    const sizes = list(values.sizes);
    const screens = list(values.screens);
    const reports: Report[] = [];
    for (let run = 0; run < repeat; run++) {
      if (repeat > 1) console.error(`run ${run + 1} of ${repeat}`);
      reports.push(
        await check(product, {
          url,
          dir,
          ...(only ? { only: only as RuleId[] } : {}),
          ...(sizes ? { sizes } : {}),
          ...(screens ? { screens } : {}),
          ...(jobs ? { jobs } : {}),
          ...(values.shots ? { shots: values.shots } : {}),
          log: (line) => console.error(line),
        }),
      );
    }
    const report = reports[reports.length - 1] as Report;
    if (values.json) await writeFile(values.json, `${JSON.stringify(repeat > 1 ? reports : report, null, 2)}\n`);
    console.log(render(report));
    if (repeat === 1) return verdict(report).blocking.length === 0 ? 0 : 1;
    // Many runs measure how steady the rules are on this product. A run is told apart by what it found, so a fault in every
    // run and a rule that comes and go are both said; only the second is what `--repeat` fails on.
    const steady = steadiness(reports);
    console.log(`\n${renderSteadiness(steady)}`);
    return steady.unsteady.length === 0 ? 0 : 1;
  } finally {
    await served?.close();
  }
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(`ui-check: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  },
);
