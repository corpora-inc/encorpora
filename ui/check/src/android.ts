// Chrome on an Android phone or tablet joined by a cable (or an emulator of one): the address is opened and the glass is
// touched with `adb`, and the page is asked through Chrome's own remote debugging. USB debugging must be on.
// The keyboard is the device's own, and a finger is a real one as far as Android can tell: the address bar moves under it.

import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import type { Device } from "./device.ts";

const run = promisify(execFile);
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

export interface AndroidOptions {
  /** The device's serial, as `adb devices` gives it. Default: the one device that is joined. */
  serial?: string;
  /** Where the product runs. An address on this machine itself is carried to the device through the cable. */
  url: string;
  log?: (line: string) => void;
}

interface Target {
  type: string;
  url: string;
  webSocketDebuggerUrl?: string;
}

/** One conversation with a tab: a command sent, its answer awaited. */
class Tab {
  private readonly socket: WebSocket;
  private next = 1;
  private readonly waiting = new Map<number, { done: (value: Record<string, unknown>) => void; fail: (error: Error) => void }>();

  private constructor(socket: WebSocket) {
    this.socket = socket;
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data)) as { id?: number; result?: Record<string, unknown>; error?: { message?: string } };
      if (message.id === undefined) return;
      const asked = this.waiting.get(message.id);
      this.waiting.delete(message.id);
      if (message.error) asked?.fail(new Error(message.error.message ?? "the browser refused"));
      else asked?.done(message.result ?? {});
    });
    socket.addEventListener("close", () => {
      for (const asked of this.waiting.values()) asked.fail(new Error("the browser's tab went away"));
      this.waiting.clear();
    });
  }

  static join(address: string): Promise<Tab> {
    return new Promise((done, fail) => {
      const socket = new WebSocket(address);
      socket.addEventListener("open", () => done(new Tab(socket)));
      socket.addEventListener("error", () => fail(new Error(`could not join the browser's tab at ${address}`)));
    });
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const id = this.next++;
    return new Promise((done, fail) => {
      // A tab that has gone answers nothing, and says so at once.
      if (this.socket.readyState !== WebSocket.OPEN) {
        fail(new Error("the browser's tab went away"));
        return;
      }
      this.waiting.set(id, { done, fail });
      this.socket.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.waiting.delete(id)) fail(new Error(`${method} was not answered in 30 s`));
      }, 30_000).unref();
    });
  }

  close(): void {
    this.socket.close();
  }
}

/** Chrome on the Android device that is joined. */
export async function android(options: AndroidOptions): Promise<Device> {
  const log = options.log ?? (() => {});
  const adb = async (...args: string[]) => (await run("adb", [...(serial ? ["-s", serial] : []), ...args], { timeout: 60_000, maxBuffer: 64 * 1024 * 1024 })).stdout.trim();
  let serial = options.serial ?? "";
  if (!serial) {
    const joined = (await adb("devices")).split("\n").slice(1).map((line) => line.split(/\s+/)).filter((parts) => parts[1] === "device").map((parts) => String(parts[0]));
    if (joined.length !== 1) throw new Error(joined.length === 0 ? "no Android device is joined (`adb devices`): is USB debugging on?" : `more than one Android device is joined: say which with --udid (${joined.join(", ")})`);
    serial = String(joined[0]);
  }
  const name = `${await adb("shell", "getprop", "ro.product.model")}, Chrome`;
  const target = new URL(options.url);
  // An address on this machine is this machine's only: the cable carries the port to the device.
  const carried = ["127.0.0.1", "localhost"].includes(target.hostname) ? `tcp:${target.port || (target.protocol === "https:" ? "443" : "80")}` : "";
  let port = "";
  let tab: Tab | null = null;
  // What was set up on the device and on this machine is taken down again, however the run ends.
  const undo = async () => {
    tab?.close();
    if (port) await adb("forward", "--remove", `tcp:${port}`).catch(() => {});
    if (carried) await adb("reverse", "--remove", carried).catch(() => {});
  };
  let natural: [number, number];
  try {
    if (carried) await adb("reverse", carried, carried);
    port = (await adb("forward", "tcp:0", "localabstract:chrome_devtools_remote")).split("\n").pop() ?? "";
    const size = /(\d+)x(\d+)\s*$/.exec(await adb("shell", "wm", "size"));
    natural = [Number(size?.[1] ?? 1080), Number(size?.[2] ?? 2400)];
  } catch (error) {
    await undo();
    throw error;
  }

  const tabs = async (): Promise<Target[]> => {
    const answer = await fetch(`http://127.0.0.1:${port}/json`).catch(() => null);
    return answer?.ok ? ((await answer.json()) as Target[]) : [];
  };

  /** The glass, in the px `adb` counts, the way up the device is now: `wm size` gives it upright whichever way it is held. */
  const glass = async (): Promise<[number, number]> => {
    const sideways = (await evaluate(`window.innerWidth > window.innerHeight`)) === true;
    const [a, b] = natural;
    return sideways === a > b ? [a, b] : [b, a];
  };

  const evaluate = async (expression: string): Promise<unknown> => {
    if (!tab) throw new Error("no tab is joined");
    const answer = (await tab.send("Runtime.evaluate", { expression, returnByValue: true, userGesture: true })) as { result?: { value?: unknown }; exceptionDetails?: { text?: string; exception?: { description?: string } } };
    if (answer.exceptionDetails) throw new Error(`thrown in the page: ${answer.exceptionDetails.exception?.description ?? answer.exceptionDetails.text ?? ""}`.split("\n")[0]);
    return answer.result?.value;
  };

  return {
    name,
    kind: "chrome",
    async open(url) {
      if (!tab) {
        await adb("shell", "am", "start", "-a", "android.intent.action.VIEW", "-d", url, "-p", "com.android.chrome");
        for (let i = 0; i < 40 && !tab; i++) {
          await pause(750);
          // The tab the address was just opened in: of the lane's own origin, and the first Chrome lists, which is the one in front.
          const mine = (await tabs()).find((t) => t.type === "page" && (t.url === target.origin || t.url.startsWith(`${target.origin}/`)) && t.webSocketDebuggerUrl);
          if (mine?.webSocketDebuggerUrl) tab = await Tab.join(mine.webSocketDebuggerUrl);
        }
        if (!tab) throw new Error(`Chrome on ${name} shows no tab at ${target.origin}: is the device unlocked, and has Chrome been opened once?`);
        log(`    joined Chrome's tab on ${name}`);
      }
      await tab.send("Page.enable");
      // The same page with another fragment is not loaded again by the browser: it is asked to, so nothing of the last screen is left.
      const same = (await evaluate(`location.href.split("#")[0] === ${JSON.stringify(url.split("#")[0])}`).catch(() => false)) === true;
      if (same) {
        await evaluate(`(history.replaceState(null, "", ${JSON.stringify(url)}), true)`);
        await tab.send("Page.reload");
      } else await tab.send("Page.navigate", { url });
      const end = Date.now() + 30_000;
      for (;;) {
        await pause(300);
        if ((await evaluate(`location.href.split("#")[0] === ${JSON.stringify(url.split("#")[0])} && document.readyState === "complete"`).catch(() => false)) === true) return;
        if (Date.now() > end) throw new Error(`${url} did not load on ${name} in 30 s`);
      }
    },
    evaluate,
    async swipe(by, from = by > 0 ? 0.62 : 0.38) {
      // A finger drawn down a page with nothing above to scroll to is Chrome's own pull to refresh: the page would be loaded again in the
      // middle of being judged, and what Chrome does then is not the page's to answer. It is drawn where something does scroll: the page
      // itself, what is seen of it under a keyboard, or any region that is scrolled down (wherever it is: where the finger lands on the
      // page is not known here). A page that turns the pull off is drawn like any other.
      if (by < 0 && (await evaluate(`(() => {
        if (window.scrollY > 0 || (window.visualViewport && window.visualViewport.offsetTop > 0)) return false;
        if (![document.documentElement, document.body].every((el) => !el || getComputedStyle(el).overscrollBehaviorY === "auto")) return false;
        for (const el of document.querySelectorAll("*")) if (el.scrollTop > 0 && el.clientHeight > 0) return false;
        return true;
      })()`)) === true) {
        log("    no finger drawn down: nothing is scrolled, and Chrome would load the page again (pull to refresh)");
        return;
      }
      const [wide, high] = await glass();
      const begin = Math.round(high * from);
      const end = Math.round(begin - by * high);
      await adb("shell", "input", "swipe", String(Math.round(wide / 2)), String(begin), String(Math.round(wide / 2)), String(end), "350");
    },
    async tap(x, y) {
      // A real tap, as Android gives one: a focus made by the page, or a touch made by the browser, brings no keyboard up.
      // Where the page lies on the glass is not told to it, so a first tap in the middle of the screen is caught by the
      // page before anything in it hears of it, and says where it fell.
      await evaluate(`(() => {
        window.__ui_tap = null;
        const kinds = ["pointerdown", "pointerup", "touchstart", "touchend", "mousedown", "mouseup", "click"];
        const off = () => { for (const kind of kinds) window.removeEventListener(kind, caught, true); };
        const caught = (event) => {
          const at = event.changedTouches ? event.changedTouches[0] : event;
          if (!window.__ui_tap && at) window.__ui_tap = [at.clientX, at.clientY];
          if (event.cancelable) event.preventDefault();
          event.stopImmediatePropagation();
          if (event.type === "click") off();
        };
        for (const kind of kinds) window.addEventListener(kind, caught, { capture: true, passive: false });
        setTimeout(off, 1500);
        return true;
      })()`);
      const [wide, high] = await glass();
      const middle = [Math.round(wide / 2), Math.round(high / 2)] as const;
      await adb("shell", "input", "tap", String(middle[0]), String(middle[1]));
      await pause(1600);
      const fell = JSON.parse(String(await evaluate(`JSON.stringify({ at: window.__ui_tap, ratio: window.devicePixelRatio * window.visualViewport.scale })`))) as { at: [number, number] | null; ratio: number };
      if (!fell.at) throw new Error("a tap in the middle of the screen did not reach the page: is something over the browser?");
      const to = [middle[0] + (x - fell.at[0]) * fell.ratio, middle[1] + (y - fell.at[1]) * fell.ratio] as const;
      await adb("shell", "input", "tap", String(Math.round(to[0])), String(Math.round(to[1])));
    },
    async shot(file) {
      const { stdout } = await run("adb", ["-s", serial, "exec-out", "screencap", "-p"], { encoding: "buffer", timeout: 60_000, maxBuffer: 64 * 1024 * 1024 });
      await writeFile(file, stdout);
    },
    close: undo,
  };
}
