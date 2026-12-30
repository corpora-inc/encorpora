// The house's interface rules (../ui/check) over the site's own pages, at sixteen sizes: `npm run test:house`, after a build.
// `--screens home,amp` and `--sizes 390x844` narrow a run by hand. The pages are listed in tests/house-screens.json.
import { chromium as rawChromium } from "playwright";
import { parseArgs } from "node:util";
import { secureChromium } from "../../amp/browser-security.mjs";

const { values } = parseArgs({ options: { screens: { type: "string" }, sizes: { type: "string" }, shots: { type: "string" } } });
// Loaded by its place in the repository, so the site's typecheck needs none of the check's own packages.
const house = await import(new URL("../../ui/check/src/index.ts", import.meta.url).href);
const { product, dir } = await house.readProduct("tests/house-screens.json");
const served = await house.serve("dist");
const browser = await secureChromium(rawChromium).launch();
try {
  const report = await house.check(product, {
    url: served.url,
    dir,
    browser,
    log: (line: string) => console.error(line),
    ...(values.screens ? { screens: values.screens.split(",") } : {}),
    ...(values.sizes ? { sizes: values.sizes.split(",") } : {}),
    ...(values.shots ? { shots: values.shots } : {}),
  });
  console.log(house.render(report));
  if (house.verdict(report).blocking.length) process.exitCode = 1;
} finally {
  await browser.close();
  await served.close();
}
