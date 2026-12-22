import { studentChecks } from "../src/curriculum/investigation-checks";
import { strict as assert } from "node:assert";
import test from "node:test";
import { problemLesson } from "../src/content/problem-lessons";
import { investigationsFor } from "../src/curriculum/course-investigations";
import { courses } from "../src/curriculum/courses";
import { objectives } from "../src/curriculum/precalculus-audit";
import { labs } from "../src/curriculum/precalculus-labs";
import { sceneSchema } from "../src/math/scene/spec";

test("each Pathways lesson has its unit's independent task, including shared lessons", () => {
  const ids = new Set<string>();
  for (const guide of Object.values(courses)) {
    for (const unit of guide.units) {
      for (const id of unit.templateIds) {
        assert.ok(
          studentChecks(unit).every(
            (q) => q.endsWith("?") && !unit.rubric.includes(q),
          ),
        );
        ids.add(id);
        const items = investigationsFor(id)!;
        const task = items.find((item) => item.title === unit.question);
        assert.deepEqual(
          task,
          {
            course: guide.title,
            title: unit.question,
            prompt: unit.task,
            checks: studentChecks(unit),
          },
          id,
        );
        assert.ok(!JSON.stringify(items).includes(unit.solution));
        assert.equal(
          new Set(items.map((item) => item.title)).size,
          items.length,
        );
      }
    }
  }
  assert.ok(investigationsFor("compound-growth")!.length >= 2);
  assert.equal(investigationsFor("count-objects"), undefined);
  assert.equal(investigationsFor("constructor"), undefined);
  for (const objective of objectives.filter((o) => o.level === "preparation")) {
    const lab = labs.find((l) => l.id === objective.id)!;
    for (const id of objective.templateIds) {
      assert.ok(ids.has(id), id);
      const item = investigationsFor(id)!.find((i) => i.title === lab.title);
      assert.deepEqual(item, {
        course: courses.precalculus.title,
        title: lab.title,
        prompt: lab.prompt,
        checks: [lab.check],
      });
    }
  }
});

test("the graph in a worked example has the polynomial's actual roots, multiplicities and sign", () => {
  let checked = 0;
  for (const seed of [
    "library",
    "course-example",
    ...Array.from({ length: 60 }, (_, i) => "plot" + i),
  ]) {
    const { example } = problemLesson("polynomial-graph-match", seed);
    if (!example.prompt.startsWith("Which graph shows")) continue;
    const { figure } = example;
    assert.ok(figure?.kind === "scene", seed);
    sceneSchema.parse(figure.scene);
    const graph = figure.scene.elements.find((e) => e.type === "graph");
    const fn = graph?.curves?.[0]?.fn;
    assert.ok(fn?.f === "poly");
    const m = /P\(x\)=(-?)\(x-\((-\d+)\)\)\^\{(\d)\}\(x-(\d+)\)\^\{(\d)\}/.exec(
      example.prompt,
    );
    assert.ok(m, example.prompt);
    const [, sign, a, n, b, k] = m;
    for (let x = -6; x <= 6; x++)
      assert.equal(
        fn.c.reduceRight((v, c) => v * x + c, 0) + 0,
        (sign ? -1 : 1) *
          (x - Number(a)) ** Number(n) *
          (x - Number(b)) ** Number(k) +
          0,
        seed,
      );
    checked++;
  }
  assert.ok(checked > 10, String(checked));
});
