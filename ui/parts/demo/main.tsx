import { useState } from "react";
import { createRoot } from "react-dom/client";
import "../src/styles/index.css";
import "../src/themes/amp.css";
import "../src/themes/command.css";
import "./demo.css";
import { AppShell, Composer, Sheet, watchViewport } from "../src/index.ts";

// One small page for each part, and every rule of ../check judges each (screens.json):
//   shell.html     the shell: a bar, a long talk, buttons on the bottom edge
//   composer.html  the shell with a composer in its foot
//   sheet.html     the same, and a sheet with a field of its own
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

const root = document.getElementById("root");
if (root) createRoot(root).render(<Demo />);
