import { beforeEach, expect, test, vi } from "vitest";
import {
  analyticsAllowed,
  analyticsVisitorHeaders,
  flush,
  resetAnalyticsForTests,
  setAnalyticsSession,
  track,
  trackGooglePage,
  trackSessionStart,
  visitorKey,
} from "../analytics";
import { cleanArrival, endCleanArrival, FROM_GAMES, takeArrivalWord } from "../clean-arrival";
import { measurementOptOut } from "../funded-entry";
import { keepArrival, keepSignUpIntent, resetProgramChoiceForTests, signUpIntent } from "../program-choice";
import { measurementAllowed } from "../../../library/collect";

const sent = vi.fn(async (_url: string, _init?: RequestInit) => new Response(null, { status: 202 }));
beforeEach(() => {
  history.replaceState(null, "", "/sign-up");
  endCleanArrival();
  localStorage.clear();
  sessionStorage.clear();
  resetAnalyticsForTests();
  resetProgramChoiceForTests();
  document.head.innerHTML = "";
  sent.mockClear();
  vi.stubGlobal("fetch", sent);
});

test("a tab from the games is not measured, on this page or its next", () => {
  expect(analyticsAllowed()).toBe(true);
  history.replaceState(null, "", `/sign-up${FROM_GAMES}`);
  takeArrivalWord();
  expect(location.hash).toBe("");
  for (const path of ["/sign-up", "/research/pilot", "/"]) {
    history.replaceState(null, "", path);
    expect(cleanArrival()).toBe(true);
    expect(analyticsAllowed()).toBe(false);
    expect(measurementAllowed(), "the open library").toBe(false);
    trackSessionStart();
    trackGooglePage();
    track("try_click");
    flush();
  }
  expect(sent).not.toHaveBeenCalled();
  expect(document.querySelector("script")).toBeNull();
  expect(analyticsVisitorHeaders()).toEqual({});
  expect(localStorage.getItem(visitorKey)).toBeNull();
});

test("its sign-up keeps what it was for, and no label of an ad", () => {
  history.replaceState(null, "", `/sign-up${FROM_GAMES}`);
  expect(measurementOptOut()).toBe(true);
  keepSignUpIntent({ entry: "pitch-arcade", free: true });
  expect(signUpIntent()).toEqual({ entry: "pitch-arcade", free: true });
  expect(keepArrival({ utm_campaign: "az-esa-launch", utm_source: "google" }).labels).toEqual({});
});

test("it ends when someone is signed in, and not before", () => {
  history.replaceState(null, "", `/sign-up${FROM_GAMES}`);
  setAnalyticsSession(null);
  expect(analyticsAllowed()).toBe(false);
  setAnalyticsSession({ accountId: "amp|parent", token: "t" } as never);
  expect(cleanArrival()).toBe(false);
  expect(location.hash).toBe("");
  expect(analyticsAllowed()).toBe(true);
});
