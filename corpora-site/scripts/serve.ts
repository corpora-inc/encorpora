import { startServer } from "./server.js";
// PORT keeps a preview at one address across rebuilds.
const { server, url } = await startServer(undefined, Number(process.env.PORT ?? 0));
console.log(`Local: ${url}`);
process.on("SIGINT", () => server.close());
process.on("SIGTERM", () => server.close());
