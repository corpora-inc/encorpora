// Safari on an iPad or an iPhone joined by a cable: the address is opened with Xcode's `devicectl`, and the page is asked
// through Web Inspector (device/ios.py, which pymobiledevice3's own Python runs). The rig cannot touch the glass: a focus
// made as a person's brings the keyboard up, and there is no finger.

import { type ChildProcessWithoutNullStreams, execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type { Device, Way } from "./device.ts";

const run = promisify(execFile);
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

export interface IpadOptions {
  /** The device's UDID. Default: the one iPad or iPhone that is paired and joined by a cable. */
  udid?: string;
  /** The Python that has pymobiledevice3. Default: pipx's environment for it, then `python3`. */
  python?: string;
  log?: (line: string) => void;
}

interface Listed {
  hardwareProperties?: { udid?: string; marketingName?: string; reality?: string };
  connectionProperties?: { pairingState?: string; transportType?: string };
}

async function find(udid: string | undefined): Promise<{ udid: string; name: string }> {
  const dir = await mkdtemp(path.join(tmpdir(), "ui-check-"));
  try {
    const file = path.join(dir, "devices.json");
    await run("xcrun", ["devicectl", "list", "devices", "--json-output", file], { timeout: 60_000 });
    const all = (JSON.parse(await readFile(file, "utf8")) as { result?: { devices?: Listed[] } }).result?.devices ?? [];
    const real = all.filter((d) => d.hardwareProperties?.reality === "physical" && d.connectionProperties?.pairingState === "paired" && d.hardwareProperties.udid);
    const mine = udid ? real.filter((d) => d.hardwareProperties?.udid === udid) : real.filter((d) => d.connectionProperties?.transportType === "wired");
    const one = mine[0];
    if (!one || mine.length > 1) throw new Error(mine.length > 1 ? `more than one device is joined: say which with --udid (${mine.map((d) => d.hardwareProperties?.udid).join(", ")})` : `no paired iPad or iPhone is joined by a cable${udid ? ` with the UDID ${udid}` : ""}`);
    return { udid: String(one.hardwareProperties?.udid), name: one.hardwareProperties?.marketingName ?? "iPad" };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function python(given: string | undefined): Promise<string> {
  if (given) return given;
  try {
    const { stdout } = await run("pipx", ["environment", "--value", "PIPX_LOCAL_VENVS"], { timeout: 20_000 });
    const own = path.join(stdout.trim(), "pymobiledevice3", "bin", "python");
    if (existsSync(own)) return own;
  } catch {
    // No pipx: the plain Python may have it.
  }
  return "python3";
}

/** The helper's side of the conversation: one line asked, one line answered, in order. The helper gives each question 20 s;
 *  one that is not answered in 40 s here means the helper itself is stuck, and it is ended. */
class Inspector {
  private readonly child: ChildProcessWithoutNullStreams;
  private readonly waiting: ((line: string) => void)[] = [];
  private ended = "";

  constructor(python: string) {
    this.child = spawn(python, [fileURLToPath(new URL("../device/ios.py", import.meta.url))], { stdio: ["pipe", "pipe", "pipe"] });
    let said = "";
    const end = (why: string) => {
      if (this.ended) return;
      this.ended = why;
      for (const done of this.waiting.splice(0)) done(JSON.stringify({ ok: false, error: this.ended }));
    };
    this.child.stderr.on("data", (chunk: Buffer) => {
      said = (said + chunk.toString()).slice(-600);
    });
    this.child.stdin.on("error", () => {}); // a helper that has gone takes no more lines: `close` says why
    // Only the helper's answers are answers: a line of anything else (a banner from a wrapped Python) answers nothing.
    createInterface({ input: this.child.stdout }).on("line", (line) => {
      if (line.startsWith("{")) this.waiting.shift()?.(line);
    });
    this.child.on("error", (error) => end(`the inspector's helper could not be started (${error.message}): is pymobiledevice3 installed? --python names its Python`));
    this.child.on("close", () => end(`the inspector's helper ended: ${said.trim().split("\n").pop() || "no word of why"}`));
  }

  async ask(message: Record<string, string>): Promise<unknown> {
    if (this.ended) throw new Error(this.ended);
    const line = await new Promise<string>((done) => {
      const late = setTimeout(() => {
        const at = this.waiting.indexOf(answered);
        if (at < 0) return;
        // Answers are matched to questions by their order: after a lost one none can be trusted, so the helper is ended.
        this.ended = "the inspector's helper did not answer in 40 s and was ended";
        this.child.kill("SIGKILL");
        done(JSON.stringify({ ok: false, error: "the inspector's helper did not answer in 40 s" }));
      }, 40_000);
      const answered = (text: string) => {
        clearTimeout(late);
        done(text);
      };
      this.waiting.push(answered);
      this.child.stdin.write(`${JSON.stringify(message)}\n`);
    });
    const answer = JSON.parse(line) as { ok: boolean; value?: unknown; error?: string };
    if (!answer.ok) throw new Error(answer.error ?? "the inspector gave no answer");
    return answer.value;
  }

  close(): void {
    this.child.stdin.end();
    setTimeout(() => this.child.kill("SIGKILL"), 2000).unref();
  }
}

/** Safari on the iPad or iPhone that is joined by a cable. Web Inspector must be on, and no other inspector joined. */
export async function ipad(options: IpadOptions = {}): Promise<Device> {
  const log = options.log ?? (() => {});
  const { udid, name } = await find(options.udid);
  const inspector = new Inspector(await python(options.python));
  let joined = "";

  const join = async (want: string): Promise<boolean> => {
    try {
      await inspector.ask({ op: "attach", want, udid });
      joined = want;
      return true;
    } catch (error) {
      log(`    ${(error as Error).message.split("\n")[0]}`);
      return false;
    }
  };

  const device: Device = {
    name: `${name}, Safari`,
    kind: "safari",
    async open(url) {
      const want = new URL(url).origin;
      if (joined !== want && !(await join(want))) {
        // No tab of the lane's is in front (none is open, or it is behind another, where it answers nothing): Safari is asked to show the
        // address, which opens a tab in front, and that one is joined.
        await run("xcrun", ["devicectl", "device", "process", "launch", "--device", udid, "--payload-url", url, "com.apple.mobilesafari"], { timeout: 60_000 });
        for (let i = 0; i < 10 && !(await join(want)); i++) await pause(1500);
        if (joined !== want) throw new Error(`Safari on ${name} shows no tab at ${want}: is the device unlocked, on this network, and Web Inspector on?`);
      }
      // The same tab goes from screen to screen, and each page is read afresh. The page that was there is marked, so the new one is known
      // when it comes. An address that differs only after its `#` would not be read again by itself.
      await inspector.ask({ op: "eval", expr: `(() => { window.__ui_leaving = true; const to = ${JSON.stringify(url)}; if (location.href.split("#")[0] === to.split("#")[0]) { if (location.href !== to) location.hash = new URL(to).hash; location.reload(); } else location.assign(to); return true; })()` });
      const end = Date.now() + 30_000;
      let failed = 0;
      for (;;) {
        await pause(300);
        try {
          if ((await inspector.ask({ op: "eval", expr: `!window.__ui_leaving && document.readyState === "complete"` })) === true) return;
          failed = 0;
        } catch {
          // The page is between two documents; after a few such answers the tab is joined afresh.
          if (++failed % 6 === 0) await join(want);
        }
        if (Date.now() > end) throw new Error(`${url} did not load on ${name} in 30 s`);
      }
    },
    evaluate: (expression) => inspector.ask({ op: "eval", expr: expression }),
    async turn(way: Way) {
      await run("xcrun", ["devicectl", "device", "orientation", "set", "--device", udid, way === "upright" ? "portrait" : "landscapeLeft"], { timeout: 60_000 });
    },
    async shot(file) {
      await run("xcrun", ["devicectl", "device", "capture", "screenshot", "--device", udid, "--destination", file], { timeout: 60_000 });
    },
    async close() {
      inspector.close();
    },
  };
  return device;
}
