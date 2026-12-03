import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  applicantRoles,
  applyingFor,
  sectors,
  startWhen,
  STUDY_WHY_LIMIT,
  studyBands,
  studyDevices,
  studyLabels as label,
  studyPage as page,
  studyProof,
  studyTests,
  testFrequency,
  weeklyMinutes,
  willingness,
  type StudyField,
} from "../../../research/school-application";
import { stateNames } from "../../us-states";
import { track } from "../../lib/analytics";
import { Button } from "../../ui/Button";
import { Checkbox } from "../../ui/Checkbox";
import { Chips } from "../../ui/Chips";
import { Form } from "../../ui/Form";
import { Honeypot } from "../../ui/Honeypot";
import { Segmented } from "../../ui/Segmented";
import { TextArea, TextField } from "../../ui/TextField";
import { Choice, ErrorLine, Group, options } from "../research/FormParts";
import { PublicFrame } from "../schools/PublicFrame";
import { signInLink } from "../schools/sign-in-link";
import { readAnswers, FIELD_ORDER } from "./answers";
import { sendStudyApplication } from "./api";
import { useStudyDraft, type DraftField, type StudyDraft } from "./draft";
import { useKnownAnswers } from "./known";
import styles from "./Study.module.css";

/** `/schools/study`: a school's or district's application to the AMP study.
 * One centred column: what taking part means, then the application in a
 * card, in short sections. Answers are kept in this browser as they're
 * typed (`draft.ts`); a signed-in teacher or leader finds what AMP knows
 * already filled in (`known.ts`). The words live in
 * `src/research/school-application.ts`, shared with the server. */
export function StudyScreen() {
  return (
    <PublicFrame>
      <main className={styles.main}>
        <div className={styles.intro}>
          <h1 className={styles.title}>{page.title}</h1>
          <p className={styles.lede}>{page.lede}</p>
          <p className={styles.quiet}>
            {page.privacy}{" "}
            <Link to="/schools/trust">How AMP handles student data</Link>
          </p>
        </div>

        <section
          className={styles.exchange}
          aria-label="What taking part means"
        >
          {[page.exchange.receive, page.exchange.provide].map((side) => (
            <div key={side.label} className={styles.side}>
              <h2>{side.label}</h2>
              <ul>
                {side.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
          <p className={styles.proof}>
            {studyProof} <Link to="/research">Read the research</Link>
          </p>
        </section>

        <section className={styles.card} aria-labelledby="study-form">
          <StudyForm />
        </section>
      </main>
    </PublicFrame>
  );
}

/** The states by name. */
const states = Object.entries(stateNames).sort(([, a], [, b]) =>
  a.localeCompare(b),
);

function StudyForm() {
  const { known, token } = useKnownAnswers();
  const draft = useStudyDraft((state) => state.draft);
  const answer = useStudyDraft((state) => state.answer);
  const clear = useStudyDraft((state) => state.clear);
  // What they wrote wins; what AMP knows fills the rest.
  const values: StudyDraft = { ...known, ...draft };
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<Partial<Record<StudyField, string>>>({});
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const thanks = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!sent) return;
    thanks.current?.focus({ preventScroll: true });
    thanks.current?.scrollIntoView({ block: "center" });
  }, [sent]);

  function set<K extends DraftField>(field: K) {
    return (value: NonNullable<StudyDraft[K]>) => {
      if (!Object.keys(useStudyDraft.getState().draft).length)
        track("school_door", { step: "start" });
      answer(field, value);
      if (errors[field as StudyField])
        setErrors(({ [field as StudyField]: _gone, ...rest }) => rest);
    };
  }
  const typed =
    <K extends DraftField>(field: K) =>
    (event: { target: { value: string } }) =>
      set(field)(event.target.value as NonNullable<StudyDraft[K]>);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setFailure("");
    const read = readAnswers(values);
    if (read.errors) {
      setErrors(read.errors);
      // The first answer to look at, brought to where the person is looking.
      const first = FIELD_ORDER.find((field) => read.errors[field]);
      requestAnimationFrame(() => {
        const target = form.current?.querySelector<HTMLElement>(
          `[data-study="${first}"]`,
        );
        target?.scrollIntoView({ block: "center" });
        target
          ?.querySelector<HTMLElement>("input,select,textarea,button")
          ?.focus({ preventScroll: true });
      });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await sendStudyApplication(
        { ...read.application, ...(website ? { website } : {}) },
        token,
      );
      track("school_door", { step: "sent" });
      clear();
      setSent(read.application.email);
    } catch (error) {
      console.error("The study application didn’t send", error);
      setFailure((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (sent)
    return (
      <div ref={thanks} className={styles.sent} role="status" tabIndex={-1}>
        <h2 id="study-form">{page.sent.heading}</h2>
        <p>
          {page.sent.reply} <strong>{sent}</strong>.
        </p>
        <p>
          Any teacher can{" "}
          {token ? (
            <Link to="/school/start">start a class today</Link>
          ) : (
            <Link {...signInLink("/school/start", "/sign-up")}>
              start a class today
            </Link>
          )}
          , free for 30 days.
        </p>
      </div>
    );

  const field = (name: StudyField) => ({ "data-study": name });
  return (
    <>
      <div className={styles.cardHead}>
        <h2 id="study-form">{page.form.heading}</h2>
        <p className={styles.quiet}>{page.form.note}</p>
      </div>
      <Form
        ref={form}
        className={styles.form}
        onSubmit={(event) => void submit(event)}
      >
        <fieldset className={styles.part}>
          <legend>You</legend>
          <div className={styles.pair}>
            <div {...field("name")}>
              <TextField
                label={label.name}
                autoComplete="name"
                value={values.name ?? ""}
                onChange={typed("name")}
                maxLength={100}
                error={errors.name}
              />
            </div>
            <div {...field("role")}>
              <Choice
                label={label.role}
                value={values.role ?? ""}
                onValueChange={(value) =>
                  set("role")(value as keyof typeof applicantRoles)
                }
                error={errors.role}
              >
                {options(applicantRoles).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Choice>
            </div>
          </div>
          <div className={styles.pair}>
            <div {...field("email")}>
              <TextField
                label={label.email}
                type="email"
                autoComplete="email"
                value={values.email ?? ""}
                onChange={typed("email")}
                maxLength={254}
                error={errors.email}
              />
            </div>
            <div {...field("phone")}>
              <TextField
                label={label.phone}
                type="tel"
                autoComplete="tel"
                value={values.phone ?? ""}
                onChange={typed("phone")}
                maxLength={40}
                error={errors.phone}
              />
            </div>
          </div>
        </fieldset>

        <fieldset className={styles.part}>
          <legend>Your school or district</legend>
          <div {...field("applyingFor")}>
            <Group label={label.applyingFor} error={errors.applyingFor}>
              <Segmented
                label={label.applyingFor}
                options={options(applyingFor)}
                value={values.applyingFor ?? null}
                onChange={set("applyingFor")}
                compact
              />
            </Group>
          </div>
          <div {...field("institution")}>
            <TextField
              label={label.institution}
              autoComplete="organization"
              value={values.institution ?? ""}
              onChange={typed("institution")}
              maxLength={200}
              error={errors.institution}
            />
          </div>
          <div className={styles.pair}>
            <div {...field("state")}>
              <Choice
                label={label.state}
                value={values.state ?? ""}
                onValueChange={set("state")}
                error={errors.state}
              >
                {states.map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </Choice>
            </div>
            <div {...field("sector")}>
              <Group label={label.sector} error={errors.sector}>
                <Segmented
                  label={label.sector}
                  options={options(sectors)}
                  value={values.sector ?? null}
                  onChange={set("sector")}
                  compact
                />
              </Group>
            </div>
          </div>
        </fieldset>

        <fieldset className={styles.part}>
          <legend>Who would use AMP</legend>
          <div {...field("bands")}>
            <Group label={label.bands} error={errors.bands}>
              <Chips
                label={label.bands}
                options={options(studyBands)}
                value={values.bands ?? []}
                onChange={set("bands")}
              />
            </Group>
          </div>
          <div className={styles.pair}>
            <div {...field("students")}>
              <TextField
                label={label.students}
                inputMode="numeric"
                placeholder="e.g. 120"
                value={values.students ?? ""}
                onChange={typed("students")}
                maxLength={9}
                error={errors.students}
              />
            </div>
            <div {...field("teachers")}>
              <TextField
                label={label.teachers}
                inputMode="numeric"
                placeholder="e.g. 4"
                value={values.teachers ?? ""}
                onChange={typed("teachers")}
                maxLength={6}
                error={errors.teachers}
              />
            </div>
          </div>
        </fieldset>

        <fieldset className={styles.part}>
          <legend>How you would use it</legend>
          <div {...field("program")}>
            <TextField
              label={label.program}
              value={values.program ?? ""}
              onChange={typed("program")}
              maxLength={200}
              error={errors.program}
            />
          </div>
          <div className={styles.pair}>
            <div {...field("minutes")}>
              <Choice
                label={label.minutes}
                value={values.minutes ?? ""}
                onValueChange={(value) =>
                  set("minutes")(value as keyof typeof weeklyMinutes)
                }
                error={errors.minutes}
              >
                {options(weeklyMinutes).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Choice>
            </div>
            <div {...field("devices")}>
              <Choice
                label={label.devices}
                value={values.devices ?? ""}
                onValueChange={(value) =>
                  set("devices")(value as keyof typeof studyDevices)
                }
                error={errors.devices}
              >
                {options(studyDevices).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Choice>
            </div>
          </div>
        </fieldset>

        <fieldset className={styles.part}>
          <legend>Measuring growth</legend>
          <div {...field("tests")}>
            <Group label={label.tests} error={errors.tests}>
              <Chips
                label={label.tests}
                options={options(studyTests)}
                value={values.tests ?? []}
                onChange={set("tests")}
              />
            </Group>
          </div>
          <div {...field("frequency")}>
            <Choice
              label={label.frequency}
              value={values.frequency ?? ""}
              onValueChange={(value) =>
                set("frequency")(value as keyof typeof testFrequency)
              }
              error={errors.frequency}
            >
              {options(testFrequency).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Choice>
          </div>
          <div {...field("shareScores")}>
            <Group label={label.shareScores} error={errors.shareScores}>
              <Segmented
                label={label.shareScores}
                options={options(willingness)}
                value={values.shareScores ?? null}
                onChange={set("shareScores")}
                compact
              />
            </Group>
          </div>
          <div {...field("startLater")}>
            <Group label={label.startLater} error={errors.startLater}>
              <Segmented
                label={label.startLater}
                options={options(willingness)}
                value={values.startLater ?? null}
                onChange={set("startLater")}
                compact
              />
            </Group>
          </div>
        </fieldset>

        <fieldset className={styles.part}>
          <legend>Sign-off and timing</legend>
          <div {...field("canSign")}>
            <Group label={label.canSign} error={errors.canSign}>
              <Segmented
                label={label.canSign}
                options={[
                  { value: "yes", label: "Yes" },
                  { value: "no", label: "No" },
                ]}
                value={values.canSign ?? null}
                onChange={set("canSign")}
                compact
              />
            </Group>
          </div>
          <div {...field("signer")}>
            <TextField
              label={label.signer}
              value={values.signer ?? ""}
              onChange={typed("signer")}
              maxLength={200}
              error={errors.signer}
            />
          </div>
          <div {...field("start")}>
            <Choice
              label={label.start}
              value={values.start ?? ""}
              onValueChange={(value) =>
                set("start")(value as keyof typeof startWhen)
              }
              error={errors.start}
            >
              {options(startWhen).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Choice>
          </div>
        </fieldset>

        <fieldset className={styles.part}>
          <legend>Why</legend>
          <div {...field("why")} className={styles.long}>
            <TextArea
              label={label.why}
              value={values.why ?? ""}
              onChange={typed("why")}
              maxLength={STUDY_WHY_LIMIT}
              rows={5}
            />
            <ErrorLine error={errors.why} />
          </div>
          <div {...field("understood")} className={styles.long}>
            <Checkbox
              checked={values.understood === true}
              onChange={set("understood")}
            >
              {page.form.understood}
            </Checkbox>
            <ErrorLine error={errors.understood} />
          </div>
        </fieldset>

        {/* Left empty by people; a form filler that completes it is thanked
          and nothing is saved. */}
        <Honeypot value={website} onChange={setWebsite} />
        <div className={styles.send}>
          <Button type="submit" variant="primary" aria-busy={busy || undefined}>
            {page.form.send}
          </Button>
          <p className={styles.failure} role="alert">
            {failure}
          </p>
        </div>
      </Form>
    </>
  );
}
