import { Link } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import type {
  ClassTabId,
  TodayTodo,
} from "../../../../../schools/teacher-contracts";
import { buttonClass } from "../../../../ui/Button";
import type { FeedEntry } from "./Feed";
import { classUrl } from "../teacher-shared";
import { ViewLink } from "../../ViewLink";
import { EntityLink } from "../../../../nav/links";
import { work, type Entity } from "../../../../nav/entities";

/** A check is for today, on this device: the list is back tomorrow if it's
 * still true. */
function readChecks(key: string): ReadonlySet<string> {
  if (!key) return new Set();
  try {
    return new Set(JSON.parse(localStorage.getItem(key) ?? "[]"));
  } catch (error) {
    console.warn("Today’s checks couldn’t be read on this device", error);
    return new Set();
  }
}
/** Today's checks on this device, kept per class and day. */
export function useChecks(classId: string, today: string) {
  const key = `amp.school.done.${classId}.${today}`;
  const [state, setState] = useState(() => ({ key, done: readChecks(key) }));
  // Read as the day arrives, so the first paint with it is already right.
  const done = state.key === key ? state.done : readChecks(key);
  if (state.key !== key) setState({ key, done });
  useEffect(() => {
    try {
      for (const stored of Object.keys(localStorage))
        if (stored.startsWith(`amp.school.done.${classId}.`) && stored !== key)
          localStorage.removeItem(stored);
    } catch (error) {
      console.warn("Earlier checks couldn’t be cleared on this device", error);
    }
  }, [classId, key]);
  const set = (id: string, on: boolean) => {
    const next = new Set(done);
    if (on) next.add(id);
    else next.delete(id);
    setState({ key, done: next });
    try {
      localStorage.setItem(key, JSON.stringify([...next]));
    } catch (error) {
      console.warn("Today’s checks couldn’t be saved on this device", error);
    }
  };
  return [done, set] as const;
}

/** A to-do's one action: a lesson to teach, a skill, a student or a tab. */
export function TodoAction({
  todo,
  org,
  classId,
  primary,
  importStudents = false,
}: {
  todo: TodayTodo;
  org: string;
  classId: string;
  primary: boolean;
  /** A school class adds its students by pasting or importing them. */
  importStudents?: boolean;
}) {
  const { action } = todo;
  const look = primary ? "primary" : "secondary";
  if (importStudents && todo.id === "add-students")
    return (
      <Link
        to="/school/$org/classes/$class/import"
        params={{ org, class: classId }}
        className={buttonClass(look)}
      >
        {action.label}
      </Link>
    );
  // A lesson to teach opens over Today as a layer, as a skill does.
  if (action.kind === "lesson")
    return (
      <EntityLink
        entity={{ kind: "lesson", id: action.templateId }}
        className={buttonClass(look)}
      >
        {action.label}
      </EntityLink>
    );
  const miss = todo.misses?.find((entry) =>
    action.kind === "student" ? entry.personId === action.personId : false,
  );
  // A skill, a student or one of their answers opens over Today: Today
  // stays, and closing comes back to it (nav/entities.ts).
  if (action.kind === "skill" || action.kind === "student")
    return (
      <EntityLink
        entity={
          action.kind === "skill"
            ? { kind: "skill", id: action.skillId }
            : miss
              ? missLayers(miss)
              : { kind: "student", id: action.personId }
        }
        with={miss ? { skill: miss.skillId } : undefined}
        className={buttonClass(look)}
      >
        {action.label}
      </EntityLink>
    );
  return (
    <Link
      to="/$"
      params={{
        _splat: classUrl(
          org,
          classId,
          // Adding a student is the roster's.
          action.tab === "settings"
            ? "roster"
            : (action.tab as ClassTabId | "start"),
        ),
      }}
      className={buttonClass(look)}
    >
      {/* "Start class" starts the live session now (the bar, Today's
          control); the board a to-do opens is the sign-in board. */}
      {action.tab === "start" ? "Sign-in board" : action.label}
    </Link>
  );
}

type Miss = NonNullable<TodayTodo["misses"]>[number];
/** A student's latest miss, replayed over Today with their record under
 * it; Previous and Next stay on the skill. */
const missLayers = (miss: Miss): Entity[] => [
  { kind: "student", id: miss.personId },
  work(miss.personId, miss.attempt),
];
/** A family's item about one child, whose action is the lesson: the child's
 * misses, a link of their own. */
function MissLinks({ todo }: { todo: TodayTodo }) {
  const names = new Map(todo.students.map((s) => [s.id, s.name]));
  return todo.misses?.map((miss) => (
    <EntityLink
      key={miss.personId}
      entity={missLayers(miss)}
      with={{ skill: miss.skillId }}
    >
      {`${names.get(miss.personId)?.split(" ")[0] ?? "Student"}’s misses`}
    </EntityLink>
  ));
}
/** Names on one item; the rest are a count. */
const NAMES_SHOWN = 8;
/** A group's students, each named once: a name opens that student's latest
 * miss, or their record. An item about one student names them already. */
function StudentLinks({ todo }: { todo: TodayTodo }) {
  const misses = new Map(todo.misses?.map((miss) => [miss.personId, miss]));
  const first = (name: string) => name.split(" ")[0]!;
  // Two students with one first name keep their whole names.
  const shared = (name: string) =>
    todo.students.filter((s) => first(s.name) === first(name)).length > 1;
  const more = todo.students.length - NAMES_SHOWN;
  return (
    <>
      {todo.students.slice(0, NAMES_SHOWN).map(({ id, name }) => {
        const miss = misses.get(id);
        const shown = shared(name) ? name : first(name);
        return (
          <EntityLink
            key={id}
            entity={miss ? missLayers(miss) : { kind: "student", id }}
            with={miss ? { skill: miss.skillId } : undefined}
            aria-label={miss ? `${shown}’s misses` : shown}
          >
            {shown}
          </EntityLink>
        );
      })}
      {more > 0 && <span>and {more} more</span>}
    </>
  );
}

/** What a group misses most is the lesson the item opens, by its name. */
function lessonLine({ action }: TodayTodo) {
  if (action.kind !== "lesson" || !action.lesson) return "";
  const { title, missed } = action.lesson;
  return `${missed ? "Missed most" : "Lesson"}: ${title}`;
}

/** A first-run step is done by doing it, so there's nothing to check off. */
const isFirstStep = (todo: TodayTodo) =>
  todo.id === "add-students" || todo.id === "start-class";

/** The server's to-dos as feed entries: each with its action, a sheet to
 * print where a skill allows it, and anything the screen adds (a family's
 * "Let Sam practice here"). `people` names a class's students on each item
 * about several of them. */
export function todoEntries({
  todos,
  place,
  canPrint,
  extra,
  people,
  lead = true,
  importStudents = false,
}: {
  todos: readonly TodayTodo[];
  place: { org: string; class: string };
  canPrint: boolean;
  extra?: (todo: TodayTodo) => ReactNode;
  people: boolean;
  /** The first to-do carries the screen's one primary action. */
  lead?: boolean;
  importStudents?: boolean;
}): FeedEntry[] {
  return todos.map((todo, index) => ({
    id: todo.id,
    title: todo.title,
    // Why it is here: which lesson its button opens and the reason, else the
    // rule behind it.
    detail: people
      ? [lessonLine(todo), todo.detail].filter(Boolean).join(". ") ||
        (todo.rule ?? "")
      : todo.detail,
    rule: people ? undefined : todo.rule,
    mark: isFirstStep(todo) ? "plain" : "check",
    links: people ? (
      todo.students.length > 1 ? (
        <StudentLinks todo={todo} />
      ) : undefined
    ) : todo.misses?.length && todo.action.kind !== "student" ? (
      <MissLinks todo={todo} />
    ) : undefined,
    actions: (
      <>
        <TodoAction
          todo={todo}
          org={place.org}
          classId={place.class}
          primary={lead && index === 0}
          importStudents={importStudents}
        />
        {todo.groupSheet && canPrint && (
          <ViewLink
            to={`school/${place.org}/classes/${place.class}/workbooks`}
            view={{
              students: todo.students.map((student) => student.id).join(","),
              skill: todo.groupSheet.skillId,
              // The sheet teaches the lesson this item names.
              lesson:
                todo.action.kind === "lesson"
                  ? todo.action.templateId
                  : undefined,
              // Not the last thing printed there: a student in two groups
              // would get the first group's sheet again.
              set: undefined,
              date: undefined,
            }}
            className={buttonClass("secondary")}
          >
            {todo.groupSheet.label}
          </ViewLink>
        )}
        {extra?.(todo)}
      </>
    ),
  }));
}
