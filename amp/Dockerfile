# syntax=docker/dockerfile:1.7
# AMP: one build, three images. `api` runs the Fastify server, its migrations
# and its scheduled jobs; `web` serves the built browser app; `render` is the
# internal HTML-to-PDF service for workbooks (src/render-service).
# Official node:22.23.4-bookworm-slim index, rebuilt 2026-10-28. Node stays
# 22.23.4 (October 21 security release). The previous index was the Oct 21 image.
ARG NODE_IMAGE=node:22.23.4-bookworm-slim@sha256:4b150b48b4116e2a22f2c39cc27025fbf4f153e2078fd3b14d159fdb5c7279da
# A prior `api` image whose publication PDFs this build may reuse (by the SHA-256
# of each document's print HTML and the renderer; see scripts/publication-cache.ts).
# The deploy pipeline passes the previous release; empty by default.
ARG PDF_SEED=pdf-seed-none
# The live `web` image, whose hashed files this one keeps serving for a few
# releases (scripts/carry-web-assets.mjs), so a tab opened before a deploy, or
# a page from an old pod mid-rollout, never asks for a file that is gone. The
# deploy pipeline passes the release it replaces; empty by default.
ARG WEB_SEED=web-seed-none

FROM ${NODE_IMAGE} AS node-base
# Node's bundled roots are independent of Debian's trust store. Install the
# eMudhra distrust update and use that store for npm, builds, and outbound TLS.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && dpkg --compare-versions "$(dpkg-query -W -f='${Version}' ca-certificates)" ge 20250419~deb12u2 \
    && rm -rf /var/lib/apt/lists/*
ENV NODE_OPTIONS=--use-openssl-ca

FROM node-base AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

# The lesson search model (src/search/model.json): fetched once and verified by
# SHA-256 in its own stage, so the layer is reused until a pin changes. The
# API never downloads it.
FROM node-base AS search-model
WORKDIR /app
COPY src/search/model.json ./src/search/model.json
COPY scripts/fetch-search-model.mjs ./scripts/fetch-search-model.mjs
RUN node scripts/fetch-search-model.mjs /app/models/search/all-minilm-l6-v2

FROM dependencies AS build
COPY . .
COPY --from=search-model /app/models ./models
# Public browser OIDC settings (never a client secret), baked per environment.
ARG VITE_AMP_AUTHORITY=""
ARG VITE_AMP_CLIENT_ID=""
ARG VITE_AMP_SCOPES=""
ARG VITE_AMP_RESOURCE=""
# Type checking is CI's job; the image only bundles.
# build:search embeds every search document with the vendored model (no
# network), so the API serves nearest neighbours from its first request.
# It runs first: the library's search index (build-library.tsx) reuses
# those vectors for each word's nearest pages, and must have the model.
RUN npm run build:search && npx vite build \
    && AMP_LIBRARY_SEARCH_SEMANTIC=required npm run build:public-pathways \
    && npm run build:server
# The release this image is: the full source commit and the UTC build time,
# passed by the deploy pipeline (public; see src/server/build-info.ts).
# Declared after the bundle, so a new commit reuses every layer above. The web
# serves them at /version.json; the API reports them in /api/v1/health.
ARG SOURCE_COMMIT=""
ARG BUILT_AT=""
RUN node -e 'const [commit, builtAt] = process.argv.slice(1).map((v) => v || null); \
  require("fs").writeFileSync("dist/version.json", JSON.stringify({ commit, builtAt }) + "\n")' \
  "$SOURCE_COMMIT" "$BUILT_AT"

# No seed: an empty publications directory.
FROM node-base AS pdf-seed-none
RUN mkdir -p /app/artifacts/publications
FROM ${PDF_SEED} AS pdf-seed

# PDF tooling is build-only. The browser and Poppler never enter the API image.
FROM node-base AS chrome
WORKDIR /app
ENV CORPORA_CHROME_CACHE=/opt/corpora-chrome
COPY --from=dependencies /app/node_modules/playwright-core ./node_modules/playwright-core
COPY browser-security.mjs ./browser-security.mjs
COPY scripts/install-browser.mjs ./scripts/install-browser.mjs
RUN apt-get update && apt-get install -y --no-install-recommends curl unzip \
    && node node_modules/playwright-core/cli.js install-deps chromium \
    && node scripts/install-browser.mjs \
    && rm -rf /var/lib/apt/lists/*

FROM chrome AS pdf-build
COPY --from=dependencies /app/node_modules ./node_modules
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/amp-playwright
RUN apt-get update \
    && apt-get install -y --no-install-recommends poppler-utils \
    && rm -rf /var/lib/apt/lists/*
COPY . .
# PDFs are reused per document (same print HTML, same renderer, verified bytes)
# from the local cache mount or the seed image; the rest render in parallel.
# The release directory is outside the cache mount and contains delivery files only.
RUN --mount=type=cache,id=amp-pdf-build-v1,target=/app/artifacts,sharing=locked \
    --mount=type=bind,from=pdf-seed,source=/app/artifacts,target=/pdf-seed \
    CORPORA_PDF_BUILD=1 node_modules/.bin/tsx scripts/build-pdf-release.ts /app/pdf-release --seed /pdf-seed/publications

# The PDFs as a module (docs/deployment.md, "Modules"): the release directory
# alone, at the path the api image serves it from. `--target
# module-publications` builds it by itself. A caller that already has the
# module for these inputs (scripts/module-key.mjs) passes it as the named
# context of the same name; it replaces this stage, so no PDF stage runs and
# no seed is pulled. Without it, this stage builds the PDFs as before.
FROM scratch AS module-publications
COPY --from=pdf-build /app/pdf-release /app/artifacts

# The render service is one bundled file plus playwright-core (no other
# dependencies), so its image carries Node, Chromium and nothing else.
FROM dependencies AS render-build
COPY browser-security.mjs ./browser-security.mjs
COPY src/render-service ./src/render-service
RUN node_modules/.bin/esbuild src/render-service/main.ts --bundle --platform=node \
      --format=esm --target=node22 --external:playwright-core --outfile=/out/main.mjs

FROM chrome AS render
ENV NODE_ENV=production PLAYWRIGHT_BROWSERS_PATH=/opt/amp-playwright \
    AMP_RENDER_HOST=0.0.0.0 AMP_RENDER_PORT=8080 HOME=/tmp
WORKDIR /app
COPY --from=dependencies /app/node_modules/playwright-core ./node_modules/playwright-core
# Runtime and publication builds share the patched browser and system fonts.
RUN rm -rf /tmp/*
COPY --from=render-build /out/main.mjs ./main.mjs
RUN printf '{"type":"module"}\n' > package.json
# Non-root; writes only to /tmp (mount a tmpfs with a read-only root).
USER 65532:65532
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=6s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.AMP_RENDER_PORT||8080)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "main.mjs"]

# The arcade's games (docs/rewards.md, "The shelf in production"). This
# build's context is amp/, which cannot see them. A caller passes the named
# context `arcade`: a directory laid out as the repository, holding arcade/
# and the directories its games import, and nothing of amp/
# (`--build-context arcade=<dir>`). It replaces this empty stage of the same
# name. Without it the shelf has no games.
FROM scratch AS arcade

# Every game fit to ship, built by the arcade kit into /app/arcade-shelf. The
# stage reads only the `arcade` context, so a commit that leaves it unchanged
# reuses the built games.
FROM node-base AS arcade-shelf
WORKDIR /src
COPY --from=arcade . ./
# The kit installs a game's dependencies only when it has none: a local
# checkout's node_modules (another platform's binaries) never reach the build.
# Disk is short where images are built: `--lean` removes each game's
# dependencies once it is placed, npm's download cache is a build mount, and
# the sources are removed in the same step, so the layer keeps only the shelf.
RUN --mount=type=cache,id=amp-arcade-npm-v1,target=/root/.npm \
    find /src -name node_modules -type d -prune -exec rm -rf {} + \
    && if [ -f arcade/kit/bin/shelf.ts ]; then \
         node arcade/kit/bin/shelf.ts arcade/games /app/arcade-shelf --lean; \
       else \
         mkdir -p /app/arcade-shelf \
         && printf '{\n  "schema": 1,\n  "games": []\n}\n' > /app/arcade-shelf/shelf.json \
         && echo "No arcade context: the shelf has no games"; \
       fi \
    && find /src -mindepth 1 -delete

# The games as a module: the shelf alone. `--target module-shelf` builds it;
# a caller that has it for these inputs passes the named context of the same
# name, and no games stage runs.
FROM scratch AS module-shelf
COPY --from=arcade-shelf /app/arcade-shelf /app/arcade-shelf

FROM node-base AS api
ENV NODE_ENV=production AMP_HOST=0.0.0.0 AMP_PORT=8080
WORKDIR /app
COPY package.json package-lock.json ./
# onnxruntime-node ships every platform's runtime; keep this one's.
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force \
    && arch="$(node -p process.arch)" \
    && find node_modules/onnxruntime-node/bin -mindepth 3 -maxdepth 3 -type d \
         ! -path "*/linux/${arch}" -exec rm -rf {} + \
    && test -f "node_modules/onnxruntime-node/bin/napi-v6/linux/${arch}/onnxruntime_binding.node"
# The arcade's shelf, read once at start where rewards are offered
# (AMP_REWARDS); with rewards offered nowhere it is never read. A module's
# image is copied whole with --link: its layer is the module's own, so a
# release whose module is unchanged pushes and pulls nothing new for it.
COPY --link --from=module-shelf / /
ENV AMP_ARCADE_SHELF=/app/arcade-shelf
COPY --from=build /app/browser-security.mjs ./browser-security.mjs
COPY --from=build /app/src ./src
COPY --from=build /app/scripts ./scripts
# External configuration (scripts/external-config.ts) runs from this image at deploy.
COPY --from=build /app/infra ./infra
COPY --from=build /app/migrations ./migrations
COPY --from=build /app/books ./books
# The search model and document vectors (npm run build:search).
COPY --from=build /app/models ./models
# The PDFs: /app/artifacts (publications and books).
COPY --link --from=module-publications / /
COPY --from=build /app/tsconfig.json ./
ARG SOURCE_COMMIT=""
ARG BUILT_AT=""
ENV AMP_BUILD_COMMIT=${SOURCE_COMMIT} AMP_BUILD_TIME=${BUILT_AT}
USER 65532:65532
# Verify default delivery paths and access guards as the actual runtime user.
RUN --network=none node_modules/.bin/tsx scripts/verify-pdf-delivery.ts
# Search loads its model and vectors offline, and answers within budget.
RUN --network=none node_modules/.bin/tsx scripts/verify-search.ts
EXPOSE 8080
# The compiled server: no TypeScript compiling in production. It stays in
# src/server so the source's relative paths (artifacts, styles) still resolve.
# Bytecode is kept, so a server that has been quiet doesn't recompile its code
# for the next parent.
CMD ["node", "--no-flush-bytecode", "src/server/main.mjs"]

# No seed: nothing earlier to keep. This stage is part of the PDF renderer's
# fingerprint (its name is in the preamble), so it names nothing the web
# image serves: with no earlier files, the carry finds none and keeps none.
FROM node-base AS web-seed-none
RUN mkdir -p /usr/share/amp-web
FROM ${WEB_SEED} AS web-seed

# This build's files plus the earlier releases' still within the window.
FROM node-base AS web-assets
WORKDIR /app
ARG BUILT_AT=""
COPY scripts/carry-web-assets.mjs ./scripts/carry-web-assets.mjs
COPY --from=build /app/dist/assets ./assets
RUN --mount=type=bind,from=web-seed,source=/usr/share,target=/seed \
    BUILT_AT="$BUILT_AT" node scripts/carry-web-assets.mjs ./assets \
      /seed/nginx/html/assets /seed/amp-web/releases.json ./releases.json
# Each public page's sitemap date: the previous image's while the page says
# the same, else this build's (scripts/sitemap-dates.mjs, docs/seo.md).
COPY scripts/sitemap-dates.mjs ./scripts/sitemap-dates.mjs
COPY --from=build /app/dist/sitemap-pages.xml ./sitemap-pages.built.xml
COPY --from=build /app/artifacts/page-digests.json ./page-digests.json
RUN --mount=type=bind,from=web-seed,source=/usr/share,target=/seed \
    BUILT_AT="$BUILT_AT" node scripts/sitemap-dates.mjs date \
      ./sitemap-pages.built.xml ./page-digests.json \
      /seed/amp-web/page-dates.json ./sitemap-pages.xml ./page-dates.json

# 1.27 is end of life and misses the October 2026 stable fixes (1.30.6).
FROM nginxinc/nginx-unprivileged:1.30.6-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03 AS web
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/security-headers.conf /etc/nginx/amp-security-headers.conf
COPY --from=build /app/artifacts/pathways-nginx-map.conf /etc/nginx/conf.d/00-pathways-map.conf
COPY --from=build /app/artifacts/document-routes-nginx-map.conf /etc/nginx/conf.d/01-document-routes-map.conf
COPY --from=build /app/dist /usr/share/nginx/html
COPY --from=web-assets /app/assets /usr/share/nginx/html/assets
COPY --from=web-assets /app/releases.json /usr/share/amp-web/releases.json
COPY --from=web-assets /app/sitemap-pages.xml /usr/share/nginx/html/sitemap-pages.xml
COPY --from=web-assets /app/page-dates.json /usr/share/amp-web/page-dates.json
