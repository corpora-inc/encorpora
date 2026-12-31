/** The merged plan: the engine's auditable reasoning, every claim graded. */
import { useNavigate } from "react-router";
import { Button } from "@house";
import type { MergedAction } from "@corpan-beyond/personalization/browser";
import { languageLabel } from "../../app/content.js";
import { defaultActions, flaggedActions } from "../../app/plan.js";
import { dueCards } from "../../app/cards.js";
import { startSession, streakNow, useApp } from "../store.js";
import { Card, FlagBadge, GradeBadge, Weightbar } from "../bits.jsx";

/** E13: the streak is computed from actual study days; any missed day the
 * streak absorbed is named, so no repair is invisible. */
function Streak() {
  const streak = streakNow(Date.now());
  if (streak.length === 0) return null;
  return (
    <p className="hint">
      Streak: {streak.length} day(s)
      {streak.graceUsed.length > 0
        ? `, holding across ${streak.graceUsed.join(", ")} by grace`
        : ""}
      {streak.brokeOn ? ` (counting stopped at ${streak.brokeOn}, a missed day)` : ""}
      .
    </p>
  );
}

function ActionItem({ action }: { action: MergedAction }) {
  return (
    <li>
      {action.statement} <GradeBadge grade={action.grade} />
      <div className="row">
        <span className="hint">
          {languageLabel(action.donor)}, engines {action.engines.join(" ")}
        </span>
        <Weightbar weight={action.weight} />
      </div>
    </li>
  );
}

export function PlanScreen() {
  const app = useApp();
  const nav = useNavigate();
  const plan = app.plan;
  if (!plan) return null;
  const act = (kind: "exploit" | "contrast") =>
    defaultActions(plan).filter((a) => a.kind === kind);
  const flagged = flaggedActions(plan);
  const ff = plan.falseFriends.slice(0, 6);
  const due = dueCards(app.store, Date.now()).length;
  return (
    <>
      <Card>
        <h2>Your plan</h2>
        <p className="hint">
          This screen is the engine&rsquo;s reasoning, shown so it can be
          audited. A learner never reads these statements; they get the
          exercises the statements produce, with instructions in their own
          language. Merged from {Object.keys(plan.cellsUsed).length} transfer
          cell(s): {Object.keys(plan.cellsUsed).join(", ")}. Every claim
          carries its evidence grade.
        </p>
        {plan.paceModifier !== 1 && (
          <p className="hint">
            Pace note: for your background this course typically takes about{" "}
            {plan.paceModifier}x the usual repetitions. That is expectation
            copy only; nothing is gated on it.
          </p>
        )}
        <h3>Working for you</h3>
        <ul className="list">
          {act("exploit").map((a) => (
            <ActionItem key={`${a.donor}:${a.propertyId}`} action={a} />
          ))}
          {act("exploit").length === 0 && (
            <li className="hint">none for this profile</li>
          )}
        </ul>
        <h3>Working against you</h3>
        <ul className="list">
          {act("contrast").map((a) => (
            <ActionItem key={`${a.donor}:${a.propertyId}`} action={a} />
          ))}
          {act("contrast").length === 0 && (
            <li className="hint">none for this profile</li>
          )}
        </ul>
        {flagged.length > 0 && (
          <>
            <h3>Experiments you are in</h3>
            <ul className="list">
              {flagged.map((a) => (
                <li key={`${a.donor}:${a.propertyId}`}>
                  {a.statement} <GradeBadge grade={a.grade} />{" "}
                  <FlagBadge flagId={a.propertyId} />
                  <div className="hint">
                    Hypothesis, not established: ships only behind this
                    auditable flag. Inference basis:{" "}
                    {a.refs.map((r) => r.source).join("; ")}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        {ff.length > 0 && (
          <>
            <h3>False friends to watch</h3>
            <ul className="list">
              {ff.map((s) => (
                <li key={s.setId}>
                  {s.items[0] ?? s.setId}{" "}
                  <span className="hint">
                    ({languageLabel(s.donor)}, set of {s.items.length})
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
      {app.fastTracks.length > 0 && (
        <Card>
          <h2>Receptive fast-tracks</h2>
          <p className="hint">
            A track exists only where the ordered pair&rsquo;s transfer cell
            says so. Production is staged in, never skipped.
          </p>
          <ul className="list">
            {app.fastTracks.map((track) => (
              <li key={track.donor}>
                {languageLabel(track.donor)} &rarr;{" "}
                {languageLabel(track.target)} ({track.donorProficiency}){" "}
                <GradeBadge grade={track.grade} />{" "}
                {track.shipMode === "experiment-flag" && (
                  <FlagBadge flagId={`fast-track:${track.donor}`} />
                )}
                <div className="hint">
                  Stages:{" "}
                  {track.stages
                    .map((s) => `${s.stage} (production ${s.production})`)
                    .join(" → ")}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <h2>Today</h2>
        <Streak />
        <p>{due} card(s) due now.</p>
        <div className="row">
          <Button
            kind="main"
            busy={app.busy}
            off={app.busy}
            onClick={() => {
              void startSession().then((ok) => {
                if (ok) nav("/session");
              });
            }}
          >
            {app.busy ? "Assembling\u2026" : "Start today\u2019s session"}
          </Button>
        </div>
      </Card>
    </>
  );
}
