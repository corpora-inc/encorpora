import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

// The avatar contact sheet's own entry: it resolves `three` from amp's
// node_modules and is never part of the app's build.
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  server: {
    host: "127.0.0.1",
    port: 4791,
    strictPort: false,
    fs: { allow: [fileURLToPath(new URL("../..", import.meta.url))] },
  },
});
