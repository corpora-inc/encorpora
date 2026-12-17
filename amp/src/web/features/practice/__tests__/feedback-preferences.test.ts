import { afterEach, describe, expect, it, vi } from "vitest";

const KEY = "amp.feedback-preferences";
/** The store as a fresh page load reads it from this device's storage. */
async function load(saved?: object) {
  vi.resetModules();
  localStorage.clear();
  if (saved) localStorage.setItem(KEY, JSON.stringify({ state: saved }));
  const { useFeedbackPreferences } = await import("../feedback-preferences");
  return useFeedbackPreferences.getState();
}

describe("answer feedback preferences", () => {
  afterEach(() => localStorage.clear());

  it("start with sound and haptics on", async () => {
    const state = await load();
    expect([state.sound, state.haptics]).toEqual([true, true]);
  });

  it("keep a choice saved on this device", async () => {
    const state = await load({ sound: false, haptics: false });
    expect([state.sound, state.haptics]).toEqual([false, false]);
    const mixed = await load({ sound: false });
    expect([mixed.sound, mixed.haptics]).toEqual([false, true]);
  });
});

describe("the feedback sound opened ahead", () => {
  const opened: string[] = [];
  class FakeContext {
    state = "running";
    constructor() {
      opened.push("context");
    }
    resume = () => Promise.resolve();
  }
  /** A fresh page with sound as saved and the page's sticky activation. */
  async function page(sound: boolean, active: boolean) {
    opened.length = 0;
    vi.stubGlobal("AudioContext", FakeContext);
    Object.defineProperty(navigator, "userActivation", {
      configurable: true,
      value: { hasBeenActive: active },
    });
    await load({ sound });
    return import("../feedback-preferences");
  }
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "userActivation");
  });

  it("opens once on a page someone has pressed, and the answer reuses it", async () => {
    const sound = await page(true, true);
    sound.warmFeedbackSound();
    sound.warmFeedbackSound();
    sound.prepareFeedbackSound();
    expect(opened).toEqual(["context"]);
  });

  it("waits for the answer's gesture on a page nobody has pressed yet", async () => {
    const sound = await page(true, false);
    sound.warmFeedbackSound();
    expect(opened).toEqual([]);
    sound.prepareFeedbackSound();
    expect(opened).toEqual(["context"]);
  });

  it("opens nothing with sound off", async () => {
    const sound = await page(false, true);
    sound.warmFeedbackSound();
    expect(opened).toEqual([]);
  });
});
