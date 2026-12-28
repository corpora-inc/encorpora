import { loadConfig } from "../src/config.js";
import { buildSite } from "../src/build.js";
// CORPORA_SITE_OUT builds beside a preview that is being served from dist.
await buildSite(await loadConfig(), process.env.CORPORA_SITE_OUT ?? "dist");
