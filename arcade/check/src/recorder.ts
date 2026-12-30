// The sound recorder: what the play probe runs in the game's frame, before the
// game's own code, to hear it.
//
// Everything a game connects to a context's destination is connected to a tap
// as well, and the tap's samples are kept until the check takes them. The tap
// is a ScriptProcessorNode: it needs no module, so the frame's policy (nothing
// but its own directory) stands. It runs on the main thread, so a long stall
// there loses samples; the recorder counts what it lost rather than hiding it.
// A context that is suspended (paused, sound off) sends nothing, and the
// recording is silent there.
//
// It is only added to sessions that record: the tap costs a little main-thread
// time, which the frame-rate rule must not be charged for.

/** One run of samples, 16-bit little-endian, two channels interleaved. */
export type Block = {
  /** Which of the game's contexts it came from, and which unbroken run in it. */
  readonly context: number
  readonly run: number
  readonly rate: number
  /** When its first sample sounded: milliseconds, as Date.now(). */
  readonly at: number
  readonly frames: number
  /** Base64, or null when every sample is zero. */
  readonly data: string | null
}

/** What was heard since the last take. */
export type Taken = {
  readonly blocks: Block[]
  /** The highest sample seen before 16-bit conversion, 1 being full scale. */
  readonly peak: number
  /** Samples at or over full scale: the ones a speaker clips. */
  readonly clipped: number
  /** Samples the main thread was too busy to take. */
  readonly lost: number
}

export type Recorder = { take(): Taken }

export const RECORDER_SCRIPT = `(() => {
  if (window === window.top || typeof AudioNode !== "function") return;
  const SIZE = 8192;
  const kept = { blocks: [], peak: 0, clipped: 0, lost: 0 };
  const taps = new Map();
  const connect = AudioNode.prototype.connect;
  const disconnect = AudioNode.prototype.disconnect;
  const base64 = (bytes) => {
    let text = "";
    for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(text);
  };
  const tapOf = (context) => {
    const known = taps.get(context);
    if (known) return known;
    const id = taps.size;
    const bus = new GainNode(context, { channelCount: 2, channelCountMode: "explicit", channelInterpretation: "speakers" });
    const processor = context.createScriptProcessor(SIZE, 2, 1);
    let run = -1, nextWall = 0, nextTime = 0;
    processor.onaudioprocess = (event) => {
      const now = Date.now();
      const input = event.inputBuffer;
      const seconds = input.length / input.sampleRate;
      const skipped = event.playbackTime - nextTime;
      const jumped = run >= 0 && skipped > seconds / 2;
      if (jumped) kept.lost += Math.round(skipped * input.sampleRate);
      if (run < 0 || jumped || now - nextWall > seconds * 1000 + 250) {
        run++;
        nextWall = now - seconds * 1000;
      }
      const left = input.getChannelData(0), right = input.getChannelData(1);
      const pcm = new Int16Array(input.length * 2);
      let peak = 0;
      for (let i = 0; i < input.length; i++) {
        const l = left[i], r = right[i];
        const al = l < 0 ? -l : l, ar = r < 0 ? -r : r;
        if (al > peak) peak = al;
        if (ar > peak) peak = ar;
        if (al >= 1) kept.clipped++;
        if (ar >= 1) kept.clipped++;
        pcm[i * 2] = l >= 1 ? 32767 : l <= -1 ? -32768 : l * 32767;
        pcm[i * 2 + 1] = r >= 1 ? 32767 : r <= -1 ? -32768 : r * 32767;
      }
      if (peak > kept.peak) kept.peak = peak;
      kept.blocks.push({ context: id, run, rate: input.sampleRate, at: nextWall, frames: input.length, data: peak === 0 ? null : base64(new Uint8Array(pcm.buffer)) });
      nextWall += seconds * 1000;
      nextTime = event.playbackTime + seconds;
    };
    connect.call(bus, processor);
    // A processor runs only while it leads to the destination; its output is silence.
    connect.call(processor, context.destination);
    const tap = { bus, processor };
    taps.set(context, tap);
    return tap;
  };
  const heard = (node, target) =>
    target instanceof AudioDestinationNode && typeof AudioContext === "function" && !(node.context instanceof OfflineAudioContext);
  AudioNode.prototype.connect = function (target, ...rest) {
    const result = connect.call(this, target, ...rest);
    if (heard(this, target)) connect.call(this, tapOf(this.context).bus, ...rest.slice(0, 1));
    return result;
  };
  AudioNode.prototype.disconnect = function (...args) {
    const result = disconnect.apply(this, args);
    if (args.length > 0 && heard(this, args[0])) {
      try { disconnect.call(this, tapOf(this.context).bus); }
      catch (error) { console.warn("[check] the recorder's tap was already off", error); }
    }
    return result;
  };
  Object.defineProperty(window, "__arcadeSound", {
    value: {
      take() {
        const out = { ...kept };
        Object.assign(kept, { blocks: [], peak: 0, clipped: 0, lost: 0 });
        return out;
      },
    },
  });
})();`
