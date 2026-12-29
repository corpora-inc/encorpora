# AI help

Two surfaces use a language model while people use AMP:

- **Explain**, for learners. After an answer or a skip, a learner taps a fixed question ("Why is mine wrong?") or one of up to three follow-ups the model wrote. They never type.
- **Insights**, for parents and teachers. Parents can ask questions about practice records. Teachers can pair a class fact with a suggested teaching activity and, in the demo school and in schools whose agreement covers it, ask questions about the class.

Learners can always use AMP’s hints, lessons and films. Teachers can read the class facts even if a suggestion fails.

## What leaves AMP

| Surface                                                                      | Sent                                                                                                                                                                                                            | Never sent                                                                                                                                                                                                   |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Explain                                                                      | The problem, its figure, worked steps, method, correct answer, and the answer given when the math engine can read it                                                                                            | Name, learner or account ID, birth year, date, history, problem ID, seed                                                                                                                                     |
| Parent Insights                                                              | A table of practice records with people as "Student 1" (days, minutes, problems, right in all, with help, without help and on paper marked by hand, likely level, skills), and the question with names replaced | Names, in any order, case or spelling of accents; IDs; typed emails, phone numbers, dates and years                                                                                                          |
| Teacher Insights: a ready-made task                                          | A teaching task and, for a math question, a skill title and description from the public catalog                                                                                                                 | Student records, names, IDs, dates, school or class details, teacher text                                                                                                                                    |
| Teacher Insights: a question, [where it is open](#questions-about-the-class) | A table of the class's practice records with students as "Student 1", its course, and the question, with the students' names that AMP recognizes replaced                                                       | Any record of a school whose agreement does not cover it; from the records, the students' names and IDs; the school's, class's or teacher's name, unless typed; typed emails, phone numbers, dates and years |

**The last row's "never sent" is about the records, not what a teacher types.** In the question AMP replaces the names it recognizes. A surname that is also an everyday word passes through when it stands alone ("Brown"), and so does a misspelled name or a typed school ID (`hideNames` in `src/ai/insights/sheet.ts`).

`tests/ai-explain.test.ts` checks the first row over every problem type; `tests/ai-insights.test.ts`, `tests/ai-family-sheet.test.ts` and `tests/ai-family-insights.integration.ts` check the second. `tests/ai-help-school.integration.ts` checks the third; `tests/ai-class-sheet.test.ts` and `tests/ai-class-questions.integration.ts` check the fourth.

## Why it is built this way

| Requirement                                                                                     | What we do                                                                                    |
| ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| COPPA, 16 CFR 312.2 and 312.5: consent before collecting a child's personal information         | A tap collects none, and the request holds none, so no new consent is asked for               |
| COPPA, 16 CFR 312.4(d): an accurate online notice                                               | The notice changes before anyone outside `internal` sees AI help                              |
| COPPA, 16 CFR 312.8(c): written assurances from a service provider                              | Dated copies of the provider's terms go on file before anyone outside `internal` sees AI help |
| New York General Business Law § 1800(8), from January 1, 2027: no companion features for minors | The prompt rules them out. Nothing is remembered between sessions                             |

## Provider

Claude on Amazon Bedrock, through the `bedrock-runtime` endpoint and the US profile, so requests are processed in the United States only. Both surfaces use Sonnet 4.6 until Sonnet 5.5 is open to us on Bedrock; `src/ai/config.ts` picks the model. In the model check, 3 of Sonnet 4.6's 25 Explain replies gave a false reason for the mistake. Before a key is set, the account's [data retention mode](https://docs.aws.amazon.com/bedrock/latest/userguide/data-retention.html) for that endpoint must be `none` in the region used. AWS then refuses any model that requires retention. In that mode AWS stores no prompt or reply and shares none with Anthropic, except, as its service terms describe, content its systems flag as potential child sexual abuse material. Prompts and replies are never logged. `src/ai/models.ts` lists the models that may be called; models that require retention are not on it.

| Setting                                           | Meaning                                                                                                  |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `AMP_AI_BEDROCK_API_KEY`, `AMP_AI_BEDROCK_REGION` | Both or neither. Without them AI help is off                                                             |
| `AMP_AI_AUDIENCE`                                 | `internal` (default), or `all` signed-in accounts, students included                                     |
| `AMP_AI_DAILY_BUDGET_USD`                         | Default 50. When a day's calls have cost this much, everyone gets prebaked help until the next day (UTC) |

## Limits

`amp_ai_usage` counts calls and cost by day, surface and owner (a learner for Explain, an account for Insights). A call is counted before it is made, so taps at once cannot pass the limit. It is given back when no AI reply was shown; its cost still counts, and an owner gets at most a day's limit of those. The budget is checked the same way, so calls already in flight can pass it by their own small cost.

The demo's questions are counted apart (`demo`). Anyone can open the demo, so it may spend a fifth of the day's budget, and it pauses when only a fifth is left for everyone. Families and teachers keep the rest (`budgetSpent` in `src/ai/usage.ts`). Its visitors are admitted one at a time, on what is settled so far.

## Explain in the app

The server offers the questions with the answer (`explain` on `/attempts` and `/skips`), only where asking will work: AI help is on for the account, the learner's "Allow AI help" switch is on, and every class the learner is in has AI help on. The panel shows the reply, up to three questions to tap next, "Live AI may have errors" and "Report". With no reply, it shows the worked steps and a way to the lesson or the next problem.

`amp_ai_replies` holds each reply, its request and its cost. It is the cache, the retry and the quality log. It names no learner or account and stores the day, not the time. A reported reply is never shown again. Rows go after 90 days. `npm run report:ai-replies` lists replies, cost and what people reported.

An opened explanation is recorded as help of kind `ai`. It follows the answer, so it never makes one assisted.

`npm run test:explain-ui` runs the whole path in a browser with a stand-in for the model on this machine.

## For school students

The school decides. "AI help" is one of the settings that cascade district → school → class ([schools](schools.md#student-experience-is-the-schools-choice)): on until someone turns it off, and a district or school can lock it either way. A student in two classes has it only if both do. The server reads it at every answer and every tap.

It starts on because nothing requires otherwise. A tap sends no name, ID, grade or date, so it discloses no personally identifiable information from an education record (FERPA, 34 CFR 99.3 and 99.30), and it isn't "student data" under our [agreement](../src/schools/agreement.ts), which covers information about an identifiable student.

`tests/ai-help-school.integration.ts` checks each level, the lock, two classes and what is sent.

## Before an account

In the warm-up before an account (`/try-it`), Explain shows after an answer too. It opens a short panel: what they could ask, "Create a free account" and "Sign in". No model is called. The server names the questions with the answer (`explain` on `/visit/attempt`) only where a new account has AI help (`AMP_AI_AUDIENCE=all`). A new account keeps the answers given so far. `visit_keep_click` carries `from: explain` when it was chosen there.

## Teacher Insights

On the web, a teacher opens **Ask AMP** on a class’s Today. It has two parts: ready-made tasks, in every class and tutoring group, and the teacher's own questions, in the demo school and in schools whose agreement covers them.

The server checks the current teaching assignment, AI audience and district, school and class AI settings for each. Staff without a teaching assignment do not get the action. A tutoring group's teacher gets the ready-made tasks, which send no record, and never the questions. Tasks and questions share a daily allowance of 20 per account across classes, and the AI budget.

### Ready-made tasks

The tasks depend on the work available. A teacher can check who has yet to answer this week and review the week’s practice. For the first repeated difficulty on Today, they can ask how to reteach the skill or get a short exit question.

**From class records** comes from the authorized Today view in the teacher’s browser. The **AI suggestion** is a teaching prompt and a response to listen for. The model receives only a fixed task and, for a math question, public curriculum text. It has no class records to analyze. `POST /api/v1/school/classes/:class/insights` accepts a task key and, where needed, a catalog key. The server rejects extra fields and unknown skills. A failed or paused suggestion leaves the class facts visible.

### Questions about the class

A teacher types a question about one student, a group or the class, and follows up. The service, the answer's two parts and the question box are the ones parents have (`src/ai/insights/service.ts`, `features/family/insights/Conversation.tsx`), at `GET` and `POST /api/v1/school/classes/:class/questions`.

**Which classes.** `aiMayReadRecords` (`src/schools/ai-records.ts`) decides, at every question:

- The demo school: yes. Its students are made up.
- A real school: only when the agreement in force nearest the class is a version listed in `AI_RECORDS_AGREEMENTS`: one whose text says so (`aiReadsRecords` in the [agreement](../src/schools/agreement.ts)). The current version does, in section 5. The first, 2026-11-06, names providers for hosting and email only, so a class under it has no question box and a request for one is a 404, until an admin accepts the current version on the school's Privacy screen. A teacher's own authorization of a class (`amp_class_authorizations`) is not a school's agreement and opens nothing here.

`classRecords` (`src/ai/insights/class-records.ts`), the only reader of a class for a model, asks this itself, so no other route can go around it.

**What is on the sheet** (`src/ai/insights/class-sheet.ts`), from the reads behind the teacher's own screens:

- The class: who practiced today and this week, who has no answers yet, who reached the time target, problems, time and work without help this week, last week and in 28 days, spaced review, each of the last seven days, the middle level overall and by strand, whose level went up or down, and who is above or below the course.
- Skills: how many students are Strong, Earned and Tried, and who keeps missing it, by the rule Today uses (`keepMissing` in `src/schools/today.ts`).
- Students: a few lines each, and all their records for those the question or an earlier answer is about. A group an answer named is the group a follow-up is about.

**Every value reads in a sentence by itself.** The model writes a fact's ID, and AMP puts the value there word for word. So a value has its verb, unit and time: a student's is "did 10 problems in 27 minutes on 1 day this week (7 right without help)", the class's is "16 of 24 students practiced today". The class has its own instructions (`classInsightsSystem` in `src/ai/insights/prompt.ts`); the family's table and instructions are as they were.

**AMP makes the groups, the model does not** (`src/ai/insights/class-groups.ts`). Each is one fact, used whole, with every name in it:

- The class in as many groups as were asked for, three when no number was given: by level, sizes within one, every student once, each group with a skill near its level to work on. A student with too few answers for a level is listed apart.
- What several students keep missing, and who.
- Who practiced little or not at all this week.
- Who to check in with first, each with two reasons or more.

**No ID is ever shown.** `fillIn` (`src/ai/insights/answer.ts`) fills an ID written without its braces or in capitals, and drops one AMP does not know. It also joins a value to the words around it, so nothing is said twice. That is formatting: the model's own words are not checked or changed.

**Size.** At most 40 students have lines (those asked about, then the most active), 8 have all their records, and 8 skills come from the conversation. A class of 35 is about 30,000 characters (about 4 cents a question), and up to twice that when the question is about several students.

**In the demo**, the panel says "Made-up class. Leave real students out." AMP can't tell when a visitor types a real student's details.

**Demo visitors never see each other.** The sheet lists the class's students only, never its teachers, and a visitor is a teacher of the demo class. Asked about another visitor by name, the model has no record of them.

With a disposable `AMP_TEST_DATABASE_URL`, run `npx tsx scripts/verify-school-teacher-ui.ts --engine chromium --insights-only` for the browser checks with synthetic records and a local model stand-in. It walks the tasks in a real class, then the questions with the same class as a demo. The stand-in shows how the page works, not how an answer reads.

**How the answers read** is for a live run: `npx tsx scripts/ai-check-class.ts`, with the same kind of database. It seeds the demo school, asks 27 questions through the service, prints each answer and ends with an error when `scripts/answer-shape.ts` finds one of these:

- a record ID, a doubled word, the same words or the same names again, a value that does not fit its sentence;
- a student in two groups, or in none;
- more than three sentences or 65 words before a list (two more sentences for two students), or more than two sentences or 45 words of suggestion;
- a fact beside a student it does not belong to, or a student no one asked about;
- a number in "From records" that no fact put there.

Read the answers too. When one is wrong, change the table or the instructions: nothing filters a live answer.

## Parent Insights

A parent opens it from the question mark at the end of the family's bar (`/family/<family>/ask`). It has the whole window: its own bar with a cross back, the thread, which alone scrolls, and the question box at the foot. One call answers each question; there is no tool loop.

- Under the question box on Today and on a child's page, one question is ready (`features/family/insights/ready.ts`): help with a skill a child keeps missing, else what comes next for whoever got the fewest right this week. One tap sends it, so what is sent and who answers is said right under it, in the words the empty conversation uses.
- `src/ai/insights/family.ts` writes the records as one table from what the dashboard already reads: each child's week, last 28 days, level and its change, and the skills that matter to the question (their latest, those a question names by title or standard, those an earlier reply cited). Record IDs stay the same from question to question, so an earlier reply still reads right.
- A right answer is counted by how it came about: without help, with help (the answer's own `assisted`) or on paper, marked by hand. What is not "without help" is not all help: a workbook's marks are neither, and are said as what they are.
- Every count is said with what it counts: a week's or 28 days' "across everything", a skill's "on" that skill. A question about a skill or an area is answered from its skills' own counts, so a week's total never reads as the score on it.
- The answer has two labeled parts, "From records" and "AI suggestion", and buttons to a child's progress or a skill.
- What a question costs is bounded: at most 20 children with all their records (those asked about, then the most active; the rest have one line each) and 16 skills from the conversation.
- A child removed between questions changes who "Student 2" is, so earlier turns from before that are left out.
- When none are left, or the daily budget is spent, the question box gives way to the next step.
- With no AI answer, the week's records show in AMP's own words and the question is given back.
- 20 questions a day with a plan for any child, 3 in all without one.
- A question AMP wrote (the ready one, the ones an empty conversation starts from, an answer's own next questions) is sent as which one it is, with the child's id, never as its sentence. The server checks the child is this adult's and writes the sentence with the label (`src/ai/insights/ready.ts`, `questionInWords` in `service.ts`). An answer brings back its question with labels (`asked`), and that is what the tab sends as an earlier question. So a name changed since the page opened never reaches the model. Only words a parent types travel as words, with the children's current names replaced; a former name typed by hand is not known to AMP.
- The conversation is in the tab's memory. AMP stores no question or answer and logs neither.
- Only the family's own parents can ask. A co-teacher of its class can't.

The store apps don't show it yet. Theirs need a way to report an answer (Google Play, AI-Generated Content policy) and permission before records are sent (App Store Review Guideline 5.1.2(i)).

`npm run test:insights-ui` runs it in a browser with a stand-in for the model.

## Replies are shown as written

Explain and the answers to a parent's or teacher's question show word by word while the model writes them. A teacher's ready-made task shows its suggestion once both parts arrive. The server sends the text so far as `part` events and the whole answer last (`src/server/answer-stream.ts`). `src/ai/so-far.ts` holds back a half-written word, formula, bold phrase or label until it is complete. A kept reply, or none, is one plain JSON answer.

No check or filter stands between the model and the reader. Tried on 100 replies to made-up cases from Sonnet 5.5, checks stopped 10 and every one was a false alarm. Under each reply: "Live AI may have errors."

In Insights the model cites a record's ID and AMP puts in the value and the name, because neither is sent as such.

## Choosing a model

Run the comparison in a separate development checkout with its own memory budget. Never run evaluations or load another copy of the math catalog in a serving container. Use generated cases only. A class's questions have their own check ([above](#questions-about-the-class)). Keep learner records and production credentials out of the evaluation environment.

1. Run `npx tsx scripts/ai-check.ts --dry` to inspect synthetic requests without making a model call. For a live run, supply the Bedrock key and region for the evaluation account. List available models with `--models`, separated by commas. Use `--only explain` or `--only insights` to limit the scope. The script checks `--max-usd` (default 2) before each request. The last request can take the estimate over that amount.
2. Read `artifacts/ai-check/report.md` by model and surface. It records prompt versions, time to first complete words, completion time and estimated cost per 1,000 completed replies including the cost of failures. Compare the same initial questions across models. Follow-ups may differ.
3. For each explanation check the calculations, claims about the submitted answer, correction and suggested questions. A final answer cannot establish the learner’s reasoning. Test both a common error and an unexpected answer to the same problem. For Insights, check each claim against the supplied records, including whose work it describes and when the evidence is sparse.
4. Record errors by case, revise the prompt or model and rerun the same cases. Report failed calls separately. A completed reply can contain a false statement. The synthetic sample cannot estimate the error rate in classrooms.
