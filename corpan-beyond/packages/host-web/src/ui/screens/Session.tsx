/** Today's session: lesson, scheduled cards, listening trials, summary. */
import { useNavigate } from "react-router";
import { Button, List, Notice, Row } from "@house";
import type { ReviewRating } from "@corpan-beyond/schema";
import { ARTICLE_LESSONS, languageLabel } from "../../app/content.js";
import { dueCards } from "../../app/cards.js";
import { audioUrl } from "../../app/banks.js";
import {
  advancePhase,
  answerGrammar,
  answerTrial,
  confirmGrammar,
  mcqOf,
  rateCard,
  useApp,
} from "../store.js";
import { Card, FlagBadge, GradeBadge } from "../bits.jsx";

const RATINGS: Array<{ rating: ReviewRating; label: string }> = [
  { rating: 1, label: "Again" },
  { rating: 2, label: "Hard" },
  { rating: 3, label: "Good" },
  { rating: 4, label: "Easy" },
];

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
  return (
    <Card>
      <h2>Session done</h2>
      <ul className="list">
        <li>
          {c.rated} card(s) rated
          {c.grammarTotal ? `, grammar ${c.grammarCorrect}/${c.grammarTotal}` : ""}
        </li>
        <li>
          {c.trials} listening trial(s)
          {c.trials ? `, ${c.trialsCorrect} right` : ""}
        </li>
        {c.interference > 0 && (
          <li>{c.interference} interference event(s) logged for missed false friends</li>
        )}
        <li>{due} card(s) due within a day</li>
      </ul>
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
  if (run.phase === "perception") return <Perception />;
  return <Summary />;
}
