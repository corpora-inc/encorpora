/** The film publisher's CDN: its operator's private configuration, an upload
 * of one immutable file, and the readback that proves it (film/README.md). */
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { sha256 } from "./publication";

const configSchema = z
  .object({
    reviewDir: z.string().min(1),
    bucket: z.string().min(1),
    profile: z.string().min(1),
    originPrefix: z.string().default("artifacts"),
  })
  .strict();
export type PublishConfig = z.infer<typeof configSchema>;

export async function publishConfig(): Promise<PublishConfig> {
  const path =
    process.env.AMP_FILM_PUBLISH_CONFIG ??
    join(
      process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"),
      "corpora/amp/film-publish.json",
    );
  return configSchema.parse(JSON.parse(await readFile(path, "utf8")));
}

/** Uploads one file to its immutable address. `temp`: a folder for its bytes. */
export async function uploadToCdn(
  config: PublishConfig,
  temp: string,
  url: string,
  bytes: Buffer,
  type: string,
) {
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
}

/** The file as the app's origin reads it from the CDN, byte for byte. */
export async function verifyOnCdn(url: string, bytes: Buffer) {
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
}
