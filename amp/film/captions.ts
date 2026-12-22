import type { Script, Timing, WordTime } from "./schema";

/** A spelled-out pair of capitals ("A B") reads as one name ("AB"). */
const fix = (s: string) => s.replace(/\b([A-Z]) ([A-Z])\b/g, "$1$2");

/** The transcript as paragraphs, one per shot, in the captions' words. */
export function transcriptParagraphs(timing: Timing): string[] {
  return timing.shots
    .map((shot) => fix(shot.flatMap((beat) => beat.words).map((w) => w.text).join(" ")))
    .filter((paragraph) => paragraph.trim().length > 0);
}

/** One caption: the words shown from `start` to `end`, in narration seconds. */
export type Cue = { start: number; end: number; text: string };

/** Who says each beat, as a caption names them ("Teacher", "Learner"), when
 * the screenplay has more than one speaker and its beats are the timing's. */
function speakers(timing: Timing, script?: Pick<Script, "cast" | "shots">): string[][] | undefined {
  const cast = script?.cast ?? {};
  const keys = Object.keys(cast);
  if (!script || keys.length < 2) return undefined;
  if (timing.shots.length !== script.shots.length || timing.shots.some((shot, i) => shot.length !== script.shots[i]!.beats.length)) return undefined;
  const kinds = keys.map((key) => cast[key]!.kind ?? key);
  // Two speakers of one kind are told apart by their own keys.
  const name = (key: string) => {
    const kind = cast[key]?.kind ?? key;
    const word = kinds.filter((k) => k === kind).length > 1 ? key : kind;
    return word.charAt(0).toUpperCase() + word.slice(1);
  };
  return script.shots.map((shot) => shot.beats.map((beat) => name(beat.speaker ?? keys[0]!)));
}

/** The film's captions as cues: a cue ends with its sentence, or at a comma
 * once it is long, and never runs from one speaker into the next. Where a
 * film has more than one speaker (pass its screenplay), the first cue of each
 * turn names who speaks. The caption files and the player's own captions are
 * these cues. */
export function captionCues(timing: Timing, script?: Pick<Script, "cast" | "shots">): Cue[] {
  const who = speakers(timing, script);
  const groups: { words: WordTime[]; speaker?: string }[] = [];
  let cur: WordTime[] = [];
  let speaker: string | undefined;
  let named: string | undefined;
  const flush = () => {
    if (!cur.length) return;
    groups.push({ words: cur, ...(speaker !== named ? { speaker } : {}) });
    named = speaker;
    cur = [];
  };
  timing.shots.forEach((shot, si) => shot.forEach((beat, bi) => {
    const next = who?.[si]![bi];
    if (next !== speaker) flush();
    speaker = next;
    for (const w of beat.words) {
      cur.push(w);
      const len = cur.map((x) => x.text).join(" ").length;
      if (/[.?!:]$/.test(w.text) || (len > 62 && /,$/.test(w.text)) || len > 74) flush();
    }
  }));
  flush();
  return groups.map(({ words: c, speaker }, i) => ({
    start: c[0]!.start,
    end: Math.min(groups[i + 1]?.words[0]!.start ?? c[c.length - 1]!.end + 0.4, c[c.length - 1]!.end + 0.5),
    text: `${speaker ? `${speaker}: ` : ""}${fix(c.map((x) => x.text).join(" "))}`,
  }));
}

/** Captions and transcript share the display words from the film timing. */
export function captionText(timing: Timing, script?: Pick<Script, "cast" | "shots">) {
  const words = timing.shots.flat().flatMap((b) => b.words);
  const cues = captionCues(timing, script);
  const fmt = (t: number, sep: string) => {
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(Math.floor(s)).padStart(2, "0")}${sep}${String(Math.round((s % 1) * 1000)).padStart(3, "0")}`;
  };
  const wrap = (s: string) => {
    if (s.length <= 42) return s;
    const mid = s.length / 2;
    let best = -1;
    for (let i = 0; i < s.length; i++) if (s[i] === " " && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
    return `${s.slice(0, best)}\n${s.slice(best + 1)}`;
  };
  const srt: string[] = [], vtt: string[] = ["WEBVTT\n"];
  cues.forEach((c, i) => {
    const line = wrap(c.text);
    srt.push(`${i + 1}\n${fmt(c.start, ",")} --> ${fmt(c.end, ",")}\n${line}\n`);
    vtt.push(`${fmt(c.start, ".")} --> ${fmt(c.end, ".")}\n${line}\n`);
  });
  return { srt: srt.join("\n"), vtt: vtt.join("\n"), transcript: fix(words.map((w) => w.text).join(" ")) };
}
