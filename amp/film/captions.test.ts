/**
 * A film's captions are cues cut from its word timing. The caption files and
 * the player's own captions are the same cues, so what a film says in a file
 * is what its player shows.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { captionCues, captionText } from "./captions";
import type { Timing } from "./schema";

const timing = (
  JSON.parse(
    readFileSync(fileURLToPath(new URL("./fixtures/frame/bar-chart-total.json", import.meta.url)), "utf8"),
  ) as { timing: Timing }
).timing;

test("the cues hold every word once, in order, and never overlap", () => {
  const cues = captionCues(timing);
  const words = timing.shots.flat().flatMap((beat) => beat.words);
  expect(cues.length).toBeGreaterThan(2);
  expect(cues.map((cue) => cue.text).join(" ")).toBe(captionText(timing).transcript);
  expect(cues[0]!.start).toBe(words[0]!.start);
  for (const [i, cue] of cues.entries()) {
    expect(cue.end).toBeGreaterThan(cue.start);
    if (i > 0) expect(cue.start).toBeGreaterThanOrEqual(cues[i - 1]!.end);
  }
});

test("the caption file is the same cues", () => {
  const cues = captionCues(timing);
  const blocks = captionText(timing).vtt.split("\n\n").slice(1).filter((block) => block.trim());
  expect(blocks.length).toBe(cues.length);
  blocks.forEach((block, i) => {
    const [, ...lines] = block.trim().split("\n");
    expect(lines.join(" ")).toBe(cues[i]!.text);
  });
});

test("a film with two speakers names who speaks at each turn, and no cue runs across a turn", () => {
  const word = (text: string, start: number) => ({ text, start, end: start + 0.3 });
  const beat = (words: string[], start: number) => ({
    start,
    end: start + words.length * 0.4,
    words: words.map((text, i) => word(text, start + i * 0.4)),
  });
  const two: Timing = {
    duration: 10,
    shots: [[beat(["Is", "it", "twelve"], 0), beat(["or", "more"], 1.5), beat(["Twelve.", "Check", "it."], 3)], [beat(["Yes."], 6)]],
  };
  const shots = [
    { beats: [{ say: "Is it twelve", speaker: "learner" }, { say: "or more", speaker: "learner" }, { say: "Twelve. Check it." }] },
    { beats: [{ say: "Yes.", speaker: "learner" }] },
  ];
  const cast = { teacher: {}, learner: {} };
  expect(captionCues(two, { cast, shots }).map((cue) => cue.text)).toEqual([
    "Learner: Is it twelve or more",
    "Teacher: Twelve.",
    "Check it.",
    "Learner: Yes.",
  ]);
  expect(captionText(two, { cast, shots }).vtt).toContain("Teacher: Twelve.");
  // One speaker, or a screenplay whose beats are not the timing's: the words alone.
  expect(captionCues(two, { cast: { teacher: {} }, shots })[0]!.text).toBe("Is it twelve or more Twelve.");
  expect(captionCues(two, { cast, shots: shots.slice(0, 1) })[0]!.text).toBe("Is it twelve or more Twelve.");
  expect(captionCues(two)[0]!.text).toBe("Is it twelve or more Twelve.");
});
