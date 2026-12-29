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

/**
 * The voice to read with. A browser may list its voices a moment after the
 * page opens (Chrome does), so the list is read again when it changes.
 * `undefined`: the browser lists none and chooses by the language itself.
 * `null`: it has voices, and none in English fit to read to a child.
 */
function useVoice() {
  const [voices, setVoices] = useState(() =>
    window.speechSynthesis.getVoices(),
  );
  useEffect(() => {
    const speech = window.speechSynthesis;
    const read = () => setVoices(speech.getVoices());
    read();
    speech.addEventListener?.("voiceschanged", read);
    return () => speech.removeEventListener?.("voiceschanged", read);
  }, []);
  return voices.length ? bestVoice(voices) : undefined;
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
  const voice = useVoice();
  // The voice is the browser's, not the screen's: it stops with this button.
  useEffect(() => () => window.speechSynthesis.cancel(), []);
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
  return (
    <button
      type="button"
      className="text-button"
      title={reading ? "Stop reading" : title}
      data-listen=""
      onClick={read}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" data-listen-icon="">
        <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" />
        <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />
      </svg>
      {reading ? "Stop" : "Listen"}
    </button>
  );
}
