#!/usr/bin/env node
/**
 * Generate `web/io/data/corpan-packs.json` from `web/data/packs.json`.
 *
 * The home page lists every pack the public packs page lists. Both read the
 * same registry, with the same rule for what is shown (`listed` and
 * `webListed`, as in `web/pages/build.js`), so a pack added, renamed or
 * hidden there is right on the home page by doing nothing.
 *
 * The picture's address is the one `web/pages/build.js` copies the avatar to:
 * `/assets/<id>-avatar<ext>`.
 */

const fs = require("fs");
const path = require("path");

const REPO_ROOT = path.join(__dirname, "..", "..");
const SOURCE = path.join(REPO_ROOT, "web", "data", "packs.json");
const OUT_FILE = path.join(REPO_ROOT, "web", "io", "data", "corpan-packs.json");

function main() {
  const registry = JSON.parse(fs.readFileSync(SOURCE, "utf-8"));
  const seen = new Set();
  const packs = [];
  for (const pack of registry) {
    if (pack.listed === false || pack.webListed === false) continue;
    // One id can have an entry per platform or app version: show it once.
    if (seen.has(pack.id)) continue;
    seen.add(pack.id);
    if (!pack.landingUrl) continue;
    const source =
      pack.avatarSource ||
      path.join("corpan", "packs", pack.id, `${pack.id}-avatar.png`);
    packs.push({
      id: pack.id,
      name: pack.name,
      tagline: pack.tagline,
      description: pack.description,
      packType: pack.packType,
      status: pack.status,
      // "preview" packs show in the app only with developer mode on.
      channel: pack.channel,
      landingUrl: pack.landingUrl,
      avatarUrl: `/assets/${pack.id}-avatar${path.extname(source) || ".png"}`,
    });
  }
  if (packs.length === 0) {
    console.error("[packs] no listed pack in web/data/packs.json");
    process.exit(1);
  }
  fs.writeFileSync(OUT_FILE, JSON.stringify(packs, null, 2) + "\n");
  console.log(`[packs] Wrote ${OUT_FILE} — ${packs.length} packs`);
}

main();
