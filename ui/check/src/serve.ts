// A plain file server for a built product or a folder of pages, so the check
// can be pointed at a directory as well as at a URL.

import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
};

export interface Served {
  url: string;
  close(): Promise<void>;
}

/** Serves `dir` on a free local port. A path with no file gets `index.html`, as a single-page app expects. */
export async function serve(dir: string): Promise<Served> {
  const root = await realpath(path.resolve(dir));
  const server = createServer((request, response) => {
    void (async () => {
      const wanted = decodeURIComponent(new URL(request.url ?? "/", "http://local").pathname);
      let file = path.join(root, wanted);
      // Nothing outside the directory is served, by its name or through a link in it.
      const inside = (to: string) => {
        const from = path.relative(root, to);
        return from === "" || (!from.startsWith("..") && !path.isAbsolute(from));
      };
      if (!inside(file) || !inside(await realpath(file).catch(() => file))) {
        response.writeHead(403).end();
        return;
      }
      let found = await stat(file).catch(() => null);
      if (found?.isDirectory()) {
        file = path.join(file, "index.html");
        found = await stat(file).catch(() => null);
      }
      if (!found && path.extname(wanted) === "") {
        file = path.join(root, "index.html");
        found = await stat(file).catch(() => null);
      }
      if (!found) {
        response.writeHead(404).end("not found");
        return;
      }
      response.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
      createReadStream(file).pipe(response);
    })();
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise((done) => {
        server.closeAllConnections();
        server.close(() => done());
      }),
  };
}
