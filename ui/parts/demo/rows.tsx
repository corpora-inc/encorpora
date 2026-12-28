import { useState } from "react";
import { AppShell, Button, Choice, Empty, Icon, List, Notice, Row, Switch } from "../src/index.ts";

type Drawing = { className?: string; "aria-hidden"?: boolean };
// Two of the set's own drawings (Lucide), so the demo needs no package.
// biome-ignore lint/a11y/noSvgWithoutTitle: a sign beside its words
const Book = (p: Drawing) => <svg {...p} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round"><path d="M12 7v14" /><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" /></svg>;
// biome-ignore lint/a11y/noSvgWithoutTitle: a sign beside its words
const Warning = (p: Drawing) => <svg {...p} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" /><path d="M12 9v4" /><path d="M12 17h.01" /></svg>;

const CHAPTERS = [
  { title: "Anatomy and physiology", value: "Page 11" },
  { title: "Audience: anyone who inspects, maintains or signs for a crane on a site that is not their own", detail: "A name of two lines is shown whole.", value: "Page 1,208" },
  { title: "Fluid balance", detail: "The body is about 60 percent water. It is held in two places, inside the cells and outside them, and what moves between the two is decided by what is dissolved in each, so a loss from one is soon a loss from the other.", brief: true, value: "Page 63" },
];

/** Rows to choose from, rows that act, a switch, a choice of a few, a notice, and a place with nothing in it. */
export function Rows() {
  const [open, setOpen] = useState(0), [alerts, setAlerts] = useState(true), [size, setSize] = useState<"small" | "medium" | "large">("medium"), [sending, setSending] = useState(false), [notes, setNotes] = useState(0);
  return (
    <AppShell label="Rows" className="app" classes={{ main: "screen", column: "column", scroll: "talk form", foot: "foot" }} top={<header className="bar"><h1>Rows</h1></header>}>
      <List label="Chapters">
        {CHAPTERS.map((c, i) => <Row key={c.title} {...c} sign={i === 0 ? <Icon of={Book} /> : undefined} chosen={open === i} go onClick={() => setOpen(i)} />)}
        <Row title="The whole manual" href="#manual" detail="Opens a page of its own." />
      </List>
      <Notice tone="warning" sign={<Icon of={Warning} />}>Lock out the power before you open the panel.</Notice>
      <div className="settings">
        <Switch label="Reminders" detail="Once a day, when something is due." on={alerts} onChange={setAlerts} />
        <Choice label="Text size" options={[{ value: "small", label: "Small" }, { value: "medium", label: "Medium" }, { value: "large", label: "Large" }]} value={size} onChange={setSize} />
      </div>
      <List label="This device">
        <Row title="Send the record" id="send" busy={sending} value="3 new" onClick={() => {
          setSending(true);
          setTimeout(() => setSending(false), 1500);
        }} />
        <Row title="Clear the record" off onClick={() => undefined} />
        <Row title="Version" value="4.2" />
      </List>
      {notes ? <List label="Notes"><Row title="A new note" /></List> : <Empty title="No notes yet" action={<Button id="note" onClick={() => setNotes(1)}>Write a note</Button>}>What you write about a passage is kept here.</Empty>}
    </AppShell>
  );
}
