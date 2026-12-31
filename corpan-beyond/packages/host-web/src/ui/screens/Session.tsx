/** Today's session: lesson, cards, sprint, reading, listening, summary. */
import { useState } from "react";
import { useNavigate } from "react-router";
import { Button, Choice, List, Notice, Row, Switch } from "@house";
import type { ReviewRating } from "@corpan-beyond/schema";
import { ARTICLE_LESSONS, languageLabel } from "../../app/content.js";
import { dueCards } from "../../app/cards.js";
import { audioUrl } from "../../app/banks.js";
import type { ServedCard } from "../../app/session.js";
import {
  advancePhase,
  answerGrammar,
  answerSprint,
  answerTrial,
  confirmGrammar,
  continueReading,
  difficultyFor,
  mcqOf,
  rateCard,
  setScaffoldOverride,
  sprintTimerVisible,
  toggleTimers,
  useApp,
} from "../store.js";
import { Card, FlagBadge, GradeBadge } from "../bits.jsx";

const RATINGS: Array<{ rating: ReviewRating; label: string }> = [
  { rating: 1, label: "Again" },
  { rating: 2, label: "Hard" },
  { rating: 3, label: "Good" },
  { rating: 4, label: "Easy" },
];

function Ratings() {
  return (
    <div className="ratings">
      {RATINGS.map(({ rating, label }) => (
        <Button
          key={rating}
          kind={rating === 3 ? "main" : "plain"}
          onClick={() => rateCard(rating)}
        >
          {label}
        </Button>
      ))}
    </div>
  );
}

function Difficulty({ cardId }: { cardId: string }) {
  const message = difficultyFor(cardId, Date.now());
  if (!message) return null;
  return <p className="hint">{message.copy}</p>;
}

function Lesson() {
  const app = useApp();
  const run = app.session;
  if (!run) return null;
  return (
    <>
      {run.assembled.capsules.map((capsule) => {
        const lesson = ARTICLE_LESSONS[capsule.variantId];
        if (!lesson) return null;
        return (
          <Card key={capsule.capsuleId}>
            <h2>
              {lesson.title} <GradeBadge grade={String(capsule.variantGrade)} />{" "}
              {capsule.shipMode === "experiment-flag" && (
                <FlagBadge flagId={capsule.drivingPropertyId} />
              )}
            </h2>
            {lesson.body.map((p) => (
              <p key={p.slice(0, 32)}>{p}</p>
            ))}
            <p className="meta">
              Variant {capsule.variantId} of {capsule.capsuleId} v
              {capsule.capsuleVersion}, chosen for {languageLabel(capsule.donor)}{" "}
              via {capsule.drivingPropertyId}.
              {capsule.reExposure
                ? " Re-exposure is scheduled: gains on this feature decay without it."
                : ""}
            </p>
          </Card>
        );
      })}
      <div className="row">
        <Button kind="main" onClick={advancePhase}>
          Start the cards
        </Button>
      </div>
    </>
  );
}

/** A vocabulary introduction: E12 chose it, E11 chose its surface, E4
 * decides whether the pronunciation scaffold shows. */
function VocabCard({ card }: { card: ServedCard }) {
  const app = useApp();
  const [revealed, setRevealed] = useState(false);
  if (card.payload.kind !== "vocab") return null;
  const { entry, pick, surface, scaffold } = card.payload;
  const form = surface?.surface?.form ?? entry.lemma;
  const level = app.scaffoldOverride ?? scaffold?.level;
  return (
    <>
      <p className="prompt">{form}</p>
      {scaffold && level !== "none" && (
        <p className="hint">
          {level === "full" ? (
            entry.pronunciation
          ) : (
            <Button kind="quiet" onClick={() => setRevealed(true)}>
              {revealed ? entry.pronunciation : "Show the reading"}
            </Button>
          )}
        </p>
      )}
      {surface?.note && <p className="hint">{surface.note}</p>}
      <Reveal entry={entry} />
      <p className="meta">
        {pick === undefined
          ? "Scheduled review of an earlier introduction."
          : pick.acceleratedBy
            ? `Pulled forward: cognate with ${languageLabel(pick.acceleratedBy)} ` +
              `(via ${pick.acceleratedByProperty ?? "the plan"}).`
            : "In frequency order."}
        {scaffold
          ? ` Scaffold ${scaffold.level}: ${scaffold.reason}`
          : ""}
      </p>
      {scaffold && (
        <Choice
          label="Pronunciation guide"
          options={[
            { value: "auto", label: "Auto" },
            { value: "full", label: "Always" },
            { value: "none", label: "Never" },
          ]}
          value={app.scaffoldOverride ?? "auto"}
          onChange={(value: string) =>
            setScaffoldOverride(
              value === "auto" ? undefined : value === "full" ? "full" : "none",
            )
          }
        />
      )}
    </>
  );
}

function Reveal({ entry }: { entry: { gloss: string } }) {
  const [shown, setShown] = useState(false);
  if (!shown) {
    return (
      <div className="row">
        <Button onClick={() => setShown(true)}>Show the meaning</Button>
      </div>
    );
  }
  return (
    <>
      <p>{entry.gloss}</p>
      <p className="hint">
        A real product shows this in the learner&rsquo;s language.
      </p>
      <Ratings />
    </>
  );
}

function Cards() {
  const app = useApp();
  const run = app.session;
  const card = run?.assembled.cards.at(run.cardIndex);
  if (!run) return null;
  if (!card)
    return (
      <Card>
        <p>No cards today.</p>
        <Button kind="main" onClick={advancePhase}>
          Continue
        </Button>
      </Card>
    );
  const head = (
    <div className="progress">
      Card {run.cardIndex + 1} of {run.assembled.cards.length} (
      {card.mode === "new-intro" ? "new" : "review"})
    </div>
  );
  if (card.payload.kind === "vocab") {
    return (
      <Card key={card.id}>
        {head}
        <VocabCard card={card} />
        <Difficulty cardId={card.id} />
        <p className="meta">trace {card.trace.traceId}</p>
      </Card>
    );
  }
  if (card.payload.kind === "drill") {
    const drill = card.payload.drill;
    return (
      <Card>
        {head}
        <p className="prompt">{drill.prompt}</p>
        <p className="meta">
          {drill.kind}, from {languageLabel(drill.donor)}{" "}
          {drill.shipMode === "experiment-flag" && <FlagBadge flagId={drill.id} />}
        </p>
        <Difficulty cardId={card.id} />
        <Ratings />
        <p className="meta">trace {card.trace.traceId}</p>
      </Card>
    );
  }
  const mcq = mcqOf(card.payload);
  if (!mcq) return null;
  const answered = run.lastAnswer;
  return (
    <Card>
      {head}
      <p className="prompt">{mcq.prompt}</p>
      <List label="Answers">
        {mcq.choices.map((choice, i) => (
          <Row
            key={choice}
            title={choice}
            chosen={answered !== undefined && i === answered.choiceIndex}
            className={
              answered === undefined
                ? undefined
                : i === answered.correctIndex
                  ? "answer-correct"
                  : i === answered.choiceIndex
                    ? "answer-wrong"
                    : undefined
            }
            onClick={() => answerGrammar(i)}
          />
        ))}
      </List>
      {card.payload.kind === "placement" && (
        <p className="meta">
          Placement-credited: seeded by savings credit, advanced only by real
          reviews like this one.
        </p>
      )}
      <Difficulty cardId={card.id} />
      {answered && (
        <div className="row">
          <Button kind="main" onClick={confirmGrammar}>
            Continue
          </Button>
        </div>
      )}
      <p className="meta">trace {card.trace.traceId}</p>
    </Card>
  );
}

/** E6: timed retrieval over well-known items, self-judged (E7 defers to
 * the learner), misses collected for the end-of-session recap. */
function Sprint() {
  const app = useApp();
  const run = app.session;
  const round = run?.assembled.sprint.rounds.at(run.sprintRound);
  const item = round?.items.at(run?.sprintItem ?? 0);
  if (!run) return null;
  if (!round || !item)
    return (
      <Card>
        <p>Nothing is sprint-ready yet: timed pressure stays on material you
        already hold well.</p>
        <Button kind="main" onClick={advancePhase}>
          Continue
        </Button>
      </Card>
    );
  return (
    <Card>
      <div className="progress">
        Sprint round {run.sprintRound + 1} of{" "}
        {run.assembled.sprint.rounds.length}, item {run.sprintItem + 1} of{" "}
        {round.items.length}
        {sprintTimerVisible() ? ` · ${round.secondsPerItem} s each` : ""}
      </div>
      <p className="prompt">{item.label}</p>
      <p className="hint">
        Answer in your head, fast. Misses are collected and shown at the end
        of the session, never mid-sprint.
      </p>
      <div className="choices">
        <Button kind="main" onClick={() => answerSprint(true)}>
          Got it
        </Button>
        <Button onClick={() => answerSprint(false)}>Missed it</Button>
      </div>
      <Switch
        label="Show the timer"
        detail="Hidden by default; timers raise pressure some learners do not want"
        on={sprintTimerVisible()}
        onChange={toggleTimers}
      />
      <p className="meta">trace {round.trace.traceId}</p>
    </Card>
  );
}

/** E5: a text the learner can mostly read already; corrections stay out
 * of the flow (E7 chose a recast form for reading). */
function Reading() {
  const app = useApp();
  const run = app.session;
  const selection = run?.assembled.reading.selections.at(run.readingIndex);
  if (!run) return null;
  if (!selection)
    return (
      <Card>
        <p>No reading passed the coverage gate today.</p>
        <Button kind="main" onClick={advancePhase}>
          Continue
        </Button>
      </Card>
    );
  return (
    <Card>
      <div className="progress">
        Reading {run.readingIndex + 1} of{" "}
        {run.assembled.reading.selections.length} · coverage{" "}
        {Math.round(selection.coverage * 100)}%
      </div>
      <p className="prompt">{selection.display}</p>
      {selection.newLexemes.length > 0 && (
        <p className="hint">
          New here: {selection.newLexemes.map((l) => l.lemma).join(", ")}
        </p>
      )}
      <p className="meta">
        Chosen because you know at least 95% of its content words
        {run.assembled.reading.seededByPlacement
          ? ", counting words seeded by your placement (seeded, not mastered)"
          : ""}
        . trace {selection.trace.traceId}
      </p>
      <div className="row">
        <Button kind="main" onClick={continueReading}>
          I read it
        </Button>
      </div>
    </Card>
  );
}

function Perception() {
  const app = useApp();
  const run = app.session;
  const served = run?.assembled.perception.at(run.perceptionIndex);
  const trial = served?.session.trials.at(run?.trialIndex ?? 0);
  if (!run) return null;
  if (!served || !trial)
    return (
      <Card>
        <p>No listening today.</p>
        <Button kind="main" onClick={advancePhase}>
          Continue
        </Button>
      </Card>
    );
  return (
    <Card>
      <div className="progress">
        Listening {run.trialIndex + 1} of {served.session.trials.length},
        contrast {served.selected.contrast.id}{" "}
        <GradeBadge grade={String(served.selected.contrast.grade)} />{" "}
        {served.session.shipMode === "experiment-flag" && (
          <FlagBadge flagId={served.selected.drivingPropertyId} />
        )}
      </div>
      <p className="prompt">Which word do you hear?</p>
      {trial.audio.status === "resolved" ? (
        <>
          {/* biome-ignore lint: the trial depends on hearing it */}
          <audio controls autoPlay src={audioUrl(app.bankBase, trial.audio.objectKey)} />
          <p className="meta">
            talker {trial.audio.talkerId}, bank {trial.audio.bankId}
          </p>
        </>
      ) : (
        <p className="hint">
          <span className="badge pending">audio bank pending</span> The bank
          for {served.selected.contrast.id} is not uploaded yet, so this trial
          shows both words instead of playing one. It would play &ldquo;
          {trial.plays === "a"
            ? (served.selected.contrast.pairs.at(trial.pairIndex)?.a ?? "")
            : (served.selected.contrast.pairs.at(trial.pairIndex)?.b ?? "")}
          &rdquo;.
        </p>
      )}
      <div className="choices">
        <Button onClick={() => answerTrial(0)}>{trial.choices[0]}</Button>
        <Button onClick={() => answerTrial(1)}>{trial.choices[1]}</Button>
      </div>
      <div className="row">
        <Button kind="quiet" onClick={advancePhase}>
          End listening early
        </Button>
      </div>
      <p className="meta">trace {served.trace.traceId}</p>
    </Card>
  );
}

function Summary() {
  const app = useApp();
  const nav = useNavigate();
  const run = app.session;
  if (!run) return null;
  const c = run.counts;
  const due = dueCards(app.store, Date.now() + 24 * 3600 * 1000).length;
  const sprintTotal = c.sprintHits + c.sprintMisses;
  return (
    <Card>
      <h2>Session done</h2>
      <ul className="list">
        <li>
          {c.rated} card(s) rated
          {c.grammarTotal ? `, grammar ${c.grammarCorrect}/${c.grammarTotal}` : ""}
        </li>
        {sprintTotal > 0 && (
          <li>
            sprint {c.sprintHits}/{sprintTotal} at speed
          </li>
        )}
        {run.assembled.reading.selections.length > 0 && (
          <li>{run.assembled.reading.selections.length} reading(s)</li>
        )}
        <li>
          {c.trials} listening trial(s)
          {c.trials ? `, ${c.trialsCorrect} right` : ""}
        </li>
        {c.interference > 0 && (
          <li>{c.interference} interference event(s) logged for missed false friends</li>
        )}
        <li>{due} card(s) due within a day</li>
      </ul>
      {run.sprintMisses.length > 0 && (
        <>
          <h3>Sprint recap</h3>
          <p className="hint">
            Corrections were held to now on purpose: feedback never interrupts
            timed retrieval.
          </p>
          <ul className="list">
            {run.sprintMisses.map((label) => (
              <li key={label}>{label}</li>
            ))}
          </ul>
        </>
      )}
      {run.assembled.withheld.length > 0 && (
        <>
          <h3>Withheld by the serving gate</h3>
          <p className="hint">
            A flagged item serves only under a running registered experiment.
          </p>
          <ul className="list">
            {run.assembled.withheld.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </>
      )}
      {run.assembled.problems.map((p) => (
        <Notice key={p} tone="warning">
          {p}
        </Notice>
      ))}
      {app.bankNotes.map((p) => (
        <Notice key={p}>{p}</Notice>
      ))}
      <div className="row">
        <Button kind="main" onClick={() => nav("/data")}>
          See the decision record
        </Button>
        <Button onClick={() => nav("/plan")}>Back to plan</Button>
      </div>
    </Card>
  );
}

export function SessionScreen() {
  const app = useApp();
  const run = app.session;
  if (!run) return null;
  if (run.phase === "lesson") return <Lesson />;
  if (run.phase === "cards") return <Cards />;
  if (run.phase === "sprint") return <Sprint />;
  if (run.phase === "reading") return <Reading />;
  if (run.phase === "perception") return <Perception />;
  return <Summary />;
}
