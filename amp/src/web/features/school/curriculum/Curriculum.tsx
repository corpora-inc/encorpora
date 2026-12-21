import { useState } from "react";
import type {
  CurriculumCourse,
  CurriculumManifest,
  CurriculumView,
  CurriculumWrite,
} from "../../../../curriculum/alignment/contracts";
import { useSheet } from "../../../nav/sheet";
import { Button } from "../../../ui/Button";
import { Loading } from "../../../ui/Loading";
import { SelectField } from "../../../ui/SelectField";
import { Sheet } from "../../../ui/Sheet";
import { useErrorToast } from "../../../ui/useErrorToast";
import {
  useCourse,
  useCurriculum,
  useManifest,
  usePreview,
  type Scope,
} from "./api";
import styles from "./Curriculum.module.css";

type Focus = NonNullable<CurriculumWrite["focus"]>;
type Node = CurriculumCourse["nodes"][number];

function options(course?: CurriculumCourse) {
  return (
    course?.nodes.filter((node) => node.instructional && node.selectable) ?? []
  );
}

function hierarchy(course: CurriculumCourse, node?: Node) {
  const chain: Node[] = [];
  while (node && chain.length < course.nodes.length) {
    chain.unshift(node);
    const parentId: string | null = node.parentId;
    node = course.nodes.find((n) => n.id === parentId);
  }
  return chain;
}

// Some courses number lessons across an entire module. Teachers can
// navigate by number even when only some topic assignments are known.
function moduleLessons(course: CurriculumCourse) {
  const groups = new Map<string, Node[]>();
  const owners = new Map<string, string>();
  for (const n of course.nodes) {
    if (n.kind === "module") {
      groups.set(n.id, []);
      owners.set(n.id, n.id);
    } else {
      const owner = owners.get(n.parentId ?? "");
      if (!owner) continue;
      owners.set(n.id, owner);
      if (n.kind === "lesson") groups.get(owner)!.push(n);
    }
  }
  for (const lessons of groups.values())
    lessons.sort((a, b) => a.order - b.order);
  return groups;
}

// Do not silently jump across an unmatched lesson or an omitted number.
// Teachers can pick the next available lesson explicitly in the editor.
function adjacent(
  course: CurriculumCourse,
  node: Node,
  other: Node | undefined,
) {
  if (!other?.selectable) return false;
  if (node.kind !== "lesson") return true;
  const first = hierarchy(course, node)[0]!;
  const second = hierarchy(course, other)[0]!;
  if (first.id === second.id) return Math.abs(node.order - other.order) === 1;
  if (Math.abs(first.order - second.order) !== 1) return false;
  return (first.order < second.order ? other : node).order === 1;
}

function attribution(text: string) {
  return text.split(/(https:\/\/[^\s]+\/)(?=\.|\s|$)/g).map((part, i) =>
    part.startsWith("https://") ? (
      <a href={part} key={i} target="_blank" rel="noopener noreferrer">
        {part}
      </a>
    ) : (
      part
    ),
  );
}

/** Each level can be the focus. Use the catalog's actual depth and vocabulary. */
function NodePicker({
  course,
  value,
  disabled,
  onChange,
}: {
  course: CurriculumCourse;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const chain = hierarchy(
    course,
    course.nodes.find((n) => n.id === value),
  );
  const reachable = new Set<string>();
  // Catalog order puts parents before children. Walk it backwards to keep
  // non-instructional headings only where they lead to mapped practice.
  for (const n of [...course.nodes].reverse()) {
    if (n.selectable || reachable.has(n.id)) {
      reachable.add(n.id);
      if (n.parentId) reachable.add(n.parentId);
    }
  }
  const numbered =
    course.lessonNumbering === "module" ? moduleLessons(course) : undefined;
  return [undefined, ...chain].map((parent, i) => {
    if (numbered && parent?.kind === "topic") return null;
    const choices = course.nodes.filter(
      (n) =>
        n.parentId === (parent?.id ?? null) &&
        (n.kind === "lesson" || reachable.has(n.id)),
    );
    if (!choices.length) return null;
    if (numbered && parent?.kind === "module") {
      const topics = choices.filter((n) => n.kind === "topic");
      const topic = chain[i]?.kind === "topic" ? chain[i] : undefined;
      const lesson = chain.find((n) => n.kind === "lesson");
      const lessons = numbered.get(parent.id)!;
      return (
        <div key={parent.id} className={styles.editor}>
          {topics.length > 0 && (
            <SelectField
              label="Topic"
              value={topic?.id ?? ""}
              disabled={disabled}
              onValueChange={(id) => onChange(id || parent.id)}
            >
              <option value="">All topics</option>
              {topics.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </SelectField>
          )}
          <SelectField
            label="Lesson"
            value={lesson?.id ?? ""}
            disabled={disabled}
            onValueChange={(id) => onChange(id || topic?.id || parent.id)}
          >
            <option value="">{topic ? "Whole topic" : "Whole module"}</option>
            {lessons.map((n) => (
              <option key={n.id} value={n.id} disabled={!n.selectable}>
                {n.label}
                {!n.selectable && " · No match"}
              </option>
            ))}
          </SelectField>
        </div>
      );
    }
    const kind = choices.every((n) => n.kind === choices[0]!.kind)
      ? choices[0]!.kind
      : "section";
    const label = kind[0]!.toUpperCase() + kind.slice(1);
    return (
      <SelectField
        key={parent?.id ?? ""}
        label={label}
        value={chain[i]?.id ?? ""}
        disabled={disabled}
        onValueChange={(id) => {
          if (id !== chain[i]?.id) onChange(id || parent?.id || "");
        }}
      >
        <option value="">
          {parent?.selectable ? "Whole " + parent.kind : "Choose " + kind}
        </option>
        {choices.map((n) => (
          <option
            key={n.id}
            value={n.id}
            disabled={n.kind === "lesson" && !n.selectable}
          >
            {n.label}
            {n.kind === "lesson" && !n.selectable && " · No match"}
          </option>
        ))}
      </SelectField>
    );
  });
}

function LessonPreview({ focus }: { focus: Focus }) {
  const preview = usePreview(focus.edition, focus.node);
  if (preview.isError) return <Retry label="Preview" retry={preview.refetch} />;
  if (!preview.data) return <Loading>Loading lesson</Loading>;
  const { links, standards, targetShares } = preview.data;
  if (targetShares) {
    const total = Object.values(targetShares).reduce((a, b) => a + b, 0);
    const items = links
      .flatMap((l) => l.examples)
      .filter((e) => targetShares[e.id]);
    const format = new Intl.NumberFormat("en-US", {
      style: "percent",
      maximumFractionDigits: 2,
    });
    return (
      <div className={styles.preview}>
        <p>
          Practice adjusts to each student’s answers. These starting shares show
          the relative chances of drawing each problem type before adjustments
          for readiness and review.
        </p>
        <details>
          <summary>Starting shares · {items.length} problem types</summary>
          <ul className={styles.shares}>
            {items.map((item) => (
              <li key={item.id}>
                <span>{item.title}</span>
                <strong>{format.format(targetShares[item.id]! / total)}</strong>
              </li>
            ))}
          </ul>
        </details>
        {standards.length > 0 && (
          <details>
            <summary>Related standards</summary>
            <ul className={styles.note}>
              {[...new Set(standards.map((s) => s.framework + " " + s.id))].map(
                (id) => (
                  <li key={id}>{id}</li>
                ),
              )}
            </ul>
          </details>
        )}
      </div>
    );
  }
  const roles = {
    target: "Target practice",
    prerequisite: "Prerequisite",
    related: "Related practice",
    extension: "Extension",
  };
  return (
    <div className={styles.preview}>
      {!links.length && (
        <p>No practice examples are available for this selection.</p>
      )}
      {links.map((link, i) => (
        <div key={i}>
          <h3>
            {roles[link.role]}
            {link.coverage === "partial" && " · Partial match"}
          </h3>
          <p>{link.title}</p>
          {link.note && <p>{link.note}</p>}
          {link.examples.length > 0 && (
            <ul className={styles.note}>
              {link.examples.map((example) => (
                <li key={example.id}>Problem type · {example.title}</li>
              ))}
            </ul>
          )}
        </div>
      ))}
      {standards.length > 0 && (
        <p className={styles.note}>
          Related standards ·{" "}
          {[...new Set(standards.map((s) => s.framework + " " + s.id))].join(
            ", ",
          )}
        </p>
      )}
    </div>
  );
}

function Retry({
  label,
  retry,
}: {
  label: string;
  retry: () => Promise<unknown>;
}) {
  return (
    <div className={styles.retry} role="alert">
      <span>{label} didn’t load.</span>
      <Button variant="secondary" onClick={() => void retry()}>
        Try again
      </Button>
    </div>
  );
}

function Editor({
  view,
  kind,
  manifest,
  onSave,
  busy,
}: {
  view: CurriculumView;
  kind: Scope["kind"];
  manifest: CurriculumManifest;
  onSave: (value: CurriculumWrite) => void;
  busy: boolean;
}) {
  const active =
    view.focus?.edition === view.effectiveEdition ? view.focus : null;
  const [edition, setEdition] = useState(view.edition);
  const [courseId, setCourse] = useState(active?.course ?? "");
  const [nodeId, setNode] = useState(active?.node ?? "");
  const effective = edition === "inherit" ? view.inheritedEdition : edition;
  const selected = manifest.editions.find((e) => e.id === effective);
  const course = useCourse(selected?.id ?? null, courseId);
  const available = options(course.data);
  const node = available.find((n) => n.id === nodeId);
  const focus =
    effective && node
      ? {
          edition: effective,
          course: courseId,
          node: node.id,
          paused: active?.paused ?? false,
        }
      : null;
  const changed = edition !== view.edition || view.focus?.node !== focus?.node;
  const inherited = manifest.editions.find(
    (e) => e.id === view.inheritedEdition,
  );
  const fixed = busy || !view.canWrite;
  function selectCourse(id: string) {
    if (courseId === id) return;
    setCourse(id);
    setNode("");
  }
  return (
    <div className={styles.editor}>
      <SelectField
        label="Curriculum"
        value={edition ?? ""}
        disabled={fixed}
        onValueChange={(value) => {
          setEdition(value || null);
          if (
            (value === "inherit" ? view.inheritedEdition : value || null) !==
            effective
          )
            selectCourse("");
        }}
      >
        <option value="inherit">
          {kind === "class" ? "Follow school default" : "Follow parent default"}
        </option>
        <option value="">None</option>
        {manifest.editions.map((e) => (
          <option key={e.id} value={e.id}>
            {e.label}
          </option>
        ))}
      </SelectField>
      {kind === "class" && (
        <>
          <SelectField
            label="Course"
            value={courseId}
            disabled={fixed || !selected}
            onValueChange={selectCourse}
          >
            <option value="">No current lesson</option>
            {selected?.courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </SelectField>
          {course.data && (
            <NodePicker
              course={course.data}
              value={nodeId}
              disabled={fixed}
              onChange={setNode}
            />
          )}
        </>
      )}
      {edition === "inherit" && <p>Default · {inherited?.label ?? "None"}</p>}
      {selected?.preview && (
        <p className={styles.note}>
          Suggested matches are under review. Check the skill against your
          lesson. Some lessons have no match. Partial matches cover only part of
          a lesson.
        </p>
      )}
      {course.data?.editionCheck && (
        <p className={styles.note}>{course.data.editionCheck}</p>
      )}
      {view.canWrite && kind === "org" && (
        <p className={styles.note}>
          Teachers choose the focus for each class. Changing this default clears
          the focus in classes that follow it. Classes with their own curriculum
          keep it.
        </p>
      )}
      {view.canWrite && kind === "class" && !focus && (
        <p className={styles.note}>
          Choosing a curriculum alone leaves practice mixed. Save a focus to
          guide practice. Choose None to ignore the school default.
        </p>
      )}
      {view.canWrite && (
        <Button
          variant="primary"
          disabled={busy || !changed || (!!courseId && !focus)}
          onClick={() => onSave({ edition, focus })}
        >
          Save
        </Button>
      )}
      {course.isError && <Retry label="Course" retry={course.refetch} />}
      {courseId && course.isLoading && <Loading>Loading lessons</Loading>}
      {course.data && !available.length && (
        <p>No lessons are available for this course.</p>
      )}
      {focus && (
        <>
          <p className={styles.note}>
            After placement, about 4 in 5 problems focus on the skills each
            student needs first, then on this lesson. Once they know it, about 1
            in 5 brings it back for review.
          </p>
          <LessonPreview focus={focus} />
        </>
      )}
      {!view.canWrite && <p className={styles.note}>View only</p>}
      {selected?.attribution && (
        <p className={styles.note}>{attribution(selected.attribution)}</p>
      )}
    </div>
  );
}

export default function Curriculum(scope: Scope) {
  const sheet = useSheet("curriculum");
  const { read, write } = useCurriculum(scope);
  const manifest = useManifest();
  const errors = useErrorToast();
  const view = read.data;
  const focus =
    view?.focus?.edition === view?.effectiveEdition ? view?.focus : null;
  const current = manifest.data?.editions.find(
    (item) => item.id === view?.effectiveEdition,
  );
  const course = useCourse(current?.id ?? null, focus?.course);
  const title = scope.kind === "class" ? "Current math" : "Curriculum default";
  if (read.isError || manifest.isError)
    return (
      <Retry
        label="Curriculum"
        retry={() => Promise.all([read.refetch(), manifest.refetch()])}
      />
    );
  if (!view || !manifest.data || course.isLoading)
    return <Loading>Loading curriculum</Loading>;
  if (!manifest.data.editions.length) return <p>No curricula available.</p>;
  const available = options(course.data);
  const node = available.find((n) => n.id === focus?.node);
  const all =
    node?.kind === "lesson" && course.data?.lessonNumbering === "module"
      ? [...moduleLessons(course.data).values()].flat()
      : (course.data?.nodes ?? []).filter((n) => n.kind === node?.kind);
  const index = node ? all.indexOf(node) : -1;
  const previous =
    node && course.data && adjacent(course.data, node, all[index - 1])
      ? all[index - 1]
      : undefined;
  const next =
    node && course.data && adjacent(course.data, node, all[index + 1])
      ? all[index + 1]
      : undefined;
  const summary =
    node && course.data
      ? [
          course.data.label,
          ...hierarchy(course.data, node).map((n) => n.label.split(" · ")[0]),
        ]
          .filter(Boolean)
          .join(" · ")
      : course.isError
        ? "Check course"
        : view.edition === null
          ? "None"
          : current
            ? scope.kind === "class" && view.canWrite
              ? "Choose a lesson"
              : current.label
            : view.canWrite
              ? "Choose curriculum"
              : "None";
  const save = (value: CurriculumWrite, close = false) => {
    errors.clear();
    write.mutate(value, {
      onSuccess: () => {
        if (close) sheet.close();
      },
      onError: (error) =>
        errors.report(error, {
          doing: "save the curriculum",
          fallback: "Curriculum didn’t save. Try again.",
        }),
    });
  };
  return (
    <>
      <section className={styles.bar} aria-label={title}>
        <h2>{title}</h2>
        <Button
          variant="secondary"
          className={styles.choose}
          aria-haspopup="dialog"
          onClick={sheet.show}
          disabled={write.isPending}
        >
          {summary}
        </Button>
        {focus && node && view.canWrite && (
          <div className={styles.quick}>
            <Button
              variant="quiet"
              aria-label={`Previous ${node.kind}`}
              disabled={write.isPending || !previous}
              onClick={() =>
                save({
                  edition: view.edition,
                  focus: { ...focus, node: previous!.id },
                })
              }
            >
              Prev
            </Button>
            <Button
              variant="quiet"
              className={styles.pause}
              disabled={write.isPending}
              onClick={() =>
                save({
                  edition: view.edition,
                  focus: { ...focus, paused: !focus.paused },
                })
              }
            >
              {focus.paused ? "Resume" : "Pause"}
            </Button>
            <Button
              variant="quiet"
              aria-label={`Next ${node.kind}`}
              disabled={write.isPending || !next}
              onClick={() =>
                save({
                  edition: view.edition,
                  focus: { ...focus, node: next!.id },
                })
              }
            >
              Next
            </Button>
          </div>
        )}
        {focus?.paused && !view.canWrite && <span>Paused</span>}
      </section>
      <Sheet
        open={sheet.open}
        onOpenChange={sheet.onOpenChange}
        title={title}
        tall
      >
        {sheet.open && (
          <Editor
            key={view.version}
            kind={scope.kind}
            view={view}
            manifest={manifest.data}
            busy={write.isPending}
            onSave={(value) => save(value, true)}
          />
        )}
      </Sheet>
      {errors.toast}
    </>
  );
}
