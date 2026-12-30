/** The adaptive placement staircase, and the savings-credit outcome. */
import { useNavigate } from "react-router";
import { Button, List, Row } from "@house";
import { currentBand, nextItem } from "../../app/placement.js";
import { answerPlacement, useApp } from "../store.js";
import { Card, GradeBadge } from "../bits.jsx";

export function PlacementScreen() {
  const app = useApp();
  const nav = useNavigate();
  if (app.placementOutcome) {
    const o = app.placementOutcome;
    return (
      <Card>
        <h2>
          Placed: {o.band}{" "}
          {o.converged ? null : (
            <span className="badge pending">
              did not converge; band is the walk&rsquo;s end
            </span>
          )}
        </h2>
        <p>
          {o.creditedIds.length} proven items were seeded into your review
          schedule with savings credit <GradeBadge grade={o.seedGrade} />.
        </p>
        <p className="hint">
          Seeded is not mastered: the schedule starts these items as
          known-for-now and your actual reviews decide everything after.
        </p>
        <div className="row">
          <Button kind="main" onClick={() => nav("/plan")}>
            See my plan
          </Button>
        </div>
      </Card>
    );
  }
  const p = app.placement;
  if (!p) return null;
  const item = nextItem(p);
  if (!item)
    return (
      <Card>
        <p>No items left.</p>
      </Card>
    );
  return (
    <Card>
      <div className="progress">
        Question {p.answers.length + 1}, band {currentBand(p)}, probe {p.probe.id}
      </div>
      <p className="prompt">What does &ldquo;{item.word}&rdquo; mean?</p>
      <List label="Answers">
        {item.choices.map((choice, i) => (
          <Row key={choice} title={choice} onClick={() => answerPlacement(i)} />
        ))}
      </List>
      <p className="meta">Staircase path: {p.result.path.join(" \u2192 ")}</p>
    </Card>
  );
}
