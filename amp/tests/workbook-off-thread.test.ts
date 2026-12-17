import assert from "node:assert/strict";
import test from "node:test";
import { estimateFrontier, initialLevel } from "../src/learning/frontier.js";
import { computeWorkbook, type ComposeInput } from "../src/workbook/compute.js";
import { createWorkbookWorker } from "../src/workbook/off-thread.js";
import { templates } from "../src/math/engine.js";

const now = Date.UTC(2026, 9, 31, 12);
const input: ComposeInput = {
  frontier: estimateFrontier({
    start: initialLevel({ birthYear: 2016, now }),
    observations: [],
    gradeOf: () => undefined,
    strandOf: (id) => id,
    guessOf: () => 0,
    now,
  }),
  evidence: [],
  date: "2026-10-31",
  learnerKey: "off-thread-test",
  now,
};
const silent = { warn: () => undefined };

test("a workbook made on the worker matches one made inline, byte for byte", async () => {
  const worker = createWorkbookWorker(silent);
  try {
    const spec = await worker.compose(input);
    assert.deepEqual(spec, computeWorkbook.compose(input));
    const options = { spec, learnerName: "Nora", paper: "a4" as const };
    assert.equal(await worker.html(options), computeWorkbook.html(options));
    assert.deepEqual(worker.stats, { ran: 2, fellBack: 0 });
  } finally {
    await worker.close();
  }
});

test("if the worker can't run, the workbook is made inline and it is logged", async () => {
  const warnings: unknown[][] = [];
  const worker = createWorkbookWorker(
    { warn: (...args: unknown[]) => void warnings.push(args) },
    new URL("./no-such-worker.mjs", import.meta.url),
  );
  try {
    const spec = await worker.compose(input);
    assert.deepEqual(spec, computeWorkbook.compose(input));
    assert.deepEqual(worker.stats, { ran: 0, fellBack: 1 });
    assert.equal(warnings[0]![1], "workbook worker failed; ran inline");
    assert.deepEqual(Object.keys(warnings[0]![0] as object).sort(), [
      "reason",
      "task",
    ]);
  } finally {
    await worker.close();
  }
});

test("a task that throws on the worker reports the same error as inline", async () => {
  const worker = createWorkbookWorker(silent);
  try {
    const invalid = { ...input, minutes: 7 } as unknown as ComposeInput;
    assert.throws(() => computeWorkbook.compose(invalid));
    await assert.rejects(worker.compose(invalid));
    assert.equal(worker.stats.fellBack, 1);
    // The worker survives a bad task.
    await worker.compose(input);
    assert.equal(worker.stats.ran, 1);
  } finally {
    await worker.close();
  }
});

test("an idle worker doesn't keep a job's process alive", async () => {
  const worker = createWorkbookWorker(silent);
  await worker.warm();
  await worker.compose(input);
  // No close: node --test would hang here if the thread held the process.
});

test("a worker estimates with the guessing chances its server computed, not its own", async () => {
  const family = templates.find((t) => t.requiredResponseCapability)!;
  // A value no generator produces shows the worker used the server's table.
  const table = { [family.id]: 0.123 };
  const task = {
    stored: null,
    observations: [
      {
        templateId: family.id,
        correct: true,
        assisted: false,
        createdAt: new Date(now).toISOString(),
        practiceRevision: 0,
        sequence: "1",
      },
    ],
    key: { epoch: 1, start: 3, strandStarts: {} },
  };
  // The signature covers each family's facts, its guessing chance among them.
  const signature = (state: string) => JSON.parse(state).signature as string;
  const sampled = signature(computeWorkbook.frontierState(task));
  const plain = createWorkbookWorker(silent);
  // Given before the thread starts, and to one already running.
  const before = createWorkbookWorker(silent);
  const running = createWorkbookWorker(silent);
  try {
    await running.warm();
    await Promise.all([before.warm(table), running.warm(table)]);
    assert.equal(signature(await plain.frontierState(task)), sampled);
    const preset = signature(await before.frontierState(task));
    assert.notEqual(preset, sampled);
    assert.equal(signature(await running.frontierState(task)), preset);
    assert.deepEqual(before.stats, { ran: 1, fellBack: 0 });
  } finally {
    await Promise.all([plain, before, running].map((w) => w.close()));
  }
});
