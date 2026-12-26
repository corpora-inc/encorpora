import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The demo pages, one for each part. The parts themselves are not built: a product compiles them from source.
const page = (name: string) => fileURLToPath(new URL(`demo/${name}.html`, import.meta.url));

export default defineConfig({
  root: "demo",
  plugins: [react()],
  clearScreen: false,
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    rollupOptions: { input: { shell: page("shell"), composer: page("composer"), sheet: page("sheet"), controls: page("controls"), dialog: page("dialog"), rows: page("rows"), conversation: page("conversation") } },
  },
});
