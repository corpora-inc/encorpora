/**
 * A browser check's own stack, as CI runs it: the real API (accounts mode)
 * on a fresh schema of AMP_TEST_DATABASE_URL, Vite in front of it, and the
 * design preview's synthetic people (scripts/design-personas.ts) seeded
 * through it. Stopping it drops the schema.
 */
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, open as openFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { createServer } from "vite";
import { migrate } from "./migrate";
import { assertTestDatabaseTarget } from "./test-database-preflight";

export async function startPersonaStack({
  webPort,
  personas,
  name,
  out,
}: {
  webPort: number;
  /** Persona slugs (src/web/features/dev/persona-list.ts). */
  personas: string[];
  /** A short name for the schema and Vite's cache. */
  name: string;
  /** Where the API's log goes. */
  out: string;
}) {
  const url = process.env.AMP_TEST_DATABASE_URL;
  if (!url) throw new Error("AMP_TEST_DATABASE_URL is required");
  assertTestDatabaseTarget(url);
  const apiPort = webPort + 1;
  const origin = `http://127.0.0.1:${webPort}`;
  const schema = `amp_${name}_${randomUUID().replaceAll("-", "")}`;
  const admin = new pg.Pool({ connectionString: url, max: 1 });
  await admin.query(`CREATE SCHEMA ${schema}`);
  const scoped = new URL(url);
  scoped.searchParams.set("options", `-c search_path=${schema}`);
  await migrate(scoped.href);
  await mkdir(out, { recursive: true });
  const log = await openFile(`${out}/api.log`, "w");
  const api = spawn("npx", ["tsx", "src/server/main.ts"], {
    env: {
      ...process.env,
      AMP_DATABASE_URL: scoped.href,
      AMP_AUTH_MODE: "accounts",
      AMP_HOSTED_PILOT_READY: "true",
      AMP_ACCOUNTS_URL: origin,
      // A fresh secret each run: nothing here outlives the process.
      AMP_ACCOUNTS_SECRET: randomBytes(32).toString("hex"),
      AMP_PORT: String(apiPort),
      AMP_HOST: "127.0.0.1",
      NODE_ENV: "development",
      // As production's build: no request samples a family (warmServer).
      AMP_GUESS_CHANCES_BEFORE_LISTEN: "1",
    },
    stdio: ["ignore", log.fd, log.fd],
    // Its own process group, so stopping it stops npx's children too.
    detached: true,
  });
  // Whatever ends the check, the API ends with it: it is its own process
  // group, and would outlive a check that threw before it could stop it.
  const reap = () => {
    if (!api.pid || api.exitCode !== null) return;
    try {
      process.kill(-api.pid, "SIGTERM");
    } catch (error) {
      console.error(`The API (${api.pid}) could not be stopped:`, error);
    }
  };
  process.once("exit", reap);
  for (let i = 0; ; i++) {
    const up = await fetch(`http://127.0.0.1:${apiPort}/api/v1/auth-config`)
      .then((response) => response.ok)
      .catch(() => false);
    if (up) break;
    // A busy machine warms the API for minutes; one that died says so at once.
    if (i > 300 || api.exitCode !== null)
      throw new Error(`The API did not start: ${out}/api.log`);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  const vite = await createServer({
    // Its own dependency cache, outside node_modules: another Vite on a
    // shared checkout never rewrites what this one serves.
    cacheDir:
      process.env.AMP_VITE_CACHE_DIR ?? join(tmpdir(), `amp-vite-${name}`),
    server: {
      host: "127.0.0.1",
      port: webPort,
      strictPort: true,
      // Edits elsewhere in the tree never reload a page mid-check.
      hmr: false,
      proxy: { "/api": `http://127.0.0.1:${apiPort}` },
    },
  });
  await vite.listen();
  // Asynchronously: Vite answers the seeder's requests from this process.
  const seeder = spawn("npx", ["tsx", "scripts/design-personas.ts"], {
    env: {
      ...process.env,
      AMP_DATABASE_URL: scoped.href,
      AMP_PREVIEW_ORIGIN: origin,
      AMP_PERSONAS: personas.join(","),
    },
    stdio: ["ignore", "inherit", "inherit"],
  });
  const code = await new Promise<number | null>((resolve) =>
    seeder.on("exit", resolve),
  );
  if (code !== 0) throw new Error(`Seeding ${personas} failed (${code})`);
  return {
    origin,
    /** The API itself, for a check's simulator and its direct calls. */
    api: `http://127.0.0.1:${apiPort}`,
    /** This run's schema: what a simulator reads and a check counts in. */
    database: scoped.href,
    async stop() {
      await vite.close();
      process.off("exit", reap);
      if (api.pid && api.exitCode === null) process.kill(-api.pid, "SIGTERM");
      await log.close();
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await admin.end();
    },
  };
}
