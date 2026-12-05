/**
 * The production build on 127.0.0.1, as nginx serves it (lib/dist-server.ts),
 * for a person to look at. No API: the events collector takes and drops
 * what it is sent, `/api/v1/visit` says answering before an account is on,
 * and everything else answers as for a signed-out visitor. Nothing leaves
 * the machine.
 *
 *     npm run build && npx tsx scripts/serve-dist.ts [--port 4820] [--dist dist]
 */
import { distServer } from "./lib/dist-server";

const argument = (name: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const server = distServer({
  dist: argument("dist") ?? "dist",
  port: Number(argument("port") ?? 4820),
  api: (request, response) => {
    const path = new URL(request.url ?? "/", "http://x").pathname;
    const json = (status: number, body: unknown) =>
      response
        .writeHead(status, { "Content-Type": "application/json" })
        .end(JSON.stringify(body));
    if (path === "/api/v1/events") return json(202, { accepted: 0 });
    if (path === "/api/v1/visit") return json(200, { available: true });
    if (path === "/api/v1/auth-config")
      return json(200, { mode: "accounts", passwords: true, providers: [] });
    if (path === "/api/auth/get-session") return json(200, null);
    response.writeHead(204).end();
  },
});
await server.listen();
console.log(`Serving the build at ${server.origin}/pathways/fraction-addition`);
