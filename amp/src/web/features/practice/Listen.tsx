import { useEffect, useState } from "react";
import { bestVoice } from "./voice";

/**
 * Listen: the problem, and after an answer its explanation, read out loud by
 * the device's own voice, for a child who does math before they read. Kindergarten to grade 2, where the browser
 * can speak. The voice is the best English one the device has (voice.ts);
 * where it has none fit to read to a child, there is no button.
 */
export const canListen = (grade: string | undefined) =>
  !!grade &&
  /^(?:K|1|2)$/.test(grade) &&
  typeof window !== "undefined" &&
  "speechSynthesis" in window &&
  "SpeechSynthesisUtterance" in window;

/** A little slower than talk, as a grown-up reads to a child. */
const RATE = 0.9;

type Voices = ReturnType<SpeechSynthesis["getVoices"]>;

const sameVoices = (a: Voices, b: Voices) =>
  a.length === b.length &&
  a.every(
    (voice, i) =>
      voice.name === b[i]!.name &&
      voice.lang === b[i]!.lang &&
      voice.default === b[i]!.default &&
      voice.localService === b[i]!.localService,
  );

/**
 * Word that the device's voices changed, for every Listen button on the
 * page through one listener: an older Safari's speechSynthesis takes no
 * listeners, only one `onvoiceschanged`, which two buttons would take from
 * each other.
 */
const told = new Set<() => void>();
let wired: SpeechSynthesis | undefined;
function hearOfVoices(listener: () => void) {
  const speech = window.speechSynthesis;
  if (wired !== speech) {
    wired = speech;
    const tell = () => {
      for (const each of told) each();
    };
    if (speech.addEventListener) speech.addEventListener("voiceschanged", tell);
    else speech.onvoiceschanged = tell;
  }
  told.add(listener);
  return () => void told.delete(listener);
}

/**
 * The device's voices. A browser may list them a moment after the page opens
 * (Chrome says when; an older Safari may say nothing), so the list is read
 * again when it changes and a few times besides.
 */
function useVoices() {
  const [voices, setVoices] = useState(() =>
    window.speechSynthesis.getVoices(),
  );
  useEffect(() => {
    const read = () => {
      const now = window.speechSynthesis.getVoices();
      setVoices((before) => (sameVoices(before, now) ? before : now));
    };
    read();
    const again = [250, 1000, 3000].map((ms) => window.setTimeout(read, ms));
    const stop = hearOfVoices(read);
    return () => {
      for (const timer of again) window.clearTimeout(timer);
      stop();
    };
  }, []);
  return voices;
}

/** `lines`: what it reads, one utterance each (aloud.ts). Its caller keys it
 * by what is on screen, so the voice stops as the child moves on. */
export function ListenButton({
  lines: text,
  title,
}: {
  lines: () => string[];
  title: string;
}) {
  const [reading, setReading] = useState(false);
  const voices = useVoices();
  // `undefined`: the browser lists no voices and chooses by the language
  // itself. `null`: it has voices, and none in English fit to read to a child.
  const voice = voices.length ? bestVoice(voices) : undefined;
  // The voice is the browser's, not the screen's: it stops with this button,
  // also when the button goes because the voices that arrived hold none fit.
  useEffect(() => () => window.speechSynthesis.cancel(), []);
  useEffect(() => {
    if (voice !== null) return;
    window.speechSynthesis.cancel();
    setReading(false);
  }, [voice]);
  if (voice === null) return null;
  const read = () => {
    const speech = window.speechSynthesis;
    speech.cancel();
    if (reading) return setReading(false);
    // Each line is its own utterance: a breath between the choices.
    const lines = text().map((line) => {
      const said = new SpeechSynthesisUtterance(line);
      said.lang = voice?.lang ?? "en-US";
      if (voice) said.voice = voice;
      said.rate = RATE;
      return said;
    });
    const last = lines.at(-1)!;
    last.onend = () => setReading(false);
    for (const line of lines)
      line.onerror = (event) => {
        setReading(false);
        // Stopped by a tap or by the next problem: no failure.
        if (event.error !== "canceled" && event.error !== "interrupted")
          console.warn("The problem wasn’t read aloud", event.error);
      };
    setReading(true);
    for (const line of lines) speech.speak(line);
  };
  // The speaker alone, no word: the child it is for doesn't read yet, and
  // practice's screen keeps its words for the problem.
  return (
    <button
      type="button"
      className="text-button"
      aria-label={reading ? "Stop" : "Listen"}
      title={reading ? "Stop reading" : title}
      data-listen=""
      onClick={read}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" data-listen-icon="">
        {reading ? (
          <rect x="6.5" y="6.5" width="11" height="11" rx="2" />
        ) : (
          <>
            <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" />
            <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />
          </>
        )}
      </svg>
    </button>
  );
}
