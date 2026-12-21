/**
 * The public arcade alone, built in memory and served on 127.0.0.1 as
 * docker/nginx.conf serves it, for its browser check and for a look while
 * working on a page: no app build is needed. `/api/*` goes to `api`; any
 * other address the pages link to answers a short page that says which.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import http from "node:http";
import { extname } from "node:path";
import { libraryStylesheet } from "./library-css";
import { libraryScript } from "./library-script";
import { buildPublicArcade } from "./public-arcade-build";

const types: Record<string, string> = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".webp": "image/webp",
};

/** Every `add_header` nginx sends with an arcade page. */
export function arcadePageHeaders(): Record<string, string[]> {
  const read = (file: string) =>
    readFileSync(new URL(`../../docker/${file}`, import.meta.url), "utf8");
  const block = /location ~ \^\/games[^\n]*\{\n([\s\S]*?)\n {2}\}/.exec(read("nginx.conf"))?.[1];
  if (!block) throw new Error("nginx.conf has no location for the public arcade");
  const headers: Record<string, string[]> = {};
  for (const [, name, quoted, bare] of (
    (block.includes("amp-security-headers.conf") ? read("security-headers.conf") : "") + block
  ).matchAll(/^\s*add_header ([\w-]+) (?:"([^"]*)"|(\S+?))(?: always)?;/gm))
    (headers[name!] ??= []).push(quoted ?? bare!);
  return headers;
}

export async function publicArcadeSite(options: { port: number; api: string }) {
  const assets = new Map<string, string | Uint8Array>();
  const emit = async (name: string, extension: string, content: string | Uint8Array) => {
    const hash = createHash("sha256").update(content).digest("base64url").slice(0, 8);
    assets.set(`/assets/${name}-${hash}.${extension}`, content);
    return `/assets/${name}-${hash}.${extension}`;
  };
  const { documents } = await buildPublicArcade({
    emit,
    write: async (name, content) => void assets.set(`/assets/${name}`, content),
    library: {
      css: await emit("library", "css", await libraryStylesheet()),
      gate: await emit("library-gate", "js", await libraryScript("src/web/library-gate.ts")),
    },
  });
  const pageHeaders = arcadePageHeaders();
  // Plain http here: nothing to upgrade to.
  pageHeaders["Content-Security-Policy"] = pageHeaders["Content-Security-Policy"]!.map(
    (policy) => policy.replace(/;?\s*upgrade-insecure-requests/, ""),
  );
  delete pageHeaders["Strict-Transport-Security"];
  const server = http.createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://localhost").pathname;
    if (path.startsWith("/api/")) {
      const to = new URL(request.url!, options.api);
      const onward = http.request(
        to,
        { method: request.method, headers: { ...request.headers, host: to.host } },
        (answer) => {
          response.writeHead(answer.statusCode ?? 502, answer.headers);
          answer.pipe(response);
        },
      );
      onward.on("error", (error) => {
        console.error("The API did not answer", error);
        response.writeHead(502).end();
      });
      request.pipe(onward);
      return;
    }
    const asset = assets.get(path);
    if (asset !== undefined) {
      response.writeHead(200, { "Content-Type": types[extname(path)] ?? "application/octet-stream" });
      response.end(asset);
      return;
    }
    const html = documents.get(path.replace(/(.)\/$/, "$1"));
    if (html !== undefined) {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", ...pageHeaders });
      response.end(html);
      return;
    }
    const known = !path.startsWith("/games") && !extname(path);
    response.writeHead(known ? 200 : 404, { "Content-Type": "text/html; charset=utf-8" });
    response.end(`<!doctype html><title>${known ? "Elsewhere" : "Not found"}</title>`);
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port, "127.0.0.1", resolve);
  });
  return {
    url: `http://127.0.0.1:${options.port}`,
    documents,
    assets,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
