import { useState } from "react";
import { FocusDialog } from "../../../PracticeWorkspace";
import { Avatar } from "../../../ui/Avatar";
import { Button } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";
import { Loading } from "../../../ui/Loading";
import { LoadingScreen } from "../../../ui/LoadingScreen";
import { SelectField } from "../../../ui/SelectField";
import { Sheet } from "../../../ui/Sheet";
import { TextField } from "../../../ui/TextField";
import { WorkList } from "../../school/classes/teacher-shared";
import { record } from "../fixtures";
import { Section, SpecimenFrame } from "../Gallery";
import { Backdrop } from "./states";
import styles from "../Design.module.css";

export function OverlaySections() {
  return (
    <Section
      id="overlays"
      title="Sheets and dialogs"
      source={[
        "ui/Sheet.tsx",
        "ui/Dialog.tsx",
        "PracticeWorkspace.tsx (FocusDialog)",
        "ui/scrim.ts",
        "ui/Select.tsx",
      ]}
      note="Three modal surfaces with three styles today; see docs/components.md. However many are open, the page is dimmed once (ui/scrim.ts)."
    >
      <SpecimenFrame specimen="sheet" label="Sheet: detail beside the work" />
      <SpecimenFrame
        specimen="sheet-form"
        label="Sheet with a form and actions"
      />
      <SpecimenFrame specimen="dialog" label="Dialog: a reading sheet" />
      <SpecimenFrame
        specimen="focus-dialog"
        label="Focus dialog (practice's panels)"
      />
      <SpecimenFrame
        specimen="dialog-over-sheet"
        label="A dialog over a sheet: one scrim"
      />
      <SpecimenFrame
        specimen="sheet-loading"
        label="A sheet waiting: the wave in its body's middle"
      />
      <SpecimenFrame specimen="select" label="Selects: a list under the field" />
      <SpecimenFrame specimen="select-sheet" label="Selects in a sheet" />
    </Section>
  );
}

const noop = () => {};

const STATES = [
  "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado",
  "Connecticut", "Delaware", "Florida", "Georgia", "Hawaii", "Idaho",
  "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine",
  "Maryland", "Massachusetts", "Michigan", "Minnesota", "Mississippi",
  "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey",
  "New Mexico", "New York", "North Carolina", "North Dakota", "Ohio",
  "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island", "South Carolina",
  "South Dakota", "Tennessee", "Texas", "Utah", "Vermont", "Virginia",
  "Washington", "West Virginia", "Wisconsin", "Wyoming",
];

/** A picker with its own state, as a form holds one. */
function Pick({
  label,
  initial,
  options,
  disabled = [],
}: {
  label: string;
  initial: string;
  options: [value: string, label: string][];
  /** Choices shown but not available. */
  disabled?: string[];
}) {
  const [value, set] = useState(initial);
  return (
    <SelectField
      label={label}
      value={value}
      onValueChange={set}
    >
      {options.map(([option, words]) => (
        <option
          key={option}
          value={option}
          disabled={disabled.includes(option)}
        >
          {words}
        </option>
      ))}
    </SelectField>
  );
}

/** Every kind of picker a form holds: a short list, a long one, one with a
 * choice not available, and one at the screen's foot. */
function Pickers({ foot = false }: { foot?: boolean }) {
  return (
    <div className={styles.formColumn} style={{ gap: "var(--space-4)" }}>
      <Pick
        label="Minutes a day"
        initial="30"
        options={[
          ["15", "15 minutes"],
          ["30", "30 minutes"],
          ["45", "45 minutes"],
        ]}
      />
      <Pick
        label="State"
        initial="Georgia"
        options={[
          ["", "Choose a state"],
          ...STATES.map((name): [string, string] => [name, name]),
        ]}
      />
      <Pick
        label="Grade band"
        initial="3-5"
        options={[
          ["k-2", "Kindergarten to grade 2"],
          ["3-5", "Grades 3 to 5"],
          ["6-8", "Grades 6 to 8"],
          ["9-12", "High school (coming later)"],
        ]}
        disabled={["9-12"]}
      />
      {foot && (
        <div data-design-foot="" style={{ marginTop: "max(40dvh, 240px)" }}>
          <Pick
            label="How often"
            initial="weekly"
            options={[
              ["daily", "Every day"],
              ["weekly", "Once a week"],
              ["monthly", "Once a month"],
              ["term", "Once a term"],
            ]}
          />
        </div>
      )}
    </div>
  );
}

export const overlaySpecimens = {
  sheet: () => (
    <>
      <Backdrop />
      <Sheet
        open
        onOpenChange={noop}
        title="Ada Okafor"
        description="Grade 4 · Room 4B"
        lead={<Avatar name="Ada Okafor" size="large" />}
      >
        <div data-dense>
          <WorkList work={record.work} />
        </div>
      </Sheet>
    </>
  ),
  "sheet-form": () => (
    <>
      <Backdrop />
      <Sheet open onOpenChange={noop} title="Invite a co-teacher">
        <div className={styles.column}>
          <p className={styles.text}>
            They see this class and can hand a device to a child. They can’t add
            children from other families or buy access.
          </p>
          <TextField
            label="Email"
            defaultValue="sam@example"
            error="Enter an email address with a domain, like name@example.com."
          />
          <Button variant="primary">Send invitation</Button>
        </div>
      </Sheet>
    </>
  ),
  dialog: () => (
    <>
      <Backdrop />
      <Dialog open onOpenChange={noop} title="Where you are">
        <p>
          Dots show estimates; bands show uncertainty. Vertical marks show the
          age reference. Striped bands mark areas not practiced yet.
        </p>
        <p>
          Grades describe each skill’s curriculum placement, not your estimated
          level.
        </p>
      </Dialog>
    </>
  ),
  "dialog-over-sheet": () => (
    <>
      <Backdrop />
      <Sheet open onOpenChange={noop} title="Ada Okafor">
        <div data-dense>
          <WorkList work={record.work} />
        </div>
      </Sheet>
      <Dialog open onOpenChange={noop} title="Remove from this class?">
        <p>
          Ada keeps her practice and progress. A teacher can add her to the
          class again.
        </p>
      </Dialog>
    </>
  ),
  "sheet-loading": () => (
    <>
      <Backdrop />
      <Sheet open onOpenChange={noop} title="Ada Okafor" tall>
        <LoadingScreen overlay />
      </Sheet>
    </>
  ),
  "sheet-wait": () => (
    <>
      <Backdrop />
      <Sheet open onOpenChange={noop} title="School year" tall>
        <Loading>Loading the school year…</Loading>
      </Sheet>
    </>
  ),
  select: () => (
    <main className={styles.backdrop}>
      <h1>Practice plan</h1>
      <Pickers foot />
    </main>
  ),
  "select-sheet": () => (
    <>
      <Backdrop />
      <Sheet open onOpenChange={noop} title="Practice plan">
        <Pickers />
      </Sheet>
    </>
  ),
  "focus-dialog": () => (
    <>
      <Backdrop />
      <FocusDialog title="Hint" close={noop}>
        <p>
          Each tray holds the same number of muffins. What operation joins equal
          groups?
        </p>
      </FocusDialog>
    </>
  ),
};
