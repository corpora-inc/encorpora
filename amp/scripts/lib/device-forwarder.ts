/**
 * The way an iPad on a cable reaches this machine's fixture
 * (verify-house-device.ts): a forwarder on the network the iPad is on, for
 * as long as a run lasts. It answers one address only: the first that asks
 * with the run's own key (the iPad, opening the first page). Another machine
 * on the network does not have the key, and is answered nothing.
 *
 * The iPad reaches it over plain http at this machine's network address,
 * which a browser does not count as a secure context: `crypto.randomUUID`
 * is not there, and AMP does not start without it (in production every
 * page is https). The iPad trusts no certificate of this machine's, and
 * nothing can be installed on it from here. So each HTML document is given
 * one script ahead of its own that supplies what the address withholds, and
 * nothing else of the page is changed: its layout, its fields and its
 * keyboard are the device's own.
 */
import { Agent, createServer, request, type Server } from "node:http";
import { connect } from "node:net";

const SUPPLY_PATH = "/__house-device/supply.js";
/** What a page at a plain-http address is not given, and AMP needs to start. */
const SUPPLY = `(() => {
  if (typeof crypto.randomUUID === "function") return;
  crypto.randomUUID = () => {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
  };
})();
`;
const TAG = `<script src="${SUPPLY_PATH}"></script>`;

/** The document with the supplying script ahead of every script of its own. */
export function supplied(html: string): string {
  const head = /<head(?:\s[^>]*)?>/i.exec(html);
  if (head) {
    const at = head.index + head[0].length;
    return html.slice(0, at) + TAG + html.slice(at);
  }
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html);
  const at = doctype ? doctype[0].length : 0;
  return html.slice(0, at) + TAG + html.slice(at);
}

/** What the first page a device opens must be asked for with. */
export const KEY = "run";

/** Forwards `host:port` to this machine's own `to` port, for one caller:
 * the first that asks for a page with `key` (`?run=<key>`). */
export async function deviceForwarder(
  host: string,
  port: number,
  to: number,
  key: string,
): Promise<Server> {
  let device: string | undefined;
  const mine = (address: string | undefined, asked = "") => {
    if (
      device === undefined &&
      new URL(asked, "http://device").searchParams.get(KEY) === key
    )
      device = address;
    return device !== undefined && address === device;
  };
  // A page of the development server is a thousand small files.
  const agent = new Agent({ keepAlive: true, maxSockets: 32 });
  const server = createServer((asked, answer) => {
    if (!mine(asked.socket.remoteAddress, asked.url)) {
      asked.socket.destroy();
      return;
    }
    if (asked.url === SUPPLY_PATH) {
      answer.writeHead(200, {
        "content-type": "text/javascript; charset=utf-8",
        "cache-control": "no-store",
      });
      answer.end(SUPPLY);
      return;
    }
    const upstream = request(
      {
        host: "127.0.0.1",
        port: to,
        agent,
        method: asked.method,
        path: asked.url,
        // Unpacked, so a document can be read.
        headers: { ...asked.headers, "accept-encoding": "identity" },
      },
      (got) => {
        const html = String(got.headers["content-type"] ?? "").startsWith(
          "text/html",
        );
        if (!html) {
          answer.writeHead(got.statusCode ?? 502, got.headers);
          got.pipe(answer);
          return;
        }
        const parts: Buffer[] = [];
        got.on("data", (part: Buffer) => parts.push(part));
        got.on("end", () => {
          const body = Buffer.from(
            supplied(Buffer.concat(parts).toString("utf8")),
          );
          const {
            "content-length": _length,
            "transfer-encoding": _encoding,
            ...headers
          } = got.headers;
          answer.writeHead(got.statusCode ?? 502, {
            ...headers,
            "content-length": body.length,
          });
          answer.end(body);
        });
        got.on("error", () => answer.destroy());
      },
    );
    upstream.on("error", () => answer.destroy());
    asked.pipe(upstream);
  });
  // A socket the page opens (the development server's own) is handed on as it is.
  server.on("upgrade", (asked, socket, head) => {
    if (!mine(asked.socket.remoteAddress)) {
      socket.destroy();
      return;
    }
    const upstream = connect(to, "127.0.0.1", () => {
      const lines = [`${asked.method} ${asked.url} HTTP/1.1`];
      for (let i = 0; i < asked.rawHeaders.length; i += 2)
        lines.push(`${asked.rawHeaders[i]}: ${asked.rawHeaders[i + 1]}`);
      upstream.write(`${lines.join("\r\n")}\r\n\r\n`);
      upstream.write(head);
      socket.pipe(upstream).pipe(socket);
    });
    const end = () => {
      socket.destroy();
      upstream.destroy();
    };
    socket.on("error", end);
    upstream.on("error", end);
  });
  server.on("close", () => agent.destroy());
  await new Promise<void>((done, fail) => {
    server.once("error", fail);
    server.listen(port, host, done);
  });
  return server;
}
