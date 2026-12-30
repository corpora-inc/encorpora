/**
 * dist/ served on 127.0.0.1 the way docker/nginx.conf serves it, for browser
 * checks and a local look at the build: `/` is home.html, a path with an
 * extension is its file, `^~ /pathways/`, `^~ /versus/`, `^~ /films/` and
 * `^~ /worksheets/` are the file or its index (never the app), `/find` and
 * `^~ /find/` are the search screen, the search pages' own addresses
 * (`/worksheets`, the guides) and the public arcade's (`/games`, one address
 * under it) their index, the legacy `/pathways?skill=` reads
 * artifacts/pathways-nginx-map.conf, and any other address the app knows
 * is index.html. Everything else is the 404 page.
 *
 * `/api/*` goes to `api`, or answers 204.
 */
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { knownDocumentPath } from "../../src/web/app/document-routes";

const types: Record<string, string> = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".json": "application/json",
  ".pdf": "application/pdf",
  ".webmanifest": "application/manifest+json",
  ".ico": "image/x-icon",
  ".xml": "application/xml",
  ".txt": "text/plain",
};

export type ApiHandler = (
  request: http.IncomingMessage,
  response: http.ServerResponse,
  body: string,
) => void;

/** The legacy `/pathways?skill=` map, as nginx reads it. */
function legacyMap(amp: string): Map<string, string> {
  const file = join(amp, "artifacts", "pathways-nginx-map.conf");
  const map = new Map<string, string>();
  if (!existsSync(file)) return map;
  for (const [, key, value] of readFileSync(file, "utf8").matchAll(
    /^\s+("[^"]*"|\S+)\s+(\S+);$/gm,
  ))
    map.set(key!.replace(/^"|"$/g, ""), value!);
  return map;
}

/** Resolve built documents the same way for a full preview and a
 * development server serving the library alongside the live app. */
function builtFiles(dist: string) {
  const root = resolve(dist);
  const pathways = legacyMap(resolve(root, ".."));
  const isFile = (path: string) => {
    const full = join(root, normalize(path));
    return full.startsWith(root) && existsSync(full) && statSync(full).isFile()
      ? full
      : null;
  };
  const pages = ["/schools", "/schools/trust", "/schools/study"];
  const served = (path: string, search: URLSearchParams): string | null => {
    if (path === "/") return isFile("/home.html");
    if (path === "/pathways" || path === "/pathways/") {
      const document =
        pathways.get(search.get("skill") ?? "") ??
        pathways.get("default") ??
        "/pathways/index.html";
      return isFile(document);
    }
    // The search screen: one document for `/find` and every
    // `/find/<words>`, whatever its words look like (`6.NS.A.1`).
    if (path === "/find" || path.startsWith("/find/")) return isFile("/find/index.html");
    // Every film, and one document for every search of them.
    if (path === "/films") return isFile("/films/index.html");
    if (path === "/films/find" || path.startsWith("/films/find/"))
      return isFile("/films/find/index.html");
    if (["/pathways/", "/versus/", "/films/", "/worksheets/"].some((at) => path.startsWith(at)))
      return isFile(path) ?? isFile(`${path}/index.html`);
    if (
      [
        ...pages,
        "/schools/scope-and-sequence",
        "/research",
        "/research/pilot",
        "/versus",
        "/worksheets",
        "/math-placement-test",
        "/math-ai",
        "/learn-algebra",
      ].includes(path.replace(/\/$/, "")) ||
      /^\/games(?:\/[a-z0-9-]+)?\/?$/.test(path)
    )
      return isFile(`${path.replace(/\/$/, "")}/index.html`);
    if (path.startsWith("/research/")) return isFile(path);
    if (extname(path)) return isFile(path);
    return knownDocumentPath(path) ? isFile("/index.html") : null;
  };
  return { served, root };
}

/** Only the library and its assets. Vite owns the app, including the
 * learner's map at /pathways, and proxies /api to the local server. */
export function libraryPreview(dist: string) {
  const { served } = builtFiles(dist);
  return (
    request: http.IncomingMessage,
    response: http.ServerResponse,
    next: () => void,
  ) => {
    if (request.method !== "GET" && request.method !== "HEAD") return next();
    const url = new URL("http://localhost" + (request.url ?? "/"));
    const path = url.pathname;
    const asset = path.startsWith("/assets/");
    const library =
      /^\/pathways\/[^/]+\/?$/.test(path) ||
      /^\/(find|films|worksheets|games)(\/|$)/.test(path) ||
      /^\/(math-placement-test|math-ai|learn-algebra)\/?$/.test(path);
    if (!asset && !library) return next();
    const file = served(path, url.searchParams);
    if (!file) {
      if (asset) return next();
      response.writeHead(404, { "Cache-Control": "no-store" });
      response.end("Page not found");
      return;
    }
    sendFile(file, response);
  };
}

function sendFile(file: string, response: http.ServerResponse) {
  response.writeHead(200, {
    "Content-Type": types[extname(file)] ?? "application/octet-stream",
    "Cache-Control": "no-cache",
  });
  createReadStream(file)
    .on("error", (error) => response.destroy(error))
    .pipe(response);
}

export function distServer({
  dist,
  port,
  api,
}: {
  dist: string;
  port: number;
  api?: ApiHandler;
}) {
  const { served, root } = builtFiles(dist);
  const server = http.createServer((request, response) => {
    const url = new URL(request.url ?? "/", `http://127.0.0.1:${port}`);
    let path = url.pathname;
    try {
      path = decodeURIComponent(url.pathname);
    } catch {
      // A malformed escape is served as typed, as nginx does.
    }
    if (path.startsWith("/api/")) {
      let body = "";
      request.on("data", (chunk) => (body += chunk));
      request.on("end", () => {
        if (api) api(request, response, body);
        else response.writeHead(204).end();
      });
      return;
    }
    const file = served(path, url.searchParams);
    if (!file) {
      response.writeHead(404, {
        "Content-Type": types[".html"],
        "Cache-Control": "no-store",
      });
      createReadStream(join(root, "404.html")).pipe(response);
      return;
    }
    sendFile(file, response);
  });
  return {
    origin: `http://127.0.0.1:${port}`,
    listen: () =>
      new Promise<void>((done, fail) => {
        server.once("error", fail);
        server.listen(port, "127.0.0.1", () => done());
      }),
    close: () => new Promise<void>((done) => server.close(() => done())),
  };
}
