/**
 * Publish only approved current exports whose exact screenplay is committed:
 * the founder's approval of that edition, a director's follow-up to his
 * approval of an earlier one, or the review's release of a film he has not
 * graded (he samples those). `--follow-up <film-id> --note "<text>"` and
 * `--review <film-id> --note "<text>"` record one and publish nothing.
 */
import { execFileSync } from "node:child_process";
import { readFile, writeFile, rename, mkdtemp, stat } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { templates } from "../src/math/engine";
import {
  committedApprovalIds,
  assertReviewedFiles,
  canonical,
  filmManifest,
  followUpsSchema,
  reviewReleasesSchema,
  recordReview,
  planFilm,
  publishArgs,
  publishFilms,
  recordFollowUp,
  releases,
  sha256,
  type Approval,
  type FollowUps,
  type ReviewReleases,
  type ReviewRow,
} from "./publication";
import { refreshTranscriptFile, transcriptFilms } from "./transcripts";

const args = publishArgs(process.argv.slice(2));
const root = fileURLToPath(new URL("../..", import.meta.url));
const configPath =
  process.env.AMP_FILM_PUBLISH_CONFIG ??
  join(
    process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"),
    "corpora/amp/film-publish.json",
  );
const config = z
  .object({
    reviewDir: z.string().min(1),
    bucket: z.string().min(1),
    profile: z.string().min(1),
    originPrefix: z.string().default("artifacts"),
  })
  .strict()
  .parse(JSON.parse(await readFile(configPath, "utf8")));
const json = async (path: string) => JSON.parse(await readFile(path, "utf8"));
const grades: Record<string, Approval> = await json(
  join(config.reviewDir, "grades.json"),
);
const rows: ReviewRow[] = await json(join(config.reviewDir, "index.json"));
const followUpsPath = join(config.reviewDir, "followups.json");
async function readFollowUps(): Promise<FollowUps> {
  let text: string;
  try {
    text = await readFile(followUpsPath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
  return followUpsSchema.parse(JSON.parse(text));
}
const followUps = await readFollowUps();
const reviewedPath = join(config.reviewDir, "reviewed.json");
async function readReviewed(): Promise<ReviewReleases> {
  let text: string;
  try {
    text = await readFile(reviewedPath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
  return reviewReleasesSchema.parse(JSON.parse(text));
}
const reviewed = await readReviewed();
if (args.review) {
  const id = args.review;
  const next = recordReview(reviewed, id, grades[id], rows, args.note!, new Date().toISOString());
  await writeFile(`${reviewedPath}.tmp`, JSON.stringify(next, null, 2) + "\n");
  await rename(`${reviewedPath}.tmp`, reviewedPath);
  console.log(
    `Recorded the review's release of ${id}: edition ${next[id]!.added}. Nothing was published; run npm run film:publish -- --check.`,
  );
  process.exit(0);
}
if (args.followUp) {
  const id = args.followUp;
  const next = recordFollowUp(followUps, id, grades[id], rows, args.note!, new Date().toISOString());
  await writeFile(`${followUpsPath}.tmp`, JSON.stringify(next, null, 2) + "\n");
  await rename(`${followUpsPath}.tmp`, followUpsPath);
  console.log(
    `Recorded a director follow-up for ${id}: edition ${next[id]!.added}, answering the founder's approval at ${next[id]!.answers}. Nothing was published; run npm run film:publish -- --check.`,
  );
  process.exit(0);
}
const committedPaths = new Set(
  execFileSync("git", ["-C", root, "ls-tree", "-r", "--name-only", "HEAD", "--", "amp/film/lessons"], {
    encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
  }).trim().split("\n"),
);
const { released, ignored } = releases(grades, rows, followUps, reviewed);
for (const reason of ignored) console.warn(`Follow-up not applied: ${reason}`);
const { ids, pending } = committedApprovalIds(grades, rows, committedPaths, followUps, reviewed);
if (pending.length)
  console.warn(`Skipped ${pending.length} approved films until their screenplays are committed: ${pending.join(", ")}`);
const viaFollowUp = ids.filter((id) => released[id]!.via === "follow-up");
if (viaFollowUp.length)
  console.log(
    `Publishable through a director follow-up: ${viaFollowUp.map((id) => `${id} (answers the founder's approval at ${followUps[id]!.answers})`).join(", ")}`,
  );
const viaReview = ids.filter((id) => released[id]!.via === "review");
if (viaReview.length)
  console.log(`Publishable on the review, not yet graded by the founder: ${viaReview.join(", ")}`);
const plans = [];
const snapshots = new Map<string, string>();
async function snapshot(path: string, approval: Approval) {
  const before = await stat(path);
  const bytes = await readFile(path);
  const after = await stat(path);
  if (
    before.ino !== after.ino ||
    before.size !== after.size ||
    before.mtimeMs !== after.mtimeMs ||
    before.ctimeMs !== after.ctimeMs
  )
    throw new Error(
      "Export changed while reading; retry after export finishes",
    );
  assertReviewedFiles(approval, [after.mtimeMs]);
  return {
    bytes,
    identity: `${after.ino}:${after.size}:${after.mtimeMs}:${after.ctimeMs}:${sha256(bytes)}`,
  };
}
for (const id of ids) {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error("Invalid film ID");
  const path = `amp/film/lessons/${id}.json`;
  let committed: unknown;
  try {
    committed = JSON.parse(
      execFileSync("git", ["-C", root, "show", `HEAD:${path}`], {
        encoding: "utf8",
        // A screenplay can pass Node's 1 MiB default buffer (figures repeat per shot); the read then throws and looks uncommitted.
        maxBuffer: 64 * 1024 * 1024,
        stdio: ["ignore", "pipe", "ignore"],
      }),
    );
  } catch {
    throw new Error(`Commit the approved screenplay before publishing: ${id}`);
  }
  if (canonical(committed) !== canonical(await json(join(root, path))))
    throw new Error(`Uncommitted screenplay changes: ${id}`);
  const dataPath = join(config.reviewDir, `${id}.json`),
    audioPath = join(config.reviewDir, `${id}.m4a`);
  const data = await snapshot(dataPath, released[id]!),
    audio = await snapshot(audioPath, released[id]!);
  snapshots.set(dataPath, data.identity);
  snapshots.set(audioPath, audio.identity);
  plans.push(
    planFilm(
      id,
      JSON.parse(data.bytes.toString()),
      committed,
      audio.bytes,
      new Set(templates.map((t) => t.id)),
    ),
  );
}
const { manifest, conflicts, skillFilms, skillProblemTypes } = filmManifest(plans);
for (const conflict of conflicts) console.warn(conflict);
if (args.check) {
  console.log(
    `${plans.length} approved films validated for ${Object.keys(manifest).length} problem types; no uploads or manifest changes.`,
  );
  console.log(`${skillFilms} skills have a skill film; ${skillProblemTypes} problem types reached through skill fallback.`);
} else {
  // Check the cleanup dependency before performing any external writes.
  try {
    execFileSync("which", ["trash"], { stdio: "ignore" });
  } catch {
    throw new Error("Install the trash command before publishing");
  }
  const temp = await mkdtemp(join(tmpdir(), "amp-film-publish-"));
  try {
    await publishFilms(
      plans,
      async (url, bytes, type) => {
        const key =
          config.originPrefix.replace(/^\/+|\/+$/g, "") + new URL(url).pathname;
        const hash = sha256(bytes);
        // Upload before the first CDN request: a missing-object preflight can
        // cache a 403/404 at the edge and hide the newly uploaded object.
        const file = join(temp, hash);
        await writeFile(file, bytes);
        try {
          execFileSync(
            "aws",
            [
              "s3api",
              "put-object",
              "--profile",
              config.profile,
              "--bucket",
              config.bucket,
              "--key",
              key,
              "--body",
              file,
              "--content-type",
              type,
              "--cache-control",
              "public,max-age=31536000,immutable",
              "--metadata",
              `sha256=${hash}`,
              "--if-none-match",
              "*",
            ],
            { stdio: "pipe" },
          );
        } catch {
          // An immutable object may already exist; readback must prove identical bytes.
          const response = await fetch(url, {
            signal: AbortSignal.timeout(60000),
          });
          if (
            !response.ok ||
            sha256(Buffer.from(await response.arrayBuffer())) !== hash
          )
            throw new Error(
              "Media upload failed; check publisher permissions and existing object bytes",
            );
        }
      },
      async (url, bytes) => {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(60000),
          headers: { Origin: "https://amp.corpora.inc" },
        });
        if (
          !response.ok ||
          response.headers.get("access-control-allow-origin") !== "*" ||
          sha256(Buffer.from(await response.arrayBuffer())) !== sha256(bytes)
        )
          throw new Error("CDN readback failed; manifest was not changed");
      },
      async (manifest) => {
        // Re-read approval state before exposing any uploaded edition to learners.
        const currentGrades: Record<string, Approval> = await json(
          join(config.reviewDir, "grades.json"),
        );
        const currentRows: ReviewRow[] = await json(
          join(config.reviewDir, "index.json"),
        );
        const currentFollowUps = await readFollowUps();
        const currentReviewed = await readReviewed();
        const current = releases(currentGrades, currentRows, currentFollowUps, currentReviewed).released;
        if (
          canonical(committedApprovalIds(currentGrades, currentRows, committedPaths, currentFollowUps, currentReviewed).ids) !==
            canonical(ids) ||
          ids.some((id) => canonical(current[id]) !== canonical(released[id]))
        )
          throw new Error("Approvals changed during publishing; run again");
        for (const id of ids)
          for (const extension of ["json", "m4a"]) {
            const path = join(config.reviewDir, `${id}.${extension}`);
            if (
              (await snapshot(path, current[id]!)).identity !==
              snapshots.get(path)
            )
              throw new Error(
                "Reviewed export changed during publication; manifest was not changed",
              );
          }
        const path = resolve(root, "amp/src/content/films/manifest.json");
        await writeFile(
          `${path}.tmp`,
          JSON.stringify(manifest, null, 2) + "\n",
        );
        await rename(`${path}.tmp`, path);
      },
    );
    // A film's public page prints a transcript only for the version it was
    // read from, so the transcripts follow the manifest in the same commit.
    // The films are live by now: a transcript that cannot be read is named
    // here and caught by the library's test, and does not undo the publish.
    const transcripts = await refreshTranscriptFile(
      resolve(root, "amp/src/library/transcripts.json"),
      transcriptFilms(manifest),
    );
    for (const { id, error } of transcripts.failed)
      console.error(
        `No transcript for ${id} (${error}). Run npx tsx scripts/library-transcripts.ts before committing.`,
      );
    console.log(
      `${plans.length} approved films published and verified; ${transcripts.read.length} transcripts refreshed${transcripts.failed.length ? `, ${transcripts.failed.length} failed` : ""}. Commit the manifest and src/library/transcripts.json and ship through the trunk PR gates.`,
    );
  } finally {
    // The workspace's cleanup convention preserves recoverability.
    execFileSync("trash", [temp], { stdio: "ignore" });
  }
}
