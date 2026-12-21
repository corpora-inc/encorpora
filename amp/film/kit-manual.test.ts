/** The worked JSON in the author's manual (line/mechanics.py) must work as printed. */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { layoutScene } from "../src/math/scene";
import { missingTargets } from "../src/math/scene/timeline";
import { shotSchema } from "./schema";

const manual = readFileSync(new URL("./line/mechanics.py", import.meta.url), "utf8");
const shots = [...manual.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => shotSchema.parse(JSON.parse(m[1]!)));

it("prints shots whose scene actions name real parts", () => {
  const scenes = shots.flatMap((shot) => (shot.figure && "scene" in shot.figure ? [{ shot, scene: shot.figure.scene }] : []));
  expect(scenes.length).toBeGreaterThan(0);
  for (const { shot, scene } of scenes) {
    const steps = shot.beats.flatMap((b) => (b.do ?? []).flatMap((a) => (a.do === "scene" ? [{ caption: " ", actions: a.actions }] : [])));
    expect(steps.length).toBeGreaterThan(0);
    expect(missingTargets(layoutScene(scene, { reveal: true }), steps)).toEqual([]);
  }
});
