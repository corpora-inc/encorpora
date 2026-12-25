/**
 * The house interface rules (ui/check, ui/README.md) over AMP's screens and
 * the arcade's on a real tablet or phone joined to this machine by a cable:
 * what a desktop browser at a phone's size cannot prove. The device's own
 * keyboard over a field, its own bars and edges, a real finger's scroll, the
 * screen turned. The rules and the rig are ui/check's device lane
 * (ui/check/bin/device.ts); the screens are house-screens.ts `deviceScreens`:
 * every screen of the list, each after a page that gives the device's
 * browser the screen's sign-in and what its browser already keeps.
 *
 *   AMP_TEST_DATABASE_URL=postgres://…/amp_test npm run test:house-device -- --lock <dir>
 *
 * It is run by hand before a change to these screens merges: no runner has a
 * device on a cable. The app and API are this machine's own fixture
 * (app-shell-fixture.ts) on a test database, and answer this machine alone.
 * An Android device reaches them through its cable (the lane's `adb
 * reverse`): nothing listens on a network. An iPad has no such way, so for
 * as long as its run lasts a forwarder on the network the iPad is on hands
 * connections to the fixture: only those of the first address that asks with
 * the run's own key (the iPad, opening the first page), and it goes when the
 * run ends
 * (lib/device-forwarder.ts, which also says what a page at a plain-http
 * address must be supplied with for AMP to start). The development server
 * behind it is given no database of the developer's.
 *
 * `--device ipad|android`, `--udid`, `--lock <dir>` (one rig, one user),
 * `--screens`, `--only <rules>`, `--ways upright,sideways`, `--shots <dir>`
 * and `--json <file>` are the lane's own and are handed on. `--host` is this
 * machine's address on the device's network, when the first one found is not
 * it; `--port` moves the web server; `--shelf <dir>` names a shelf already
 * built (default artifacts/house-shelf).
 */
import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { type ShellFixture, startShellFixture } from "./app-shell-fixture";
import { deviceScreens, GAMES, KEPT_PATH, keptName } from "./house-screens";
import { deviceForwarder, KEY } from "./lib/device-forwarder";
import { closedToRewards, houseFamily } from "./lib/house-family";
import { publicArcadeSite } from "./lib/public-arcade-site";
import { timeLimit } from "./lib/time-limit";

const argument = (key: string) => {
  const i = process.argv.indexOf(`--${key}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
timeLimit("house interface rules on a device", 40);
// However this ends (its time limit, Ctrl-C), the lane is stopped with it,
// so the device and the rig's lock are let go; the fixture stops its own
// servers when the process exits.
let lane: ChildProcess | undefined;
process.on("exit", () => void lane?.kill("SIGTERM"));
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => process.exit(130));

/** This machine's address on a network: the first that is not its own. */
function address(): string {
  for (const found of Object.values(networkInterfaces()))
    for (const one of found ?? [])
      if (one.family === "IPv4" && !one.internal) return one.address;
  throw new Error("this machine is on no network: name its address, --host");
}

const shelfDir = resolve(argument("shelf") ?? "artifacts/house-shelf");
if (!existsSync(`${shelfDir}/shelf.json`))
  execFileSync("node", ["scripts/house-shelf.ts", shelfDir, ...GAMES], {
    stdio: "inherit",
  });
process.env.AMP_PUBLIC_ARCADE = "on";
process.env.AMP_REWARDS = "all";
process.env.AMP_ARCADE_SHELF = shelfDir;

/** The page that makes a device's browser the next screen's own: nothing
 * of the screen before, then what `script` writes (the screen's sign-in is
 * in the answer's cookies) and the records the screen's browser already
 * keeps, stamped with the day as the page reads it (free-play.ts
 * `localDay`). Only the list's own screens are answered. */
const keptPage = (records: Record<string, object>, script: string) =>
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kept</title>
<body style="margin:0;padding:24px;font:17px system-ui,sans-serif"><main><h1 style="font-size:20px">Kept</h1><p id="kept" hidden>What the next screen's browser keeps is written.</p></main><script>
localStorage.clear();
sessionStorage.clear();
${script}
const at = new Date();
const day = [at.getFullYear(), String(at.getMonth() + 1).padStart(2, "0"), String(at.getDate()).padStart(2, "0")].join("-");
for (const [name, value] of Object.entries(${JSON.stringify(records)})) localStorage.setItem(name, JSON.stringify({ ...value, day }));
document.getElementById("kept").hidden = false;
</script></body></html>`;

const site = await publicArcadeSite();
const webPort = Number(argument("port") ?? 4936);
// The development server's own conveniences (vite.config.ts) act on
// `AMP_DATABASE_URL`, which is the developer's and no part of this run.
delete process.env.AMP_DATABASE_URL;
const cable = argument("device") === "android";
const host = argument("host") ?? (cable ? "127.0.0.1" : address());
const devicePort = cable ? webPort : webPort + 10;
// Where the iPad reaches AMP, AMP is told it is served: a game's files are
// allowed only at the origins AMP names (rewards/game-files.ts), as in
// production.
if (!cable)
  process.env.AMP_ACCOUNTS_TRUSTED_ORIGINS = `http://${host}:${devicePort}`;
/** The list, once the family it is opened for is ready. */
let listed: ReturnType<typeof deviceScreens> | undefined;
const fixture: ShellFixture = await startShellFixture({
  webPort,
  middleware: (request, response, next) => {
    const at = (request.url ?? "").split(/[?#]/)[0] ?? "";
    if (!at.startsWith(`${KEPT_PATH}/`))
      return closedToRewards(request, response, () =>
        site.handle(request, response, next),
      );
    const name = decodeURIComponent(at.slice(KEPT_PATH.length + 1));
    const state = listed?.as[name];
    if (!state) {
      response.writeHead(404).end("no such screen");
      return;
    }
    const worn = fixture.worn(state);
    response.writeHead(200, {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      // Every sign-in the browser may hold is dropped, then the screen's
      // own is given.
      "set-cookie": [
        ...worn.names
          .filter((one) => !worn.cookies.some((cookie) => cookie.name === one))
          .map((one) => `${one}=; Path=/; Max-Age=0`),
        ...worn.cookies.map(
          ({ name, value }) =>
            `${name}=${value}; Path=/; HttpOnly; SameSite=Lax`,
        ),
      ],
    });
    response.end(keptPage(listed!.kept[name] ?? {}, worn.script));
  },
});
listed = deviceScreens(await houseFamily(fixture));
const { product } = listed;

/** The run's own key: the forwarder answers the device that asks with it. */
const key = randomUUID();
const forwarder = cable
  ? undefined
  : await deviceForwarder(host, devicePort, webPort, key);

let code = 1;
try {
  await mkdir("artifacts/house-device", { recursive: true });
  const list = resolve("artifacts/house-device/screens.json");
  // `--screens` is answered here, so that a screen comes with the page
  // that writes what its browser keeps.
  const asked = argument("screens")?.split(",");
  const unknown = asked?.filter(
    (name) => !product.screens.some((entry) => entry.name === name),
  );
  if (unknown?.length) throw new Error(`No screen named ${unknown.join(", ")}`);
  const screens = asked
    ? product.screens.filter((entry) =>
        asked.some((name) => [name, keptName(name)].includes(entry.name)),
      )
    : product.screens;
  // The device's first page is one of these, whatever was asked for.
  for (const entry of screens)
    if (entry.path.startsWith(`${KEPT_PATH}/`)) entry.path += `?${KEY}=${key}`;
  const known = (product.known ?? []).filter(
    (entry) =>
      !entry.screen || screens.some((one) => one.name === entry.screen),
  );
  await writeFile(
    list,
    `${JSON.stringify({ ...product, screens, known }, null, 2)}\n`,
  );
  const handed = [
    "device",
    "udid",
    "python",
    "lock",
    "only",
    "ways",
    "shots",
    "json",
  ].flatMap((key) => {
    const value = argument(key);
    return value === undefined ? [] : [`--${key}`, value];
  });
  code = await new Promise<number>((done, fail) => {
    lane = spawn(
      "node",
      [
        fileURLToPath(new URL("../../ui/check/bin/device.ts", import.meta.url)),
        list,
        "--url",
        `http://${host}:${devicePort}`,
        ...handed,
      ],
      { stdio: "inherit" },
    );
    lane.once("error", fail);
    lane.once("exit", (status) => done(status ?? 1));
  });
} finally {
  lane = undefined;
  forwarder?.close();
  await fixture.close();
}
process.exit(code);
