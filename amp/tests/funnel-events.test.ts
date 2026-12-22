import assert from "node:assert/strict";
import test from "node:test";
import { readdirSync, readFileSync } from "node:fs";
import Fastify from "fastify";
import {
  EVENT_MAX_IN_FLIGHT,
  registerAnalyticsRoutes,
} from "../src/analytics/routes";
import {
  FUNNEL_EVENTS,
  SERVER_ONLY_EVENTS,
  eventBatchSchema,
  funnelPropsSchemas,
} from "../src/analytics/events";
import { STORED_EVENTS } from "../src/analytics/library-events";

const visitorId = "5b0a4c1e-8f43-4f0e-9a51-1c2d3e4f5a6b";
const batch = (events: unknown[]) =>
  eventBatchSchema.safeParse({ visitorId, events });

test("the transport contains the fixed milestones and separate engagement and marketing actions", () => {
  assert.deepEqual(
    Object.keys(funnelPropsSchemas).sort(),
    [...FUNNEL_EVENTS, "page_engagement", "site_action"].sort(),
  );
  assert.equal(FUNNEL_EVENTS.length, 73);
});

test("a visit's events carry only where it started and counts", () => {
  assert.ok(
    batch([
      { event: "visit_start", at: 1, props: { start: "not-sure" } },
      { event: "visit_answer", at: 2, props: { answered: 1 } },
      { event: "visit_answer", at: 3, props: { answered: 8 } },
      { event: "visit_result_view", at: 4 },
      { event: "visit_keep_click", at: 5 },
      { event: "visit_sign_in_click", at: 6 },
      { event: "visit_resume", at: 7 },
      { event: "visit_unavailable", at: 8, props: { reason: "busy" } },
      { event: "visit_carried", at: 9, props: { answered: 8, as: "parent" } },
    ]).success,
  );
  // Why Try it free went to sign-up; "unavailable" stays readable for the
  // events recorded before the reason was split.
  for (const reason of ["off", "timeout", "network", "unavailable", "busy"])
    assert.ok(
      batch([{ event: "visit_unavailable", at: 1, props: { reason } }]).success,
      reason,
    );
  for (const bad of [
    { event: "visit_start", at: 1, props: { start: "grade-3" } },
    { event: "visit_start", at: 1 },
    { event: "visit_answer", at: 1, props: { answered: 9 } },
    { event: "visit_answer", at: 1, props: { answered: 0 } },
    { event: "visit_result_view", at: 1, props: { level: 4 } },
    { event: "visit_unavailable", at: 1, props: { reason: "error" } },
    { event: "visit_carried", at: 1, props: { answered: 8, as: "tutor" } },
  ])
    assert.equal(batch([bad]).success, false, JSON.stringify(bad));
});

test("pitch events carry only their fixed choices", () => {
  assert.ok(
    batch([
      { event: "pitch_view", at: 1 },
      { event: "pitch_view", at: 2, props: { program: "az-esa" } },
      { event: "video_play", at: 3 },
      { event: "video_progress", at: 4, props: { percent: 75 } },
      { event: "video_play", at: 3, props: { mix: "b" } },
      { event: "video_progress", at: 4, props: { percent: 75, mix: "b" } },
      { event: "buy_click", at: 5, props: { path: "funded" } },
      { event: "buy_click", at: 6, props: { path: "card" } },
      { event: "workbook_click", at: 7 },
      { event: "buy_click", at: 8, props: { path: "card", from: "chrome" } },
      { event: "invite_view", at: 9, props: { at: "workbook" } },
      { event: "video_seconds", at: 10, props: { seconds: 3 } },
      { event: "video_seconds", at: 11, props: { seconds: 30, mix: "c" } },
      { event: "first_interaction", at: 12, props: { kind: "pointer" } },
      { event: "pitch_buy_seen", at: 13 },
    ]).success,
  );
  for (const bad of [
    { event: "pitch_view", at: 1, props: { program: "tx-esa" } },
    { event: "video_progress", at: 1, props: { percent: 30 } },
    { event: "video_play", at: 1, props: { mix: "z" } },
    { event: "video_progress", at: 1, props: { percent: 25, mix: "z" } },
    { event: "video_progress", at: 1 },
    { event: "buy_click", at: 1, props: { path: "paypal" } },
    { event: "workbook_click", at: 1, props: { grade: "3" } },
    { event: "buy_click", at: 1, props: { path: "card", from: "email" } },
    { event: "invite_view", at: 1, props: { at: "paywall" } },
    { event: "video_seconds", at: 1, props: { seconds: 7 } },
    { event: "video_seconds", at: 1, props: { seconds: 3, mix: "z" } },
    { event: "first_interaction", at: 1, props: { kind: "typed text" } },
    { event: "first_interaction", at: 1 },
    { event: "pitch_buy_seen", at: 1, props: { top: 700 } },
  ])
    assert.equal(batch([bad]).success, false, JSON.stringify(bad));
});

test("accepts known events with valid props", () => {
  const parsed = batch([
    {
      event: "landing_view",
      at: 1,
      props: { referrer: "search", device: "phone", utmSource: "News" },
    },
    { event: "try_click", at: 2 },
    { event: "placement_done", at: 3, props: { gradeBand: "3" } },
    { event: "checkout_return", at: 4, props: { outcome: "cancel" } },
  ]);
  assert.ok(parsed.success);
  assert.equal(
    (parsed.data.events[0].props as { utmSource?: string }).utmSource,
    "news",
  );
});

test("rejects unknown names, server-only events, extra and free-text props", () => {
  assert.equal(batch([{ event: "page_view", at: 1 }]).success, false);
  for (const event of SERVER_ONLY_EVENTS)
    assert.equal(
      batch([{ event, at: 1, props: { interval: "year", full: true } }])
        .success,
      false,
    );
  assert.equal(
    batch([{ event: "try_click", at: 1, props: { email: "a@b.c" } }]).success,
    false,
  );
  assert.equal(
    batch([
      {
        event: "landing_view",
        at: 1,
        props: { referrer: "search", device: "phone", utmSource: "has space" },
      },
    ]).success,
    false,
  );
  assert.equal(
    batch([
      { event: "paywall_dismiss", at: 1, props: { reason: "my kid hates it" } },
    ]).success,
    false,
  );
});

test("bounds the batch and the visitor ID", () => {
  assert.equal(batch([]).success, false);
  assert.equal(
    batch(Array.from({ length: 26 }, () => ({ event: "try_click", at: 1 })))
      .success,
    false,
  );
  assert.equal(
    eventBatchSchema.safeParse({
      visitorId: "parent@example.com",
      events: [{ event: "try_click", at: 1 }],
    }).success,
    false,
  );
});

test("the doors on /schools carry only their step", () => {
  assert.ok(
    batch(
      ["quote", "study", "start", "sent"].map((step, at) => ({
        event: "school_door",
        at: at + 1,
        props: { step },
      })),
    ).success,
  );
  for (const props of [
    undefined,
    { step: "buy" },
    { step: "sent", school: "Fixture Middle School" },
  ])
    assert.equal(
      batch([{ event: "school_door", at: 1, ...(props ? { props } : {}) }])
        .success,
      false,
      JSON.stringify(props),
    );
});

test("joining the study carries only its step, never an answer", () => {
  assert.ok(
    batch(
      ["start", "apply", "account", "agree", "ask-parent"].map((step, at) => ({
        event: "research_join",
        at: at + 1,
        props: { step },
      })),
    ).success,
  );
  assert.ok(
    batch([
      {
        event: "research_join",
        at: 1,
        props: { step: "agree", campaign: "research-search" },
      },
    ]).success,
  );
  // Where an application stopped: the question's name, never its answer.
  assert.ok(
    batch(
      ["age", "learners", "grades", "setting", "state", "continue"].map(
        (question, at) => ({
          event: "research_join",
          at: at + 1,
          props: { step: "stop", question },
        }),
      ),
    ).success,
  );
  // A partner network's link to the study's page, a known campaign.
  assert.ok(
    batch([
      {
        event: "research_join",
        at: 1,
        props: { step: "start", campaign: "aln-pilot" },
      },
    ]).success,
  );
  for (const props of [
    undefined,
    { step: "consent" },
    { step: "apply", role: "parent" },
    { step: "apply", place: "AZ" },
    { step: "apply", campaign: "someone@example.com" },
    { step: "apply", campaign: "made-up" },
    { step: "stop" },
    { step: "stop", question: "3-5" },
    { step: "stop", question: "age", age: "18+" },
    { step: "apply", question: "state" },
  ])
    assert.equal(
      batch([{ event: "research_join", at: 1, ...(props ? { props } : {}) }])
        .success,
      false,
      JSON.stringify(props),
    );
});

test("the database guard lists exactly the same vocabulary", () => {
  // The newest migration that sets the event check is the one in force.
  const directory = new URL("../migrations/", import.meta.url);
  const list = readdirSync(directory)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map(
      (name) =>
        /CHECK \(event IN \(([^)]*)\)\)/.exec(
          readFileSync(new URL(name, directory), "utf8"),
        )?.[1],
    )
    .filter((found) => found !== undefined)
    .at(-1);
  assert.ok(list);
  assert.deepEqual(
    list.split(",").map((name) => name.trim().replaceAll("'", "")),
    STORED_EVENTS,
  );
});

test("the endpoint holds at most a few database connections", async () => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  const client = {
    query: async () => ({ rows: [], rowCount: 0 }),
    release: () => {},
  };
  const pool = { connect: () => held.then(() => client) };
  const app = Fastify();
  await registerAnalyticsRoutes(app, { pool: pool as never });
  const send = () =>
    app.inject({
      method: "POST",
      url: "/api/v1/events",
      payload: { visitorId, events: [{ event: "map_view", at: 1 }] },
    });
  const waiting = Array.from({ length: EVENT_MAX_IN_FLIGHT }, send);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal((await send()).statusCode, 503);
  release();
  for (const response of await Promise.all(waiting))
    assert.equal(response.statusCode, 202);
  assert.equal((await send()).statusCode, 202);
  await app.close();
});

test("first-run and invoice steps carry only their fixed choices", () => {
  assert.ok(
    batch([
      { event: "setup_step", at: 1, props: { step: "choose", action: "view" } },
      {
        event: "setup_step",
        at: 2,
        props: { persona: "parent", step: "kids", action: "complete" },
      },
      {
        event: "invoice_step",
        at: 3,
        props: { program: "az-esa", step: "view" },
      },
      {
        event: "invoice_step",
        at: 4,
        props: { program: "nh-efa", step: "error", error: "network" },
      },
    ]).success,
  );
  for (const props of [
    { persona: "parent", step: "kids", action: "typed", value: "Ada" },
    { persona: "friend", step: "kids", action: "view" },
  ])
    assert.equal(batch([{ event: "setup_step", at: 1, props }]).success, false);
  for (const props of [
    { program: "az-esa", step: "error" },
    { program: "az-esa", step: "success", error: "network" },
    { program: "az-esa", step: "email", value: "parent@example.test" },
    { program: "tx-esa", step: "view" },
  ])
    assert.equal(
      batch([{ event: "invoice_step", at: 1, props }]).success,
      false,
      JSON.stringify(props),
    );
});

test("a checkpoint's events carry its place on the free meter and who it was for", () => {
  assert.ok(
    batch([
      { event: "checkpoint_view", at: 1, props: { at: 20, for: "adult" } },
      {
        event: "checkpoint_keep_going",
        at: 2,
        props: { at: 90, for: "child" },
      },
      { event: "checkpoint_print", at: 3, props: { at: 40, for: "adult" } },
      { event: "show_grown_up", at: 4, props: { at: 30 } },
      { event: "show_grown_up", at: 5 },
      { event: "ask_view", at: 6, props: { moment: "30", persona: "parent" } },
      // The retired milestone card's moment, for one release.
      { event: "ask_view", at: 7, props: { moment: "25", persona: "parent" } },
    ]).success,
  );
  for (const props of [
    { at: 25, for: "adult" },
    { at: 100, for: "adult" },
    { at: 8, for: "adult" },
    { at: 20, for: "teacher" },
    { at: 20, for: "adult", name: "Pip" },
  ])
    assert.equal(
      batch([{ event: "checkpoint_view", at: 1, props }]).success,
      false,
      JSON.stringify(props),
    );
});

test("the collector takes the open library's events, with public ids only", async () => {
  const { collectorBatchSchema } = await import(
    "../src/analytics/library-events"
  );
  const parse = (events: unknown[]) =>
    collectorBatchSchema.safeParse({ visitorId, events }).success;
  assert.ok(
    parse([
      { event: "library_view", at: 1, props: { kind: "skill", band: "5", skill: "fraction-addition" } },
      { event: "library_check", at: 2, props: { skill: "fraction-addition", index: 3 } },
      { event: "library_video", at: 3, props: { film: "fraction-addition", place: "skill", step: "play" } },
      { event: "library_video", at: 3, props: { film: "divide-fractions--sd", place: "film", step: "watched", seconds: 95, at: 210 } },
      { event: "library_video", at: 3, props: { film: "divide-fractions--sd", place: "app", step: "watched", seconds: 12, at: 12 } },
      { event: "library_ask_view", at: 4, props: { kind: "skill" } },
      { event: "library_ask_click", at: 5, props: { kind: "skill" } },
      { event: "library_ask_dismiss", at: 6, props: { kind: "skill" } },
      { event: "library_pitch_view", at: 6, props: { kind: "film", skill: "fraction-addition" } },
      { event: "library_pitch_click", at: 6, props: { kind: "skill", skill: "fraction-addition", target: "funds" } },
      { event: "library_pitch_click", at: 6, props: { kind: "skill", target: "try" } },
      { event: "try_click", at: 7, props: { place: "library", skill: "fraction-addition" } },
      { event: "library_view", at: 7, props: { kind: "find" } },
      { event: "library_search", at: 7, props: { place: "dialog", results: 0, words: 2 } },
      { event: "library_search", at: 7, props: { place: "page", results: 40, words: 1 } },
      { event: "library_search_pick", at: 7, props: { place: "dialog", rank: 1, skill: "fraction-division" } },
      { event: "library_search_pick", at: 7, props: { place: "page", rank: 3, film: "divide-fractions" } },
      // The pitch's, as before.
      { event: "try_click", at: 8 },
    ]),
  );
  for (const props of [
    { kind: "skill", skill: "not-a-skill" },
    { kind: "skill", band: "13" },
    { kind: "skill", query: "x" },
    { kind: "page" },
  ])
    assert.equal(parse([{ event: "library_view", at: 1, props }]), false, JSON.stringify(props));
  assert.equal(parse([{ event: "library_check", at: 1, props: { skill: "fraction-addition", index: 4 } }]), false);
  assert.equal(parse([{ event: "try_click", at: 1, props: { place: "pitch" } }]), false);
  // Time watched comes with where it stopped, in whole seconds, bounded.
  for (const props of [
    { step: "watched" },
    { step: "watched", seconds: 0, at: 10 },
    { step: "watched", seconds: 12.5, at: 10 },
    { step: "watched", seconds: 10, at: 3601 },
    { step: "play", seconds: 10, at: 10 },
  ])
    assert.equal(parse([{ event: "library_video", at: 1, props: { film: "divide-fractions--sd", place: "film", ...props } }]), false, JSON.stringify(props));
  // A search is counted, never read: no words, no address.
  for (const props of [
    { place: "dialog", results: 3, words: 1, query: "slope" },
    { place: "dialog", results: 41, words: 1 },
    { place: "elsewhere", results: 3, words: 1 },
    { place: "page", results: 3, words: 0 },
  ])
    assert.equal(parse([{ event: "library_search", at: 1, props }]), false, JSON.stringify(props));
  for (const props of [
    { place: "page", rank: 1, skill: "not-a-skill" },
    { place: "page", rank: 0, skill: "slope" },
    { place: "page", rank: 1, film: "Divide Fractions" },
    { place: "page", rank: 1, skill: "slope", film: "line-slope" },
    { place: "page", rank: 1, path: "/pathways/slope" },
  ])
    assert.equal(parse([{ event: "library_search_pick", at: 1, props }]), false, JSON.stringify(props));
  for (const props of [
    { kind: "hub" },
    { kind: "skill", target: "plans" },
    { kind: "skill", target: "try", href: "/x" },
  ])
    assert.equal(parse([{ event: "library_pitch_click", at: 1, props }]), false, JSON.stringify(props));
});
