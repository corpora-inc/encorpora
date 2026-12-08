import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askFor, askGate } from "../ask-rule";
import { deviceHere, studentDevice } from "../device";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => vi.restoreAllMocks());

describe("askFor", () => {
  it("pitches a reader, gives a signed-in browser a plain link, and asks a student's device nothing", () => {
    expect(askFor("reader")).toBe("reader");
    expect(askFor("member")).toBe("member");
    expect(askFor("student")).toBe("off");
  });
});

describe("askGate, against this browser's storage", () => {
  it("pitches a reader on every page and every visit, and writes nothing", () => {
    expect(askGate()).toBe("reader");
    expect(askGate()).toBe("reader");
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
  it("never pitches a student's device or a signed-in browser", () => {
    sessionStorage.setItem("amp.student", "token");
    expect(askGate()).toBe("off");
    sessionStorage.clear();
    sessionStorage.setItem("amp.tab", '{"student":{"id":"s"}}');
    expect(askGate()).toBe("off");
    sessionStorage.clear();
    localStorage.setItem("amp.signed-in", "1");
    expect(askGate()).toBe("member");
  });
  it("asks nothing, and says why, when storage fails", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(askGate()).toBe("off");
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe("its parts", () => {
  it("tells a student's device from an adult's tab", () => {
    expect(deviceHere()).toBe("reader");
    sessionStorage.setItem("amp.tab", '{"student":null}');
    expect(deviceHere()).toBe("reader");
    localStorage.setItem("amp.student", "kept");
    expect(deviceHere()).toBe("student");
    expect(studentDevice()).toBe(true);
  });
});
