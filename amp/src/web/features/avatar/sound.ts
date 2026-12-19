import type { Rarity, Slot } from "../../../rewards/catalog";
import type { Cue, SoundCue } from "../../../avatar/motion/types";
import { useFeedbackPreferences } from "../practice/feedback-preferences";

/**
 * The studio's sounds, synthesised: an item arriving (one small motif per
 * slot), a soft pop on a try-on, a sparkle for a rare item, a fanfare for a
 * purchase, and the small noises a reaction asks for (a clap, a hop, a
 * landing). Quiet, and only while AMP's Sound setting is on
 * (features/practice/feedback-preferences.ts); nothing is downloaded.
 *
 * The context opens on a press (`studioSound`, from the studio's own
 * handlers), as browsers require; a reaction's noises play only once it is.
 */
let context: AudioContext | undefined;
let bus: GainNode | undefined;
let noise: AudioBuffer | undefined;
let last = 0;

/** The whole set's level: well under practice's answer sound. */
const LEVEL = 0.55;

const C5 = 523.25;
const note = (steps: number) => C5 * 2 ** (steps / 12);

function open(): AudioContext | null {
  if (!useFeedbackPreferences.getState().sound || typeof AudioContext === "undefined") return null;
  try {
    if (!context) {
      context = new AudioContext();
      bus = context.createGain();
      bus.gain.value = LEVEL;
      bus.connect(context.destination);
    }
    if (context.state === "suspended")
      void context.resume().catch((error: unknown) => console.warn("The studio's sound was not resumed", error));
    return context;
  } catch (error) {
    // Sound is optional: the studio works the same without it.
    console.warn("The studio's sound is unavailable", error);
    return null;
  }
}

/** Opened and running, or null: for sounds that start without a press. */
function running(): AudioContext | null {
  if (!useFeedbackPreferences.getState().sound || context?.state !== "running") return null;
  return context;
}

function tone(audio: AudioContext, frequency: number, at: number, length: number, peak: number, type: OscillatorType = "sine", glide?: number) {
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, at);
  if (glide) oscillator.frequency.exponentialRampToValueAtTime(glide, at + length);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(peak, at + Math.min(0.012, length / 4));
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  oscillator.connect(gain).connect(bus!);
  oscillator.start(at);
  oscillator.stop(at + length + 0.02);
  oscillator.onended = () => {
    oscillator.disconnect();
    gain.disconnect();
  };
}

/** Filtered noise: air for a whoosh, a soft click for a tap. */
function hiss(audio: AudioContext, at: number, length: number, peak: number, from: number, to = from, q = 1.2) {
  if (!noise) {
    noise = audio.createBuffer(1, Math.round(audio.sampleRate * 0.6), audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const source = audio.createBufferSource();
  source.buffer = noise;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + length);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(peak, at + Math.min(0.02, length / 3));
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(filter).connect(gain).connect(bus!);
  source.start(at);
  source.stop(at + length + 0.02);
  source.onended = () => {
    source.disconnect();
    filter.disconnect();
    gain.disconnect();
  };
}

const pop = (a: AudioContext, at: number) => tone(a, 620, at, 0.09, 0.05, "sine", 260);
const sparkle = (a: AudioContext, at: number) =>
  [16, 23, 19, 28, 24].forEach((n, i) => tone(a, note(n), at + i * 0.045, 0.22, 0.014, "triangle"));
const fanfare = (a: AudioContext, at: number) => {
  [0, 4, 7, 12].forEach((n, i) => {
    tone(a, note(n), at + i * 0.09, i === 3 ? 0.6 : 0.2, 0.035, "triangle");
    tone(a, note(n + 12), at + i * 0.09, i === 3 ? 0.5 : 0.16, 0.008, "sine");
  });
  sparkle(a, at + 0.36);
};

/** Each slot's arrival: a short motif, so the ear knows what changed. */
const arrivals: Record<Slot, (a: AudioContext, at: number) => void> = {
  skin: (a, at) => [0, 4, 7].forEach((n) => tone(a, note(n - 5), at, 0.4, 0.016)),
  build: (a, at) => tone(a, note(-5), at, 0.25, 0.03, "sine", note(2)),
  face: (a, at) => [12, 16].forEach((n, i) => tone(a, note(n), at + i * 0.07, 0.12, 0.025)),
  hair: (a, at) => {
    hiss(a, at, 0.22, 0.05, 2400, 5200, 0.8);
    tone(a, note(7), at + 0.08, 0.16, 0.02);
  },
  headwear: (a, at) => {
    tone(a, note(12), at, 0.08, 0.03, "sine", note(5));
    tone(a, note(19), at + 0.07, 0.14, 0.018);
  },
  top: (a, at) => hiss(a, at, 0.24, 0.06, 900, 2600),
  bottom: (a, at) => hiss(a, at, 0.24, 0.06, 1400, 600),
  shoes: (a, at) => [0, 0.11].forEach((t) => tone(a, 150, at + t, 0.09, 0.07, "sine", 70)),
  accessory: (a, at) => [19, 24].forEach((n, i) => tone(a, note(n), at + i * 0.05, 0.3, 0.014, "triangle")),
  companion: (a, at) => [0, 0.09].forEach((t) => tone(a, note(19), at + t, 0.08, 0.02, "sine", note(26))),
  background: (a, at) => [0, 7, 12].forEach((n, i) => tone(a, note(n - 12), at + i * 0.06, 0.9, 0.014)),
  aura: (a, at) => {
    hiss(a, at, 0.5, 0.02, 3000, 7000, 3);
    sparkle(a, at + 0.05);
  },
};

const rare: readonly Rarity[] = ["rare", "epic", "legendary"];

/**
 * Called from a press in the studio (a try-on, wearing, a purchase): opens
 * the sound on that press and plays what arrived.
 */
export function studioSound(kind: "try" | "wear" | "buy", slot: Slot, rarity: Rarity) {
  const audio = open();
  if (!audio) return;
  try {
    const at = audio.currentTime + 0.01;
    if (kind === "try") pop(audio, at);
    arrivals[slot](audio, at + 0.05);
    if (kind === "buy") fanfare(audio, at + 0.18);
    else if (rare.includes(rarity)) sparkle(audio, at + 0.2);
  } catch (error) {
    console.warn("The studio's sound was not played", error);
  }
}

/** A reaction's own noise, as it plays (AvatarFigure `onSound`). A try-on's
 * sparkle and fanfare come from `studioSound`, not twice. */
export function reactionSound(cue: SoundCue, about: Cue) {
  const audio = running();
  if (!audio) return;
  if ((cue === "sparkle" || cue === "fanfare") && (about.kind === "try" || about.kind === "wear" || about.kind === "buy")) return;
  const at = audio.currentTime + 0.01;
  // Never a pile-up: one noise in any 60 ms.
  if (at - last < 0.06) return;
  last = at;
  try {
    switch (cue) {
      case "pop":
        return pop(audio, at);
      case "whoosh":
      case "swish":
        return hiss(audio, at, 0.28, 0.045, 700, 2400);
      case "tap":
      case "pat":
        return hiss(audio, at, 0.05, 0.05, 2200, 1600, 2);
      case "clap":
        return [0, 0.012].forEach((t) => hiss(audio, at + t, 0.08, 0.06, 1500, 1100, 1.5));
      case "hop":
        return tone(audio, note(-5), at, 0.14, 0.03, "sine", note(5));
      case "land":
        return tone(audio, 120, at, 0.12, 0.07, "sine", 60);
      case "sparkle":
        return sparkle(audio, at);
      case "fanfare":
        return fanfare(audio, at);
      case "wow":
        return tone(audio, note(4), at, 0.35, 0.02, "sine", note(9));
      case "giggle":
        return [16, 19, 16].forEach((n, i) => tone(audio, note(n), at + i * 0.06, 0.07, 0.015, "triangle"));
      case "yawn":
        return tone(audio, note(2), at, 0.6, 0.014, "sine", note(-7));
      case "hum":
        return [4, 7].forEach((n, i) => tone(audio, note(n - 12), at + i * 0.18, 0.3, 0.014));
    }
  } catch (error) {
    console.warn("A reaction's sound was not played", error);
  }
}

useFeedbackPreferences.subscribe((state, previous) => {
  if (!state.sound && previous.sound && context?.state === "running")
    void context.suspend().catch((error: unknown) => console.warn("The studio's sound was not suspended", error));
});
