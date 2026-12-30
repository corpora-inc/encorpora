import { CheckboxControl } from "./ui/Checkbox";
import { track } from "./lib/analytics";
import { ProblemLesson } from "./ProblemLesson";
import { noteHelp } from "./lib/help-events";
import { useHelpSurface } from "./lib/use-help";
import { Glossary } from "./ui/Glossary";
import type { HintedProblem } from "./lib/problem-hints";
import { MathText, spokenMath } from "./MathText";
import { Calculator, type CalculatorDismissal } from "./Calculator";
import {
  clearField,
  deleteBackward,
  insertText,
  toggleLeadingMinus,
  useKeypadCaret,
} from "./lib/keypadEdit";
import { acceptedAnswer } from "../math/answer-format";
import { enteredAnswer, workedAnswer } from "../math/polish";
import {
  joinAnswerLabels,
  parseSelection,
  responseAnswerLabels,
  serializeSelection,
} from "../math/selection-response";
import type { ProblemLessonView } from "../content/problem-lessons";
import { ChoiceFigure } from "./ChoiceFigure";
import { ChoiceSheetContext } from "./ChoiceSheetContext";
import { PointPlotAnswer, PointPlotInput, plotReview } from "./PointPlotInput";
import { pointPlotAnswerText } from "../math/point-plot";
import { linePlotBuildAnswerText } from "../math/line-plot-build";
import { LinePlotBuildAnswer, LinePlotBuildInput } from "./LinePlotBuildInput";
import { UnitSquareMarkingInput } from "./UnitSquareMarkingInput";
import { normalizeUnitSquareMarking } from "../math/unit-square-marking";
import { TrendLineFitInput, TrendLineFitAnswer } from "./TrendLineFitInput";
import {
  trendLineAnswerText,
  trendLineDiagnosis,
} from "../math/trend-line-fit";
import { shapeAnswerText, shapeFeedbackSummary } from "../math/shape-composer";
import { ShapeComposerInput, ShapeComposerAnswer } from "./ShapeComposerInput";
import { PegBoardInput, PegBoardAnswer } from "./PegBoardInput";
import { pegBoardAnswerText, pegBoardFeedback } from "../math/peg-board";
import {
  EqualAddendsInput,
  EqualAddendsAnswerControls,
} from "./EqualAddendsInput";
import { equalAddendsAnswerText } from "../math/equal-addends";
import {
  counterBuilderAnswerText,
  parseCounterBuilder,
} from "../math/counter-builder";
import {
  CounterBuilderInput,
  CounterBuilderAnswer,
} from "./CounterBuilderInput";
import {
  MultiPartChoiceAnswer,
  MultiPartChoiceInput,
  partsReview,
} from "./MultiPartChoiceInput";
import { multiPartAnswerText } from "../math/multi-part-choice";
import {
  FigureChoiceAnswer,
  FigureChoiceInput,
  PickedAnswer,
  figureReview,
} from "./FigureChoiceInput";
import { figureChoiceName } from "../math/figure-choice";
import { namesLetter, panelChoice } from "../math/figure-panels";
import { answerSheetQuery, figureLetterChoices } from "./answer-sheet";
import { SceneFigure } from "./scene/SceneFigure";
import { useCompact } from "./scene/useCompact";
import { fitLetterFigure, floorLetterFigure } from "./scene/fit";
import {
  outerHeight,
  useWindowSize,
  verticalMargins,
} from "./lib/layout-measure";
import { FigurePanelChoice } from "./FigurePanelChoice";
import { ChoiceList } from "./ChoiceList";
import {
  StructuredWorkAnswer,
  StructuredWorkInput,
  workItem,
  workSummary,
} from "./StructuredWorkInput";
import { structuredWorkAnswerText } from "../math/structured-work";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useShellTools } from "./lib/shell-tools";
import type { PublicProblem, TemplateMetadata } from "../math/contracts";
import type { Outcome } from "../server/repository";
import type { Lesson } from "../content/lessons";
import { Figure } from "./Figure";
import { ScenePlayer } from "./scene/ScenePlayer";
import { visibleSteps, type Step } from "../math/scene/timeline";
import type {
  ExplainActions,
  ExplainExchange,
  ExplainWallActions,
} from "./ExplainSheet";
import type { ProblemFlagInput } from "../feedback/problem-flags";
import { problemFlagBody } from "./problem-flag";
import { ReportProblemButton, type ReportResult } from "./ProblemFlag";
import { StudentHand } from "./features/live/RaiseHandSlot";
import {
  prepareFeedbackSound,
  playCorrectFeedback,
  warmFeedbackSound,
} from "./features/practice/feedback-preferences";
import { Loading } from "./ui/Loading";
import { prefetchMoneyArt } from "./scene/money-art";
import { RadioControl } from "./ui/RadioControl";
import { AnswerInput } from "./ui/AnswerInput";
import { Form } from "./ui/Form";
import { watchVisualFrame } from "./lib/visual-frame";
import { FocusDialog } from "./FocusDialog";
import { explanationAloud, problemAloud } from "./features/practice/aloud";
import { ListenButton } from "./features/practice/Listen";
type ReportSheet = typeof import("./ReportProblemSheet");
/** The report sheet's module, once in hand: each later problem's workspace
 * starts with it, so no verdict waits on a render that brings it. */
let reportSheetHere: ReportSheet | null = null;
/** The report sheet uses the UI kit's stylesheets, so it loads in the
 * browser on demand (this module also loads under Node). */
const loadReportSheet = () =>
  import("./ReportProblemSheet").then((sheet) => (reportSheetHere = sheet));
type ExplainModule = typeof import("./ExplainSheet");
/** The AI explanation panel, loaded with the first answer that offers it. */
let explainHere: ExplainModule | null = null;
const loadExplain = () =>
  import("./ExplainSheet").then((sheet) => (explainHere = sheet));
type LetterSheetModule = typeof import("./LetterSheet");
/** The answer sheet for figure-letter choices opens only where the figure
 * and its options do not fit the page together, so it loads as such a
 * problem appears. */
const loadLetterSheet = () => import("./LetterSheet");
export { FocusDialog };

export function usePracticeViewport(active: boolean) {
  useLayoutEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    root.classList.add("practice-open");
    window.scrollTo({ top: 0, behavior: "instant" });
    const stop = watchVisualFrame((height, top) => {
      root.style.setProperty("--practice-height", `${height}px`);
      root.style.setProperty("--practice-top", `${top}px`);
    });
    return () => {
      stop();
      root.classList.remove("practice-open");
      root.style.removeProperty("--practice-height");
      root.style.removeProperty("--practice-top");
    };
  }, [active]);
}

/** Where a problem the feedback sheet scrolls up comes to rest: this far
 * below the stage's top edge (its scroll shade covers the edge itself). */
const PROBLEM_INSET = 8;
type Props = {
  /** With the batch's hint, when it sent one (its term cards included). */
  problem: HintedProblem;
  meta?: TemplateMetadata;
  /** The skill's catalog title: the one name for what is practised, shared
   * by the bar's topic and the feedback's progress line. */
  skillTitle?: string;
  lesson: Lesson | null;
  response: string;
  setResponse: (value: string) => void;
  outcome: Outcome | null;
  hint: string;
  /** The hint's figure cue for this problem's scene (see GeneratedProblem). */
  hintCue?: { problemId: string; steps: Step[] } | null;
  pending: boolean;
  busy: boolean;
  submit: () => void;
  next: () => void;
  /** What the way on after the answer says, where it is not the next
   * problem ("Keep playing"). */
  nextLabel?: ReactNode;
  /** Plays the lesson's film here, instead of at its own address (over a
   * paused game, which leaving would end). */
  playFilm?: (templateId: string) => void;
  requestHint: () => void;
  /** A neutral pass: shows the worked answer with no credit or penalty.
   * Absent where the route is unavailable (the native bridge). */
  skip?: () => void;
  /** Explicit difficulty recovery, offered only after a neutral skip. */
  easier?: () => void;
  /** Offers to read the problem out loud: a grade where many can't read yet
   * (features/practice/Listen.tsx `canListen`). */
  listen?: boolean;
  /** This problem allows a calculator (computation is not the skill). */
  calculator?: boolean;
  /** A request error to show at the answer rather than at the top of the app. */
  error?: string;
  clearError?: () => void;
  /** Open the learner's level view (home), where the
   * rest of the app is also reached. */
  exit: () => void;
  /** That view's URL, so the control is a real link (new tab, copy link). */
  exitHref: string;
  requestLesson: () => Promise<ProblemLessonView>;
  strand?: string;
  /** The problem's curriculum grade beside its skill title, when grades
   * show (features/practice/ProblemGrade.tsx). */
  topicGrade?: ReactNode;
  satMathFocus?: boolean;
  /** A calm status in the toolbar, such as the free-practice meter. */
  status?: ReactNode;
  /** Global navigation supplied by browser routes; native keeps its home link. */
  navigation?: ReactNode;
  /** The app frame (app/AppShell.tsx) draws the bar: the topic and tools
   * sit in it beside the logo instead of in a row of the card. */
  toolbarInFrame?: boolean;
  /** A skill this answer just mastered, shown once with the feedback. */
  mastered?: string | null;
  /** Progress and optional one-problem branches; Next remains adaptive. */
  answerFeedback?: ReactNode;
  /** The practice host's celebration seam (features/practice/celebration/
   * Celebration.tsx), rendered once inside `<main>`: it counts the
   * learner's points and plays Colorful. The host passes it because it reads
   * the session, the address and the Query cache, which the workspace never
   * does; a replay, the gallery and a layout harness pass none. */
  celebration?: ReactNode;
  /** A compact offer in the feedback sheet, just before Next. */
  feedbackAside?: ReactNode;
  /** Leaves a chosen skill for adaptive mixed practice. Present only while
   * practice is focused on one skill, so the action always succeeds. */
  returnToMixed?: () => void;
  /** Sends "Report a problem" once this problem resolves. Absent: no flag. */
  reportProblem?: (body: ProblemFlagInput) => Promise<ReportResult>;
  /** Asks the AI about an answer, where the answer says it can be asked
   * (`outcome.explain`). Absent: never offered. */
  explain?: ExplainActions;
  /** Not signed in: Explain says live AI comes with signing in, instead. */
  explainWall?: ExplainWallActions;
  /** The report offers its optional note (see `noteAllowed`). */
  reportNote?: boolean;
  /** An answer already given, read as it looked after Check (a teacher's
   * replay of a student's work): nothing is recorded or answered, the
   * sheet's sentences name `who`, and `actions` stand where Next would. */
  review?: {
    /** Whose answer: a name, or null for the reader's own (an adult's
     * replay of their own work), which reads "You chose". */
    who: string | null;
    actions: ReactNode;
    /** What surrounded the answer, at the end of the feedback (it scrolls
     * with the explanation where the sheet is short). */
    facts?: ReactNode;
    /** The help it had, as the head says it ("with a hint"), when known. */
    support?: string;
  };
};

/** The two-column practice layout of practice-tablet.css. */
const sideBySideQuery =
  "(orientation: landscape) and (min-width: 900px) and (min-height: 500px)";

export function PracticeWorkspace(props: Props) {
  const {
    problem,
    meta,
    lesson,
    response,
    setResponse,
    outcome,
    hint,
    busy,
    pending,
  } = props;
  const review = props.review;
  // Practice has started: the money pictures arrive while the learner works,
  // so a later money problem finds them cached (scene/money-art.ts).
  useEffect(() => {
    if (typeof requestIdleCallback === "function") {
      const idle = requestIdleCallback(prefetchMoneyArt, { timeout: 5000 });
      return () => cancelIdleCallback(idle);
    }
    const later = setTimeout(prefetchMoneyArt, 1000);
    return () => clearTimeout(later);
  }, []);
  useEffect(() => {
    if (review) return;
    let frame = 0,
      sent = false;
    const visible = () => {
      if (document.visibilityState !== "visible" || sent) return;
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          if (sent || document.visibilityState !== "visible") return;
          sent = true;
          track("problem_rendered", { mode: "practice" });
        });
      });
    };
    visible();
    document.addEventListener("visibilitychange", visible);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [problem.id]);
  const alive = useRef(true);
  const currentProblem = useRef(problem.id);
  currentProblem.current = problem.id;
  const lessonTrigger = useRef<HTMLElement | null>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const choice =
    problem.response.kind === "choice" ||
    problem.response.kind === "multi-select";
  const multiResponse =
    problem.response.kind === "multi-select" ? problem.response : null;
  // Point plots answer on the grid in the problem itself; the dock holds
  // only the readout and Check, so they never use the answer dialog.
  const plot = problem.response.kind === "point-plot" ? problem.response : null;
  const lineBuild =
    problem.response.kind === "line-plot-build" ? problem.response : null;
  const marking =
    problem.response.kind === "unit-square-marking" ? problem.response : null;
  const [markReset, setMarkReset] = useState(0);
  const equalAddends =
    problem.response.kind === "equal-addends" ? problem.response : null;
  const counters =
    problem.response.kind === "counter-builder" ? problem.response : null;
  const trend =
    problem.response.kind === "trend-line-fit" ? problem.response : null;
  const shapes =
    problem.response.kind === "shape-composer" ? problem.response : null;
  const pegs = problem.response.kind === "peg-board" ? problem.response : null;
  const [pegReset, setPegReset] = useState(0);
  const [shapeStep, setShapeStep] = useState({ id: problem.id, index: 0 });
  const shapeStage = shapeStep.id === problem.id ? shapeStep.index : 0;
  const setShapeStage = (index: number) =>
    setShapeStep({ id: problem.id, index });
  // The pieces last asked to join that did not fit; moving one clears it.
  const [shapeMisfit, setShapeMisfit] = useState({ id: "", value: "" });
  // Multi-part choices answer in the problem too: blanks, slots or a table.
  const parts =
    problem.response.kind === "multi-part-choice" ? problem.response : null;
  // Figure choices answer on their cards in the problem; the dock holds the
  // selection readout and Check.
  const figures =
    problem.response.kind === "figure-choice" ? problem.response : null;
  // A choice among lettered panels of the problem's own figure ("Which
  // triangle is isosceles?") is made by tapping the panels; the dock holds
  // the selection readout and Check, as for figure cards.
  const panelOptions = useMemo(() => panelChoice(problem), [problem.id]);
  // A figure that did not draw its panels lists the choices instead, so the
  // problem always has something to choose (FigurePanelChoice logs it).
  const [undrawnPanels, setUndrawnPanels] = useState<string | null>(null);
  const panels = undrawnPanels === problem.id ? null : panelOptions;
  // Structured work is built in the problem: steps or proof lines, with
  // the keypad over the dock; the dock holds progress, Clear and Check.
  const work =
    problem.response.kind === "structured-work" ? problem.response : null;
  const selectedIds = multiResponse
    ? (parseSelection(response) ?? []).filter((id) =>
        multiResponse.options.some((option) => option.id === id),
      )
    : [];
  // The learner's own scene, when its walkthrough (or a hint cue) can play.
  const hintScene =
    problem.figure?.kind === "scene" &&
    (props.hintCue?.problemId === problem.id ||
      visibleSteps(problem.figure.scene.steps ?? [], "hint").length)
      ? problem.figure.scene
      : null;
  // `typed`: the learner's own answer, shown as they wrote it.
  const displayResponse = (value: string, typed = false) => {
    if (pegs) return pegBoardAnswerText(pegs, value);
    if (problem.response.kind === "line-plot-build")
      return linePlotBuildAnswerText(problem.response, value);
    if (problem.response.kind === "equal-addends")
      return equalAddendsAnswerText(problem.response, value);
    if (problem.response.kind === "counter-builder")
      return counterBuilderAnswerText(problem.response, value);
    if (trend) return trendLineAnswerText(trend, value);
    if (problem.response.kind === "shape-composer")
      return shapeAnswerText(problem.response, value);
    if (problem.response.kind === "point-plot") {
      try {
        return pointPlotAnswerText(problem.response, value);
      } catch (error) {
        console.warn("The plotted points couldn’t be read aloud", error);
        return "No points placed";
      }
    }
    if (problem.response.kind === "multi-part-choice")
      return multiPartAnswerText(problem.response, value);
    if (problem.response.kind === "figure-choice")
      return figureChoiceName(problem.response, value) ?? "Unavailable answer";
    if (problem.response.kind === "structured-work")
      return structuredWorkAnswerText(problem.response, value);
    if (problem.response.kind === "multi-select") {
      const labels = responseAnswerLabels(problem.response, value);
      return labels ? joinAnswerLabels(labels) : "Unavailable selection";
    }
    if (problem.response.kind === "choice")
      return (
        problem.response.options.find((option) => option.id === value)?.label ??
        "Unavailable answer"
      );
    return typed ? enteredAnswer(value) : workedAnswer(value, props.strand);
  };
  const input = useRef<HTMLInputElement>(null);
  const prompt = useRef<HTMLHeadingElement>(null);
  const continueButton = useRef<HTMLButtonElement>(null);
  const [panel, setPanel] = useState<"hint" | "lesson" | null>(null);
  const [entering, setEntering] = useState(false);
  const [lessonLoading, setLessonLoading] = useState(false);
  // Which control is waiting: only the one that was pressed shows the wave.
  const [skipping, setSkipping] = useState(false);
  useEffect(() => {
    if (!busy) setSkipping(false);
  }, [busy]);
  const lessonRequest = useRef(0);
  function advance() {
    lessonRequest.current++;
    setLessonLoading(false);
    setPanel(null);
    props.next();
  }
  const [lessonError, setLessonError] = useState("");
  // Where the answer moves behind one answer action (answer-sheet.ts); a
  // problem answered in place never does.
  const sheetQuery = useMemo(() => answerSheetQuery(problem), [problem.id]);
  const answerLayoutQuery = sheetQuery ?? "not all";
  const [compactQuery, setCompact] = useState(
    () => matchMedia(answerLayoutQuery).matches,
  );
  // Figure-letter choices ("Prism A" … "Prism F") are made by looking at the
  // figure, so it shows whole beside every option and Check: laid out to
  // the height the page leaves it, and only where it cannot read there do
  // the options move to the sheet, which then shows the figure first.
  // Measured for each problem and window size (below), before paint.
  const letterScene = useMemo(
    () =>
      figureLetterChoices(problem) && problem.figure?.kind === "scene"
        ? problem.figure.scene
        : null,
    [problem.id],
  );
  const sceneCompact = useCompact();
  const [letterSheet, setLetterSheet] = useState<LetterSheetModule | null>(
    null,
  );
  // Fetched as the problem appears, so its answer action opens the sheet at
  // once. Should it fail, the sheet lists the options as for any figure.
  async function loadLetters() {
    try {
      const sheet = await loadLetterSheet();
      if (alive.current) setLetterSheet(() => sheet);
    } catch (failure) {
      console.error("AMP figure-letter answer sheet failed to load:", failure);
    }
  }
  useEffect(() => {
    if (letterScene && !letterSheet) void loadLetters();
  }, [!!letterScene]);
  const windowSize = useWindowSize(!!letterScene);
  const [letterFit, setLetterFit] = useState<{
    key: string;
    /** The figure's layout width and drawn height on the page; null when
     * the sheet holds the options instead. */
    figure: { width: number; height: number } | null;
    /** With the options in the sheet, the figure fitted to the page that
     * is left: the action takes far less height than the options. */
    alone?: { width: number; height: number } | null;
  } | null>(null);
  // A prompt or option list that settles to a new size (its fonts arrive,
  // the options take fewer columns) is measured again.
  const [relaid, setRelaid] = useState(0);
  const fitKey = `${problem.id}:${windowSize}:${relaid}`;
  const fitted = letterScene && letterFit?.key === fitKey ? letterFit : null;
  const lettersInSheet = !!fitted && fitted.figure === null;
  const compact = letterScene ? lettersInSheet : compactQuery;
  // Side by side (practice-tablet.css), the feedback sheet has its own
  // column; stacked, it covers the dock only, so a plotted answer's grid and
  // its feedback overlay stay in view and the explanation opens on request.
  const shortLinePlotQuery =
    "(orientation: landscape) and (min-width: 560px) and (max-height: 499px)";
  const [shortLinePlot, setShortLinePlot] = useState(
    () => !!lineBuild && matchMedia(shortLinePlotQuery).matches,
  );
  const [sideBySide, setSideBySide] = useState(
    () => matchMedia(sideBySideQuery).matches || shortLinePlot,
  );
  useEffect(() => {
    const media = matchMedia(sideBySideQuery);
    const short = matchMedia(shortLinePlotQuery);
    const changed = () => {
      const compactPlot = !!lineBuild && short.matches;
      setShortLinePlot(compactPlot);
      setSideBySide(media.matches || compactPlot);
    };
    changed();
    media.addEventListener("change", changed);
    short.addEventListener("change", changed);
    return () => {
      media.removeEventListener("change", changed);
      short.removeEventListener("change", changed);
    };
  }, [!!lineBuild]);
  const editorInDock = sideBySide && (!!work || !!figures);
  const trendCompact = !!trend && !sideBySide;
  const counterCompact = (!!counters || !!equalAddends) && !sideBySide;
  const pegCompact = !!pegs && !sideBySide;
  const counterKey =
    counters && outcome ? parseCounterBuilder(counters, outcome.answer) : null;
  const scrollFeedback = editorInDock || shortLinePlot;
  // Answers drawn in the problem (plots, marks, built shapes) keep their
  // review in view: stacked, their steps wait behind "See why". A multi-part
  // answer's review is its head ("Answer: …, 1 of 2 parts correct"), so its
  // steps show inline like any other wrong answer.
  const deferSteps =
    scrollFeedback ||
    ((!!plot ||
      !!lineBuild ||
      !!trend ||
      !!figures ||
      !!panels ||
      !!work ||
      !!marking ||
      !!equalAddends ||
      !!counters ||
      !!pegs ||
      !!shapes) &&
      !sideBySide);
  // Side by side, the sheet has the answer column's full height, so the
  // worked explanation is part of every result rather than a "See why" away.
  const fullColumn = sideBySide && !scrollFeedback;
  useEffect(() => {
    const media = matchMedia(answerLayoutQuery);
    const changed = () => setCompact(media.matches);
    changed();
    media.addEventListener("change", changed);
    return () => media.removeEventListener("change", changed);
  }, [answerLayoutQuery]);
  const [problemLessonView, setProblemLessonView] =
    useState<ProblemLessonView | null>(null);
  const [small, setSmall] = useState(
    () => matchMedia("(max-width: 650px), (pointer: coarse)").matches,
  );
  const previousOutcome = useRef<string | null>(outcome?.id ?? null);
  const [showWhy, setShowWhy] = useState(false);
  // Time on a hint or a worked explanation is its own (lessons record theirs).
  useHelpSurface(!review && panel === "hint", "hint", problem.id);
  const [explaining, setExplaining] = useState(false);
  useHelpSurface(!review && (showWhy || explaining), "example", problem.id);
  // A lesson opened before answering counts as support for this attempt.
  const [lessonBeforeAnswer, setLessonBeforeAnswer] = useState(false);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reported, setReported] = useState(false);
  const [reportToast, setReportToast] = useState("");
  const [reportSheet, setReportSheet] = useState<ReportSheet | null>(
    () => reportSheetHere,
  );
  const [explainSheet, setExplainSheet] = useState<ExplainModule | null>(
    () => explainHere,
  );
  const [exchanges, setExchanges] = useState<readonly ExplainExchange[]>([]);
  const offersExplain =
    !review && !!(props.explain ?? props.explainWall) && !!outcome?.explain;
  async function openExplain() {
    try {
      const sheet = explainSheet ?? (await loadExplain());
      if (!alive.current) return;
      setExplainSheet(() => sheet);
      setExplaining(true);
    } catch (failure) {
      console.error("AMP explanation panel failed to load:", failure);
      if (alive.current)
        setLessonError(
          "The explanation couldn’t open. Check your connection and try again.",
        );
    }
  }
  async function openLesson(trigger: HTMLElement | null) {
    lessonTrigger.current = trigger;
    const requestedProblem = problem.id;
    const request = ++lessonRequest.current;
    const current = () =>
      alive.current &&
      lessonRequest.current === request &&
      currentProblem.current === requestedProblem;
    setLessonLoading(true);
    setLessonError("");
    try {
      const view = await props.requestLesson();
      if (current()) {
        setProblemLessonView(view);
        setPanel("lesson");
        if (!outcome) setLessonBeforeAnswer(true);
      }
    } catch (failure) {
      console.error("AMP lesson failed to open:", failure);
      if (current())
        setLessonError(
          "The lesson could not be opened. Check your connection and try again.",
        );
    } finally {
      if (current()) setLessonLoading(false);
    }
  }
  // Fetched as the result appears, so the flag opens its sheet at once.
  async function loadSheet() {
    try {
      const sheet = await loadReportSheet();
      if (alive.current) setReportSheet(() => sheet);
      return sheet;
    } catch (failure) {
      console.error("AMP report sheet failed to load:", failure);
      return null;
    }
  }
  useEffect(() => {
    if (outcome && props.reportProblem && !reportSheet) void loadSheet();
  }, [outcome?.id]);
  // What the first answer needs is fetched and opened while the learner
  // reads, never as its verdict and celebration start: the report sheet's
  // code (its download, parse and render ran in the first celebration's
  // frames) and the sound's context (feedback-preferences.ts).
  const offersReport = !!props.reportProblem;
  useEffect(() => {
    if (review) return;
    const warm = () => {
      warmFeedbackSound();
      if (offersReport && !reportSheetHere) void loadSheet();
    };
    if (typeof requestIdleCallback === "function") {
      const idle = requestIdleCallback(warm, { timeout: 5000 });
      return () => cancelIdleCallback(idle);
    }
    const later = setTimeout(warm, 1000);
    return () => clearTimeout(later);
  }, [review, offersReport]);
  const [answerError, setAnswerError] = useState("");
  // Typing clears a message about the previous answer.
  useEffect(() => {
    setAnswerError("");
    props.clearError?.();
  }, [response]);
  const inputError = answerError || props.error || "";
  useEffect(() => {
    const media = matchMedia("(max-width: 650px), (pointer: coarse)");
    const changed = () => setSmall(media.matches);
    media.addEventListener("change", changed);
    return () => media.removeEventListener("change", changed);
  }, []);
  const stage = useRef<HTMLDivElement>(null);
  // The stage's size when the letter figure was last fitted ("WxH").
  const fittedStage = useRef("");
  useLayoutEffect(() => {
    // Measured once with the options on the page; once more, when they
    // moved to the sheet, for the figure alone.
    if (!letterScene || (fitted && (fitted.figure || "alone" in fitted)))
      return;
    const host = stage.current;
    const content = host?.querySelector<HTMLElement>(".problem-content");
    const figure = content?.querySelector<HTMLElement>("[data-letter-figure]");
    // Not laid out (a test document): the options stay on the page.
    if (!host || !content || !figure || !host.clientWidth) return;
    fittedStage.current = `${host.clientWidth}x${host.clientHeight}`;
    // Everything in the problem but the figure: prompt, padding, margins.
    const style = getComputedStyle(content);
    let others =
      (parseFloat(style.paddingTop) || 0) +
      (parseFloat(style.paddingBottom) || 0);
    for (const child of content.children)
      others += child === figure ? verticalMargins(child) : outerHeight(child);
    // Options squeezed into a scrolling list give that height back first.
    const list = host.parentElement?.querySelector<HTMLElement>(
      ".answer-dock .choice-options",
    );
    const squeezed = list
      ? Math.max(0, list.scrollHeight - list.clientHeight)
      : 0;
    // A window too short for the whole surface scrolls it: that much less.
    const bottom = Math.max(
      ...[...(host.parentElement?.children ?? [])].map(
        (e) => e.getBoundingClientRect().bottom,
      ),
    );
    const beyond = Math.max(0, bottom - innerHeight);
    const room = Math.floor(host.clientHeight - others - squeezed - beyond - 4);
    const fit = fitLetterFigure(letterScene, sceneCompact, room);
    setLetterFit(
      fitted
        ? // The page keeps the whole figure in view even below 12 px
          // labels: it reads at full size one tap away, in the sheet.
          {
            ...fitted,
            alone: fit ?? {
              width: floorLetterFigure(letterScene, sceneCompact).width,
              height: Math.max(room, 1),
            },
          }
        : { key: fitKey, figure: fit },
    );
  });
  useEffect(() => {
    const host = stage.current;
    if (!letterScene || !host || typeof ResizeObserver === "undefined") return;
    // The sizes seen so far; the first report of each is where it started.
    const seen = new Map<Element, string>();
    const observer = new ResizeObserver((entries) => {
      let changed = false;
      for (const entry of entries) {
        // The stage is compared with the size the fit was measured in: it
        // can settle after that measure and before this observer starts
        // (the practice height follows the visual viewport, whose resize
        // may come after the window's), and a fit measured in a stage of
        // the wrong height would otherwise stay.
        if (entry.target === host) {
          const now = `${host.clientWidth}x${host.clientHeight}`;
          if (fittedStage.current && now !== fittedStage.current)
            changed = true;
          continue;
        }
        const now = `${Math.round(entry.contentRect.width)}x${Math.round(entry.contentRect.height)}`;
        const was = seen.get(entry.target);
        seen.set(entry.target, now);
        if (was !== undefined && was !== now) changed = true;
      }
      if (changed) setRelaid((n) => n + 1);
    });
    observer.observe(host);
    for (const watched of [
      host.querySelector(".problem-content .question"),
      // Present only while the options are on the page.
      host.parentElement?.querySelector(".answer-dock .choice-options"),
    ])
      if (watched) observer.observe(watched);
    return () => observer.disconnect();
  }, [letterScene, fitKey, lettersInSheet]);
  useLayoutEffect(() => {
    // Each problem starts at its prompt's first line, wherever the last one
    // was scrolled to.
    if (stage.current) stage.current.scrollTop = 0;
    setPanel(null);
    setEntering(false);
    setLessonError("");
    // Returning from a book remounts this workspace with an existing result.
    // Only a newly received result should open feedback or replay celebration.
    previousOutcome.current = outcome?.id ?? null;
    // Typed answers start in the answer field. On touch it suppresses the
    // system keyboard (inputMode none), so AMP's keypad stays in charge; the
    // field announces the question through aria-describedby.
    if (
      choice ||
      plot ||
      lineBuild ||
      trend ||
      parts ||
      figures ||
      work ||
      marking ||
      equalAddends ||
      counters ||
      pegs ||
      shapes
    )
      prompt.current?.focus({ preventScroll: true });
    else input.current?.focus({ preventScroll: true });
  }, [problem.id]);
  useEffect(() => {
    if (!outcome || previousOutcome.current === outcome.id) return;
    previousOutcome.current = outcome.id;
    input.current?.blur();
    setEntering(false);
    focusNext.current = true;
    // The win lands on the sheet's own mark (feedback-sheet.css), never on
    // the problem it keeps in view.
    if (outcome.correct && !outcome.skipped)
      playCorrectFeedback(!!props.mastered);
  }, [outcome?.id]);
  // Focus Next only after the answer dialog has closed and restored focus.
  const focusNext = useRef(false);
  useEffect(() => {
    if (!outcome || entering || !focusNext.current) return;
    focusNext.current = false;
    continueButton.current?.focus({ preventScroll: true });
  }, [outcome?.id, entering]);
  // Feedback takes the answer area's place at (at least) its size, so the
  // problem above never moves and the sheet's top edge never jumps.
  const surface = useRef<HTMLElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const area = dock.current;
    const host = surface.current;
    if (!area || !host || typeof ResizeObserver === "undefined") return;
    // `--problem-room`: the space below the whole problem (its question and
    // figure), so a phone's sheet stops below the figure its explanation
    // talks about whenever that leaves the sheet room for its controls.
    const measure = () => {
      const bottom = host.getBoundingClientRect().bottom;
      host.style.setProperty(
        "--dock-height",
        `${Math.ceil(bottom - area.getBoundingClientRect().top)}px`,
      );
      const content = host.querySelector(".problem-stage .problem-content");
      const stageBox = host.querySelector(".problem-stage");
      // `--stage-need`: the problem's own height with its figure at its
      // legible floor. A choice dock takes every pixel the problem does not
      // need (practice.css), so options fit without scrolling when they can.
      if (content)
        host.style.setProperty(
          "--stage-need",
          `${Math.ceil(content.scrollHeight)}px`,
        );
      // Measured as if the problem rested at the stage's top, where a
      // stacked sheet scrolls it (below): a centred problem has room above
      // it that the sheet may use.
      if (content && stageBox) {
        const style = getComputedStyle(content);
        const height =
          content.getBoundingClientRect().height -
          (parseFloat(style.paddingTop) || 0) -
          (parseFloat(style.paddingBottom) || 0);
        const box = stageBox.getBoundingClientRect();
        const end = Math.min(box.top + PROBLEM_INSET + height, box.bottom);
        host.style.setProperty(
          "--problem-room",
          `${Math.floor(bottom - end - 8)}px`,
        );
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    observer.observe(host);
    const content = host.querySelector(".problem-stage .problem-content");
    if (content) observer.observe(content);
    return () => observer.disconnect();
  }, []);
  // Stacked, the feedback sheet can rise above the dock it replaces. The
  // stage's scroll range then extends by that overlap (an out-of-flow
  // spacer: nothing in the problem moves), and an answer drawn in the
  // problem itself (plotted points, marked parts, steps) scrolls into view
  // above the sheet instead of staying hidden under it.
  const sheet = useRef<HTMLDivElement>(null);
  const spacer = useRef<HTMLDivElement>(null);
  const reviewInProblem = !!(
    plot ||
    lineBuild ||
    trend ||
    parts ||
    figures ||
    panels ||
    work ||
    shapes
  );
  useLayoutEffect(() => {
    const host = stage.current;
    const cover = sheet.current;
    const room = spacer.current;
    if (!host || !room) return;
    room.style.height = "0px";
    host.removeAttribute("data-problem-clear");
    // A line plot's measurements are in its prompt. Start review there even
    // when editing a tall plot scrolled it away; the spacer below keeps the
    // counts reachable above the feedback sheet by scrolling.
    if (outcome && lineBuild) host.scrollTo({ top: 0, behavior: "instant" });
    host.style.removeProperty("--shape-review-height");
    if (!outcome || !cover || sideBySide) return;
    // Layout offsets, not client rects: the sheet's entrance transform
    // must not shorten the overlap. A fixed sheet (very short screens)
    // has no shared offset parent, so it is measured on screen.
    const overlap = () =>
      Math.max(
        0,
        Math.ceil(
          cover.offsetParent && cover.offsetParent === host.offsetParent
            ? host.offsetTop + host.offsetHeight - cover.offsetTop
            : host.getBoundingClientRect().bottom -
                cover.getBoundingClientRect().top,
        ),
      );
    const content = host.querySelector<HTMLElement>(".problem-content");
    // The problem may shrink below its own content (a flex item at
    // min-height 0), so its end is where that content ends.
    const end = () =>
      content
        ? content.offsetTop +
          Math.max(content.offsetHeight, content.scrollHeight)
        : 0;
    const update = () => {
      // Keep the prompt and the entire shape above the review sheet. Scrolling
      // to the bottom of a full-size board hides the prompt under the header.
      const board =
        shapes && content?.querySelector<HTMLElement>(".shape-board");
      if (board && content) {
        const otherContent = content.scrollHeight - board.offsetHeight;
        host.style.setProperty(
          "--shape-review-height",
          `${Math.max(144, host.clientHeight - overlap() - otherContent - 16)}px`,
        );
        host.scrollTop = 0;
      }
      room.style.top = `${end()}px`;
      room.style.height = `${overlap()}px`;
    };
    update();
    if (counters || equalAddends) host.scrollTop = 0;
    // A replay opens at its prompt: the reader hasn't just worked it.
    const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth";
    if (
      !review &&
      reviewInProblem &&
      !lineBuild &&
      !trend &&
      !shapes &&
      !outcome.correct
    ) {
      const hidden = end() - host.scrollTop - (host.clientHeight - overlap());
      if (hidden > 0) host.scrollBy({ top: hidden + 8, behavior });
    } else if (
      !review &&
      content &&
      !lineBuild &&
      !trend &&
      !shapes &&
      !counters &&
      !equalAddends
    ) {
      // The sheet rises over the answer area; what was solved stays in
      // view above it. The stage scrolls (never moves the problem) just
      // enough to clear the sheet, and never past the prompt's first line.
      const first =
        content.offsetTop +
        (parseFloat(getComputedStyle(content).paddingTop) || 0) -
        PROBLEM_INSET;
      const clear =
        end() -
        (parseFloat(getComputedStyle(content).paddingBottom) || 0) +
        8 -
        (host.clientHeight - overlap());
      const top = Math.max(0, Math.min(first, clear));
      if (top > host.scrollTop) host.scrollTo({ top, behavior });
      // Nothing of the problem lies above: practice.css drops the top shade.
      if (top >= host.scrollTop) host.setAttribute("data-problem-clear", "");
    }
    // A fixed sheet is measured on screen: again once its entrance ends.
    cover.addEventListener("animationend", update);
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(cover);
    observer?.observe(host);
    if (content) observer?.observe(content);
    return () => {
      cover.removeEventListener("animationend", update);
      observer?.disconnect();
    };
  }, [outcome?.id, sideBySide]);
  const locked = busy || pending || !!outcome;
  // Check shows the wave for an answer on its way, not for a skip or a hint.
  const sending = busy && !skipping && !(panel === "hint" && !hint);
  // AMP's keypad is always present for typed answers; touch devices never
  // raise the system keyboard, and a physical keyboard still types.
  const keypad =
    !choice &&
    !plot &&
    !lineBuild &&
    !trend &&
    !parts &&
    !figures &&
    !work &&
    !equalAddends &&
    !counters &&
    !pegs &&
    !shapes;
  const caret = useKeypadCaret(input);
  function key(value: string) {
    if (locked) return;
    const field = caret.read(response);
    const edit =
      value === "clear"
        ? clearField()
        : value === "sign"
          ? toggleLeadingMinus(field)
          : value === "backspace"
            ? deleteBackward(field)
            : insertText(field, value);
    if (edit.value.length > 100) return;
    caret.commit(edit, setResponse);
  }
  const calculatorToggle = useRef<HTMLButtonElement>(null);
  function closeCalculator(via: CalculatorDismissal) {
    setCalculatorOpen(false);
    // A tap outside leaves no keyboard focus ring on the toggle.
    calculatorToggle.current?.focus({
      preventScroll: true,
      focusVisible: via === "keyboard",
    } as FocusOptions);
  }
  function answerContext() {
    return (
      <>
        <p className="answer-prompt-summary">
          <MathText text={problem.prompt} />
        </p>
        {choice && problem.figure && (
          <div className="choice-model">
            <ChoiceFigure
              figure={problem.figure}
              maxHeight={
                problem.templateId === "relation-point-removal"
                  ? 160
                  : undefined
              }
            />
          </div>
        )}
      </>
    );
  }
  function submitAnswer() {
    if (marking) setMarkReset((value) => value + 1);
    prepareFeedbackSound();
    props.submit();
  }
  function answerControls(includeContext = false) {
    if (equalAddends)
      return (
        <EqualAddendsAnswerControls
          response={equalAddends}
          value={outcome ? outcome.response : response}
          onChange={setResponse}
          locked={locked}
          sending={sending}
          submit={submitAnswer}
        />
      );
    if (pegs)
      return (
        <PegBoardAnswer
          response={pegs}
          value={outcome ? outcome.response : response}
          reset={() => {
            setResponse(JSON.stringify({ sticks: pegs.given }));
            setPegReset((n) => n + 1);
          }}
          locked={locked}
          sending={sending}
          submit={submitAnswer}
        />
      );
    if (trend)
      return (
        <TrendLineFitAnswer
          response={trend}
          value={outcome ? outcome.response : response}
          onChange={setResponse}
          locked={locked}
          sending={sending}
          submit={submitAnswer}
        />
      );
    if (counters)
      return (
        <CounterBuilderAnswer
          response={counters}
          value={outcome ? outcome.response : response}
          onChange={setResponse}
          locked={locked}
          sending={sending}
          submit={submitAnswer}
        />
      );
    if (problem.response.kind === "line-plot-build")
      return (
        <LinePlotBuildAnswer
          response={problem.response}
          value={outcome ? outcome.response : response}
          onChange={setResponse}
          locked={locked}
          busy={busy}
          sending={sending}
          resolved={!!outcome}
          submit={submitAnswer}
        />
      );
    if (shapes)
      return (
        <ShapeComposerAnswer
          response={shapes}
          value={outcome ? outcome.response : response}
          onChange={setResponse}
          locked={locked}
          sending={sending}
          submit={submitAnswer}
          stageIndex={Math.min(shapeStage, shapes.stages.length - 1)}
          setStage={setShapeStage}
          misfit={() => setShapeMisfit({ id: problem.id, value: response })}
        />
      );
    if (problem.response.kind === "point-plot")
      return (
        <PointPlotAnswer
          response={problem.response}
          value={outcome ? outcome.response : response}
          onChange={setResponse}
          locked={locked}
          busy={busy}
          sending={sending}
          resolved={!!outcome}
          submit={submitAnswer}
        />
      );
    if (problem.response.kind === "multi-part-choice")
      return (
        <MultiPartChoiceAnswer
          response={problem.response}
          value={outcome ? outcome.response : response}
          onChange={setResponse}
          locked={locked}
          busy={busy}
          sending={sending}
          resolved={!!outcome}
          submit={props.submit}
        />
      );
    if (problem.response.kind === "structured-work")
      return (
        <StructuredWorkAnswer
          response={problem.response}
          value={outcome ? outcome.response : response}
          onChange={setResponse}
          locked={locked}
          busy={busy}
          sending={sending}
          resolved={!!outcome}
          submit={submitAnswer}
        />
      );
    if (problem.response.kind === "figure-choice")
      return (
        <FigureChoiceAnswer
          response={problem.response}
          value={outcome ? outcome.response : response}
          busy={busy}
          sending={sending}
          resolved={!!outcome}
          submit={props.submit}
        />
      );
    if (panels) {
      const value = outcome ? outcome.response : response;
      return (
        <PickedAnswer
          label={problem.response.label}
          chosen={panels.options.find((o) => o.id === value)?.label ?? null}
          noun={panels.noun}
          count={panels.options.length}
          busy={busy}
          sending={sending}
          resolved={!!outcome}
          submit={submitAnswer}
        />
      );
    }
    if (problem.response.kind === "multi-select") {
      const selected = selectedIds;
      const complete = selected.length === problem.response.selectionCount;
      const optionFields = (
        <fieldset disabled={locked}>
          <ChoiceList
            legend={problem.response.label}
            count={problem.response.options.length}
            across={!!letterScene}
          >
            {problem.response.options.map((option) => (
              <label
                key={option.id}
                className={`choice-option ${selected.includes(option.id) ? "selected" : ""}`}
              >
                <CheckboxControl
                  name={`answer-${problem.id}`}
                  value={option.id}
                  aria-label={spokenMath(option.label)}
                  checked={selected.includes(option.id)}
                  onChange={() =>
                    setResponse(
                      serializeSelection(
                        selected.includes(option.id)
                          ? selected.filter((id) => id !== option.id)
                          : [...selected, option.id],
                      ),
                    )
                  }
                />
                <span className="choice-content">
                  <MathText text={option.label} />
                </span>
              </label>
            ))}
          </ChoiceList>
        </fieldset>
      );
      return (
        <Form
          className="choice-form multi-select-form"
          data-choice-count={problem.response.options.length}
          onSubmit={(event) => {
            event.preventDefault();
            if (busy || (!outcome && !complete)) return;
            outcome ? advance() : submitAnswer();
          }}
        >
          {includeContext && letterScene && letterSheet ? (
            // Letters are chosen by looking: the figure, then the options.
            <letterSheet.LetterSheet
              scene={letterScene}
              problemId={problem.id}
              compact={sceneCompact}
            >
              {optionFields}
            </letterSheet.LetterSheet>
          ) : includeContext ? (
            <div className="multi-select-context-scroll">
              <details className="multi-select-question">
                <summary>Problem and diagram</summary>
                {answerContext()}
              </details>
              {optionFields}
            </div>
          ) : (
            optionFields
          )}
          <p className="selection-count" role="status" aria-live="polite">
            {selected.length} of {problem.response.selectionCount} selected
          </p>
          <button
            className="choice-submit"
            type="submit"
            disabled={busy || (!outcome && !complete)}
            aria-busy={sending}
          >
            Check
          </button>
        </Form>
      );
    }
    // Options that are themselves letters ("A", "B"), or that name a lettered
    // thing ("Rectangle B"), need no second letter beside them, which could
    // name a different one. One such option is enough: beside "A", "B" and
    // "They are the same", a badge A on the option "B" misleads.
    const letterOptions =
      problem.response.kind === "choice" &&
      problem.response.options.some((o) => namesLetter(o.label));
    if (problem.response.kind === "choice")
      return (
        <Form
          className="choice-form"
          data-choice-count={problem.response.options.length}
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy && (outcome || response))
              outcome ? advance() : submitAnswer();
          }}
        >
          <fieldset disabled={locked}>
            <ChoiceList
              legend={problem.response.label}
              count={problem.response.options.length}
            >
              {problem.response.options.map((option, index) => (
                <label
                  key={option.id}
                  className={`choice-option ${response === option.id ? "selected" : ""}`}
                >
                  <RadioControl
                    name={`answer-${problem.id}`}
                    value={option.id}
                    aria-label={spokenMath(option.label)}
                    checked={response === option.id}
                    onChange={() => setResponse(option.id)}
                  />
                  {!letterOptions && (
                    <span className="choice-letter" aria-hidden="true">
                      {"ABCD"[index]}
                    </span>
                  )}
                  <span className="choice-content">
                    <MathText text={option.label} />
                  </span>
                </label>
              ))}
            </ChoiceList>
          </fieldset>
          <button
            className="choice-submit"
            type="submit"
            disabled={busy || (!outcome && !response)}
            aria-busy={sending}
          >
            {/* One label always. A lost connection is explained beside the field,
                and Check resends the same answer. */}
            Check
          </button>
        </Form>
      );
    return (
      <>
        <Form
          onSubmit={(event) => {
            event.preventDefault();
            if (busy || !(outcome || response.trim())) return;
            if (outcome) return advance();
            // Catch a malformed answer at the input, without a request.
            if (
              marking
                ? normalizeUnitSquareMarking(response) === null
                : !acceptedAnswer(response, problem)
            )
              return setAnswerError(
                marking
                  ? "Enter a whole number of square units, such as 12."
                  : "Enter a number, decimal, or fraction such as 3/4.",
              );
            submitAnswer();
          }}
        >
          <label htmlFor="answer">
            <MathText text={problem.response.label} />
          </label>
          <div className="workspace-answer-row">
            <AnswerInput
              id="answer"
              ref={input}
              keypad={small}
              inputMode={
                problem.response.kind === "fraction" ? "text" : "decimal"
              }
              value={response}
              onChange={(event) => setResponse(event.target.value)}
              readOnly={locked}
              aria-label={spokenMath(problem.response.label)}
              aria-describedby="problem-prompt answer-format"
              placeholder={
                problem.response.kind === "fraction"
                  ? "For example, 3/4"
                  : "Your answer"
              }
              maxLength={100}
            />
            <button
              className="answer-action"
              type="submit"
              disabled={busy || (!outcome && !response.trim())}
              aria-busy={sending}
            >
              {/* One label always. A lost connection is explained beside the field,
                and Check resends the same answer. */}
              Check
            </button>
          </div>
          <span id="answer-format" className="sr-only">
            {marking
              ? "Enter a whole number of square units."
              : "Enter a number, decimal or fraction. Negative answers use a minus sign."}
          </span>
        </Form>
        {keypad && (
          <div className="math-keypad" role="group" aria-label="Math keypad">
            {[
              "7",
              "8",
              "9",
              "backspace",
              "4",
              "5",
              "6",
              "clear",
              "1",
              "2",
              "3",
              "sign",
              "0",
              ".",
              "/",
            ].map((value) => (
              <button
                type="button"
                key={value}
                // Its place where the keys stand in three rows of five
                // (practice-sideways.css).
                data-key={value}
                disabled={locked}
                className={
                  value === "0"
                    ? "zero-key"
                    : value === "clear"
                      ? "clear-key"
                      : ""
                }
                aria-label={
                  value === "backspace"
                    ? "Delete"
                    : value === "clear"
                      ? "Clear answer"
                      : value === "sign"
                        ? "Change positive or negative sign"
                        : value === "/"
                          ? "Fraction slash"
                          : value === "."
                            ? "Decimal point"
                            : value
                }
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => key(value)}
              >
                {value === "backspace"
                  ? "⌫"
                  : value === "clear"
                    ? "Clear"
                    : value === "sign"
                      ? "±"
                      : value}
              </button>
            ))}
          </div>
        )}
      </>
    );
  }
  function responseEditor() {
    return (
      <>
        {work && (
          <StructuredWorkInput
            key={problem.id}
            problemId={problem.id}
            response={work}
            // A skip is neutral: the worked answer fills the rows it was
            // asked in, with no marks on steps the learner never entered.
            value={
              outcome
                ? outcome.skipped
                  ? outcome.answer
                  : outcome.response
                : response
            }
            onChange={setResponse}
            locked={locked}
            marks={outcome && !outcome.skipped ? (outcome.parts ?? null) : null}
            answer={outcome && !outcome.skipped ? outcome.answer : undefined}
            small={small}
          />
        )}

        {figures && (
          <FigureChoiceInput
            problemId={problem.id}
            response={figures}
            value={outcome ? outcome.response : response}
            onChange={setResponse}
            locked={locked}
            review={
              outcome
                ? figureReview(figures, outcome.answer, outcome.response)
                : null
            }
          />
        )}
      </>
    );
  }
  function dockControls() {
    return (
      <>
        <div
          className="answer-controls"
          style={outcome ? { visibility: "hidden" } : undefined}
        >
          {/* Floats just above the answer it explains, in either layout. */}
          {inputError && !outcome && (
            <p className="answer-error" role="alert">
              {inputError}
            </p>
          )}
          {compact ? (
            <button
              className="compact-answer-action"
              // Opens the choices: drawn as a button, not an empty answer slot.
              data-choices={choice || undefined}
              disabled={busy}
              onClick={async () => {
                const id = problem.id;
                if (letterScene && !letterSheet) await loadLetters();
                if (alive.current && currentProblem.current === id)
                  setEntering(true);
              }}
            >
              <MathText text={compactAnswerLabel} />
            </button>
          ) : (
            answerControls()
          )}
        </div>
        {/* Keeps its space under the feedback sheet so nothing moves. */}
        <div style={outcome ? { visibility: "hidden" } : undefined}>
          {tools()}
        </div>
      </>
    );
  }
  function progressFeedback() {
    return (
      <>
        {props.answerFeedback}
        {props.mastered && (
          <p className="mastery-moment">
            <span className="mastery-mark" aria-hidden="true">
              ★
            </span>
            <span>
              <strong>Skill mastered</strong>
              <span>{props.mastered}</span>
            </span>
          </p>
        )}
      </>
    );
  }
  /** "You entered 635": the answer given, in the head's quiet line. */
  function givenAnswer() {
    if (!outcome) return null;
    return (
      <>
        {`${review?.who ?? "You"} ${
          problem.response.kind === "multi-select"
            ? "selected"
            : figures || problem.response.kind === "choice"
              ? "chose"
              : "entered"
        } `}
        <MathText text={displayResponse(outcome.response, true)} />
        {support && `, ${support}`}
      </>
    );
  }
  /** The result as a screen reader hears it, once: the live region that says
   * it is on the page, empty, before the answer is checked. */
  function spokenResult(): string {
    if (!outcome || review) return "";
    const said = (text: string) => spokenMath(text).replace(/[^.!?]$/, "$&.");
    const answer = `Answer: ${said(displayResponse(outcome.answer))}`;
    if (skipped)
      return `Skipped. Your progress is unchanged.${pegs || shapes ? "" : ` ${answer}`}`;
    if (outcome.correct) return "Correct.";
    if (pegs) return `Not quite. ${pegBoardFeedback(pegs, outcome.response)}`;
    if (shapes)
      return `Not quite. ${shapeFeedbackSummary(shapes, outcome.response)}`;
    const verb =
      problem.response.kind === "multi-select"
        ? "selected"
        : figures || parts || problem.response.kind === "choice"
          ? "chose"
          : plot || lineBuild || trend
            ? "placed"
            : "entered";
    return `Not quite. ${answer} You ${verb} ${said(displayResponse(outcome.response, true))}`;
  }
  /** The result and its explanation; with `progress`, the skill's progress
   * too (the stacked sheet pins that below its scrolling body instead). */
  function feedbackDetails(progress = true) {
    if (!outcome) return null;
    return (
      <>
        <div
          className="feedback-head"
          // A long answer may scroll inside the head; keyboards reach it.
          // Inside the scrolling details the details are the stop instead.
          tabIndex={longAnswer && !scrollFeedback ? 0 : undefined}
        >
          <span className="result-mark" aria-hidden="true">
            {outcome.correct ? "✓" : skipped ? "→" : "✕"}
          </span>
          <span className="feedback-title">
            {skipped ? (
              <>
                {pegs
                  ? "One way to build the shape."
                  : shapes
                    ? "One way to fill the outline."
                    : answerLine(outcome.answer)}
                <small>Skipped. Your progress is unchanged.</small>
              </>
            ) : outcome.correct ? (
              <>
                Correct
                {/* What was solved stays readable with the win: the answer
                    given, where the problem itself does not show it. */}
                {answerShownInProblem ? (
                  support && <small>{capitalize(support)}</small>
                ) : (
                  <small>{givenAnswer()}</small>
                )}
              </>
            ) : pegs ? (
              pegBoardFeedback(pegs, outcome.response)
            ) : shapes ? (
              shapeFeedbackSummary(shapes, outcome.response)
            ) : (
              <>
                {answerLine(outcome.answer)}
                {work ? (
                  // Each step is marked in the problem; the work stays
                  // readable for screen readers.
                  <small>
                    {workSummary(
                      work,
                      outcome.parts,
                      outcome.response,
                      outcome.answer,
                    )}
                    <span className="sr-only">
                      . {review?.who ? `${review.who}’s` : "Your"} last line:{" "}
                      {spokenMath(displayResponse(outcome.response, true))}
                    </span>
                    {support && `, ${support}`}
                  </small>
                ) : parts ? (
                  // Each part is marked in the problem; the sentence
                  // stays for screen readers.
                  <small>
                    {partsSummary(parts, outcome)}
                    <span className="sr-only">
                      . {review?.who ? `${review.who} chose` : "You chose"}:{" "}
                      {spokenMath(displayResponse(outcome.response, true))}
                    </span>
                    {support && `, ${support}`}
                  </small>
                ) : equalAddends ? (
                  <small>
                    <span className="sr-only">
                      {review?.who ? `${review.who} entered` : "You entered"}{" "}
                      {displayResponse(outcome.response, true)}.
                    </span>
                    {support && capitalize(support)}
                  </small>
                ) : counters && counterKey ? (
                  <small>
                    {counters.canRemove
                      ? `${counterKey.groups[0]} at the start; cross out ${counterKey.removed}.`
                      : `Show groups of ${counterKey.groups[0]} and ${counterKey.groups[1]}.`}
                    <span className="sr-only">
                      {" "}
                      {review?.who
                        ? `${review.who} entered`
                        : "You entered"}{" "}
                      {displayResponse(outcome.response, true)}.
                    </span>
                    {support && ` ${capitalize(support)}.`}
                  </small>
                ) : plot || lineBuild || trend ? (
                  // The grid shows the learner's points beside the
                  // correct ones; the sentence stays for screen readers.
                  <small>
                    <span className="sr-only">
                      {review ? `${review.who} placed` : "You placed"}{" "}
                      {spokenMath(displayResponse(outcome.response, true))}
                      {support ? ", " : "."}
                    </span>
                    {support && capitalize(support)}
                  </small>
                ) : (
                  <small>{givenAnswer()}</small>
                )}
              </>
            )}
          </span>
        </div>
        {stepsInline && (
          <Glossary payload={outcome} texts={outcome.explanation}>
            <ol
              className="feedback-steps"
              // It scrolls when long, so keyboards must be able to reach it.
              tabIndex={0}
              aria-label="Explanation"
            >
              {outcome.explanation.map((step, index) => (
                <li key={index} data-text={step}>
                  <MathText text={step} />
                </li>
              ))}
            </ol>
          </Glossary>
        )}
        {progress && progressInSheet && progressFeedback()}
        {review?.facts}
      </>
    );
  }
  function tools(feedback = false) {
    return (
      <div className="practice-tools">
        {props.listen &&
          (!outcome ? (
            <ListenButton
              key={problem.id}
              title="Hear this problem read out loud"
              lines={() => problemAloud(problem)}
            />
          ) : (
            // Wherever the reason is on screen, or one tap from it.
            (stepsInline || !outcome.correct) && (
              <ListenButton
                key={outcome.id}
                title="Hear why read out loud"
                lines={() =>
                  explanationAloud(
                    outcome,
                    answerShownInProblem || figures
                      ? null
                      : displayResponse(outcome.answer),
                  )
                }
              />
            )
          ))}
        {outcome ? (
          !stepsInline && (
            <button
              className="text-button"
              onClick={() => {
                if (!review)
                  noteHelp({
                    kind: "example",
                    source: "practice",
                    ref: problem.templateId,
                    problemId: problem.id,
                  });
                setShowWhy(true);
              }}
            >
              See why
            </button>
          )
        ) : (
          <button
            className="text-button"
            disabled={busy || props.pending}
            onClick={() => {
              noteHelp({
                kind: "hint",
                source: "practice",
                ref: problem.templateId,
                problemId: problem.id,
                step: 1,
              });
              setPanel("hint");
              if (!hint) props.requestHint();
            }}
          >
            Hint
          </button>
        )}
        {offersExplain && (
          <button className="text-button" onClick={() => void openExplain()}>
            Explain
          </button>
        )}
        {outcome?.skipped && props.easier && (
          <button
            className="text-button"
            disabled={busy || pending}
            onClick={props.easier}
          >
            Try easier
          </button>
        )}
        {!outcome && props.skip && (
          <button
            className="text-button skip-action"
            disabled={busy}
            aria-busy={busy && skipping}
            aria-label="Skip this problem and see its answer"
            onClick={() => {
              setSkipping(true);
              props.skip?.();
            }}
          >
            Skip
          </button>
        )}
        {!review && (
          <button
            className="text-button"
            disabled={lessonLoading}
            aria-busy={lessonLoading}
            onClick={(event) => void openLesson(event.currentTarget)}
          >
            {lessonLoading ? "Opening…" : "Lesson"}
          </button>
        )}
        {feedback && props.reportProblem && (
          <ReportProblemButton
            reported={reported}
            open={async () => {
              if (reportSheet || (await loadSheet())) setReportOpen(true);
              else
                setLessonError(
                  "Reporting couldn’t open. Check your connection and try again.",
                );
            }}
          />
        )}
      </div>
    );
  }
  // Name only the support this attempt actually used. A support flag the
  // workspace did not see (a lesson opened from Progress) stays general.
  const support = !outcome?.assisted
    ? ""
    : review?.support
      ? review.support
      : hint && lessonBeforeAnswer
        ? "with a hint and the lesson"
        : hint
          ? "with a hint"
          : lessonBeforeAnswer
            ? "with the lesson"
            : "with a hint or lesson";
  const skipped = !!outcome?.skipped;
  /** The worked explanation shows in the sheet itself: a miss explains
   * itself unless its answer is marked in the problem, a full answer column
   * always has room, and "See why" adds it anywhere else. Beside an editor,
   * See why opens a panel instead. */
  const stepsInline =
    !!outcome &&
    !scrollFeedback &&
    !counterCompact &&
    !trendCompact &&
    !pegCompact &&
    ((!outcome.correct && !deferSteps) || showWhy || fullColumn);
  // Compact answer surfaces show progress with "See why" instead.
  const progressInSheet =
    !editorInDock && !counterCompact && !trendCompact && !pegCompact;
  // These answers are drawn, marked or built in the problem itself, so the
  // problem shows what was given.
  const answerShownInProblem =
    !!pegs ||
    !!shapes ||
    !!work ||
    !!parts ||
    !!equalAddends ||
    !!counters ||
    !!plot ||
    !!lineBuild ||
    !!trend ||
    !!marking;
  const longAnswer =
    !!outcome &&
    !outcome.correct &&
    !plot &&
    !lineBuild &&
    !trend &&
    !shapes &&
    !equalAddends &&
    !pegs &&
    !work &&
    !(parts && (skipped || parts.layout === "table")) &&
    displayResponse(outcome.answer).length > 24;
  /** The worked answer in the feedback title. A plotted answer is drawn on
   * the grid above the sheet, so the sheet names where to look and keeps the
   * coordinates for screen readers; the explanation lists them in full. */
  const answerLine = (raw: string) =>
    equalAddends ? (
      <span className="solution-answer">
        {outcome?.skipped
          ? "One way to show the array."
          : outcome?.explanation[0]}
      </span>
    ) : counters && counterKey ? (
      <span className="solution-answer">
        Answer:{" "}
        <MathText
          text={`$${counterKey.sentence[0]} ${counterKey.sentence[1]} ${counterKey.sentence[2]} = ${counterKey.sentence[3]}$`}
        />
      </span>
    ) : plot ||
      lineBuild ||
      trend ||
      work ||
      (parts && (skipped || parts.layout === "table")) ? (
      <span
        className="solution-answer plot-answer"
        data-text={displayResponse(raw)}
      >
        {lineBuild
          ? "Correct counts are below the plot"
          : work
            ? skipped
              ? "The answer is filled in"
              : `Each ${workItem(work)} is marked`
            : parts
              ? skipped
                ? "The answer is filled in"
                : "Each row’s answer is ringed"
              : trend
                ? (!skipped &&
                    outcome &&
                    trendLineDiagnosis(trend, outcome.response)) ||
                  "One good fit is dashed"
                : plot?.connect === "line"
                  ? "The answer is dashed"
                  : "The answer is circled"}
        <span className="sr-only">
          . Answer: {spokenMath(displayResponse(raw))}
        </span>
      </span>
    ) : (
      <span
        className="solution-answer"
        data-text={displayResponse(raw)}
        // A statement, a selection or worked lines read at body size, so
        // the sheet keeps room for progress, connections and Next.
        data-long={displayResponse(raw).length > 24 ? "" : undefined}
      >
        Answer:{" "}
        <strong>
          <MathText text={displayResponse(raw)} />
        </strong>
      </span>
    );
  const compactAnswerLabel =
    problem.response.kind === "multi-select"
      ? selectedIds.length
        ? `Review ${selectedIds.length} of ${problem.response.selectionCount} selected`
        : // The family's own words name what is chosen ("Choose 2 prisms").
          problem.response.label
      : response
        ? choice
          ? "Review your choice"
          : `Your answer: ${response} · Edit`
        : choice
          ? "Choose an answer"
          : "Enter your answer";
  const frameTools = useShellTools();
  const title = props.skillTitle ?? meta?.title ?? "Practice";
  const topic = (
    <>
      {props.topicGrade}
      <span className="workspace-topic-text">
        {props.satMathFocus ? "SAT Math · " : ""}
        {title}
      </span>
    </>
  );
  const toolbarContents = (
    <>
      {props.navigation ?? (
        <a
          className="workspace-level"
          href={props.exitHref}
          aria-label="Your progress"
          title="Your progress"
          onClick={(event) => {
            // A modified click opens the view in a new tab as usual.
            if (
              event.button !== 0 ||
              event.metaKey ||
              event.ctrlKey ||
              event.shiftKey ||
              event.altKey
            )
              return;
            event.preventDefault();
            props.exit();
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 19.5h14" />
            <path d="M7.5 16v-3M12 16V9.5M16.5 16V5.5" />
          </svg>
          <span className="workspace-level-label" aria-hidden="true">
            Your progress
          </span>
        </a>
      )}
      <span
        className="workspace-topic"
        data-strand={props.strand}
        title={title}
      >
        {topic}
      </span>
      {props.status && <span className="workspace-status">{props.status}</span>}
      {props.toolbarInFrame && <StudentHand problem={problem.id} />}
      {/* Plotted answers are placed, not typed: the calculator's Use
              key has nothing to fill, and lattice arithmetic needs none. */}
      {review ? null : props.calculator &&
        !plot &&
        !lineBuild &&
        !trend &&
        !parts &&
        !figures &&
        !work &&
        !pegs &&
        !shapes ? (
        <button
          ref={calculatorToggle}
          className="calculator-toggle"
          aria-label="Calculator"
          title="Calculator"
          aria-pressed={calculatorOpen}
          disabled={!!outcome}
          onClick={() => setCalculatorOpen(!calculatorOpen)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="5" y="3" width="14" height="18" rx="2.5" />
            <rect x="8" y="6" width="8" height="3.5" rx="0.8" />
            <path d="M8.5 13h1M12 13h1M15 13h.5M8.5 16.5h1M12 16.5h1M15 16.5h.5" />
          </svg>
        </button>
      ) : (
        <span
          className="no-calculator"
          role="img"
          aria-label="No calculator"
          title="No calculator"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="5" y="3" width="14" height="18" rx="2.5" />
            <rect x="8" y="6" width="8" height="3.5" rx="0.8" />
            <path d="M8.5 13h1M12 13h1M15 13h.5M8.5 16.5h1M12 16.5h1M15 16.5h.5" />
            <path className="strike" d="M4 21L20 3" />
          </svg>
        </span>
      )}
    </>
  );
  return (
    <main className="practice-workspace" aria-label="Math practice">
      {props.celebration}
      <section
        className="practice-surface"
        data-line-plot-landscape={shortLinePlot || undefined}
        ref={surface}
        data-counter-compact={counterCompact || undefined}
        data-peg-compact={pegCompact || undefined}
      >
        {props.toolbarInFrame ? (
          frameTools &&
          createPortal(
            <div className="workspace-toolbar" data-in-frame>
              {toolbarContents}
            </div>,
            frameTools,
          )
        ) : (
          <div className="workspace-toolbar">{toolbarContents}</div>
        )}
        {props.toolbarInFrame && (
          <div
            className="workspace-topic practice-topic"
            data-strand={props.strand}
          >
            {topic}
          </div>
        )}
        <div
          className="problem-stage"
          data-shape-review={shapes && outcome && !sideBySide ? "" : undefined}
          // Sized by its fitted figure, not a share of the screen.
          data-letter-fit={letterScene ? "" : undefined}
          ref={stage}
          tabIndex={0}
          role="region"
          aria-label="Problem workspace"
        >
          <div
            className="problem-content"
            data-template={problem.templateId}
            data-problem-id={problem.id}
          >
            <h2
              id="problem-prompt"
              ref={prompt}
              tabIndex={-1}
              className="question"
              data-text={problem.prompt}
            >
              <MathText text={problem.prompt} />
            </h2>
            {problem.figure &&
              !marking &&
              // An area model or a column method drawn by the work replaces
              // the figure.
              work?.diagram?.kind !== "area" &&
              work?.diagram?.kind !== "columns" &&
              (letterScene ? (
                <div className="letter-figure" data-letter-figure="">
                  <SceneFigure
                    scene={letterScene}
                    fit={fitted?.figure ?? fitted?.alone ?? undefined}
                  />
                </div>
              ) : choice ||
                plot ||
                trend ||
                lineBuild ||
                parts ||
                figures ||
                work ? (
                <ChoiceFigure
                  figure={problem.figure}
                  maxHeight={lineBuild ? 900 : undefined}
                />
              ) : (
                <Figure
                  figure={problem.figure}
                  compactMaxHeight={
                    problem.templateId === "perpendicular-slopes"
                      ? 260
                      : undefined
                  }
                />
              ))}
            {panels && (
              <FigurePanelChoice
                problemId={problem.id}
                choice={panels}
                value={outcome ? outcome.response : response}
                onChange={setResponse}
                undrawn={() => setUndrawnPanels(problem.id)}
                locked={locked}
                review={
                  outcome && !outcome.skipped
                    ? { correct: outcome.answer, chosen: outcome.response }
                    : outcome
                      ? { correct: outcome.answer, chosen: null }
                      : null
                }
              />
            )}
            {marking && (
              <UnitSquareMarkingInput
                key={problem.id}
                response={marking}
                locked={locked}
                resolved={!!outcome}
                resetKey={markReset}
              />
            )}
            {parts && (
              <MultiPartChoiceInput
                response={parts}
                // A skip is neutral: the worked answer fills the parts, with
                // no miss marks on blanks the learner never chose.
                value={
                  outcome
                    ? outcome.skipped
                      ? outcome.answer
                      : outcome.response
                    : response
                }
                onChange={setResponse}
                locked={locked}
                review={
                  outcome && !outcome.skipped
                    ? partsReview(parts, outcome.answer, outcome.response)
                    : null
                }
              />
            )}
            {!sideBySide && work && responseEditor()}
            {equalAddends && (
              <EqualAddendsInput
                key={problem.id}
                response={equalAddends}
                value={
                  outcome
                    ? outcome.skipped
                      ? outcome.answer
                      : outcome.response
                    : response
                }
                onChange={setResponse}
                locked={locked}
                resolved={!!outcome}
              />
            )}
            {counters && (
              <CounterBuilderInput
                key={problem.id}
                response={counters}
                value={
                  outcome
                    ? outcome.skipped
                      ? outcome.answer
                      : outcome.response
                    : response
                }
                onChange={setResponse}
                locked={locked}
                resolved={!!outcome}
                skipped={outcome?.skipped}
              />
            )}
            {shapes && (
              <ShapeComposerInput
                key={`${problem.id}:${shapeStage}`}
                response={shapes}
                value={
                  outcome
                    ? outcome.skipped
                      ? outcome.answer
                      : outcome.response
                    : response
                }
                onChange={setResponse}
                locked={locked}
                resolved={!!outcome}
                stageIndex={Math.min(shapeStage, shapes.stages.length - 1)}
                setStage={setShapeStage}
                answer={outcome?.answer}
                skipped={outcome?.skipped}
                misfit={
                  shapeMisfit.id === problem.id &&
                  shapeMisfit.value === response
                }
              />
            )}
            {pegs && (
              <PegBoardInput
                key={problem.id}
                response={pegs}
                resetKey={pegReset}
                value={
                  outcome
                    ? outcome.skipped
                      ? outcome.answer
                      : outcome.response
                    : response
                }
                onChange={setResponse}
                locked={locked}
                resolved={!!outcome}
              />
            )}
            {!sideBySide && figures && responseEditor()}
            {trend && (
              <TrendLineFitInput
                key={problem.id}
                response={trend}
                value={outcome ? outcome.response : response}
                onChange={setResponse}
                locked={locked}
                answer={outcome?.answer}
              />
            )}
            {lineBuild && (
              <LinePlotBuildInput
                key={problem.id}
                response={lineBuild}
                value={
                  outcome
                    ? outcome.skipped
                      ? outcome.answer
                      : outcome.response
                    : response
                }
                onChange={setResponse}
                locked={locked}
                answer={outcome?.answer}
                skipped={outcome?.skipped}
              />
            )}
            {plot && (
              <PointPlotInput
                response={plot}
                value={outcome ? outcome.response : response}
                onChange={setResponse}
                locked={locked}
                review={
                  outcome
                    ? plotReview(plot, outcome.answer, outcome.correct)
                    : null
                }
              />
            )}
          </div>
          <div className="feedback-spacer" ref={spacer} aria-hidden="true" />
        </div>
        <div
          className={`answer-dock${sideBySide && (work || figures) ? " editor-dock" : ""}`}
          ref={dock}
          // Where the answer moves behind the compact answer action. Browser
          // checks read it rather than keep a copy of these rules.
          data-answer-dialog={
            letterScene
              ? lettersInSheet
                ? "all"
                : undefined
              : (sheetQuery ?? undefined)
          }
        >
          {sideBySide && (work || figures) && (
            <section
              className="answer-editor"
              tabIndex={0}
              aria-label={work ? "Your work" : "Your choices"}
            >
              {responseEditor()}
            </section>
          )}
          {editorInDock ? (
            <div className="editor-footer">{dockControls()}</div>
          ) : (
            dockControls()
          )}
        </div>
        {calculatorOpen && !outcome && (
          <Calculator
            close={closeCalculator}
            use={(value) => {
              setCalculatorOpen(false);
              caret.commit({ value, caret: value.length }, setResponse);
            }}
          />
        )}
        <div
          className="sr-only"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          data-answer-live
        >
          {spokenResult()}
        </div>
        {outcome && (
          <div
            ref={sheet}
            className={`feedback solution-panel ${outcome.correct ? "correct" : skipped ? "skipped" : "incorrect"}`}
            role="region"
            aria-label="Answer feedback"
          >
            {outcome.correct && (
              <svg
                className="feedback-wave"
                viewBox="0 0 320 32"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  pathLength="1"
                  d="M0 16 Q10 0 20 16 T40 16 T60 16 T80 16 T100 16 T120 16 T140 16 T160 16 T180 16 T200 16 T220 16 T240 16 T260 16 T280 16 T300 16 T320 16"
                />
              </svg>
            )}
            {scrollFeedback ? (
              <div
                className="feedback-details"
                tabIndex={0}
                role="group"
                aria-label="Feedback details"
              >
                {feedbackDetails()}
              </div>
            ) : sideBySide ? (
              feedbackDetails()
            ) : (
              // Stacked, the result and its explanation read as one column
              // that scrolls as a whole under the problem it keeps in view;
              // the skill's progress, its connections, Next and the tools
              // stay whole below it.
              <>
                <div className="feedback-body" data-feedback-body>
                  {feedbackDetails(false)}
                </div>
                {progressInSheet && progressFeedback()}
              </>
            )}
            {props.feedbackAside}
            {review ? (
              <div className="next-row review-actions">{review.actions}</div>
            ) : (
              <div className="next-row">
                {props.returnToMixed && (
                  <button
                    className="mixed-action"
                    disabled={busy || pending}
                    onClick={props.returnToMixed}
                  >
                    Mixed practice
                  </button>
                )}
                <button
                  className="next-action"
                  ref={continueButton}
                  aria-busy={busy}
                  onClick={() => {
                    if (!busy) advance();
                  }}
                >
                  {props.nextLabel ?? (
                    <>
                      Next <span aria-hidden="true">→</span>
                    </>
                  )}
                </button>
              </div>
            )}
            {tools(true)}
          </div>
        )}
      </section>
      {outcome &&
        (scrollFeedback || counterCompact || trendCompact || pegCompact) &&
        showWhy && (
          <FocusDialog title="Explanation" close={() => setShowWhy(false)}>
            {progressFeedback()}
            <Glossary payload={outcome} texts={outcome.explanation}>
              <ol className="feedback-steps" aria-label="Explanation">
                {outcome.explanation.map((step, index) => (
                  <li key={index}>
                    <MathText text={step} />
                  </li>
                ))}
              </ol>
            </Glossary>
          </FocusDialog>
        )}
      {outcome && props.error && (
        <div className="feedback-navigation-error" role="alert">
          <span>{props.error}</span>
          <button onClick={props.clearError} aria-label="Dismiss error">
            ×
          </button>
        </div>
      )}
      {lessonError && !(outcome && props.error) && (
        <div className="feedback-navigation-error" role="alert">
          <span>{lessonError}</span>
          <button onClick={() => setLessonError("")} aria-label="Dismiss error">
            ×
          </button>
        </div>
      )}
      {compact && entering && !panel && (
        <FocusDialog
          className={
            multiResponse
              ? "choice-entry-dialog multi-select-entry-dialog"
              : choice
                ? "choice-entry-dialog"
                : ""
          }
          // Figure letters: the task the action named ("Choose 2 prisms").
          title={
            letterScene ? <MathText text={compactAnswerLabel} /> : "Your answer"
          }
          close={() => setEntering(false)}
        >
          {problem.response.kind === "choice" && problem.figure ? (
            <ChoiceSheetContext problemId={problem.id}>
              {answerContext()}
            </ChoiceSheetContext>
          ) : (
            !(multiResponse && problem.figure) && answerContext()
          )}
          <div className="answer-dock compact-entry">
            {answerControls(!!(multiResponse && problem.figure))}
            {/* What is wrong with the answer as typed, here where it was
                typed: the dock's own message is behind this sheet. Under
                the keys, so nothing above it moves. */}
            {inputError && !outcome && (
              <p
                className="answer-error"
                role="alert"
                // On a short sheet it can be under the fold.
                ref={(alert) => alert?.scrollIntoView?.({ block: "nearest" })}
              >
                {inputError}
              </p>
            )}
          </div>
        </FocusDialog>
      )}
      {explaining && explainSheet && outcome?.explain && props.explain && (
        <FocusDialog
          className="explain-dialog"
          title="Explanation"
          close={() => setExplaining(false)}
        >
          <explainSheet.ExplainSheet
            questions={outcome.explain}
            steps={outcome.explanation}
            actions={props.explain}
            exchanges={exchanges}
            setExchanges={setExchanges}
            lesson={() => {
              setExplaining(false);
              void openLesson(continueButton.current);
            }}
            next={() => {
              if (busy) return;
              setExplaining(false);
              advance();
            }}
            nextLabel={props.nextLabel}
          />
        </FocusDialog>
      )}
      {explaining &&
        explainSheet &&
        outcome?.explain &&
        !props.explain &&
        props.explainWall && (
          <FocusDialog
            className="explain-wall-dialog"
            title="Sign in for live AI"
            close={() => setExplaining(false)}
          >
            <explainSheet.ExplainWall
              questions={outcome.explain}
              actions={props.explainWall}
            />
          </FocusDialog>
        )}
      {reportOpen && reportSheet && outcome && props.reportProblem && (
        <FocusDialog
          className="report-dialog"
          title="Report a problem"
          close={() => setReportOpen(false)}
        >
          <reportSheet.ReportProblemForm
            allowNote={!!props.reportNote}
            send={async (report, requestId) =>
              props.reportProblem!(
                await problemFlagBody(
                  problem.id,
                  requestId,
                  report,
                  // A skip resolves a problem without an attempt.
                  skipped,
                ),
              )
            }
            done={(result) => {
              setReported(true);
              setReportOpen(false);
              setReportToast(
                result === "already"
                  ? "This problem was already reported. Thank you."
                  : "Thank you. Your report was sent.",
              );
            }}
          />
        </FocusDialog>
      )}
      {reportSheet && (
        <reportSheet.Toast
          tone="status"
          // At the top on every width: on a phone the foot is the feedback
          // sheet's Next, which a confirmation must never cover.
          placement="top"
          message={reportToast}
          onDismiss={() => setReportToast("")}
        />
      )}
      {panel && (
        <FocusDialog
          className={panel === "hint" ? "hint-dialog" : ""}
          returnFocus={panel === "lesson" ? lessonTrigger.current : undefined}
          title={
            panel === "hint" ? "Hint" : (problemLessonView?.title ?? "Lesson")
          }
          close={() => setPanel(null)}
        >
          {panel === "hint" && (
            <>
              <Glossary
                payload={
                  hint && problem.hintSupport?.hint === hint
                    ? problem.hintSupport
                    : null
                }
                texts={[hint]}
              >
                <p className="hint">
                  {hint ? (
                    <MathText text={hint} />
                  ) : busy ? (
                    <Loading inline>Finding your hint…</Loading>
                  ) : (
                    "Your hint could not be loaded. Close this panel and try again."
                  )}
                </p>
              </Glossary>
              {hintScene && (
                <ScenePlayer
                  scene={hintScene}
                  mode="hint"
                  cue={
                    props.hintCue?.problemId === problem.id
                      ? props.hintCue.steps
                      : undefined
                  }
                />
              )}
              <button className="lesson-return" onClick={() => setPanel(null)}>
                Back to the problem
              </button>
            </>
          )}
          {panel === "lesson" && problemLessonView && (
            <>
              <ProblemLesson
                lesson={problemLessonView}
                onWatchFilm={() => setPanel(null)}
                playFilm={props.playFilm}
                help={{ source: "practice", problemId: problem.id }}
              />
              <button className="lesson-return" onClick={() => setPanel(null)}>
                Back to the problem
              </button>
            </>
          )}
        </FocusDialog>
      )}
    </main>
  );
}
/** "2 of 3 parts correct", from the marks the problem shows. */
function partsSummary(
  response: Extract<PublicProblem["response"], { kind: "multi-part-choice" }>,
  outcome: Outcome,
) {
  const marks = partsReview(response, outcome.answer, outcome.response);
  if (!marks) return "Your choices are marked above";
  return `${marks.filter((m) => m.correct).length} of ${marks.length} parts correct`;
}
function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
