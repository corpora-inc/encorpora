/** Three questions route the on-ramp; the route's basis is shown. */
import { useState } from "react";
import { useNavigate } from "react-router";
import { Button, List, Row, Switch } from "@house";
import { continueFromRoute, submitOnboarding, useApp } from "../store.js";
import { Card } from "../bits.jsx";

export function OnboardingScreen() {
  const app = useApp();
  const nav = useNavigate();
  const [prior, setPrior] = useState(false);
  const [childhood, setChildhood] = useState(false);
  const [canRead, setCanRead] = useState(false);
  if (app.route) {
    const r = app.route;
    return (
      <Card>
        <h2>Your route: {r.profile}</h2>
        <List label="What this route does">
          <Row
            as="div"
            title="Aural on-ramp"
            detail={
              r.skipAuralOnRamp
                ? "Skipped: you can hear the language already"
                : "Included"
            }
          />
          <Row
            as="div"
            title="Literacy and register first"
            detail={r.literacyAndRegisterFirst ? "Yes" : "No"}
          />
          <Row
            as="div"
            title="Placement with savings credit"
            detail={r.savingsPlacement ? "Yes" : "No, starting fresh"}
          />
        </List>
        <p className="meta">
          Basis: {r.refs.map((ref) => ref.source).join("; ") || "policy default"}
        </p>
        <div className="row">
          <Button kind="main" onClick={() => nav(`/${continueFromRoute()}`)}>
            Continue
          </Button>
        </div>
      </Card>
    );
  }
  return (
    <Card>
      <h2>Three questions</h2>
      <Switch label="I have studied English before" on={prior} onChange={setPrior} />
      <Switch
        label="I heard English regularly as a child"
        on={childhood}
        onChange={setChildhood}
      />
      <Switch label="I can read English text" on={canRead} onChange={setCanRead} />
      <div className="row">
        <Button kind="main" onClick={() => submitOnboarding(prior, childhood, canRead)}>
          Route me
        </Button>
      </div>
    </Card>
  );
}
