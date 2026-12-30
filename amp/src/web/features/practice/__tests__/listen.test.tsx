import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { PublicProblem } from "../../../../math/contracts";
import { explanationAloud, problemAloud, sayable } from "../aloud";
import { canListen, ListenButton } from "../Listen";
import { bestVoice } from "../voice";

const problem = (prompt: string, labels?: string[]) =>
  ({
    id: "p",
    prompt,
    response: labels
      ? {
          kind: "choice",
          label: "Choose one answer",
          options: labels.map((label, i) => ({ id: `option-${i}`, label })),
        }
      : { kind: "number", label: "Answer" },
  }) as unknown as PublicProblem;
const said: { text: string; onend?: () => void }[] = [];
const cancel = vi.fn();
beforeEach(() => {
  said.length = 0;
  cancel.mockReset();
  vi.stubGlobal("speechSynthesis", {
    cancel,
    getVoices: () => [
      { lang: "en-US", localService: false, default: true, name: "far" },
      { lang: "en-GB", localService: true, default: false, name: "here" },
    ],
    speak: (line: (typeof said)[number]) => said.push(line),
  });
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      constructor(readonly text: string) {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("a number sentence is said in words", () => {
  expect(sayable("Complete $14=\\square+\\square$ using a ten.")).toBe(
    "Complete 14 equals blank plus blank using a ten.",
  );
  expect(sayable("What is 9 − 4?")).toBe("What is 9 minus 4?");
});

test("the question, then each choice by the letter beside it", () => {
  expect(
    problemAloud(problem("Where is the cube?", ["below", "above"])),
  ).toEqual(["Where is the cube?", "A. below", "B. above"]);
  // One that names its own letter is not lettered twice.
  expect(
    problemAloud(problem("Which holds more?", ["A, the bottle", "B, the jug"])),
  ).toEqual(["Which holds more?", "A, the bottle", "B, the jug"]);
});

test("offered from kindergarten to grade 2, where the browser can speak", () => {
  for (const grade of ["K", "1", "2"]) expect(canListen(grade)).toBe(true);
  for (const grade of ["3", "10", "A1", undefined])
    expect(canListen(grade)).toBe(false);
  vi.unstubAllGlobals();
  expect(canListen("K")).toBe(false);
});

test("a tap reads it with a voice on the device, a second stops it, and so does leaving", () => {
  const view = render(
    <ListenButton
      title="Hear this problem read out loud"
      lines={() => problemAloud(problem("How many?", ["one", "two"]))}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Listen" }));
  expect(said.map((line) => line.text)).toEqual([
    "How many?",
    "A. one",
    "B. two",
  ]);
  expect(said[0]).toMatchObject({ voice: { name: "here" }, lang: "en-GB" });
  cancel.mockReset();
  fireEvent.click(screen.getByRole("button", { name: "Stop" }));
  expect(cancel).toHaveBeenCalled();
  expect(said).toHaveLength(3);
  expect(screen.getByRole("button", { name: "Listen" })).toBeTruthy();
  cancel.mockReset();
  view.unmount();
  expect(cancel).toHaveBeenCalled();
});

test("after a miss: how it went, the answer, then the steps as a teacher says them", () => {
  const steps = [
    "Saying 12 counts the ten twice.",
    "$22 - 14 = 8$, so the box □ is 8. The equal sign (=) means the same value.",
    "A dime is 10¢ and a penny is 1¢.",
    "Leo wrote 1 and 12.\n$\\begin{array}{rcc} & 2 & 2 \\\\ - & 1 & 4 \\end{array}$",
  ];
  const outcome = { correct: false, explanation: steps };
  expect(explanationAloud(outcome, "$8$")).toEqual([
    "Not quite. The answer is 8.",
    "Saying 12 counts the ten twice.",
    "22 minus 14 equals 8, so the box is 8. The equal sign means the same value.",
    "A dime is 10 cents and a penny is 1 cent.",
    "Leo wrote 1 and 12.",
  ]);
  expect(explanationAloud(outcome, null)[0]).toBe("Not quite.");
  expect(explanationAloud({ ...outcome, skipped: true }, "8")[0]).toBe(
    "The answer is 8.",
  );
  expect(explanationAloud({ ...outcome, correct: true }, "8")[0]).toBe(
    "That’s right.",
  );
});

const voice = (name: string, lang = "en-US", more: object = {}) => ({
  name,
  lang,
  localService: true,
  default: false,
  ...more,
});

test("never a voice made for fun: the best English one the device has", () => {
  // A Mac whose own voice is Russian lists its English ones by the alphabet,
  // the ones made for fun first. Reading with the first one read with Albert.
  const mac = [
    voice("Milena (Enhanced)", "ru-RU", { default: true }),
    voice("Albert"),
    voice("Allison (Enhanced)"),
    voice("Ava (Premium)"),
    voice("Bad News"),
    voice("Bells"),
    voice("Daniel", "en-GB"),
    voice("Samantha"),
  ];
  expect(bestVoice(mac)?.name).toBe("Ava (Premium)");
  // With nothing downloaded: the reader the device ships, not the first.
  expect(
    bestVoice(mac.filter((one) => !/\(/.test(one.name) || one.lang !== "en-US"))
      ?.name,
  ).toBe("Samantha");
  // The device's own English voice, before another of its readers.
  expect(
    bestVoice([voice("Ava"), voice("Samantha", "en-US", { default: true })])
      ?.name,
  ).toBe("Samantha");
  // American English among equals; an old machine voice only where it is all there is.
  expect(bestVoice([voice("Daniel", "en-GB"), voice("Tom")])?.name).toBe("Tom");
  expect(bestVoice([voice("Fred"), voice("Susan")])?.name).toBe("Susan");
  expect(bestVoice([voice("Fred"), voice("Zarvox")])?.name).toBe("Fred");
  // Android writes the language with an underscore.
  expect(bestVoice([voice("English United States", "en_US")])?.lang).toBe(
    "en_US",
  );
  // Safari may mark every voice as the device's own: that says nothing, and
  // a machine voice from the screen reader's set is not the choice.
  const all = { default: true };
  expect(
    bestVoice([
      voice("Eddy (English (US))", "en-US", all),
      voice("Samantha", "en-US", all),
    ])?.name,
  ).toBe("Samantha");
  // A Chromebook: Google's voice on the device, before the old numbered ones.
  expect(
    bestVoice([
      voice("Chrome OS US English 8"),
      voice(
        "Android Speech Recognition and Synthesis from Google en-us-x-tpc-local",
      ),
    ])?.name,
  ).toMatch(/Google/);
  // Only voices made for fun, or none in English: no voice.
  expect(bestVoice([voice("Albert"), voice("Bahh")])).toBeNull();
  expect(bestVoice([voice("Milena", "ru-RU", { default: true })])).toBeNull();
});

test("no button where the device has voices and none fit; one appears when its voices arrive", () => {
  let voices = [voice("Milena", "ru-RU"), voice("Albert")];
  let heard: (() => void) | undefined;
  vi.stubGlobal("speechSynthesis", {
    cancel,
    getVoices: () => voices,
    addEventListener: (_: string, listener: () => void) => (heard = listener),
    removeEventListener: () => {},
    speak: (line: (typeof said)[number]) => said.push(line),
  });
  render(<ListenButton title="Hear it" lines={() => ["How many?"]} />);
  expect(screen.queryByRole("button", { name: "Listen" })).toBeNull();
  voices = [...voices, voice("Samantha")];
  act(() => heard?.());
  fireEvent.click(screen.getByRole("button", { name: "Listen" }));
  expect(said[0]).toMatchObject({ voice: { name: "Samantha" } });
});

test("a browser that lists no voices still reads, in English", () => {
  vi.stubGlobal("speechSynthesis", {
    cancel,
    getVoices: () => [],
    speak: (line: (typeof said)[number]) => said.push(line),
  });
  render(<ListenButton title="Hear it" lines={() => ["How many?"]} />);
  fireEvent.click(screen.getByRole("button", { name: "Listen" }));
  expect(said[0]).toMatchObject({ text: "How many?", lang: "en-US" });
});

test("voices that arrive with none fit stop the reading with the button; a browser with no listeners is still heard from", () => {
  let voices: ReturnType<typeof voice>[] = [];
  const speech = {
    cancel,
    getVoices: () => voices,
    onvoiceschanged: null as null | (() => void),
    speak: (line: (typeof said)[number]) => said.push(line),
  };
  vi.stubGlobal("speechSynthesis", speech);
  render(<ListenButton title="Hear it" lines={() => ["How many?"]} />);
  fireEvent.click(screen.getByRole("button", { name: "Listen" }));
  expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy();
  cancel.mockReset();
  voices = [voice("Milena", "ru-RU"), voice("Bells")];
  act(() => speech.onvoiceschanged?.());
  expect(screen.queryByRole("button")).toBeNull();
  expect(cancel).toHaveBeenCalled();
  voices = [...voices, voice("Samantha")];
  act(() => speech.onvoiceschanged?.());
  expect(screen.getByRole("button", { name: "Listen" })).toBeTruthy();
});

test("two buttons hear of the voices through one listener, and a list of the same length with another voice in it counts", () => {
  let voices = [voice("Milena", "ru-RU"), voice("Bells")];
  const speech = {
    cancel,
    getVoices: () => voices,
    onvoiceschanged: null as null | (() => void),
    speak: (line: (typeof said)[number]) => said.push(line),
  };
  vi.stubGlobal("speechSynthesis", speech);
  const first = render(
    <ListenButton title="Hear this problem" lines={() => ["How many?"]} />,
  );
  render(<ListenButton title="Hear why" lines={() => ["Because."]} />);
  expect(screen.queryByRole("button")).toBeNull();
  // One goes: the other still hears of the voices.
  first.unmount();
  voices = [voice("Milena", "ru-RU"), voice("Samantha")];
  act(() => speech.onvoiceschanged?.());
  expect(screen.getAllByRole("button", { name: "Listen" })).toHaveLength(1);
});
