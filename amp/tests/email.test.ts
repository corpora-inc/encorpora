/**
 * The central email check (founder, 2026-11-17: every email has an attractive
 * HTML version). Every email AMP sends is in scripts/email-previews.ts, and
 * every provider call is one of the transports below; both lists are
 * enforced, so a new email or a new send path without HTML fails here.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import {
  EMAIL_AREA_COLORS,
  EMAIL_AREA_TOKENS,
  EMAIL_COLORS,
  EMAIL_MARK,
  EMAIL_TOKENS,
  linkedEmail,
  renderEmail,
  retryPayload,
  signUpCodeEmail,
  type Email,
} from "../src/email/email.js";
import { accountEmailSender } from "../src/server/accounts.js";
import { ResendConsentTransport } from "../src/parent-consent/resend.js";
import { resendTransport } from "../src/parent-followup/worker.js";
import {
  followupMail,
  PROGRAM_PATH,
  PROGRAM_SHORT,
  saleOf,
} from "../src/parent-followup/mail.js";
import type { PlanOffers } from "../src/parent-followup/offers.js";
import { fundedPrograms } from "../src/web/lib/funded-programs.js";
import { emailPreviews } from "../scripts/email-previews.js";
import { followupPreviews } from "../scripts/followup-previews.js";

const root = new URL("../", import.meta.url).pathname;
const sources = (dir: string): string[] =>
  readdirSync(join(root, dir)).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(join(root, path)).isDirectory())
      return name === "node_modules" || name === "__tests__"
        ? []
        : sources(path);
    return /\.(ts|tsx|mts|mjs)$/.test(name) ? [path] : [];
  });
const files = [...sources("src"), ...sources("scripts")];
const read = (path: string) => readFileSync(join(root, path), "utf8");

const sample = {
  subject: "Confirm your email for AMP",
  text: "Confirm this address.",
  url: "https://amp.example/verify?t=synthetic",
  action: "Confirm email",
};

/** Each provider call site, and the test below that proves it sends both. */
const TRANSPORTS = [
  "src/parent-consent/resend.ts",
  "src/parent-followup/worker.ts",
  "src/server/accounts.ts",
];

test("every provider call is a known transport", () => {
  const callers = files.filter((path) =>
    /\.emails\.send\(|api\.resend\.com\/emails(?!\/)/.test(read(path)),
  );
  assert.deepEqual(
    callers.sort(),
    TRANSPORTS,
    "A new send path must pass both parts and be exercised in this file",
  );
  // Reading a sent message back (`GET /emails/{id}`) is not a send: one
  // reader, the follow-up job's bounce and complaint read-back.
  const readers = files.filter((path) =>
    /api\.resend\.com\/emails\//.test(read(path)),
  );
  assert.deepEqual(readers, ["src/parent-followup/readback.ts"]);
  assert.match(
    read("src/parent-followup/readback.ts"),
    /method: "GET"/,
    "read-back only reads",
  );
});

test("every email composer has a preview", () => {
  // The automatic follow-up mail's grid and the weekly's are their own
  // files, included by email-previews.ts.
  const previews =
    read("scripts/email-previews.ts") +
    read("scripts/followup-previews.ts") +
    read("scripts/weekly-previews.ts");
  const composers = files.filter(
    (path) =>
      path !== "src/email/email.ts" &&
      path.startsWith("src/") &&
      /\): LinkedMessage \{|\brenderEmail\(|\baccountEmail\(/.test(read(path)),
  );
  assert.ok(composers.length >= 10, composers.join(", "));
  for (const path of composers) {
    const module = relative("scripts", path).replace(/\.tsx?$/, ".js");
    assert.ok(
      previews.includes(`"${module}"`),
      `${path} composes email; add it to scripts/email-previews.ts`,
    );
  }
});

const hrefs = (html: string) =>
  [...html.matchAll(/href="([^"]*)"/g)].map((m) =>
    m[1]!.replace(/&amp;/g, "&"),
  );

test("every email has both parts, in the branded layout", () => {
  const previews = emailPreviews();
  assert.equal(new Set(previews.map((p) => p.id)).size, previews.length);
  for (const { id, email } of previews) {
    const { subject, html, text } = email;
    assert.ok(subject && !/[\r\n]/.test(subject), id);
    assert.ok(text.trim(), `${id}: plain text`);
    assert.doesNotMatch(
      text,
      /<\/?(?:a|p|br|div|span|table|td|tr|img|html|body|ul|li|h1)\b[^@>]*>/i,
      `${id}: tags in plain text`,
    );
    assert.ok(html.startsWith("<!doctype html>"), `${id}: html`);
    // Mail-client safe: no script, no external CSS, no web fonts.
    assert.doesNotMatch(html, /<script|<link|@import|url\(/i, id);
    assert.match(html, /role="presentation"/, `${id}: table layout`);
    assert.match(html, /max-width:600px/, `${id}: 600 px column`);
    assert.match(html, /prefers-color-scheme:dark/, `${id}: dark mode`);
    for (const href of hrefs(html))
      assert.match(href, /^(https:|http:|mailto:)/, `${id}: ${href}`);
    // Every link and address in the text is in the HTML, unchanged.
    for (const url of text.match(/https?:\/\/\S+/g) ?? [])
      assert.ok(
        hrefs(html).includes(url.replace(/[.,;:)]+$/, "")),
        `${id}: ${url}`,
      );
    for (const address of text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? [])
      assert.ok(html.includes(`>${address}<`), `${id}: ${address} shown`);
  }
});

/** Every way an HTML part can make the reader's client fetch something. */
const REMOTE = [
  ["an image or media tag", /<(?:img|picture|source|svg|image|video|audio)\b/i],
  ["a frame or object", /<(?:iframe|frame|object|embed|applet|input)\b/i],
  ["a linked resource", /<link\b|http-equiv/i],
  [
    "a source attribute",
    /\s(?:src|srcset|lowsrc|dynsrc|poster|background|data|xlink:href)\s*=/i,
  ],
  ["a href off a link", /<(?!a\s)[a-z][^>]*\shref\s*=/i],
  ["a CSS resource", /url\s*\(|image-set\s*\(|@import|@font-face/i],
] as const;

test("no mail loads anything from a server", () => {
  // Opening a mail fetches nothing: no image (the mark is a table cell), no
  // stylesheet, no font. Links the reader clicks are the only URLs. The one
  // exception is AMP Weekly's lead picture: at most one, from our own site,
  // the same address in every reader's copy, so it says nothing about them.
  const pictures = new Map<string, string>();
  for (const { id, email } of emailPreviews()) {
    let { html } = email;
    const issue = /^weekly-(?:sample|\d{4}-\d{2}-\d{2})/.exec(id)?.[0];
    if (issue) {
      const [picture, ...more] = html.match(/<img [^>]*>/g) ?? [];
      assert.equal(more.length, 0, id);
      if (picture) {
        assert.match(
          picture,
          /^<img src="https:\/\/amp\.corpora\.inc\/email\/weekly\/[a-z0-9./-]+" width="534" alt="[^"]+"/,
          id,
        );
        assert.equal(picture, pictures.get(issue) ?? picture, id);
        pictures.set(issue, picture);
      }
      html = html.replace(/<img [^>]*>/, "");
    }
    for (const [what, pattern] of REMOTE)
      assert.doesNotMatch(html, pattern, `${id}: ${what}`);
  }
  assert.ok(pictures.size > 0, "the weekly's sample has a picture");
  // The patterns catch what they are for.
  const caught = (html: string) =>
    REMOTE.filter(([, pattern]) => pattern.test(html)).length;
  for (const html of [
    '<img src="https://amp.example/icon-192.png">',
    '<td background="https://amp.example/b.png">',
    "<td style=\"background-image:url('https://amp.example/b.png')\">",
    "<style>@font-face{font-family:x}</style>",
    '<link rel="stylesheet" href="https://amp.example/s.css">',
    "<svg></svg>",
  ])
    assert.ok(caught(html) > 0, html);
  assert.equal(caught('<a href="https://amp.example/">AMP</a>'), 0);
});

test("the mail's mark is the site mark, drawn without an image", () => {
  const { html } = linkedEmail("https://amp.example", sample);
  const mark = html.match(/<td aria-hidden="true"[^>]*>(.*?)<\/table><\/td>/);
  assert.ok(mark, "the mark cell is hidden from screen readers");
  assert.match(mark[1]!, /width:36px;height:32px;padding:0 0 4px;/);
  assert.match(mark[1]!, />~<\/td>/);
  // The name beside it stays, and carries the name for a screen reader.
  assert.match(html, />Adaptive Math Pathways<\/td>/);
  // The cell's colours are the midpoints of the favicon's two gradients.
  const svg = read("public/favicon.svg");
  const gradient = (gid: string) =>
    [
      ...svg
        .match(
          new RegExp(`<linearGradient id="${gid}"[^]*?</linearGradient>`),
        )![0]
        .matchAll(/stop-color="(#[0-9a-f]{6})"/g),
    ].map((m) => m[1]!);
  const midpoint = ([a, b]: string[]) =>
    `#${[1, 3, 5]
      .map((i) =>
        Math.round(
          (parseInt(a!.slice(i, i + 2), 16) +
            parseInt(b!.slice(i, i + 2), 16)) /
            2,
        )
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}`;
  assert.equal(EMAIL_MARK.ground, midpoint(gradient("t")));
  assert.equal(EMAIL_MARK.wave, midpoint(gradient("w")));
  assert.match(mark[1]!, new RegExp(`bgcolor="${EMAIL_MARK.ground}"`));
  assert.match(mark[1]!, new RegExp(`color:${EMAIL_MARK.wave};`));
});

test("both parts come from the same blocks", () => {
  const email = renderEmail({
    origin: "https://amp.example",
    subject: "Subject",
    body: [
      "One\ntwo",
      "",
      { button: { label: "Go", url: "https://amp.example/go" }, lead: "Go:" },
      {
        link: { label: "Stop optional emails", url: "https://amp.example/x" },
        lead: "You asked for these. Stop optional emails:",
      },
      { lines: ["A", "B"] },
      { list: ["x", "y"] },
      { code: "123456" },
    ],
    footer: ["Write to help@example.com."],
  });
  assert.equal(
    email.text,
    "One\ntwo\n\n\n\nGo:\nhttps://amp.example/go\n\nYou asked for these. Stop optional emails:\nhttps://amp.example/x\n\nA\nB\n\n- x\n\n- y\n\n123456\n\nWrite to help@example.com.",
  );
  // A lead that only repeats the label is not shown twice; one that ends
  // with it runs into the link.
  assert.doesNotMatch(email.html, />Go:</);
  assert.match(email.html, /You asked for these\. <a [^>]*>Stop optional/);
  assert.match(email.html, /One<br>two/);
  assert.match(email.html, /<li[^>]*>x<\/li>/);
  assert.match(email.html, /href="mailto:help@example.com"[^>]*>help@/);
});

test("content is escaped, and only web links become links", () => {
  const email = linkedEmail("https://amp.example", {
    subject: "Inquiry: <b>",
    text: `<script>alert(1)</script> & "quotes" javascript:alert(1)`,
    url: "https://amp.example/schools",
    action: "Open",
  });
  assert.doesNotMatch(email.html, /<script>|<b>/);
  assert.match(email.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp;/);
  assert.ok(!hrefs(email.html).some((h) => h.startsWith("javascript")));
  assert.throws(() =>
    linkedEmail("https://amp.example", {
      subject: "S",
      text: "T",
      url: "javascript:alert(1)",
      action: "Open",
    }),
  );
});

test("the layout's colours are AMP's role tokens", () => {
  const css = read("src/web/ui/tokens.css");
  const block = (start: string) => {
    const from = css.indexOf(start);
    return css.slice(from, css.indexOf("}", from));
  };
  const themes = {
    light: block(":root {"),
    dark: block(':root[data-theme="dark"]:not([data-look="bold"]) {'),
  };
  for (const [role, names] of Object.entries(EMAIL_TOKENS))
    for (const theme of ["light", "dark"] as const) {
      const value = new RegExp(
        `--color-${names[theme]}:\\s*(#[0-9a-f]+);`,
      ).exec(themes[theme])?.[1];
      assert.equal(
        EMAIL_COLORS[theme][role as keyof typeof EMAIL_TOKENS],
        value,
        `${theme} ${role} is --color-${names[theme]}`,
      );
    }
  // The level picture's area hues: each area's `[data-strand]` colour.
  for (const [area, name] of Object.entries(EMAIL_AREA_TOKENS))
    for (const theme of ["light", "dark"] as const)
      assert.equal(
        EMAIL_AREA_COLORS[theme][area as keyof typeof EMAIL_AREA_TOKENS],
        new RegExp(`--color-${name}:\\s*(#[0-9a-f]+);`).exec(
          themes[theme],
        )?.[1],
        `${theme} ${area} is --color-${name}`,
      );
  const strandCss = read("src/web/theme.css");
  for (const [area, name] of Object.entries(EMAIL_AREA_TOKENS))
    assert.match(
      strandCss,
      new RegExp(
        `\\[data-strand="${area}"\\][^{]*\\{\\s*--strand: var\\(--color-${name}\\);`,
      ),
      `${area} is drawn in --color-${name}`,
    );
});

test("the sign-up code email shows the code and needs no link", () => {
  const email = signUpCodeEmail({
    code: "428193",
    origin: "https://amp.example",
    expiresInMinutes: 10,
  });
  assert.equal(email.subject, "428193 is your AMP sign-up code");
  assert.match(email.text, /^Enter this code.*\n\n428193\n\n/);
  assert.match(email.text, /expires in 10 minutes/);
  assert.match(email.html, /font-size:34px[^>]*user-select:all;">428193</);
  assert.equal(hrefs(email.html).length, 0);
  for (const code of ["12345", "1234567", "abcdef", "12 456"])
    assert.throws(() =>
      signUpCodeEmail({ code, origin: "https://amp.example" }),
    );
});

test("a retry first sent without HTML resends exactly that payload", () => {
  const mail = { ...linkedEmail("https://amp.example", sample), key: "k" };
  const { html: _html, ...legacy } = mail;
  const bound = (binding: unknown) => (payload: unknown) =>
    JSON.stringify(payload) === JSON.stringify(binding);
  assert.equal(
    retryPayload(mail, () => false),
    mail,
  );
  assert.equal(retryPayload(mail, bound(mail)), mail);
  assert.deepEqual(retryPayload(mail, bound(legacy)), legacy);
});

/** Runs `send` with Resend's API answered here; returns the request body. */
async function captured(send: () => Promise<unknown>) {
  const originalFetch = globalThis.fetch;
  const bodies: Record<string, unknown>[] = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    assert.equal(url, "https://api.resend.com/emails");
    bodies.push(JSON.parse(String(init?.body)));
    return Response.json({ id: randomUUID() });
  };
  try {
    await send();
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal(bodies.length, 1);
  return bodies[0]!;
}

function hasBothParts(body: Record<string, unknown>, email: Email) {
  assert.equal(body.subject, email.subject);
  assert.equal(body.html, email.html);
  assert.equal(body.text, email.text);
  assert.ok(String(body.html).startsWith("<!doctype html>"));
}

test("account mail sends both parts and refuses a message missing one", async () => {
  const send = accountEmailSender({
    production: true,
    mail: { apiKey: "re_synthetic_test_key", from: "AMP <amp@example.com>" },
  });
  const email = linkedEmail("https://amp.example", sample);
  hasBothParts(await captured(() => send("parent@example.com", email)), email);
  await assert.rejects(
    send("parent@example.com", { ...email, html: "" }),
    /both its HTML and plain-text parts/,
  );
});

test("consent and funding mail sends both parts", async () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    const transport = new ResendConsentTransport({
      apiKey: "re_synthetic_credential_for_tests",
      sender: "notice@example.com",
    });
    const email = linkedEmail("https://amp.example", sample);
    const mail = {
      idempotencyKey: "amp-consent:synthetic",
      recipient: "parent@example.com",
      ...email,
    };
    hasBothParts(
      await captured(() =>
        transport.send(mail, { signal: new AbortController().signal }),
      ),
      email,
    );
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  }
});

test("follow-up mail sends both parts", async () => {
  const config = {
    origin: "https://amp.example",
    sender: "AMP <hello@example.com>",
    postalAddress: "100 Example Street",
    apiKey: "re_synthetic_followup_key",
  };
  const mail = followupMail(config, {
    email: "parent@example.com",
    token: "synthetic-token",
    content: {
      stage: "welcome",
      persona: "parent",
      fundsProgram: null,
      prospect: true,
    },
  });
  hasBothParts(
    await captured(() => resendTransport(config)(mail, "synthetic-id")),
    mail,
  );
  // Replies go to support, and one click stops every automatic mail.
  assert.equal(mail.reply_to, "support@corpora.inc");
  assert.equal(
    mail.headers["List-Unsubscribe"],
    "<https://amp.example/api/v1/parent-followup/unsubscribe/synthetic-token>",
  );
  assert.equal(
    mail.headers["List-Unsubscribe-Post"],
    "List-Unsubscribe=One-Click",
  );
});

/** The founder's copy rules for automatic mail, on every rendered variant. */
test("automatic mail keeps its copy rules", () => {
  const previews = followupPreviews();
  assert.ok(previews.length >= 30, "every template, persona and audience");
  for (const { id, email } of previews) {
    const { text, html, subject } = email;
    const all = `${subject}\n${text}`;
    // One visible contact address.
    assert.deepEqual(
      [...text.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)].map((m) => m[0]),
      ["support@corpora.inc"],
      id,
    );
    // The opt-out and the postal address, in both parts.
    assert.match(text, /Stop these emails/, id);
    assert.match(text, /\/api\/v1\/parent-followup\/unsubscribe\//, id);
    assert.match(html, /Stop these emails/, id);
    assert.match(text, /Corpora Inc\n100 Example Street/, id);
    // Links are the home page and named screens: no sign-up, no trial, no
    // query strings, nothing claimed that is not so.
    for (const [url] of text.matchAll(/https?:\/\/\S+/g)) {
      assert.ok(!url.includes("?"), `${id}: ${url}`);
      assert.doesNotMatch(url, /\/(try|sign-up|sign-in)\b/, `${id}: ${url}`);
    }
    // "Certified" only in Clever's own badge name, never for ESSA Tier 4.
    const unbadged = all.replace(/Clever Certified Partner/g, "");
    assert.doesNotMatch(unbadged, /certif/i, id);
    assert.doesNotMatch(unbadged, /partner/i, id);
    assert.doesNotMatch(all, /about 20 answers/i, id);
    assert.doesNotMatch(all, /\b(only|just)\b/i, id);
    // No price, but in the notes that state one (the free-start-finished
    // note, the note after it, and a prospect's progress note), which is the
    // offers' own (web features/plans/price-words.ts), never written in the
    // mail.
    const priced =
      /-(trial-end|after-trial)-/.test(id) ||
      (/-progress-/.test(id) && !id.endsWith("-paying"));
    if (!priced) assert.doesNotMatch(all, /\$|price|per month|per year/i, id);
    // No contrast lines and no hype in the newer notes.
    if (
      /-(progress|trial-end|come-back|quiet-workbook|after-trial)-/.test(id)
    ) {
      assert.doesNotMatch(all, /!/, id);
      assert.doesNotMatch(all, /\b(isn’t|doesn’t|don’t|not)\b/i, id);
      assert.doesNotMatch(all, /\bClever\b/, id);
    }
    // "Your child" only where the reader said they are a parent.
    if (!/-parent(-|$)/.test(id)) assert.doesNotMatch(all, /your child/i, id);
    // Signed by the founder, with the reply invitation, in both parts.
    assert.match(
      text,
      /I read every reply\.[\s\S]*\nSkylar\nCorpora Inc\n/,
      id,
    );
    assert.match(html, /Skylar<br>Corpora Inc/, id);
    // One primary button.
    assert.equal(
      [...html.matchAll(/class="amp-(?:hero-)?button"/g)].length,
      1,
      `${id}: one button`,
    );
  }
  const byId = new Map(previews.map((p) => [p.id, p.email]));
  const text = (id: string) => byId.get(id)!.text;
  const welcomes = [...byId.keys()].filter((id) => id.includes("-welcome-"));
  assert.equal(welcomes.length, 18);
  // The welcome: the pitch and the button, how it works, infinite workbooks,
  // the free start (prospects), the funds section (a known program), more
  // about AMP, the founder's note.
  const welcome = text("followup-welcome-parent-program");
  assert.equal(
    byId.get("followup-welcome-parent-program")!.subject,
    "Your next step is waiting",
  );
  assert.ok(welcome.startsWith("Hi Skylar,\n\nThanks for signing up"), welcome);
  const order = [
    "The best in math education is waiting for you, and the whole secret is to put the time in.",
    "Start learning:\nhttps://amp.corpora.inc/\n",
    "Stuck? Open a hint or the lesson.",
    "anywhere from counting to precalculus",
    "Infinite, personalized workbooks",
    "Get started with an assessment for free, and print 5 workbooks along the way.",
    "With a plan, print as many as you like. Every one is unique.",
    "A few minutes and the Next button. That’s all it takes.",
    "AMP is an approved vendor for Arizona ESA, Arkansas EFA and New Hampshire EFA.",
    "Have Arizona ESA funds? They can pay for AMP.",
    "https://amp.corpora.inc/purchase/arizona-esa",
    "Meets ESSA Tier 4.",
    "https://amp.corpora.inc/research\n",
    "https://amp.corpora.inc/pathways",
    "https://amp.corpora.inc/research/pilot",
    "https://amp.corpora.inc/versus",
    "I read every reply.",
    "I’m happy to give out scholarships.",
    "Questions? Reply, or write to support@corpora.inc.",
  ].map((line) => welcome.indexOf(line));
  assert.ok(
    order.every((at, i) => at >= 0 && (i === 0 || at > order[i - 1]!)),
    String(order),
  );
  // Every welcome carries the research, the lessons, the comparisons, the
  // range and the workbooks; the HTML says what the text says.
  for (const id of welcomes) {
    const { html } = byId.get(id)!;
    for (const line of [
      "Meets ESSA Tier 4.",
      "/research",
      "/pathways",
      "/versus",
      "counting to precalculus",
      "Infinite, personalized workbooks",
      "rint as many as you like",
    ])
      assert.ok(text(id).includes(line), `${id}: ${line}`);
    // Every line of the text is in the HTML (case aside: kickers are
    // capitals in text, styled so in HTML; rows read "Label: line").
    const shown = html
      .replace(/<style[\s\S]*?<\/style>|<title>[\s\S]*?<\/title>/g, "")
      .replace(/<\/?(?:a|strong|span)\b[^>]*>/g, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&middot;/g, ":")
      .replace(/&amp;/g, "&")
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, " ")
      .replace(/ :/g, ":")
      .toLowerCase();
    for (const line of text(id).split("\n"))
      if (line.trim() && !/^https?:/.test(line))
        assert.ok(
          shown.includes(line.replace(/:$/, "").toLowerCase()),
          `${id}: HTML lacks "${line}"`,
        );
  }
  // Paying, family and staff accounts: no free start, no scholarship, no funds.
  for (const id of welcomes.filter((id) => id.endsWith("-paying"))) {
    assert.doesNotMatch(text(id), /for free|free for 30 days|scholarship/, id);
    assert.match(text(id), /\nPrint as many as you like, forever\./, id);
    assert.doesNotMatch(text(id), /funds\? They can pay/, id);
  }
  // A free account prints five: it is never told there is no limit.
  for (const id of welcomes.filter((id) => !id.endsWith("-paying"))) {
    assert.match(text(id), /scholarships/, id);
    assert.doesNotMatch(text(id), /forever/, id);
    assert.match(text(id), /With a plan, print as many as you like\./, id);
  }
  // Buttons by who the account is for and how far it got.
  const button = (id: string) =>
    /class="amp-on-hero-button"[^>]*>([^<]+)</.exec(byId.get(id)!.html)![1];
  assert.equal(button("followup-welcome-parent-no-program"), "Start learning");
  assert.equal(button("followup-welcome-parent-paying"), "Continue learning");
  assert.equal(
    button("followup-welcome-teacher-no-program"),
    "Make your class",
  );
  assert.equal(button("followup-welcome-teacher-paying"), "Open your class");
  assert.equal(button("followup-welcome-school-program"), "Open the demo");
  assert.equal(button("followup-welcome-unknown-program"), "Finish setup");
  assert.match(text("followup-welcome-myself-no-program"), /^Hi,\n/);
  // The funds section links to the program's own page, the same address the
  // app routes (signed out, its invoice form; signed in, the pay sheet on
  // Education funds), with no query string.
  assert.match(
    byId.get("followup-welcome-parent-program")!.html,
    /<a href="https:\/\/amp\.corpora\.inc\/purchase\/arizona-esa"[^>]*>Pay with Arizona ESA<\/a>/,
  );
  for (const program of Object.values(fundedPrograms))
    assert.equal(PROGRAM_PATH[program.id], program.path, program.id);
  assert.deepEqual(
    Object.keys(PROGRAM_PATH).sort(),
    Object.keys(PROGRAM_SHORT).sort(),
  );
  for (const id of byId.keys())
    if (!id.endsWith("-program"))
      assert.doesNotMatch(text(id), /funds\? They can pay/, id);
  // Teachers and schools get the Clever section, their 30-day class and no
  // vendor line (unless their account names a program); everyone else the
  // vendor line and no Clever section.
  for (const persona of ["teacher", "school"]) {
    const t = text(`followup-welcome-${persona}-no-program`);
    assert.match(t, /AMP is a Clever Certified Partner\./);
    assert.match(t, /Google Classroom, Canvas and Schoology/);
    assert.match(t, /free for 30 days/);
    assert.doesNotMatch(t, /approved vendor|assessment for free/);
  }
  for (const persona of ["parent", "myself", "tutor", "unknown"]) {
    const t = text(`followup-welcome-${persona}-paying`);
    assert.match(t, /approved vendor/, persona);
    assert.doesNotMatch(t, /Clever Certified/, persona);
  }
  // The nudge: come back, in the founder's words.
  assert.match(
    text("followup-nudge-parent-not-started"),
    /Start learning:\nhttps:\/\/amp\.corpora\.inc\/\n\nThe first session is eight answers\. It ends with a starting level and a workbook to print\.\n/,
  );
  assert.match(
    text("followup-nudge-parent-started"),
    /Continue learning:\nhttps:\/\/amp\.corpora\.inc\//,
  );
  assert.match(
    text("followup-nudge-teacher"),
    /^Hi Skylar,\n\nMake your class and share its code\. Each student starts at their own level\./,
  );
  for (const id of byId.keys())
    if (id.includes("-nudge-"))
      assert.doesNotMatch(text(id), /for free|scholarship|funds/, id);
  // The note: what the session showed, the level as a starting estimate,
  // what comes next.
  const note = text("followup-first-result-parent");
  assert.equal(
    byId.get("followup-first-result-parent")!.subject,
    "Your child’s first AMP session",
  );
  for (const line of [
    "- 8 answers, 6 right",
    "- 5 minutes",
    "- Fractions: Grade 3",
    "From 8 answers. It sharpens with practice.",
    "WHAT COMES NEXT",
    "Infinite, personalized workbooks",
    "/learners/00000000-0000-4000-8000-0000000000aa/workbooks",
  ])
    assert.ok(note.includes(line), line);
  // Without the provider in the consent notice, a child's numbers stay in AMP.
  const bare = text("followup-first-result-parent-no-numbers");
  assert.doesNotMatch(bare, /\d+ answers?|\d+ minutes?|Grade \d|\d+ right/);
  assert.equal(
    byId.get("followup-first-result-myself")!.subject,
    "Your first AMP session",
  );
  assert.doesNotMatch(
    text("followup-first-result-myself-no-workbook"),
    /workbook/i,
  );

  // The progress note: the work so far in the learner's own numbers, how the
  // level rose, what comes next, what a plan adds and the way to one.
  const subject = (id: string) => byId.get(id)!.subject;
  assert.equal(
    subject("followup-progress-parent-named"),
    "Maya is halfway through the free problems",
  );
  assert.equal(
    subject("followup-progress-myself"),
    "You’re halfway through the free problems",
  );
  assert.equal(
    subject("followup-progress-parent-no-numbers"),
    "Halfway through the free problems",
  );
  const progress = text("followup-progress-parent-named");
  const inOrder = (body: string, lines: string[]) => {
    let at = 0;
    for (const line of lines) {
      const found = body.indexOf(line, at);
      assert.ok(found >= 0, `${line}\n${body}`);
      at = found + line.length;
    }
  };
  inOrder(progress, [
    "Hi Jordan,",
    "Maya has used 50 of the 100 free problems.",
    "Continue learning:\nhttps://amp.corpora.inc/",
    "- 52 answers, 41 right",
    "- 47 minutes over 4 days",
    "- 9 skills practiced",
    "Practiced most: Comparing fractions, Recognizing equivalent fractions and Fractions on a number line.",
    "Where Maya is working now:",
    "- Number & operations: Grade 4, up from Grade 3 on the first day",
    "- Geometry: Grade 3\n",
    "- Measurement: Grade 4\n",
    "That is from 52 answers. AMP checks Maya’s level with every one, so the more Maya does, the better each lesson fits.",
    "Every answer tells AMP where Maya really is",
    "Maya has 48 free problems left.",
    "Continuous assessment: every answer updates Maya’s level in each part of math.",
    "The right next lesson, chosen each time.",
    "Infinite, personalized workbooks",
    "Earlier skills come back for review, so they stay learned.",
    "See the plans:\nhttps://amp.corpora.inc/account/plans",
    "I read every reply.",
  ]);
  assert.match(
    text("followup-progress-parent-named-program"),
    /Have Arizona ESA funds\? They can pay for AMP\.\nhttps:\/\/amp\.corpora\.inc\/purchase\/arizona-esa\n/,
  );
  // Withheld: no name, no numbers; paying: no sales line.
  assert.doesNotMatch(
    text("followup-progress-parent-no-numbers"),
    /Maya|\d+ answers?|\d+ minutes?|Grade \d|\d+ right|free problems? left/,
  );
  assert.equal(
    subject("followup-progress-parent-paying"),
    "Maya’s progress in AMP",
  );
  assert.doesNotMatch(
    text("followup-progress-parent-paying"),
    /free start|free problems|WITH A PLAN|plans|funds|scholarship/i,
  );
  for (const id of byId.keys())
    if (/-(progress|trial-end)-.*myself/.test(id))
      assert.doesNotMatch(text(id), /the learner|Maya/i, id);

  // The free-start-finished note: what was reached, what pauses, what a
  // plan keeps going, the price and its terms, the one way on.
  assert.equal(
    subject("followup-trial-end-parent-named"),
    "Maya has finished the 100 free problems",
  );
  assert.equal(
    subject("followup-trial-end-myself"),
    "You’ve finished the 100 free problems",
  );
  assert.equal(
    subject("followup-trial-end-parent-no-numbers"),
    "The 100 free problems are done",
  );
  inOrder(text("followup-trial-end-parent-named"), [
    "Maya has used all 100 free problems.",
    "Choose a plan:\nhttps://amp.corpora.inc/account/plans",
    "- 100 answers, 81 right",
    "- Algebra: Grade 4, up from Grade 3 on the first day",
    "- Data & probability: Grade 5\n",
    "That is from 100 answers. With a plan, AMP keeps checking Maya’s level with every answer.",
    "Practice in AMP pauses here. A plan picks up right where Maya stopped.",
    "Infinite, personalized workbooks",
    "$599\u00a0a\u00a0year or $59\u00a0a\u00a0month.",
    "Plans come with a 30‑day money‑back guarantee.",
    "I read every reply.",
    "If cost is ever in the way, say so. I’m happy to give out scholarships.",
  ]);
  const program = text("followup-trial-end-parent-named-program");
  inOrder(program, [
    "Pay with Arizona ESA:\nhttps://amp.corpora.inc/purchase/arizona-esa",
    "$599\u00a0a\u00a0year, paid from your Arizona ESA by invoice.",
    "Refunds within 30 days go back to the Arizona ESA account.",
  ]);
  assert.doesNotMatch(program, /scholarship|account\/plans/);
  assert.doesNotMatch(
    text("followup-trial-end-parent-no-numbers"),
    /Maya|\d+ answers?|\d+ minutes?|Grade \d|\d+ right/,
  );
});

/** One on-sale check decides how the progress and free-start-finished notes
 * say to pay (web features/plans/offers.ts `useProgramOnSale`): a program
 * with nothing on sale is the card variant in full. */
test("a funds program shows only while it is on sale", () => {
  const offers: PlanOffers = {
    card: [
      {
        id: "y".repeat(64),
        mode: "test",
        currency: "USD",
        amountMinor: 12_300,
        formattedAmount: "$123.00",
        interval: "year",
        learnerCount: 1,
      },
    ],
    funding: [{ programId: "az-esa", totalMinor: 45_600, termMonths: 12 }],
  };
  assert.equal(saleOf(offers, "az-esa").program?.name, "Arizona ESA");
  assert.deepEqual(saleOf(offers, "nh-efa"), {
    program: null,
    price: [
      "$123\u00a0a\u00a0year.",
      "Plans come with a 30‑day money‑back guarantee.",
    ],
  });
  assert.deepEqual(saleOf({ card: [], funding: [] }, null), {
    program: null,
    price: null,
  });
  const config = {
    origin: "https://amp.example",
    sender: "AMP <hello@example.com>",
    postalAddress: "100 Example Street, Springfield, ST 00000",
    apiKey: "re_synthetic",
  };
  const note = {
    persona: "parent" as const,
    firstName: null,
    own: false,
    learnerName: null,
    progress: null,
    prospect: true,
    fundsProgram: "nh-efa",
  };
  const render = (content: Parameters<typeof followupMail>[1]["content"]) =>
    followupMail(config, { email: "reader@example.com", token: "t", content })
      .text;
  // Not on sale: the card plans, the guarantee and the scholarship line.
  const end = render({ stage: "trial_end", ...note, offers });
  assert.match(end, /Choose a plan:\nhttps:\/\/amp\.example\/account\/plans\n/);
  assert.match(end, /money‑back guarantee/);
  assert.match(end, /happy to give out scholarships/);
  assert.doesNotMatch(end, /New Hampshire|purchase\//);
  const progress = render({
    stage: "progress",
    ...note,
    offers,
    freeLeft: null,
  });
  assert.match(
    progress,
    /See the plans:\nhttps:\/\/amp\.example\/account\/plans\n/,
  );
  assert.doesNotMatch(progress, /New Hampshire|purchase\//);
  // On sale: the program's way to pay, its price and terms, no scholarship.
  const az = { ...note, fundsProgram: "az-esa" };
  const funded = render({ stage: "trial_end", ...az, offers });
  assert.match(
    funded,
    /Pay with Arizona ESA:\nhttps:\/\/amp\.example\/purchase\/arizona-esa\n/,
  );
  assert.match(
    funded,
    /\$456\u00a0a\u00a0year, paid from your Arizona ESA by invoice\./,
  );
  assert.doesNotMatch(funded, /scholarship|guarantee/);
  assert.match(
    render({ stage: "progress", ...az, offers, freeLeft: null }),
    /Have Arizona ESA funds\? They can pay for AMP\./,
  );
});
