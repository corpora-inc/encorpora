import { parentPort } from "node:worker_threads";
import { computeWorkbook, type WorkbookTask } from "./compute.js";
import { presetGuessChances } from "../math/guess-chance.js";

type Task = { id: number; task: WorkbookTask; input: never };
type Preset = { guessChances: Readonly<Record<string, number>> };

/** Runs one workbook task at a time on its own thread (see `off-thread.ts`). */
parentPort!.on("message", (message: Task | Preset) => {
  // The server's guessing chances, when it computed them before listening.
  if ("guessChances" in message)
    return presetGuessChances(message.guessChances);
  const { id, task, input } = message;
  try {
    parentPort!.postMessage({ id, value: computeWorkbook[task](input) });
  } catch (error) {
    // The caller redoes it inline, which reports the real error.
    parentPort!.postMessage({
      id,
      failure: error instanceof Error ? error.name : "unknown",
    });
  }
});
parentPort!.postMessage({ ready: true });
