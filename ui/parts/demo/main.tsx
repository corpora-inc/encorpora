import { useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import "../src/styles/index.css";
import "../src/themes/amp.css";
import "../src/themes/command.css";
import "./demo.css";
import { Rows } from "./rows.tsx";
import { AppShell, Button, Composer, Conversation, Dialog, Sheet, Stepper, TextField, Toast, Turn, watchViewport } from "../src/index.ts";

// One small page for each part, and every rule of ../check judges each (screens.json):
//   shell.html     the shell: a bar, a long talk, buttons on the bottom edge
//   composer.html  the shell with a composer in its foot
//   sheet.html     the same, and a sheet with a field of its own
//   controls.html  a form: fields with their line for what is wrong, a stepper, buttons, a message
//   rows.html      rows, a switch, a choice of a few, a notice, a place with nothing in it (rows.tsx)
//   dialog.html    a dialog with a field, alone and opened from a modal sheet
//   conversation.html  a talk over a page that is scrolled and half filled in; ?page: a talk that is a screen of its own
// ?theme=command shows Corpora Command's look; without it, AMP's. ?beside keeps a narrow sheet from being modal: the page beside it is in use.
const part = /(\w+)\.html$/.exec(location.pathname)?.[1] ?? "sheet";
const theme = new URLSearchParams(location.search).get("theme") === "command" ? "command" : "amp";
document.documentElement.dataset["uiTheme"] = theme;
watchViewport();

const CHIPS = ["Go on", "More", "Example", "Quiz me"];

function Demo() {
  const [said, setSaid] = useState(() => Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of a talk that is longer than the screen.`));
  const [text, setText] = useState(() => sessionStorage.getItem("ui.draft") ?? "");
  const [working, setWorking] = useState(false), [stopped, setStopped] = useState(0);
  const [open, setOpen] = useState(false), [question, setQuestion] = useState(""), [answers, setAnswers] = useState<string[]>([]);
  const write = (t: string) => {
    setText(t);
    if (t) sessionStorage.setItem("ui.draft", t);
    else sessionStorage.removeItem("ui.draft");
  };
  const narrow = matchMedia("(max-width: 68.74em)").matches, beside = new URLSearchParams(location.search).has("beside");
  const chips = <div className="chips">{CHIPS.map((c) => <button key={c} type="button" className="plain" onClick={() => setSaid((all) => [...all, `[${c}]`])}>{c}</button>)}</div>;
  return (
    <AppShell label="The talk" className={part === "sheet" ? "app sheet-page" : "app"} classes={{ main: "screen", column: "column", scroll: "talk", foot: "foot" }}
      top={
        <header className="bar">
          <h1>{part === "shell" ? "The shell" : part === "composer" ? "The composer" : "The sheet"}</h1>
          {part === "sheet" && <button type="button" id="open" className="plain" onClick={() => setOpen(true)}>Ask</button>}
        </header>
      }
      foot={
        <>
          {chips}
          {part !== "shell" && (
            <Composer label="Say something" placeholder="Ask anything" value={text} onChange={write} name="Send" buttonClass="primary" button={(stops) => (stops ? "Stop" : "Send")}
              onSend={() => {
                setSaid((all) => [...all, `You: ${text.trim()}`]);
                write("");
                setWorking(true);
                setTimeout(() => setWorking(false), 1500);
              }}
              onStop={working ? () => {
                setWorking(false);
                setStopped((n) => n + 1);
              } : undefined} />
          )}
          <output id="stopped" hidden>{stopped}</output>
        </>
      }
      beside={open && (
        <Sheet title="Ask the manual" onClose={() => setOpen(false)} narrow={narrow} modal={narrow && !beside} className={narrow ? "sheet" : "sheet panel"} classes={{ head: "sheet-part", lead: "sheet-part", body: "sheet-part", close: "close" }}
          lead={<Composer first rows={2} label="Your question" placeholder="Your question" value={question} onChange={setQuestion} buttonClass="primary" button={() => "Ask"}
            onSend={() => {
              setAnswers((all) => [...all, `An answer to: ${question.trim()}. `.repeat(40)]);
              setQuestion("");
            }} />}>
          {/* biome-ignore lint/suspicious/noArrayIndexKey: answers are only ever added at the end */}
          <div id="answers" aria-live="polite">{answers.map((a, i) => <p key={i}>{a}</p>)}</div>
        </Sheet>
      )}>
      {/* biome-ignore lint/suspicious/noArrayIndexKey: lines are only ever added at the end */}
      {said.map((s, i) => <p key={i} className={s.startsWith("You: ") ? "msg mine" : "msg"}>{s}</p>)}
    </AppShell>
  );
}

/** A form: what is wrong is said under its field and moves nothing; what was done is said in a message above the bar. */
function Controls() {
  const [sign, setSign] = useState(""), [band, setBand] = useState(""), [power, setPower] = useState(25);
  const [wrong, setWrong] = useState(""), [busy, setBusy] = useState(false), [said, setSaid] = useState<{ text: string; tone: "alert" | "status" }>({ text: "", tone: "status" });
  const [saves, setSaves] = useState(0);
  const save = () => {
    if (busy) return; // the keyboard's own key runs this too: one save at a time
    if (!sign.trim()) {
      setWrong("Enter a call sign.");
      return;
    }
    setWrong("");
    setBusy(true);
    setSaves((n) => n + 1);
    setTimeout(() => {
      setBusy(false);
      setSaid({ text: "Saved.", tone: "status" });
    }, 400);
  };
  return (
    <AppShell label="The form" className="app" classes={{ main: "screen", column: "column", scroll: "talk form", foot: "foot" }}
      top={<header className="bar"><h1>The controls</h1></header>}
      foot={<Button kind="main" id="save" busy={busy} onClick={save}>Save</Button>}
      beside={<Toast message={said.text} tone={said.tone} onDismiss={() => setSaid((was) => ({ ...was, text: "" }))} />}>
      <TextField label="Call sign" hint="As on the licence." value={sign} onChange={setSign} error={wrong} autoCapitalize="characters" autoComplete="off" enterKeyHint="done" onEnter={save} />
      <TextField label="Frequency" hint="In MHz." value={band} onChange={setBand} inputMode="decimal" autoComplete="off" enterKeyHint="done" onEnter={save} />
      <Stepper label="Power" value={power} onChange={setPower} min={5} max={100} step={5} format={(n) => `${n} W`} />
      <div className="row">
        <Button id="check" onClick={() => setSaid({ text: "The radio did not answer.", tone: "alert" })}>Check</Button>
        <Button kind="quiet" id="clear" off={!sign && !band} onClick={() => {
          setSign("");
          setBand("");
          setWrong("");
        }}>Clear</Button>
      </div>
      <output id="saves" hidden>{saves}</output>
    </AppShell>
  );
}

/** A dialog with a field, opened from the bar; and one opened from a modal sheet, which it stands over. */
function Dialogs() {
  const [name, setName] = useState("Notes"), [draft, setDraft] = useState(""), [wrong, setWrong] = useState("");
  const [open, setOpen] = useState(false), [sheet, setSheet] = useState(false), [sure, setSure] = useState(false), [why, setWhy] = useState(false), [answers, setAnswers] = useState(3), [said, setSaid] = useState("");
  const rename = () => {
    if (!draft.trim()) {
      setWrong("Give it a name.");
      return;
    }
    setName(draft.trim());
    setOpen(false);
    setSaid("Renamed.");
  };
  return (
    <AppShell label="The notes" className="app" classes={{ main: "screen", column: "column", scroll: "talk", foot: "foot" }}
      top={
        <header className="bar">
          <h1 id="name">{name}</h1>
          <Button id="open" onClick={() => {
            setDraft("");
            setWrong("");
            setOpen(true);
          }}>Rename</Button>
        </header>
      }
      foot={<Button kind="main" id="ask" onClick={() => setSheet(true)}>Answers</Button>}
      beside={
        <>
          {sheet && (
            <Sheet title="Answers" onClose={() => setSheet(false)} narrow modal className="sheet" classes={{ head: "sheet-part", body: "sheet-part", close: "close" }}>
              <p id="count" tabIndex={-1}>{answers} answers kept.</p>
              <Button id="clear" off={answers === 0} onClick={() => setSure(true)}>Clear all</Button>
            </Sheet>
          )}
          <Toast message={said} tone="status" onDismiss={() => setSaid("")} />
        </>
      }>
      {Array.from({ length: 30 }, (_, i) => `Note ${i + 1}. A line of a page that is longer than the screen.`).map((s) => <p key={s} className="msg">{s}</p>)}
      <Dialog open={open} onClose={() => setOpen(false)} title="Rename the notes"
        foot={
          <>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button kind="main" id="rename" onClick={rename}>Rename</Button>
          </>
        }>
        <TextField first label="Name" value={draft} onChange={setDraft} error={wrong} autoComplete="off" enterKeyHint="done" onEnter={rename} />
      </Dialog>
      {/* A question its two buttons answer: no closing button, and a stray touch outside it answers nothing. Escape is Keep them. */}
      <Dialog open={sure} onClose={() => setSure(false)} title="Clear all the answers?" close={null} held marks={{ "data-demo-ask": "clear" }}
        foot={
          <>
            {/* The page sends the focus on itself once the dialog has closed, to the line that says what is kept: the dialog leaves it there. */}
            <Button id="keep" onClick={() => {
              flushSync(() => setSure(false));
              document.getElementById("count")?.focus();
            }}>Keep them</Button>
            <Button kind="main" id="sure" onClick={() => {
              setAnswers(0);
              setSure(false);
            }}>Clear</Button>
          </>
        }>
        <p>They cannot be brought back.</p>
        <Button id="why" onClick={() => setWhy(true)}>Why not?</Button>
        {/* A dialog opened from inside a dialog: when it closes, the focus goes back to the button that opened it. */}
        <Dialog open={why} onClose={() => setWhy(false)} title="Why not?" marks={{ "data-demo-ask": "why" }}>
          <p>Nothing is kept of an answer once it is cleared.</p>
        </Dialog>
      </Dialog>
    </AppShell>
  );
}

type Said = { id: number; asked: string; sentences: string[]; state: "waiting" | "coming" | "done" | "stopped" | "failed" };
const SENTENCES = ["An adult has 206 bones.", "The skull and the ribs protect the brain, the heart and the lungs.", "Most bones meet others at joints, and it is there that the body moves.", "Red marrow, inside some of the flat bones, makes the cells of the blood."];
const PAGE = ["The bones give the body its shape and give the muscles something to pull on.", "A baby is born with more than an adult has: some grow together in the first years.", "The thigh bone is the longest of them, and the stirrup, in the ear, the smallest.", "Cartilage covers the ends of bones where they meet, and ligaments hold them to each other.", "A bone is living tissue: it mends when it breaks, and thickens where it is loaded."];
/** A talk over a page. An answer comes sentence by sentence; "fail" in a question makes it fail; a long one is asked for with "long". */
function Talks() {
  const own = new URLSearchParams(location.search).has("page");
  const [open, setOpen] = useState(own), [said, setSaid] = useState<Said[]>([]), [text, setText] = useState(""), [source, setSource] = useState<number | null>(null), [note, setNote] = useState("");
  const put = (id: number, part: (was: Said) => Partial<Said>) => setSaid((all) => all.map((s) => (s.id === id ? { ...s, ...part(s) } : s)));
  const ask = (question: string) => {
    const id = Date.now(), all = question.includes("long") ? Array.from({ length: 8 }, () => SENTENCES).flat() : SENTENCES;
    setSaid((was) => [...was, { id, asked: question, sentences: [], state: "waiting" }]);
    setText("");
    if (question.includes("fail")) setTimeout(() => put(id, () => ({ state: "failed" })), 500);
    else for (const [i, s] of all.entries()) setTimeout(() => put(id, (was) => (was.state === "stopped" ? {} : { sentences: [...was.sentences, s], state: i === all.length - 1 ? "done" : "coming" })), 500 + i * 120);
  };
  const last = said[said.length - 1], busy = last?.state === "waiting" || last?.state === "coming";
  const talk = open && (
    <Conversation title="The atlas" detail="Fourth edition, 2024" over={!own} leaves={own ? "back" : "close"} onLeave={() => setOpen(own)} newest={last?.id} first={!last}
      empty={<ul className="starts">{["How many bones are there?", "Which bones protect the heart?", "Where is blood made?"].map((q) => <li key={q}><button type="button" onClick={() => ask(q)}>{q}</button></li>)}</ul>}
      quick={own && <div className="chips">{CHIPS.map((c) => <button key={c} type="button" className="plain" onClick={() => ask(c)}>{c}</button>)}</div>}
      composer={{ label: "Your question", placeholder: last ? "Ask a follow-up" : "Ask the atlas", value: text, onChange: setText, onSend: () => ask(text.trim()), onStop: busy ? () => put(last.id, () => ({ state: "stopped" })) : undefined, name: "Send", buttonClass: "primary", button: (stops) => (stops ? "\u25a0" : "\u2191") }}
      aside={source === null ? null : { title: "The skeleton", detail: "p. 12", key: String(source), onClose: () => setSource(null), children: <><p><mark>{SENTENCES[source % 4]}</mark> {PAGE[0]}</p>{PAGE.slice(1).map((x) => <p key={x}>{x}</p>)}<p><button type="button" className="plain">Open the page</button></p></> }}>
      {said.map((s) => (
        <Turn key={s.id} said={s.asked} label={`You asked: ${s.asked}`} state={s.state} why={s.state === "failed" ? "No answer came." : "Stopped."} onRetry={() => {
            setSaid((was) => was.filter((x) => x.id !== s.id));
            ask(s.asked.replace("fail", "work"));
          }} foot="Written by a model">
          {/* biome-ignore lint/suspicious/noArrayIndexKey: sentences are only ever added at the end */}
          {s.sentences.map((x, i) => <p key={i} className="sentence">{x} <button type="button" className="cite" aria-expanded={source === i} onClick={() => setSource(source === i ? null : i)}>p. 12</button></p>)}
        </Turn>
      ))}
    </Conversation>
  );
  if (own) return <div data-ui="shell">{talk}</div>;
  return (
    <AppShell label="The page" className="app" classes={{ main: "screen", column: "column", scroll: "talk form", foot: "foot" }} beside={talk}
      top={<header className="bar"><h1>A page</h1><Button id="open" onClick={() => setOpen(true)}>Ask</Button></header>} foot={<Button kind="main">Go on</Button>}>
      {Array.from({ length: 20 }, (_, i) => `Line ${i + 1} of a page that is longer than the screen.`).map((s) => <p key={s} className="msg">{s}</p>)}
      <TextField label="Half written" value={note} onChange={setNote} autoComplete="off" />
      {Array.from({ length: 10 }, (_, i) => `Line ${i + 21} of the same page.`).map((s) => <p key={s} className="msg">{s}</p>)}
    </AppShell>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(part === "rows" ? <Rows /> : part === "controls" ? <Controls /> : part === "dialog" ? <Dialogs /> : part === "conversation" ? <Talks /> : <Demo />);
