import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import type { SignedInMe } from "../../../account/contracts";
import {
  JOIN_STUDY,
  joinApplicationSchema,
  joinRoles,
  learnerAges,
  mayAgree,
  researchConsent,
  type JoinApplication,
  type JoinRole,
  type LearnerAge,
} from "../../../research/join-terms";
import {
  pilotBands,
  pilotPlaces,
  pilotSettings,
  pilotTests,
  OUTSIDE_US,
} from "../../../research/pilot";
import { pilotPage as page } from "../../../research/report";
import { authReturn } from "../../app/auth-links";
import { AppError } from "../../lib/AppError";
import { CAMPAIGN_NAMES } from "../../../analytics/campaign-names";
import type {
  RESEARCH_JOIN_QUESTIONS,
  RESEARCH_JOIN_STEPS,
} from "../../../analytics/events";
import { track } from "../../lib/analytics";
import { measurementOptOut } from "../../lib/funded-entry";
import { arrivalLabels } from "../../lib/program-choice";
import { meOptions } from "../../lib/query";
import { SignedOutLanding } from "../../lib/SignedOutLanding";
import { forSession, useSession, useSessionQuery } from "../../lib/session";
import { Button } from "../../ui/Button";
import { Checkbox } from "../../ui/Checkbox";
import { Chips } from "../../ui/Chips";
import { Form } from "../../ui/Form";
import { Reveal } from "../../ui/Reveal";
import { Segmented } from "../../ui/Segmented";
import { TextField } from "../../ui/TextField";
import { joinStudy } from "./api";
import { joinedDestination } from "./destination";
import { Choice, Group, options } from "./FormParts";
import {
  dropApplication,
  heldApplication,
  holdApplication,
} from "./join-draft";
import { ResearchFrame } from "./ResearchFrame";
import styles from "./Pilot.module.css";

/** `/research/pilot`: the way into the AMP study (docs/research-join.md).
 * The application starts on the first screen: the title, one line, then one
 * card that holds the step the person is at: the application; once signed
 * in (the existing sign-up and confirmation), the data-sharing choice; once
 * joined, the way to practice; with every place taken, that, and the way
 * to the account's own AMP. What the study is and what taking part means
 * follow the card, under it on a phone and a tablet, beside it on a wide
 * screen, and in that order for a keyboard and a screen reader. The words
 * live in `src/research/report.ts` (`pilotPage`) and the sharing words in
 * `src/research/join-terms.ts`. */
export function PilotScreen() {
  return (
    <ResearchFrame>
      <SignedOutLanding />
      <div className={styles.column}>
        <div className={styles.intro}>
          <h1 className={styles.title}>{page.title}</h1>
          <p className={styles.lede}>{page.lead}</p>
        </div>

        <JoinCard />

        <section className={styles.section} aria-labelledby="pilot-exchange">
          <h2 id="pilot-exchange">{page.exchange.heading}</h2>
          <p>{page.about}</p>
          <p className={styles.status}>
            {page.status} <Link to="/research">The research behind AMP</Link>
          </p>
          {[page.exchange.receive, page.exchange.provide].map((side) => (
            <div key={side.label} className={styles.side}>
              <h3>{side.label}</h3>
              <ul>
                {side.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
          <div className={styles.side}>
            <h3>{page.places.heading}</h3>
            {page.places.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
          <p className={styles.status}>
            For a whole school or district,{" "}
            <Link to="/schools/study">join the study</Link>.
          </p>
        </section>
      </div>
    </ResearchFrame>
  );
}

type JoinQuestion = (typeof RESEARCH_JOIN_QUESTIONS)[number];
/** A step of joining, with the ad campaign this tab arrived from: a known
 * campaign only, and none under a privacy opt-out (GPC). A `stop` names the
 * question it stopped at, never an answer. */
function trackJoin(
  step: (typeof RESEARCH_JOIN_STEPS)[number],
  question?: JoinQuestion,
) {
  const campaign = measurementOptOut()
    ? undefined
    : CAMPAIGN_NAMES.find((name) => name === arrivalLabels().utm_campaign);
  track("research_join", {
    step,
    ...(question ? { question } : {}),
    ...(campaign ? { campaign } : {}),
  });
}

/** Which step the card shows: the application, the sharing choice (signed
 * in, with an application in hand), joined (sharing now), or full (the
 * choice was sent and every place is taken). While a signed in account is
 * still being read, the card keeps its place, empty. */
function JoinCard() {
  // A screen anyone may open: signed out, nothing is asked of the API.
  const sessionQuery = useSessionQuery();
  const session = sessionQuery.data ?? null;
  const me = useQuery(forSession(session, meOptions));
  const account = me.data?.signedIn ? me.data : null;
  const [application, setApplication] = useState<JoinApplication | null>(
    heldApplication,
  );
  // Joined here: the sharing step stays until the page has moved on, so
  // "You're in the study" never flashes on the way to practice.
  const [joining, setJoining] = useState(false);
  // The server's answer to this visit's join: every place is taken.
  const [full, setFull] = useState(false);
  const reading =
    sessionQuery.isPending || (!!session && !account && !me.error);
  const step = reading
    ? "reading"
    : joining && account && application
      ? "agree"
      : account?.research?.sharing
        ? "joined"
        : full && account && application
          ? "full"
          : account && application
            ? "agree"
            : "apply";
  const card = useRef<HTMLElement>(null);
  // Arriving back from sign-up, or sending the application while signed in:
  // the choice is where the person is looking, its heading at the top.
  const reached = useRef(false);
  useEffect(() => {
    if (step !== "agree" || reached.current) return;
    reached.current = true;
    trackJoin("account");
    card.current?.scrollIntoView({ block: "start" });
  }, [step]);
  return (
    <section
      ref={card}
      className={styles.card}
      aria-labelledby="pilot-join"
      aria-busy={reading || undefined}
      data-join-step={step}
    >
      {step === "reading" ? (
        <div className={`amp-skeleton ${styles.reading}`} />
      ) : step === "joined" ? (
        <Joined account={account!} />
      ) : step === "full" ? (
        <Full account={account!} />
      ) : step === "agree" ? (
        <Agree
          account={account!}
          application={application!}
          onJoining={setJoining}
          onFull={() => setFull(true)}
        />
      ) : (
        <>
          <h2 id="pilot-join">{page.form.heading}</h2>
          <ApplicationForm
            initial={application}
            signedIn={!!account}
            onSent={setApplication}
          />
          <p className={styles.privacy}>{page.form.privacy}</p>
        </>
      )}
    </section>
  );
}

function Joined({ account }: { account: SignedInMe }) {
  const session = useSession();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  return (
    <div className={styles.sent} data-join-done="">
      <h2 id="pilot-join">{page.form.joined}</h2>
      <div className={styles.send}>
        <Button
          variant="primary"
          aria-busy={busy || undefined}
          onClick={() => {
            setBusy(true);
            void import("../home/destination")
              .then(({ homeDestination }) => homeDestination(session, account))
              .then((href) => navigate({ href }))
              .catch((error: unknown) => {
                console.error(
                  "Practice didn’t open from the study page",
                  error,
                );
                setBusy(false);
              });
          }}
        >
          Go to practice
        </Button>
      </div>
    </div>
  );
}

/** Every place is taken (docs/research-join.md, "Places"): said once, with
 * the one action that works for every account, new or returning: its own
 * AMP, where `/` would take it. The application stays in this browser, so
 * the choice can be sent again another day. The choice's card was taller
 * and its button was at its foot: the answer takes the top of the screen and
 * the focus, so it is seen and read where the button was pressed. */
function Full({ account }: { account: SignedInMe }) {
  const session = useSession();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const shown = useRef<HTMLDivElement>(null);
  useEffect(() => {
    shown.current?.closest("section")?.scrollIntoView({ block: "start" });
    shown.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div ref={shown} tabIndex={-1} className={styles.sent} data-join-full="">
      <h2 id="pilot-join">{page.form.full.heading}</h2>
      <p>{page.form.full.body}</p>
      <div className={styles.send}>
        <Button
          variant="primary"
          aria-busy={busy || undefined}
          onClick={() => {
            setBusy(true);
            void import("../home/destination")
              .then(({ homeDestination }) => homeDestination(session, account))
              .then((href) => navigate({ href }))
              .catch((error: unknown) => {
                console.error("AMP didn’t open from the study page", error);
                setBusy(false);
              });
          }}
        >
          {page.form.full.action}
        </Button>
      </div>
    </div>
  );
}

/** The data-sharing choice: the words, one unticked box, one button. The
 * box is the choice; nothing is shared or granted until it is ticked and
 * sent. */
function Agree({
  account,
  application,
  onJoining,
  onFull,
}: {
  account: SignedInMe;
  application: JoinApplication;
  onJoining: (joining: boolean) => void;
  /** Sent, and every place is taken. */
  onFull: () => void;
}) {
  const session = useSession();
  const navigate = useNavigate();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  async function join() {
    if (busy || !agreed) return;
    setBusy(true);
    setFailure("");
    onJoining(true);
    try {
      const answer = await joinStudy(session, {
        application,
        consent: { version: researchConsent.version, agreed: true },
      });
      if ("full" in answer) {
        // Not joined: the card says so, with the free start.
        onFull();
        onJoining(false);
        return;
      }
      trackJoin("agree");
      dropApplication();
      const fresh = await import("../../lib/query").then(({ queryClient }) =>
        queryClient.getQueryData(meOptions(session).queryKey),
      );
      const me = fresh?.signedIn ? fresh : account;
      await navigate({
        href: await joinedDestination(session, me, application.role),
      });
    } catch (error) {
      console.error("Joining the study didn’t finish", error);
      setFailure(
        error instanceof AppError
          ? error.message
          : "That didn’t go through. Try again.",
      );
      setBusy(false);
      // Joined but not moved on: the joined card's "Go to practice".
      onJoining(false);
    }
  }
  return (
    <div className={styles.agree} data-join-agree="">
      <h2 id="pilot-join">{researchConsent.heading}</h2>
      <div
        className={styles.words}
        data-consent-version={researchConsent.version}
      >
        {researchConsent.paragraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
      <Checkbox checked={agreed} onChange={setAgreed} disabled={busy}>
        {researchConsent.agree}
      </Checkbox>
      <div className={styles.send}>
        <Button
          variant="primary"
          disabled={!agreed || busy}
          data-waiting={(!agreed && !busy) || undefined}
          aria-busy={busy || undefined}
          onClick={() => void join()}
        >
          {researchConsent.action}
        </Button>
        <p className={styles.failure} role="alert">
          {failure}
        </p>
      </div>
    </div>
  );
}

type Field = "role" | "age" | "learners" | "bands" | "setting" | "place";
/** The questions after "I am", in the order they are asked, as a `stop`
 * names them. */
const QUESTIONS: readonly (readonly [Field, JoinQuestion])[] = [
  ["age", "age"],
  ["learners", "learners"],
  ["bands", "grades"],
  ["setting", "setting"],
  ["place", "state"],
];
type Band = keyof typeof pilotBands;
type Test = keyof typeof pilotTests;
/** The states by name, with outside the US last. */
const places = Object.entries(pilotPlaces)
  .filter(([code]) => code !== OUTSIDE_US)
  .sort(([, a], [, b]) => a.localeCompare(b))
  .concat([[OUTSIDE_US, pilotPlaces[OUTSIDE_US]!]]);

/** The application. Sent, it is held in this browser and the person goes on
 * to the account step: signed out, the existing sign-up, which comes back
 * here; signed in, the sharing choice in this card. A learner under 18, or
 * who gives no age, is sent to a parent and can't go on.
 *
 * It asks one thing at a time (docs/research-join.md, "The page"): "I am"
 * alone, then the questions that answer needs, in its words, opening under
 * it. A learner gives their age next; only an adult learner is asked more.
 * A question not asked yet, or no longer asked, is folded away with its
 * answer kept (ui/Reveal), so changing "I am" keeps every answer that still
 * applies, and nothing above what was just answered moves. */
function ApplicationForm({
  initial,
  signedIn,
  onSent,
}: {
  initial: JoinApplication | null;
  signedIn: boolean;
  onSent: (application: JoinApplication) => void;
}) {
  const navigate = useNavigate();
  const [role, setRole] = useState<JoinRole | null>(initial?.role ?? null);
  const [age, setAge] = useState<LearnerAge | null>(initial?.age ?? null);
  const [learners, setLearners] = useState(
    initial && initial.role !== "learner" ? String(initial.learners) : "",
  );
  const [bands, setBands] = useState<Band[]>(
    (initial?.bands as Band[] | undefined) ?? [],
  );
  const [setting, setSetting] = useState<string>(initial?.setting ?? "");
  const [place, setPlace] = useState(initial?.place ?? "");
  const [tests, setTests] = useState<Test[]>(
    (initial?.tests as Test[] | undefined) ?? [],
  );
  const [source, setSource] = useState(initial?.source ?? "");
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const started = useRef(false);
  const touched = () => {
    if (started.current) return;
    started.current = true;
    trackJoin("start");
  };
  const form = useRef<HTMLFormElement>(null);
  const learner = role === "learner";
  /** A parent or an educator: they answer for their children or students. */
  const adult = role !== null && !learner;
  const minor = learner && age !== null && !mayAgree("learner", age);
  /** The questions every applicant who may go on answers. */
  const rest = adult || (learner && age !== null && !minor);
  useEffect(() => {
    if (minor) trackJoin("ask-parent");
  }, [minor]);

  const count = learner ? 1 : Number(learners.replace(/[,\s]/g, ""));
  const missing: Partial<Record<Field, string>> = {};
  if (!role) missing.role = "Choose one.";
  if (learner && !age) missing.age = "Choose one.";
  if (!learner && !(Number.isInteger(count) && count > 0 && count <= 100_000))
    missing.learners = "Enter a number, like 2.";
  if (!learner && !bands.length) missing.bands = "Choose at least one.";
  if (!setting) missing.setting = "Choose one.";
  if (!place) missing.place = "Choose one.";
  /** Continue waits faintly until every required answer is in. */
  const waiting = Object.keys(missing).length > 0;

  // Where a started application is left, once per question. Under 18, the
  // page sends them to a parent and says nothing more.
  const sent = useRef(false);
  const stoppedAt = useRef<JoinQuestion | null>(null);
  const at: JoinQuestion | null =
    !role || minor
      ? null
      : (QUESTIONS.find(([field]) => missing[field])?.[1] ?? "continue");
  useEffect(() => {
    stoppedAt.current = at;
  }, [at]);
  useEffect(() => {
    let told: JoinQuestion | null = null;
    const left = () => {
      const question = stoppedAt.current;
      if (!started.current || sent.current || !question || question === told)
        return;
      told = question;
      trackJoin("stop", question);
    };
    const hidden = () => {
      if (document.visibilityState === "hidden") left();
    };
    // Capture: before the event queue's own last send (lib/analytics.ts).
    window.addEventListener("pagehide", left, true);
    document.addEventListener("visibilitychange", hidden, true);
    return () => {
      window.removeEventListener("pagehide", left, true);
      document.removeEventListener("visibilitychange", hidden, true);
      left();
    };
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    setErrors(missing);
    if (waiting) {
      // Asked early: each missing answer says so in its own line, and the
      // first of them takes the focus, in view.
      requestAnimationFrame(() => {
        const first = form.current?.querySelector(
          '[data-field-error], [aria-invalid="true"]',
        );
        const control = first?.matches("input")
          ? first
          : first?.querySelector<HTMLElement>(
              'input, button:not([tabindex="-1"])',
            );
        (control as HTMLElement | null | undefined)?.focus();
      });
      return;
    }
    if (!role || minor) return;
    const parsed = joinApplicationSchema.safeParse({
      role,
      ...(learner ? { age } : {}),
      learners: count,
      bands: learner ? [] : bands,
      setting,
      place,
      tests,
      ...(source.trim() ? { source: source.trim() } : {}),
    });
    if (!parsed.success) {
      console.error("The study application didn’t validate", parsed.error);
      setErrors({ role: "Check the answers above." });
      return;
    }
    const application = parsed.data as JoinApplication;
    holdApplication(application);
    sent.current = true;
    trackJoin("apply");
    if (signedIn) onSent(application);
    else void navigate(authReturn("sign-up", "research"));
  }

  const counted =
    role === "educator" ? "How many students" : "How many children";
  const whose = learner ? "you" : "they";
  return (
    <Form
      ref={form}
      className={styles.form}
      onSubmit={submit}
      onChange={touched}
      data-join-study={JOIN_STUDY}
    >
      <div className={styles.fields}>
        <Group label="I am" error={errors.role}>
          <Segmented
            label="I am"
            options={options(joinRoles)}
            compact
            value={role}
            onChange={(value) => {
              touched();
              setRole(value);
            }}
          />
        </Group>
      </div>
      <Reveal open={learner}>
        <div className={styles.fields}>
          <Group label="Your age" error={errors.age}>
            <Segmented
              label="Your age"
              options={options(learnerAges)}
              compact
              value={age}
              onChange={setAge}
            />
          </Group>
        </div>
      </Reveal>
      <Reveal open={minor}>
        <div className={styles.fields}>
          {/* Under 18, or no age: a parent applies. Nothing else is asked. */}
          <p
            className={styles.minor}
            role="status"
            data-join-minor={minor ? "" : undefined}
          >
            {minor ? page.form.minor : ""}
          </p>
        </div>
      </Reveal>
      <Reveal open={adult}>
        <div className={styles.fields}>
          <TextField
            label={counted}
            inputMode="numeric"
            placeholder="e.g. 2"
            value={learners}
            onChange={(event) => setLearners(event.target.value)}
            maxLength={7}
            error={errors.learners}
          />
          <Group label="Grades" error={errors.bands}>
            <Chips
              label="Grades"
              options={options(pilotBands)}
              value={bands}
              onChange={setBands}
            />
          </Group>
        </div>
      </Reveal>
      <Reveal open={rest}>
        <div className={styles.fields}>
          <Choice
            label={`Where ${whose} learn math`}
            value={setting}
            onValueChange={setSetting}
            error={errors.setting}
          >
            {options(pilotSettings).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Choice>
          <Choice
            label="State"
            value={place}
            onValueChange={setPlace}
            error={errors.place}
          >
            {places.map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </Choice>
          <Group label={`Math tests ${whose} already take (optional)`}>
            <Chips
              label={`Math tests ${whose} already take`}
              options={options(pilotTests)}
              value={tests}
              onChange={setTests}
            />
          </Group>
          <TextField
            label="How you heard about the study (optional)"
            value={source}
            onChange={(event) => setSource(event.target.value)}
            maxLength={300}
          />
          <div className={styles.send}>
            <Button
              type="submit"
              variant="primary"
              // Until every required answer is in it waits faintly in its
              // place; pressed early, it says what's missing at each field.
              data-waiting={waiting || undefined}
            >
              Continue
            </Button>
            {!signedIn && <p className={styles.next}>{page.form.next}</p>}
          </div>
        </div>
      </Reveal>
    </Form>
  );
}
