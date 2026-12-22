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
import { cleanArrival, FROM_GAMES, sessionChecked, takeArrivalWord } from "../clean-arrival";
import { measurementOptOut } from "../funded-entry";
import { keepArrival, keepSignUpIntent, resetProgramChoiceForTests, signUpIntent } from "../program-choice";
import { measurementAllowed } from "../../../library/collect";

const sent = vi.fn(async (_url: string, _init?: RequestInit) => new Response(null, { status: 202 }));
beforeEach(() => {
  history.replaceState(null, "", "/sign-up");
  sessionChecked(false);
  sessionChecked(true);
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

const parent = { accountId: "amp|parent", token: "t" } as never;

test("it ends when someone signs in here, and not before", () => {
  history.replaceState(null, "", `/sign-up${FROM_GAMES}`);
  takeArrivalWord();
  setAnalyticsSession(null);
  expect(analyticsAllowed()).toBe(false);
  setAnalyticsSession(parent);
  expect(cleanArrival()).toBe(false);
  expect(analyticsAllowed()).toBe(true);
});

test("a parent already signed in when the tab came from the games is not measured", () => {
  history.replaceState(null, "", `/try-it${FROM_GAMES}`);
  takeArrivalWord();
  setAnalyticsSession(parent);
  track("try_click");
  trackGooglePage();
  flush();
  expect(cleanArrival()).toBe(true);
  expect(sent).not.toHaveBeenCalled();
  expect(localStorage.getItem(visitorKey)).toBeNull();
});

test("the word goes along to corpora.inc, and only from such a tab", () => {
  document.body.innerHTML = `<a href="https://corpora.inc/legal/terms/"><b>Terms</b></a><a href="/sign-in">Sign in</a>`;
  const [terms, signIn] = [...document.querySelectorAll("a")];
  document.body.addEventListener("click", (event) => event.preventDefault(), { once: false });
  terms!.querySelector("b")!.click();
  expect(terms!.hash).toBe("");
  history.replaceState(null, "", `/sign-up${FROM_GAMES}`);
  takeArrivalWord();
  terms!.querySelector("b")!.click();
  signIn!.click();
  expect(terms!.getAttribute("href")).toBe(`https://corpora.inc/legal/terms/${FROM_GAMES}`);
  expect(signIn!.getAttribute("href")).toBe("/sign-in");
});
