import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  askGate,
  decideAsk,
  dismissAsk,
  localDayNumber,
  readAskMemory,
} from "../ask-rule";
import { ASK_QUIET_DAYS, LIBRARY_STORAGE_KEY } from "../contract";
import { deviceHere, studentDevice } from "../device";

const day = (date: string, hour = 10) =>
  new Date(`${date}T${String(hour).padStart(2, "0")}:00:00`);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => vi.restoreAllMocks());

/** A local day's number. */
const n = (date: string) => localDayNumber(day(date));

describe("decideAsk", () => {
  const today = n("2026-12-05");
  it("never asks a student's device, and gives a signed-in browser a link", () => {
    expect(decideAsk({}, "student", today, "/pathways/a")).toBe("off");
    expect(decideAsk({}, "member", today, "/pathways/a")).toBe("member");
    expect(decideAsk({ quietUntil: n("2027-01-01") }, "member", today, "/a")).toBe(
      "member",
    );
  });
  it("asks a reader on the first page of the day, and keeps it on a reload", () => {
    expect(decideAsk({}, "reader", today, "/pathways/a")).toBe("card");
    const shown = { shownDay: today, shownPath: "/pathways/a" };
    expect(decideAsk(shown, "reader", today, "/pathways/a")).toBe("card");
    expect(decideAsk(shown, "reader", today, "/pathways/b")).toBe("off");
    expect(decideAsk(shown, "reader", today + 1, "/pathways/b")).toBe("card");
  });
  it("stays quiet until the day Not now set", () => {
    const quiet = { quietUntil: n("2026-12-19") };
    expect(decideAsk(quiet, "reader", n("2026-12-18"), "/a")).toBe("off");
    expect(decideAsk(quiet, "reader", n("2026-12-19"), "/a")).toBe("card");
  });
});

describe("askGate, against this browser's storage", () => {
  it("remembers the page it asked on, and asks nowhere else that day", () => {
    expect(askGate("/pathways/a", day("2026-12-05"))).toBe("card");
    expect(JSON.parse(localStorage.getItem(LIBRARY_STORAGE_KEY)!)).toEqual({
      shownDay: n("2026-12-05"),
      shownPath: "/pathways/a",
    });
    expect(askGate("/pathways/a", day("2026-12-05", 18))).toBe("card");
    expect(askGate("/pathways/b", day("2026-12-05", 19))).toBe("off");
    expect(askGate("/pathways/b", day("2026-12-06", 8))).toBe("card");
  });
  it("Not now quiets it for fourteen days, on every page", () => {
    expect(askGate("/pathways/a", day("2026-12-05"))).toBe("card");
    expect(dismissAsk(day("2026-12-05"))).toBe(true);
    expect(ASK_QUIET_DAYS).toBe(14);
    for (const date of ["2026-12-05", "2026-12-12", "2026-12-18"])
      expect(askGate("/pathways/c", day(date))).toBe("off");
    expect(askGate("/pathways/c", day("2026-12-19"))).toBe("card");
  });
  it("never asks a student's device or a signed-in browser, and writes nothing", () => {
    sessionStorage.setItem("amp.student", "token");
    expect(askGate("/pathways/a", day("2026-12-05"))).toBe("off");
    sessionStorage.clear();
    sessionStorage.setItem("amp.tab", '{"student":{"id":"s"}}');
    expect(askGate("/pathways/a", day("2026-12-05"))).toBe("off");
    sessionStorage.clear();
    localStorage.setItem("amp.signed-in", "1");
    expect(askGate("/pathways/a", day("2026-12-05"))).toBe("member");
    expect(localStorage.getItem(LIBRARY_STORAGE_KEY)).toBeNull();
  });
  it("asks nothing, and says why, when its memory or storage fails", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    localStorage.setItem(LIBRARY_STORAGE_KEY, "{not json");
    expect(askGate("/pathways/a", day("2026-12-05"))).toBe("off");
    expect(warn).toHaveBeenCalledTimes(1);
    localStorage.clear();
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(askGate("/pathways/a", day("2026-12-05"))).toBe("off");
    expect(warn).toHaveBeenCalledTimes(2);
  });
  it("Not now that can't be kept says so", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    expect(dismissAsk(day("2026-12-05"))).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe("its parts", () => {
  it("counts local days, a new one at local midnight, across months and clock changes", () => {
    expect(n("2027-01-08") - n("2026-12-25")).toBe(14);
    expect(n("2027-03-24") - n("2027-03-10")).toBe(14);
    expect(localDayNumber(day("2026-12-05", 23))).toBe(n("2026-12-05"));
    expect(localDayNumber(new Date("2026-12-06T00:00:00"))).toBe(n("2026-12-05") + 1);
    expect(localDayNumber(day("2027-03-14", 1))).toBe(localDayNumber(day("2027-03-14", 23)));
  });
  it("reads no memory as none", () => {
    expect(readAskMemory(localStorage)).toEqual({});
    localStorage.setItem(LIBRARY_STORAGE_KEY, "null");
    expect(readAskMemory(localStorage)).toEqual({});
  });
  it("tells a student's device from an adult's tab", () => {
    expect(deviceHere()).toBe("reader");
    sessionStorage.setItem("amp.tab", '{"student":null}');
    expect(deviceHere()).toBe("reader");
    localStorage.setItem("amp.student", "kept");
    expect(deviceHere()).toBe("student");
    expect(studentDevice()).toBe(true);
  });
});
