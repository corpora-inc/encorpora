import {
  mkdtempSync,
  openSync,
  closeSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

// Large illustrated batches can stall a synchronous pipe on macOS. Give
// the child a regular file as stdin, including a definite end of file.
export function runSolver(command: string, args: string[], cases: unknown) {
  const dir = mkdtempSync(join(tmpdir(), "amp-solver-"));
  try {
    const file = join(dir, "input.json");
    writeFileSync(file, JSON.stringify(cases));
    const fd = openSync(file, "r");
    try {
      return spawnSync(command, args, {
        stdio: [fd, "pipe", "pipe"],
        encoding: "utf8",
      });
    } finally {
      closeSync(fd);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
