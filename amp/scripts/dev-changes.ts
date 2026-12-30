/**
 * "Latest changes" on `/dev/personas`, development only: what the checkout
 * being served has that `origin/main` has not, newest first, in each
 * commit's own words. A round's preview follows a local trunk
 * (the seek-greatness skill); this is how its front page says what changed.
 * Registered by vite.config.ts with `apply: "serve"`, as `dev-new-user.ts`
 * is: a build has no such endpoint.
 */
import { execFile } from "node:child_process";
import type { IncomingMessage, ServerResponse } from "node:http";

export const DEV_CHANGES_PATH = "/__amp-dev/changes";
export type DevChange = { at: string; what: string };

const git = (args: string[]) =>
  new Promise<string>((resolve, reject) =>
    execFile("git", args, { maxBuffer: 1 << 20 }, (error, stdout) =>
      error ? reject(error) : resolve(stdout),
    ),
  );

export function devChanges() {
  return (
    request: IncomingMessage,
    response: ServerResponse,
    next: (error?: unknown) => void,
  ) => {
    if (request.url?.split("?")[0] !== DEV_CHANGES_PATH) return next();
    git([
      "log",
      "--no-merges",
      "-60",
      "--format=%cI%x09%s",
      "origin/main..HEAD",
    ])
      .then((out) => {
        const changes: DevChange[] = out
          .split("\n")
          .filter(Boolean)
          .map((line) => {
            const [at = "", ...what] = line.split("\t");
            return { at, what: what.join("\t") };
          })
          // A round's preview serves the trunk as it stands, as a snapshot
          // commit over its head: not a change anyone made.
          .filter((change) => change.what !== "preview snapshot");
        response.statusCode = 200;
        response.setHeader("Content-Type", "application/json");
        response.setHeader("Cache-Control", "no-store");
        response.end(JSON.stringify({ changes }));
      })
      .catch((error: unknown) => {
        console.error("The preview's latest changes didn't read", error);
        response.statusCode = 500;
        response.end("{}");
      });
  };
}
