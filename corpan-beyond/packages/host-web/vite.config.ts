import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const at = (rel: string): string => fileURLToPath(new URL(rel, import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    // The house parts are compiled from source outside this workspace, so
    // every react import must land on this package's single copy.
    dedupe: ["react", "react-dom", "@radix-ui/react-dialog", "@radix-ui/react-toast"],
    alias: [
      { find: /^@house$/, replacement: at("../../../ui/parts/src/index.ts") },
      { find: /^@house\//, replacement: `${at("../../../ui/parts/src")}/` },
    ],
  },
  server: {
    fs: {
      // The dev server must be allowed to serve the house parts' source,
      // which lives at the monorepo root, outside corpan-beyond.
      allow: [at("../.."), at("../../../ui/parts")],
    },
  },
});
