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

/** Serves `dir` on a free local port. A path with no file gets `index.html`, as a single-page app expects.
 *  `host` 0.0.0.0 serves it to the network, for a device; `port` asks for one that stays the same. */
export async function serve(dir: string, at: { host?: string; port?: number } = {}): Promise<Served> {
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
      // A file that is not there has no real place: its name's own place decides.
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
      // The file that is sent is looked at again: an index that is a link out of the directory is not followed.
      const real = await realpath(file).catch(() => null);
      if (!real || !inside(real)) {
        response.writeHead(real ? 403 : 404).end();
        return;
      }
      // The file that was looked at is the one that is sent, and a download given up closes it.
      const sent = createReadStream(real);
      sent.on("error", () => response.destroy());
      response.on("close", () => sent.destroy());
      response.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
      sent.pipe(response);
    })().catch(() => {
      // An address that is no address (a broken escape) or a file that went: the request fails, the server goes on.
      if (response.headersSent) response.destroy();
      else response.writeHead(400).end();
    });
  });
  await new Promise<void>((done, fail) => {
    server.once("error", fail);
    server.listen(at.port ?? 0, at.host ?? "127.0.0.1", done);
  });
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://${at.host ?? "127.0.0.1"}:${port}`,
    close: () =>
      new Promise((done) => {
        server.closeAllConnections();
        server.close(() => done());
      }),
  };
}
