/**
 * Which of a device's voices reads to a child (Listen.tsx).
 *
 * A device lists every voice it has, and an Apple one lists the voices made
 * for fun beside the real ones, first by the alphabet: Albert, Bad News, Bahh,
 * Bells. The first English voice in the list is therefore never the choice.
 */
export type Voice = Pick<
  SpeechSynthesisVoice,
  "name" | "lang" | "default" | "localService"
>;

/** English, as a browser writes it: `en-US`, and Android's `en_US`. */
const ENGLISH = /^en(?:[-_]|$)/i;
const AMERICAN = /^en[-_]US$/i;

/** Apple's voices made for fun. None reads to a child. */
const FOR_FUN =
  /^(?:Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Deranged|Good News|Hysterical|Jester|Organ|Pipe Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox)\b/i;

/** Apple's voices from the 1990s and its screen-reader set: clear, and plainly
 * a machine. Chosen only where the device has nothing else in English. */
const OLD =
  /^(?:Fred|Junior|Kathy|Ralph|Princess|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/i;

/** The voices a device ships for reading aloud. */
const READER =
  /^(?:Samantha|Ava|Allison|Susan|Zoe|Evan|Nathan|Tom|Joelle|Noelle|Nicky|Karen|Daniel|Moira|Tessa|Rishi|Microsoft (?:Aria|Jenny|Zira|David|Mark)|English)\b|Google/i;

/** Lower reads better: one a person downloaded for its quality, then the
 * device's own choice, then its usual readers. `chosen`: the device marks
 * this voice, and only this one in its language, as its own (Safari may mark
 * every voice, which says nothing). */
const quality = (voice: Voice, chosen: boolean) =>
  OLD.test(voice.name)
    ? 5
    : /\(premium\)/i.test(voice.name)
      ? 0
      : /\(enhanced\)|natural/i.test(voice.name)
        ? 1
        : chosen
          ? 2
          : READER.test(voice.name)
            ? 3
            : 4;

/**
 * The English voice to read with: one on the device before one a browser
 * fetches, then the best there is, American English first among equals.
 * `null` where the device has no English voice fit to read to a child.
 */
export function bestVoice<V extends Voice>(voices: readonly V[]): V | null {
  const fit = voices
    .map((voice, at) => ({ voice, at }))
    .filter(
      ({ voice }) => ENGLISH.test(voice.lang) && !FOR_FUN.test(voice.name),
    );
  const marked = (lang: string) =>
    fit.filter(({ voice }) => voice.default && voice.lang === lang).length;
  const order = ({ voice, at }: (typeof fit)[number]) => [
    voice.localService ? 0 : 1,
    quality(voice, voice.default && marked(voice.lang) === 1),
    AMERICAN.test(voice.lang) ? 0 : 1,
    at,
  ];
  fit.sort((a, b) => {
    const [x, y] = [order(a), order(b)];
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i]! - y[i]!;
    return 0;
  });
  return fit[0]?.voice ?? null;
}
