/**
 * The public arcade alone, built in memory and served with the headers
 * docker/nginx.conf gives it, beside the live app on one origin
 * (app-shell-fixture.ts `middleware`): its browser check needs no app build.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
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

export type ArcadeSite = {
  documents: ReadonlyMap<string, string>;
  /** Answers the arcade's pages and files; passes everything else on. */
  handle(
    request: IncomingMessage,
    response: ServerResponse,
    next: () => void,
  ): void;
};

/** The arcade's pages by path, and every file they load by address. */
export type ArcadeBuild = {
  documents: ReadonlyMap<string, string>;
  assets: ReadonlyMap<string, string | Uint8Array>;
};

export async function buildArcadeSite(): Promise<ArcadeBuild> {
  const assets = new Map<string, string | Uint8Array>();
  const emit = async (name: string, extension: string, content: string | Uint8Array) => {
    const hash = createHash("sha256").update(content).digest("base64url").slice(0, 8);
    const url = `/assets/${name}-${hash}.${extension}`;
    assets.set(url, content);
    return url;
  };
  const { documents } = await buildPublicArcade({
    emit,
    write: async (name, content) => void assets.set(`/assets/${name}`, content),
    library: {
      css: await emit("library", "css", await libraryStylesheet()),
      gate: await emit("library-gate", "js", await libraryScript("src/web/library-gate.ts")),
    },
  });
  return { documents, assets };
}

export const publicArcadeSite = async () => serveArcadeSite(await buildArcadeSite());

export function serveArcadeSite({ documents, assets }: ArcadeBuild): ArcadeSite {
  const headers = arcadePageHeaders();
  // Plain http here: nothing to upgrade to.
  headers["Content-Security-Policy"] = headers["Content-Security-Policy"]!.map(
    (policy) => policy.replace(/;?\s*upgrade-insecure-requests/, ""),
  );
  delete headers["Strict-Transport-Security"];
  return {
    documents,
    handle(request, response, next) {
      const path = new URL(request.url ?? "/", "http://localhost").pathname;
      const asset = assets.get(path);
      if (asset !== undefined) {
        response.writeHead(200, {
          "Content-Type": types[extname(path)] ?? "application/octet-stream",
        });
        response.end(asset);
        return;
      }
      if (!/^\/games(?:\/|$)/.test(path)) return next();
      const html = documents.get(path.replace(/(.)\/$/, "$1"));
      response.writeHead(html === undefined ? 404 : 200, {
        ...headers,
        "Content-Type": "text/html; charset=utf-8",
      });
      response.end(html ?? "Page not found");
    },
  };
}
