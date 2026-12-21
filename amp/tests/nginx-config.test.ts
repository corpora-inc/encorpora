import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const conf = readFileSync("docker/nginx.conf", "utf8");
const headers = readFileSync("docker/security-headers.conf", "utf8");

test("every location that sets a header also includes the security headers", () => {
  // nginx silently drops inherited add_header lines in a location with its own.
  const locations = [...conf.matchAll(/location [^{]+\{([^}]*)\}/g)];
  assert.ok(locations.length > 5);
  for (const [block, body] of locations) {
    if (!/add_header/.test(body!)) continue;
    assert.match(
      body!,
      /include \/etc\/nginx\/amp-security-headers\.conf;/,
      block,
    );
  }
  assert.doesNotMatch(
    conf.replace(/location [^{]+\{[^}]*\}/g, ""),
    /^\s*add_header/m,
    "headers belong in the snippet, not the server block",
  );
});

test("a missing file is a 404, and prefix routes win over the file rule", () => {
  assert.match(
    conf,
    /location ~ \\\.\[A-Za-z0-9\]\+\$ \{[^}]*try_files \$uri =404;/,
  );
  assert.match(conf, /location \^~ \/assets\//);
  assert.match(conf, /location \^~ \/pathways\//);
});

test("the sitemap is read fresh, at its address and at its earlier one", () => {
  for (const [path, file] of [
    ["sitemap", "\\$uri"],
    ["sitemap-pages", "\\/sitemap\\.xml"],
  ]) {
    const block =
      new RegExp(`location = /${path}\\.xml \\{([^}]*)\\}`).exec(conf)?.[1] ?? "";
    assert.match(block, /add_header Cache-Control "no-cache";/, path);
    assert.match(block, new RegExp(`try_files ${file} =404;`), path);
  }
});

test("a 404 is never stored, so a file missing mid-rollout loads on reload", () => {
  assert.match(conf, /error_page 404 \/404\.html;/);
  const block = /location = \/404\.html \{([^}]*)\}/.exec(conf)?.[1] ?? "";
  assert.match(block, /add_header Cache-Control "no-store" always;/);
});

test("the security headers are complete and scripts stay restricted", () => {
  for (const header of [
    "Strict-Transport-Security",
    "X-Content-Type-Options",
    "Referrer-Policy",
    "Permissions-Policy",
    "Content-Security-Policy",
  ])
    assert.ok(headers.includes(`add_header ${header} `), header);
  const script = /script-src ([^;]+);/.exec(headers)?.[1] ?? "";
  assert.doesNotMatch(script, /unsafe-inline|unsafe-eval|https:(?!\/\/)/);
  assert.match(headers, /frame-ancestors 'self' https:\/\/corpora\.inc;/);
});

test("the camera is ours alone, and a class code stays out of access logs", () => {
  assert.match(
    headers,
    /Permissions-Policy "camera=\(self\), microphone=\(\), geolocation=\(\)"/,
  );
  assert.match(conf, /location \^~ \/join\/ \{\s*access_log off;/);
});

test("a family's progress link stays out of search and sends no referrer", () => {
  const block = /location = \/p \{([^}]*)\}/.exec(conf)?.[1] ?? "";
  assert.match(block, /X-Robots-Tag "noindex, nofollow" always;/);
  assert.match(block, /include \/etc\/nginx\/amp-security-headers\.conf;/);
  // The later header is the one browsers use.
  assert.match(
    block,
    /amp-security-headers\.conf;[\s\S]*Referrer-Policy no-referrer always;/,
  );
});

test("the component gallery stays out of search", () => {
  // `/design` and the documents it frames (`/design/canvas`, `/design/specimen/<id>`).
  const block =
    /location ~ \^\/design\(\?:\/\|\$\) \{([\s\S]*?)\n  \}/.exec(conf)?.[1] ?? "";
  assert.match(block, /X-Robots-Tag "noindex, nofollow" always;/);
  assert.match(block, /include \/etc\/nginx\/amp-security-headers\.conf;/);
  // Only the gallery's known addresses (document-routes.ts) are served.
  assert.match(block, /if \(\$amp_route_known = 0\) \{ return 404; \}/);
});

/** Whether a CSP directive allows an https URL. A `*.host` source matches
 * subdomains only, never the bare host (CSP3 §6.7.2.6). */
function allows(directive: string, url: string) {
  const sources = new RegExp(`(?:^|; )${directive} ([^;]+)`).exec(
    /Content-Security-Policy "([^"]+)"/.exec(headers)?.[1] ?? "",
  )?.[1];
  assert.ok(sources, `no ${directive}`);
  const host = new URL(url).host;
  return sources.split(" ").some((source) => {
    const match = /^https:\/\/(\*\.)?([^/]+)$/.exec(source);
    if (!match) return false;
    return match[1] ? host.endsWith(`.${match[2]}`) : host === match[2];
  });
}

test("every host GA4 sends to with ad storage granted is allowed", () => {
  // From the live tag on 2026-11-17: with US ad storage granted the hits move
  // off the regional collectors, and a blocked host silently empties GA.
  for (const url of [
    "https://region1.google-analytics.com/g/collect",
    "https://analytics.google.com/g/collect",
    "https://region1.analytics.google.com/g/collect",
    "https://www.google.com/g/collect",
    "https://stats.g.doubleclick.net/g/collect",
    "https://www.googletagmanager.com/gtag/js",
  ]) {
    assert.ok(allows("connect-src", url), `connect-src blocks ${url}`);
    assert.ok(allows("img-src", url), `img-src blocks ${url}`);
  }
  assert.ok(!allows("connect-src", "https://google.com.evil.example/x"));
});

test("watch pages are documents of their own, and an unknown film is a 404", () => {
  // `/films/<slug>`, with or without a trailing slash, is the file the
  // library build wrote (scripts/build-library.tsx); never the app's shell,
  // never a redirect.
  const block = /location \^~ \/films\/ \{([^}]*)\}/.exec(conf)?.[1] ?? "";
  assert.match(block, /try_files \$uri \$uri\/index\.html =404;/);
  assert.match(block, /include \/etc\/nginx\/amp-security-headers\.conf;/);
  assert.match(block, /add_header Cache-Control "no-cache";/);
  assert.doesNotMatch(block, /return 30|rewrite|@application|index\.html =404;[\s\S]*index\.html/);
  // The film's bytes are the CDN's, which the page may play.
  assert.ok(allows("media-src", "https://d38iwc9748jekz.cloudfront.net/amp/x.mp4"));
  assert.ok(allows("img-src", "https://d38iwc9748jekz.cloudfront.net/amp/x.jpg"));
});

test("the search screen is one document for every search, kept out of search engines", () => {
  // `/find` and `/find/<words>` (src/library/find-page.tsx); `^~` so a
  // search for `6.NS.A.1` is never taken for a missing file.
  // `/films/find` and `/films/find/<words>` are the films' search
  // (src/library/films-page.tsx).
  for (const [pattern, document] of [
    [/location = \/find \{([^}]*)\}/, "/find/index.html"],
    [/location \^~ \/find\/ \{([^}]*)\}/, "/find/index.html"],
    [/location = \/films\/find \{([^}]*)\}/, "/films/find/index.html"],
    [/location \^~ \/films\/find\/ \{([^}]*)\}/, "/films/find/index.html"],
  ] as const) {
    const block = pattern.exec(conf)?.[1] ?? "";
    assert.ok(block.includes(`try_files ${document} =404;`), document);
    assert.match(block, /add_header X-Robots-Tag "noindex, follow" always;/);
    assert.match(block, /include \/etc\/nginx\/amp-security-headers\.conf;/);
    assert.match(block, /add_header Cache-Control "no-cache";/);
    assert.doesNotMatch(block, /return 30|rewrite|@application/);
  }
});
