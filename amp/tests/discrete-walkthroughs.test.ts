import assert from "node:assert/strict";
import test from "node:test";
import { problemLesson } from "../src/content/problem-lessons";
import { isDiscreteType } from "../src/curriculum/discrete-extension";
import { generateProblem, templates } from "../src/math/engine";
import { layoutScene, sceneCapability, sceneSchema } from "../src/math/scene";
import {
  frameAt,
  missingTargets,
  visibleSteps,
} from "../src/math/scene/timeline";

test("Discrete lessons illustrate both targets, keeping the solution private during practice", () => {
  const types = templates.filter((t) => isDiscreteType(t.id));
  assert.equal(types.length, 109);
  for (const { id } of types) {
    const example = problemLesson(id, "library").example;
    assert.ok(
      example.figure?.kind === "scene" && example.figure.scene.steps?.length,
      id,
    );
    const seen = new Set();
    for (let i = 0; i < 64 && seen.size < 2; i++) {
      const p = generateProblem(id, "preview-" + i);
      const target = p.variant?.axes?.target;
      assert.ok(target, id);
      if (seen.has(target)) continue;
      seen.add(target);
      assert.ok(!("walkthrough" in p.public), id);
      const scene = sceneSchema.parse(p.walkthrough);
      assert.equal(sceneCapability(scene), "scenes-v1", id);
      const steps = scene.steps!;
      assert.ok(steps.length >= 2, id);
      assert.deepEqual(visibleSteps(steps, "hint"), [], id);
      for (const width of [272, 360]) {
        const layout = layoutScene({ ...scene, width }, { reveal: true });
        assert.deepEqual(layout.dropped, [], id);
        assert.deepEqual(missingTargets(layout, steps), [], id);
        const labels = layout.items.filter((item) => item.k === "text");
        for (const [j, item] of labels.entries()) {
          const a = item.box;
          assert.ok(
            a.x0 >= 0 &&
              a.y0 >= 0 &&
              a.x1 <= layout.width &&
              a.y1 <= layout.height,
            id + " clips " + item.id,
          );
          for (const other of labels.slice(j + 1)) {
            const b = other.box;
            assert.ok(
              a.x1 <= b.x0 || a.x0 >= b.x1 || a.y1 <= b.y0 || a.y0 >= b.y1,
              id + " overlaps " + item.id + " and " + other.id,
            );
          }
        }
        const final = frameAt(layout, steps, steps.length - 1, 1);
        assert.ok(
          Object.values(final).every((o) => o.opacity !== 0),
          id,
        );
      }
    }
    assert.equal(seen.size, 2, id);
  }
});

test("the solid trails in the picture form a cheapest allowed tree, including ties and required trails", () => {
  for (let i = 0; i < 160; i++) {
    const p = generateProblem("dm-spanning-cost", "tree-" + i);
    const prompt = p.public.prompt;
    const costs = new Map(
      [...prompt.matchAll(/\$([ABCD]{2})\$ (\d+)/g)].map((m) => [
        m[1]!,
        Number(m[2]),
      ]),
    );
    const edges = [...costs.keys()];
    assert.equal(edges.length, 5, prompt);
    const required = prompt.includes("must be included");
    const scene = p.walkthrough!;
    const parts = scene.elements;
    const solid = parts
      .filter((e) => e.type === "segment" && e.dash === "solid")
      .map((e) => e.id!.slice(4));
    const valid = (tree: string[]) => {
      if (tree.length !== 3 || (required && !tree.includes("AD"))) return false;
      const reached = new Set(["A"]);
      for (let j = 0; j < 3; j++)
        for (const e of tree)
          if ([...e].some((v) => reached.has(v)))
            for (const v of e) reached.add(v);
      return reached.size === 4;
    };
    const total = (tree: string[]) =>
      tree.reduce((sum, e) => sum + costs.get(e)!, 0);
    // Enumerate every subset from the prompt, independently of the generator.
    const candidates = Array.from({ length: 1 << edges.length }, (_, mask) =>
      edges.filter((_, j) => mask & (1 << j)),
    );
    const minimum = Math.min(...candidates.filter(valid).map(total));
    assert.ok(valid(solid), prompt);
    assert.equal(total(solid), minimum, prompt);
    assert.equal(Number(p.answer), minimum, prompt);
    const vertex = (v: string) => {
      const label = parts.find((e) => e.type === "text" && e.text === v);
      assert.ok(label?.type === "text");
      return label.at;
    };
    for (const edge of edges) {
      const a = vertex(edge[0]!),
        b = vertex(edge[1]!);
      const road = parts.find((e) => e.id === "road" + edge);
      const label = parts.find((e) => e.id === "cost" + edge);
      assert.ok(
        road?.type === "segment" &&
          road.dash === "dash" &&
          label?.type === "text",
      );
      assert.deepEqual([road.from, road.to], [a, b]);
      assert.deepEqual(label.at, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
      assert.equal(Number(label.text), costs.get(edge));
      if (solid.includes(edge)) {
        const keep = parts.find((e) => e.id === "keep" + edge);
        assert.ok(keep?.type === "segment");
        assert.deepEqual([keep.from, keep.to], [a, b]);
      }
    }
    const traced = scene.steps!.flatMap((s) =>
      s.actions.filter((a) => a.do === "trace").map((a) => a.target.slice(4)),
    );
    assert.deepEqual(traced.sort(), solid.sort());
  }
});

test("opening a lesson from practice keeps the question while changing the givens", () => {
  for (const id of ["dm-spanning-cost", "dm-route-cost", "dm-project-slack"]) {
    const targets = new Set();
    for (let i = 0; i < 24; i++) {
      const p = generateProblem(id, "practice-" + i);
      targets.add(p.variant?.axes?.target);
      const e = problemLesson(
        id,
        p.public.seed,
        p.public.prompt,
        p.public.response,
        p,
      ).example;
      assert.notEqual(e.prompt, p.public.prompt);
      assert.ok(e.figure?.kind === "scene" && e.figure.scene.steps?.length);
      // The alternatives ask for different quantities, even on the same map.
      const question = (text: string) =>
        text.split(". ").at(-1)!.replace(/\d+/g, "#");
      assert.equal(question(e.prompt), question(p.public.prompt));
    }
    assert.equal(targets.size, 2);
  }
});

test("tour table preserves the directed order of the four costs and Prim highlights the cheapest crossing", () => {
  for (let i = 0; i < 128; i++) {
    for (const id of ["fd-tour-gap", "fd-prim-cut"]) {
      const p = generateProblem(id, "display-" + i);
      const prompt = p.public.prompt.replaceAll("$", "");
      const edges = new Map(
        [...prompt.matchAll(/([ABCD]{2}) (\d+)/g)].map((m) => [
          m[1]!,
          Number(m[2]),
        ]),
      );
      let current = /Start at ([ABCD])/.exec(prompt)![1]!;
      const visited = new Set([current]);
      const options = [...edges].sort((a, b) => a[1] - b[1]);
      const scene = p.walkthrough!;
      for (let j = 1; j <= 3; j++) {
        const [edge] = options.find(
          ([pair]) =>
            (id === "fd-prim-cut" || pair.includes(current)) &&
            [...pair].filter((s) => visited.has(s)).length === 1,
        )!;
        current = [...edge].find((s) => !visited.has(s))!;
        visited.add(current);
        if (id === "fd-prim-cut")
          assert.deepEqual(
            scene
              .steps![j]!.actions.filter((a) => a.do === "trace")
              .map((a) => a.target),
            ["keep" + edge],
          );
      }
      if (id === "fd-prim-cut") continue;
      const table = scene.elements[0];
      assert.ok(table?.type === "table");
      assert.equal(table.rows[0]!.label, [...visited].join("") + "A");
      for (const row of table.rows) {
        const route = String(row.label);
        const costs = Array.from({ length: 4 }, (_, j) =>
          edges.get([...route.slice(j, j + 2)].sort().join(""))!,
        );
        const out = costs.slice(0, 3).reduce((a, b) => a + b);
        assert.deepEqual(row.cells, [out, costs[3], out + costs[3]!]);
      }
    }
  }
});
