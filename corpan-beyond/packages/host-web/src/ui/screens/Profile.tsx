/** Who is learning: native language, other known languages, heritage. */
import { useState } from "react";
import { useNavigate } from "react-router";
import { X } from "lucide-react";
import { Button, Choice, Dialog, Icon, List, Notice, Row, Stepper, Switch } from "@house";
import { CEFR_LEVELS, RECENCY, type CefrLevel, type Recency } from "@corpan-beyond/schema";
import { LANGUAGE_LABELS, languageLabel } from "../../app/content.js";
import {
  addKnown,
  createProfile,
  removeKnown,
  setDraftNative,
  useApp,
} from "../store.js";
import { Card } from "../bits.jsx";

const CODES = Object.keys(LANGUAGE_LABELS).filter((code) => code !== "en");
const closeIcon = <Icon of={X} />;

function LanguageDialog({
  title,
  open,
  onClose,
  onPick,
}: {
  title: string;
  open: boolean;
  onClose: () => void;
  onPick: (code: string) => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title} close={closeIcon}>
      <List label="Languages">
        {CODES.map((code) => (
          <Row
            key={code}
            title={languageLabel(code)}
            onClick={() => {
              onPick(code);
              onClose();
            }}
          />
        ))}
      </List>
    </Dialog>
  );
}

function AddKnownDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [code, setCode] = useState<string | undefined>(undefined);
  const [picking, setPicking] = useState(false);
  const [level, setLevel] = useState(CEFR_LEVELS.indexOf("B1"));
  const [recency, setRecency] = useState<Recency>("active");
  const [heritage, setHeritage] = useState(false);
  const done = () => {
    setCode(undefined);
    setPicking(false);
    setHeritage(false);
    onClose();
  };
  return (
    <>
      <Dialog
        open={open && !picking}
        onClose={done}
        title="Add a language you know"
        close={closeIcon}
        foot={
          <>
            <Button onClick={done}>Cancel</Button>
            <Button
              kind="main"
              off={code === undefined}
              onClick={() => {
                if (code === undefined) return;
                addKnown({
                  code,
                  proficiency: CEFR_LEVELS[level] as CefrLevel,
                  recency,
                  ...(heritage ? { heritage: true } : {}),
                });
                done();
              }}
            >
              Add
            </Button>
          </>
        }
      >
        <List label="Language to add">
          <Row
            title="Language"
            value={code ? languageLabel(code) : "Choose"}
            onClick={() => setPicking(true)}
          />
        </List>
        <Stepper
          label="Proficiency (CEFR)"
          value={level}
          onChange={setLevel}
          min={0}
          max={CEFR_LEVELS.length - 1}
          format={(i) => CEFR_LEVELS[i] ?? ""}
        />
        <Choice
          label="Recency"
          options={RECENCY.map((r) => ({ value: r, label: r }))}
          value={recency}
          onChange={setRecency}
        />
        <Switch
          label="Heritage language"
          detail="Spoken in your family or community while growing up"
          on={heritage}
          onChange={setHeritage}
        />
        <p className="hint">
          Heritage background is sensitive: it stays on this device and is
          excluded from any sync by the field allowlist.
        </p>
      </Dialog>
      <LanguageDialog
        title="Which language?"
        open={open && picking}
        onClose={() => setPicking(false)}
        onPick={setCode}
      />
    </>
  );
}

export function ProfileScreen() {
  const app = useApp();
  const nav = useNavigate();
  const [pickingNative, setPickingNative] = useState(false);
  const [adding, setAdding] = useState(false);
  return (
    <Card>
      <h2>Who is learning?</h2>
      <p className="hint">
        The plan is merged from typed transfer cells for your language
        background. Target: English.
      </p>
      <List label="Your languages">
        <Row
          title="Native language"
          value={languageLabel(app.draftNative)}
          onClick={() => setPickingNative(true)}
        />
        {app.draftKnown.map((k, i) => (
          <Row
            key={k.code}
            title={languageLabel(k.code)}
            detail={`${k.proficiency} \u00b7 ${k.recency}${k.heritage ? " \u00b7 heritage" : ""}`}
            value="Remove"
            onClick={() => removeKnown(i)}
          />
        ))}
      </List>
      <div className="row">
        <Button onClick={() => setAdding(true)}>Add a language you know</Button>
      </div>
      {app.planProblems.map((p) => (
        <Notice key={p} tone="wrong">
          {p}
        </Notice>
      ))}
      <div className="row">
        <Button
          kind="main"
          onClick={() => {
            if (createProfile()) nav("/onboarding");
          }}
        >
          Build my plan
        </Button>
      </div>
      <LanguageDialog
        title="Native language"
        open={pickingNative}
        onClose={() => setPickingNative(false)}
        onPick={setDraftNative}
      />
      <AddKnownDialog open={adding} onClose={() => setAdding(false)} />
    </Card>
  );
}
