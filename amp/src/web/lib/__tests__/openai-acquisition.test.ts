import { afterEach, beforeEach, expect, test, vi } from "vitest";
vi.mock("../../native-runtime", () => ({ nativeRuntime: false }));
import { captureOpenAIEntry } from "../openai-acquisition";
const send = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
const replace = vi.fn();
function at(url: string) {
  vi.stubGlobal("location", new URL(url));
}
beforeEach(() => {
  send.mockClear();
  replace.mockClear();
  vi.stubGlobal("fetch", send);
  vi.stubGlobal("history", { state: { kept: true }, replaceState: replace });
  vi.stubGlobal("navigator", {
    webdriver: false,
    globalPrivacyControl: false,
  });
  at("https://amp.corpora.inc/?oppref=Opaque%2B%2F%3DCase&utm_source=openai");
});
afterEach(() => vi.unstubAllGlobals());
test("captures the exact decoded click without sending URL parameters or account data", () => {
  captureOpenAIEntry();
  expect(send).toHaveBeenCalledTimes(1);
  expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({
    sourcePath: "/",
    clicks: [{ provider: "openai", identifiers: { oppref: "Opaque+/=Case" } }],
  });
  expect(replace).toHaveBeenCalledWith(
    { kept: true },
    "",
    "/?utm_source=openai",
  );
});
test.each([
  "https://amp.corpora.inc/try?oppref=private",
  "https://amp.corpora.inc/family?oppref=private",
  "http://localhost/?oppref=private",
  "https://evil.invalid/?oppref=private",
  "https://amp.corpora.inc/?oppref=a&oppref=b",
])(
  "does not capture outside the public entrance or duplicated reference: %s",
  (url) => {
    at(url);
    captureOpenAIEntry();
    expect(send).not.toHaveBeenCalled();
  },
);
test.each([{ globalPrivacyControl: true }])(
  "honors privacy and automation: %j",
  (flags) => {
    vi.stubGlobal("navigator", { ...navigator, ...flags });
    captureOpenAIEntry();
    expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({ optOut: true });
    expect(send.mock.calls[0][1].credentials).toBe("same-origin");
    expect(replace).toHaveBeenCalled();
  },
);
test("a failed request cannot break application startup", async () => {
  send.mockRejectedValueOnce(new Error("offline"));
  expect(() => captureOpenAIEntry()).not.toThrow();
  await Promise.resolve();
});

test("opt-out clears the browser reference even without a new click", () => {
  at("https://amp.corpora.inc/");
  vi.stubGlobal("navigator", { ...navigator, globalPrivacyControl: true });
  captureOpenAIEntry();
  expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({ optOut: true });
});
test("automation never collects", () => {
  vi.stubGlobal("navigator", { ...navigator, webdriver: true });
  captureOpenAIEntry();
  expect(send).not.toHaveBeenCalled();
});

test("signup entrance retains Google and Meta clicks before social sign-in", () => {
  at(
    "https://amp.corpora.inc/sign-up?return=free-practice&program=ar-efa&gclid=Google-Click&fbclid=Meta-Click",
  );
  captureOpenAIEntry();
  expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({
    sourcePath: "/sign-up",
    clicks: [
      { provider: "google", identifiers: { gclid: "Google-Click" } },
      { provider: "meta", identifiers: { fbclid: "Meta-Click" } },
    ],
  });
  expect(replace).toHaveBeenCalledWith(
    { kept: true },
    "",
    "/sign-up?return=free-practice&program=ar-efa",
  );
});

test.each([
  [
    "https://amp.corpora.inc/versus/aleks?gclid=Google-Click&utm_source=google",
    "/versus/aleks",
    "/versus/aleks?utm_source=google",
  ],
  [
    "https://amp.corpora.inc/versus/aleks/?gbraid=Google-Click",
    "/versus/aleks/",
    "/versus/aleks/",
  ],
  ["https://amp.corpora.inc/versus?gclid=Google-Click", "/versus", "/versus"],
  [
    "https://amp.corpora.inc/versus/?gclid=Google-Click",
    "/versus/",
    "/versus/",
  ],
])(
  "a comparison page records the ad click before the app routes: %s",
  (url, sourcePath, address) => {
    at(url);
    captureOpenAIEntry();
    const body = JSON.parse(send.mock.calls[0][1].body);
    expect(body.sourcePath).toBe(sourcePath);
    expect(body.clicks).toEqual([
      {
        provider: "google",
        identifiers: url.includes("gbraid")
          ? { gbraid: "Google-Click" }
          : { gclid: "Google-Click" },
      },
    ]);
    expect(replace).toHaveBeenCalledWith({ kept: true }, "", address);
  },
);

test.each([
  "programs-search",
  "free-search",
  "research-search",
  "parents-video",
  "parents-social",
  "world-search",
  "growth-pmax",
  "aln-pilot",
])(
  "the home page records a %s ad's Google click, never its campaign as funded attribution",
  (campaign) => {
    const labels = `utm_campaign=${campaign}&utm_source=google&utm_medium=cpc`;
    at(`https://amp.corpora.inc/?gclid=Google-Click&${labels}`);
    captureOpenAIEntry();
    // No `labels`: those are a funded campaign's only (fundedAttribution).
    expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({
      sourcePath: "/",
      clicks: [{ provider: "google", identifiers: { gclid: "Google-Click" } }],
    });
    // The labels stay on the address for the arrival record
    // (analytics.ts landingProps); the click identifier does not.
    expect(replace).toHaveBeenCalledWith({ kept: true }, "", `/?${labels}`);
  },
);

test("the home page sends a funded campaign's labels with its click", () => {
  at(
    "https://amp.corpora.inc/?gclid=Google-Click&utm_campaign=ar-efa-launch&utm_source=google&utm_medium=cpc",
  );
  captureOpenAIEntry();
  expect(JSON.parse(send.mock.calls[0][1].body).labels).toEqual({
    campaign: "ar-efa-launch",
    source: "google",
    medium: "cpc",
  });
});

test.each([
  "https://amp.corpora.inc/versus/aleks/extra?gclid=Google-Click",
  "https://amp.corpora.inc/versusx?gclid=Google-Click",
  "https://amp.corpora.inc/esa/utah-fits-all/?gclid=Google-Click",
  // The skill map and its lesson pages record an ad's label only.
  "https://amp.corpora.inc/pathways?gclid=Google-Click&utm_campaign=programs-search",
  "https://amp.corpora.inc/pathways/?gclid=Google-Click&utm_campaign=programs-search",
  "https://amp.corpora.inc/pathways/fraction-addition?gclid=Google-Click",
])("other app paths still do not collect: %s", (url) => {
  at(url);
  captureOpenAIEntry();
  expect(send).not.toHaveBeenCalled();
});

test("a comparison page honors Global Privacy Control", () => {
  at("https://amp.corpora.inc/versus/aleks?gclid=Google-Click");
  vi.stubGlobal("navigator", { ...navigator, globalPrivacyControl: true });
  captureOpenAIEntry();
  expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({ optOut: true });
  expect(replace).toHaveBeenCalledWith({ kept: true }, "", "/versus/aleks");
});

test("a comparison page removes an OpenAI reference from the address", () => {
  // The server keeps it only from home or sign-up (acquisition-sources.test.ts).
  at("https://amp.corpora.inc/versus/aleks?oppref=Opaque&gclid=Google-Click");
  captureOpenAIEntry();
  expect(JSON.parse(send.mock.calls[0][1].body).clicks).toEqual([
    { provider: "openai", identifiers: { oppref: "Opaque" } },
    { provider: "google", identifiers: { gclid: "Google-Click" } },
  ]);
  expect(replace).toHaveBeenCalledWith({ kept: true }, "", "/versus/aleks");
});

test.each([
  ["https://amp.corpora.inc/research/pilot?gclid=Google-Click", "/research/pilot", "/research/pilot"],
  [
    "https://amp.corpora.inc/research/pilot/?wbraid=Google-Click&utm_campaign=research-search",
    "/research/pilot/",
    "/research/pilot/?utm_campaign=research-search",
  ],
])("the study's page records the ad click before the app routes: %s", (url, sourcePath, address) => {
  at(url);
  captureOpenAIEntry();
  const body = JSON.parse(send.mock.calls[0][1].body);
  expect(body.sourcePath).toBe(sourcePath);
  expect(body.clicks).toEqual([
    {
      provider: "google",
      identifiers: url.includes("wbraid")
        ? { wbraid: "Google-Click" }
        : { gclid: "Google-Click" },
    },
  ]);
  expect(replace).toHaveBeenCalledWith({ kept: true }, "", address);
});

test("the study's page honors Global Privacy Control", () => {
  at("https://amp.corpora.inc/research/pilot?gclid=Google-Click");
  vi.stubGlobal("navigator", { ...navigator, globalPrivacyControl: true });
  captureOpenAIEntry();
  expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({ optOut: true });
  expect(replace).toHaveBeenCalledWith({ kept: true }, "", "/research/pilot");
});

test.each([
  "https://amp.corpora.inc/research?gclid=Google-Click",
  "https://amp.corpora.inc/research/schools?gclid=Google-Click",
  "https://amp.corpora.inc/research/pilot/extra?gclid=Google-Click",
])("other research pages do not collect: %s", (url) => {
  at(url);
  captureOpenAIEntry();
  expect(send).not.toHaveBeenCalled();
});
