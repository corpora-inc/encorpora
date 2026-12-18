// Runs the test files the CI planner selected (AMP_CI_PLAN).
//
//   node scripts/run-ci-tests.mjs core|database [--shard k/n]
//   node scripts/run-ci-tests.mjs browser
//
// core and database run each file as its own `node --test` process, a few at
// a time, and stop a file that runs past its time limit (see
// ci-test-weights.json). The limit kills the file's whole process group, so a
// file stuck in a synchronous child process (#2936) fails with its name
// instead of holding the job until GitHub cancels it. Node's --test-timeout
// cannot do this: it is one value for every test and file, and it leaves the
// file's own child processes running.
import { readFileSync, readdirSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const [lane, ...options] = process.argv.slice(2);
if (!["core", "database", "browser"].includes(lane))
  throw new Error("Expected core, database or browser");
if (
  options.length &&
  (lane === "browser" || options.length !== 2 || options[0] !== "--shard")
)
  throw new Error("Expected only --shard k/n after core or database");
const plan = JSON.parse(process.env.AMP_CI_PLAN ?? "null");
const selected = plan?.[lane === "browser" ? "browser_scripts" : lane];
if (!Array.isArray(selected) || !selected.length)
  throw new Error("Missing or empty CI test selection");
const suffix = lane === "database" ? ".integration.ts" : ".test.ts";
const allowed = new Set(
  lane === "browser"
    ? Object.entries(
        JSON.parse(readFileSync(new URL("../package.json", import.meta.url)))
          .scripts,
      )
        .filter(([name]) => name.startsWith("test:"))
        .flatMap(([, command]) =>
          [...command.matchAll(/\btsx (scripts\/verify-[\w-]+\.ts)\b/g)].map(
            (match) => match[1],
          ),
        )
    : readdirSync(new URL("../tests/", import.meta.url))
        .filter((name) => name.endsWith(suffix))
        .map((name) => `tests/${name}`),
);
if (selected.some((file) => typeof file !== "string" || !allowed.has(file)))
  throw new Error("Unknown CI test entrypoint");

if (lane === "browser") {
  console.log(`Selected ${lane} checks:\n${selected.join("\n")}`);
  for (const file of selected) {
    const result = spawnSync(process.execPath, ["--import", "tsx", file], {
      cwd: root,
      stdio: "inherit",
    });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
  process.exit(0);
}

// The planner splits the selection; each shard checks the split is whole.
let files = selected;
const shard = options[1];
if (shard) {
  const shards = plan.shards?.[lane];
  const [, index, count] = /^(\d+)\/(\d+)$/.exec(shard) ?? [];
  if (
    !Array.isArray(shards) ||
    shards.length !== Number(count) ||
    !(Number(index) >= 1 && Number(index) <= shards.length)
  )
    throw new Error(`Shard ${shard} is not one of the plan's ${lane} shards`);
  const all = shards.flat();
  const wanted = new Set(selected);
  if (
    all.length !== wanted.size ||
    new Set(all).size !== all.length ||
    all.some((file) => !wanted.has(file))
  )
    throw new Error("The plan's shards do not hold every selected file once");
  files = shards[Number(index) - 1];
  if (!files.length) throw new Error(`Shard ${shard} is empty`);
}
console.log(
  `Selected ${lane} checks${shard ? `, shard ${shard}: ${files.length} of ${selected.length} files` : ""}:\n${files.join("\n")}`,
);

const weights = JSON.parse(
  readFileSync(new URL("./ci-test-weights.json", import.meta.url)),
);
const limitOf = (file) =>
  Math.max(
    weights.limit.floor_seconds,
    weights.limit.multiple * (weights[lane][file] ?? weights.default[lane]),
  );
// The same number of files at once as `node --test` runs by default.
const concurrency = Math.max(1, availableParallelism() - 1);
const minutes = (seconds) => {
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}m${String(whole % 60).padStart(2, "0")}s`;
};
const started = performance.now();
const elapsed = (since) => (performance.now() - since) / 1000;
const running = new Map();
const stop = (child) => {
  try {
    process.kill(-child.pid, "SIGKILL");
  } catch {
    // Already gone.
  }
};
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    for (const { child } of running.values()) stop(child);
    process.exit(1);
  });

function runFile(file) {
  return new Promise((resolve) => {
    const since = performance.now();
    const limit = limitOf(file);
    const output = [];
    // Its own process group, so a stop reaches the processes it started.
    const child = spawn(process.execPath, ["--import", "tsx", "--test", file], {
      cwd: root,
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    running.set(file, { child, since, limit });
    child.stdout.on("data", (chunk) => output.push(chunk));
    child.stderr.on("data", (chunk) => output.push(chunk));
    let timedOut = false;
    let done = false;
    const finish = (code, signal, error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(drain);
      running.delete(file);
      resolve({
        file,
        code,
        signal,
        error,
        timedOut,
        limit,
        seconds: elapsed(since),
        output: Buffer.concat(output).toString(),
      });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      stop(child);
    }, limit * 1000);
    let drain;
    // A process the file left behind can hold its output open: do not wait
    // for that past a few seconds after the file's own process ends.
    child.on("exit", (code, signal) => {
      stop(child);
      drain = setTimeout(() => {
        child.stdout.destroy();
        child.stderr.destroy();
        finish(code, signal);
      }, 5000);
    });
    child.on("close", (code, signal) => finish(code, signal));
    child.on("error", (error) => finish(null, null, error));
  });
}

let finished = 0;
const failures = [];
const counts = {};
const queue = [...files];
const progress = setInterval(() => {
  const now = [...running].map(
    ([file, { since, limit }]) =>
      `${file} ${minutes(elapsed(since))} (limit ${minutes(limit)})`,
  );
  console.log(
    `[${minutes(elapsed(started))}] ${finished} of ${files.length} files done; running: ${now.join(", ")}`,
  );
}, 60_000);
progress.unref();

async function worker() {
  for (let file = queue.shift(); file; file = queue.shift()) {
    const result = await runFile(file);
    finished += 1;
    for (const [, name, value] of result.output.matchAll(
      /^# (tests|pass|fail|cancelled|skipped|todo) (\d+)$/gm,
    ))
      counts[name] = (counts[name] ?? 0) + Number(value);
    const failed = result.timedOut || result.error || result.code !== 0;
    const status = result.timedOut ? "TIMEOUT" : failed ? "FAIL" : "ok";
    const line = `[${finished}/${files.length}] ${status} ${result.seconds.toFixed(1)}s ${file}`;
    if (!failed) {
      console.log(`::group::${line}\n${result.output}\n::endgroup::`);
      continue;
    }
    const reason = result.timedOut
      ? `ran past its ${minutes(result.limit)} limit and was stopped`
      : result.error
        ? `could not start: ${result.error.message}`
        : `exited with ${result.signal ?? `code ${result.code}`}`;
    failures.push(`${file} ${reason}`);
    console.log(`${line}\n${result.output}`);
    console.log(`::error title=${file}::${file} ${reason}`);
  }
}
await Promise.all(Array.from({ length: concurrency }, worker));
clearInterval(progress);

console.log(
  `${lane}${shard ? ` shard ${shard}` : ""}: ${files.length} files in ${minutes(elapsed(started))}, ${concurrency} at a time; ` +
    Object.entries(counts)
      .map(([name, value]) => `${name} ${value}`)
      .join(", "),
);
if (failures.length) {
  console.log(`${failures.length} failed:\n${failures.join("\n")}`);
  process.exit(1);
}
