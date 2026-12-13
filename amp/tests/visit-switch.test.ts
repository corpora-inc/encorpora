import test from "node:test";
import assert from "node:assert/strict";
import { visitsSwitch } from "../src/server/visit/switch.js";

/* Since 2026-12-12 Try it free asks for the free account first: answering
   before an account is off unless `AMP_VISITS=on` (src/server/visit/switch.ts). */
test("visits are off unless AMP_VISITS says on", () => {
  assert.equal(visitsSwitch({}), false);
  assert.equal(visitsSwitch({ AMP_VISITS: "" }), false);
  assert.equal(visitsSwitch({ AMP_VISITS: "off" }), false);
  assert.equal(visitsSwitch({ AMP_VISITS: " OFF " }), false);
  assert.equal(visitsSwitch({ AMP_VISITS: "on" }), true);
  assert.equal(visitsSwitch({ AMP_VISITS: " On\n" }), true);
});

test("a value that is neither on nor off stops the server", () => {
  for (const value of ["true", "1", "yes", "onn"])
    assert.throws(() => visitsSwitch({ AMP_VISITS: value }), /AMP_VISITS/);
});
