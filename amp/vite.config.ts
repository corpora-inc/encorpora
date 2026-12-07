import { defineConfig, searchForWorkspaceRoot } from "vite";
import type { Connect, Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync, realpathSync } from "node:fs";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  GAMES_ALLOW_ORIGIN,
  GAMES_CACHE_CONTROL,
  gamesContentSecurityPolicy,
} from "./src/games/headers";

const serverCrypto = "\0server-only:node-crypto";
/** The browser bundle reaches server-only problem generators (which hash with
 * node:crypto) through the family registry. The dev server cannot externalize
 * a named import, so it would fail to load every page and verification
 * harness; the production build already stubs it. Generation always runs on
 * the server, so a browser call is a bug and fails loudly. */
const serverOnlyCrypto: Plugin = {
  name: "amp-server-only-crypto",
  apply: "serve",
  enforce: "pre",
  resolveId(id, _importer, options) {
    if (!options?.ssr && (id === "node:crypto" || id === "crypto"))
      return serverCrypto;
  },
  load(id) {
    if (id === serverCrypto)
      return `export function createHash() {
  throw new Error("node:crypto is server-only: generate problems on the server.");
}`;
  },
};

/** Local media fixtures (synthetic test patterns) for development and browser
 * verification only. The production build never contains them. */
const fixtureTypes: Record<string, string> = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".jpg": "image/jpeg",
  ".vtt": "text/vtt",
};
const devFixtures: Plugin = {
  name: "amp-dev-fixtures",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use("/__amp-fixtures/pitch/", (request, response) => {
      const name = (request.url ?? "").split("?")[0].replace(/^\//, "");
      const type = fixtureTypes[extname(name)];
      if (!/^pitch-fixture[a-z-]*\.[a-z0-9]+$/.test(name) || !type) {
        response.statusCode = 404;
        response.end();
        return;
      }
      const bytes = readFileSync(
        fileURLToPath(
          new URL(`scripts/fixtures/pitch/${name}`, import.meta.url),
        ),
      );
      // Byte ranges, so every engine can seek and report duration.
      const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? "");
      response.setHeader("Content-Type", type);
      response.setHeader("Accept-Ranges", "bytes");
      if (range) {
        const start = Number(range[1]);
        const end = range[2] ? Number(range[2]) : bytes.length - 1;
        response.statusCode = 206;
        response.setHeader(
          "Content-Range",
          `bytes ${start}-${end}/${bytes.length}`,
        );
        response.end(bytes.subarray(start, end + 1));
        return;
      }
      response.end(bytes);
    });
  },
};

/** The site's raster icons (`/favicon.ico`, the touch icon, the manifest's):
 * the build generates them into `dist` from `public/favicon.svg`
 * (scripts/build-site-icons.ts), and `index.html` names them on every page.
 * The development server serves the same bytes from the same code, so a
 * preview's pages don't ask for an icon that isn't there (a 404, and an
 * error in every console a check or a recording reads). */
const devSiteIcons: Plugin = {
  name: "amp-dev-site-icons",
  apply: "serve",
  configureServer(server) {
    let built: Promise<Map<string, Buffer>> | undefined;
    server.middlewares.use((request, response, next) => {
      const name = (request.url ?? "").split("?")[0]!.slice(1);
      if (!/^(?:favicon\.ico|[a-z0-9-]*icon[a-z0-9-]*\.png)$/.test(name))
        return next();
      built ??= import("./scripts/site-icons.ts").then(
        ({ siteIcons }) =>
          new Map(
            siteIcons(
              readFileSync(
                fileURLToPath(new URL("public/favicon.svg", import.meta.url)),
                "utf8",
              ),
            ),
          ),
      );
      built.then((icons) => {
        const bytes = icons.get(name);
        if (!bytes) return next();
        response.setHeader(
          "Content-Type",
          name.endsWith(".ico") ? "image/x-icon" : "image/png",
        );
        response.end(bytes);
      }, next);
    });
  },
};

/** The design preview's prices (scripts/preview-billing.mjs), only on a dev
 * server started with AMP_PREVIEW_PRICES=1. */
const previewPrices: Plugin = {
  name: "amp-preview-prices",
  apply: "serve",
  async configureServer(server) {
    if (process.env.AMP_PREVIEW_PRICES !== "1") return;
    const { previewBilling } = await import("./scripts/preview-billing.mjs");
    server.middlewares.use(previewBilling(process.env.AMP_DATABASE_URL));
  },
};

/** "New user" on `/dev/personas` (scripts/dev-new-user.ts). `apply: "serve"`
 * is the same gate as the `import.meta.env.DEV` that adds the switcher: a
 * build never registers it, so production has no such endpoint
 * (tests/dev-new-user.test.ts). */
const devNewUserPlugin: Plugin = {
  name: "amp-dev-new-user",
  apply: "serve",
  async configureServer(server) {
    const { devNewUser } = await import("./scripts/dev-new-user.ts");
    server.middlewares.use(devNewUser(process.env.AMP_DATABASE_URL));
  },
};

/** Money art in the browser is files: hashed, cached for good, fetched once
 * and decoded before a money problem shows (`src/web/scene/money-art.ts`).
 * Every other renderer (print, the server, film) keeps the embedded copies,
 * so a document carries its own pictures. */
const sceneArtFiles: Plugin = {
  name: "amp-scene-art-files",
  enforce: "pre",
  async resolveId(source, importer, options) {
    if (options?.ssr || !/(?:^|\/)(?:coin|bill)-art(?:\.[jt]s)?$/.test(source))
      return;
    const resolved = await this.resolve(source, importer, {
      ...options,
      skipSelf: true,
    });
    if (
      resolved &&
      /\/src\/web\/scene\/(?:coin|bill)-art\.ts$/.test(resolved.id)
    )
      return resolved.id.replace(/\.ts$/, ".files.ts");
  },
};

/** The arcade's games (`public/games/`, scripts/build-games.ts) carry the
 * headers nginx gives them (src/games/headers.ts), so the development server
 * runs a game under the policy it ships with. */
const gamesHeaders: Plugin = (() => {
  // Returns nothing: a function returned from `configureServer` would run
  // as a hook after Vite's own middlewares.
  const use = (server: {
    middlewares: {
      use: (path: string, handler: Connect.NextHandleFunction) => unknown;
    };
  }): void => {
    server.middlewares.use("/games/", (request, response, next) => {
      const origin = `http://${request.headers.host ?? "localhost"}`;
      response.setHeader(
        "Content-Security-Policy",
        gamesContentSecurityPolicy(origin),
      );
      response.setHeader("Cache-Control", GAMES_CACHE_CONTROL);
      response.setHeader("Access-Control-Allow-Origin", GAMES_ALLOW_ORIGIN);
      response.setHeader("X-Content-Type-Options", "nosniff");
      next();
    });
  };
  return {
    name: "amp-games-headers",
    configureServer: use,
    configurePreviewServer: use,
  };
})();

/** `/` is the pitch's own document (`home.html` in the build): the shell
 * with the light home entry (`src/web/home-entry.tsx`) in place of the app's.
 * The development server serves `/` the same way, so the pitch is built and
 * verified as visitors get it. */
const homeEntry = "/src/web/home-entry.tsx";
const homeDocument: Plugin = {
  name: "amp-home-document",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use(async (request, response, next) => {
      const url = new URL(request.url ?? "/", "http://localhost");
      if (
        url.pathname !== "/" ||
        request.method !== "GET" ||
        !String(request.headers.accept ?? "").includes("text/html")
      )
        return next();
      try {
        const shell = readFileSync(
          fileURLToPath(new URL("index.html", import.meta.url)),
          "utf8",
        );
        const app = '<script type="module" src="/src/web/main.tsx"></script>';
        if (!shell.includes(app))
          throw new Error("index.html has no app entry to replace");
        // The build's home.html links the app's stylesheets before the
        // pitch's (scripts/build-home-document.ts); here they come from
        // their modules, first.
        const html = await server.transformIndexHtml(
          request.url ?? "/",
          shell.replace(
            app,
            `<script type="module" src="/src/web/app/styles.ts"></script>
    <script type="module" src="${homeEntry}"></script>`,
          ),
        );
        response.setHeader("Content-Type", "text/html");
        response.end(html);
      } catch (error) {
        next(error);
      }
    });
  },
};

/** Regex lookbehind, `(?<=…)` and `(?<!…)`, throws a SyntaxError in Safari
 * before 16.4, inside Vite's default `safari16` target, and esbuild cannot
 * lower it (it emits `new RegExp("…")`). Fail the build on any in browser
 * code: literal, fallback or template source. */
const noRegexLookbehind: Plugin = {
  name: "amp-no-regex-lookbehind",
  apply: "build",
  generateBundle(_options, bundle) {
    if (this.environment?.config.consumer === "server") return;
    for (const chunk of Object.values(bundle)) {
      if (chunk.type !== "chunk") continue;
      const at = chunk.code.search(/\(\?<[=!]/);
      if (at < 0) continue;
      const excerpt = chunk.code.slice(Math.max(0, at - 40), at + 40);
      this.error(
        `${chunk.fileName} has regex lookbehind, which Safari before 16.4 rejects: …${excerpt}… Rewrite it with a capture group or a check of the previous character.`,
      );
    }
  },
};

/** Where this checkout's packages really are. A worktree may link its
 * `node_modules` to another checkout's install (a round's workers share
 * one), and the dev server names a file there by its real path, outside
 * this checkout: KaTeX's less common fonts (Size1, AMS), which only its
 * stylesheet asks for, then answer 403 and math falls back to another
 * face. Allowed by name, they load. A build never reads this. */
const installedPackages = (() => {
  try {
    return [
      realpathSync(fileURLToPath(new URL("node_modules", import.meta.url))),
    ];
  } catch {
    // No install here (a tool reading the config): nothing more to allow.
    return [];
  }
})();

export default defineConfig({
  // A long-running server can keep its prebundled dependencies to itself.
  // Two dev servers sharing one cache rewrite each other's chunks, and pages
  // then load two copies of React.
  cacheDir: process.env.AMP_VITE_CACHE_DIR || undefined,
  plugins: [
    serverOnlyCrypto,
    devFixtures,
    devSiteIcons,
    previewPrices,
    devNewUserPlugin,
    sceneArtFiles,
    homeDocument,
    gamesHeaders,
    noRegexLookbehind,
    react(),
  ],
  optimizeDeps: {
    entries: ["index.html", "src/web/home-entry.tsx"],
    include: [
      "react",
      "react-dom/client",
      "@tanstack/react-router",
      "@tanstack/react-query",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-toast",
      "zod",
      "zustand",
      "zustand/middleware",
      "zustand/vanilla",
      "better-auth/client",
      "better-auth/client/plugins",
      "@better-auth/passkey/client",
      "oidc-client-ts",
      "@tauri-apps/api/core",
      "@tauri-apps/api/event",
      "katex",
    ],
  },
  // A preview on other ports (scripts/design-preview.sh) sets both.
  server: {
    // On CI nothing edits the sources while a check runs, so no dev server
    // watches them: the runner's watcher walked into /run/udev (ELOOP) and
    // past the system's watch limit (ENOSPC), ending whole lanes.
    ...(process.env.CI ? { watch: null } : {}),
    port: Number(process.env.AMP_WEB_PORT ?? 4310),
    fs: {
      allow: [
        searchForWorkspaceRoot(fileURLToPath(new URL(".", import.meta.url))),
        ...installedPackages,
      ],
    },
    proxy: {
      "/api": `http://127.0.0.1:${process.env.AMP_API_PORT ?? 4311}`,
    },
  },
  build: {
    outDir: "dist",
    // The manifest names the home entry's files for home.html
    // (scripts/build-home-document.ts).
    manifest: true,
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL("index.html", import.meta.url)),
        home: fileURLToPath(new URL("src/web/home-entry.tsx", import.meta.url)),
      },
    },
  },
});
