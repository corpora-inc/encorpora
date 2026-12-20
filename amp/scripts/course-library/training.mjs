// Each case pairs a manuscript lesson with new student work, a scoring rehearsal
// and an independent transfer task. The generated document has no runtime assets.
const cases = {
  precalculus: {
    color: "#244698",
    title: "Where did the missing input go?",
    lesson: "Holes and asymptotes",
    outcome:
      "Separate a function’s value at an input from the height its graph approaches nearby.",
    launch:
      "For f(x) = (x² − 1)/[(x − 1)(x − 2)], decide what belongs on the graph at x = 1 and at x = 2. Show the calculation that licenses each mark.",
    student:
      "I canceled x − 1 and got (x + 1)/(x − 2). Plugging in 1 gives −2, so I drew a solid dot at (1, −2). At 2 the denominator is zero, so there’s a vertical asymptote.",
    diagnosis:
      "The factorization and the predicted height are sound. The solid dot suggests the student may have extended the domain while simplifying. It could also be a graphing convention error. Ask about the original input before deciding.",
    choices: [
      [
        "“What does each formula give at 1? Where was division by x − 1 allowed?”",
        "A useful first question. The original gives 0/0, which is undefined. The shorter rule gives −2. Listen for the condition x ≠ 1, then ask how the graph could show both facts.",
      ],
      [
        "“Every zero of the denominator is a vertical asymptote. Check both again.”",
        "Both inputs are excluded, but one has a finite nearby height. Have the student evaluate at 0.99 and 1.01 before comparing with 1.99 and 2.01.",
      ],
      [
        "“Just change the dot to an open circle.”",
        "That repairs the mark without finding its cause. Follow with a comparison of two graphs, one for each formula. Ask the student to identify the input at which the graphs differ.",
      ],
    ],
    rehearse:
      "Draw separate columns for the original rule and the simplified rule. Ask a partner to label each value at 1, then predict what a graphing tool might hide. Move to a sketch with no formula and ask the partner to explain the open circle.",
    check:
      "For g(x) = (x² − 9)/[(x − 3)(x + 1)], list excluded inputs, locate any hole and justify any vertical asymptote.",
    criteria: [
      "Excludes 3 and −1 using the original denominator.",
      "Uses the reduced rule (x + 3)/(x + 1) to locate the hole at (3, 3/2).",
      "Explains why the denominator tends to zero near −1 while the numerator approaches 2, giving a vertical asymptote.",
    ],
    work: [
      [
        "“I excluded 3 and −1. I canceled x − 3 and got (x + 3)/(x + 1). The hole is at (3, 1.5).”",
        "2 of 3. The work establishes the domain and the hole. Ask what the top and bottom approach near −1.",
      ],
      [
        "“I ruled out 3 and −1. Both are holes, since both produce zero on the bottom.”",
        "1 of 3. Keep the exclusions. Ask the student to identify which denominator factor survives simplification and test one nearby input on each side.",
      ],
    ],
    next: "Which feature remains at x = 4 for h(x) = (x − 4)/(x − 4)²? Explain why crossing out a factor is insufficient evidence for a hole.",
    key: "The original excludes 4. One factor survives below, giving 1/(x − 4). Its magnitude grows without bound near 4. A student who predicts a hole needs another comparison of factor multiplicities.",
  },
  financial: {
    color: "#864110",
    title: "What changed the balance?",
    lesson: "Where does a payment go?",
    outcome:
      "Trace the interest charge and the principal reduction separately, then use the ending balance as the next starting amount.",
    launch:
      "A $4,000 balance incurs a 1% monthly interest charge. The borrower pays $100 at the end of each month. There are no other charges. How much of the second payment reduces principal?",
    student:
      "The first $100 covers $40 interest and $60 of the debt. The payment and the rate stay the same, so the second payment also reduces principal by $60.",
    diagnosis:
      "The first split is correct. The repeated $40 suggests that the student used the original principal twice or assumed the charge was fixed. Ask what quantity the 1% acts on in each month.",
    choices: [
      [
        "“Divide $100 by 1.01 to strip out the interest.”",
        "That would reverse a 1% markup on the payment. Here the charge applies to the starting balance. Have the learner circle that balance before multiplying.",
      ],
      [
        "“If the first month ends at $3,940, what dollar amount is 1% of that?”",
        "This isolates the changing base. Listen for $39.40, then ask how the remaining $60.60 and the interest add back to the payment.",
      ],
      [
        "“If the payment stays fixed, can the debt drop faster?”",
        "A useful prediction after the amounts are labeled. Require a numerical explanation before accepting yes. Lower interest leaves more of the same payment for principal.",
      ],
    ],
    rehearse:
      "Draw two $100 payment strips. Mark $40 of the first for interest. Ask a partner to place the second divider and justify its direction of movement before calculating. Check each split against the change in balance.",
    check:
      "A $2,000 balance incurs 1.5% interest monthly before a $130 end-of-month payment. Assume no fees. Find the first ending balance and split the second payment into interest and principal.",
    criteria: [
      "Computes first interest of $30.",
      "Uses a $100 principal reduction to reach $1,900, or an equivalent balance equation.",
      "Uses $1,900 to calculate $28.50 interest and $101.50 principal for payment two.",
    ],
    work: [
      [
        "“$2,000 × 0.015 = $30. Subtract $100 to get $1,900. Payment two pays $30 and $100 again.”",
        "2 of 3. The first balance is correct. Ask which of the two balances appears in the second interest calculation.",
      ],
      [
        "“$2,000 − $130 = $1,870. The second month’s interest is $28.05 and the rest is $101.95.”",
        "0 of 3 under these criteria. The second split is internally consistent with the wrong base. Acknowledge the subtraction and ask the student to insert the missing charge before the first payment.",
      ],
    ],
    next: "A $750 balance incurs 2% interest before a $12 payment. Unpaid interest joins the balance. Predict the direction of change, calculate the ending amount and explain it.",
    key: "Interest is $15. The $12 payment leaves $3 of the charge unpaid. The debt rises to $753. If a learner predicts a drop, compare the interest and payment on the same strip.",
  },
  discrete: {
    color: "#00675f",
    title: "Does a better answer prove a minimum?",
    lesson: "When a greedy choice fails",
    outcome:
      "Distinguish a counterexample to a shortcut from a proof that no solution uses fewer coins.",
    launch:
      "Make a total of 6 with unlimited coins worth 1, 3 and 4. Compare taking the largest coin that fits at each step with using as few coins as possible.",
    student:
      "I used 4, 1, 1. Starting with 4 has to be best because it leaves the smallest amount to make.",
    diagnosis:
      "The student carried out the greedy rule correctly. The unsupported step is assuming that a smaller remainder always needs fewer coins. Here 2 needs two coins while 3 needs one.",
    choices: [
      [
        "“List every arrangement of the coins you used.”",
        "Reordering 4, 1, 1 keeps the count at three. Ask for a different collection with the same value.",
      ],
      [
        "“If the first coin is 4, how many coins finish the job? What if it is 3?”",
        "This directly tests the hidden assumption. After 4 the remainder needs two coins. After 3 it needs one. Ask what would have to exist for a one-coin solution.",
      ],
      [
        "“So we should always start with the second-largest coin.”",
        "That proposes another untested rule. For a total of 4, one coin works immediately. Ask for a method that checks all possible first choices.",
      ],
    ],
    rehearse:
      "Use paper tokens marked 1, 3 and 4. On separate lines, record the remainder and the number of coins needed to make it. Ask a partner to refute largest-first, then press for evidence that two coins really are minimal.",
    check:
      "With unlimited coins worth 1, 5 and 7, make 15. Give the largest-first result, a different optimal collection and a proof of optimality.",
    criteria: [
      "Shows largest-first as 7 + 7 + 1.",
      "Gives the distinct three-coin collection 5 + 5 + 5.",
      "Rules out two or fewer coins because even two 7s total only 14.",
    ],
    work: [
      [
        "“7 + 7 + 1 and 5 + 5 + 5 both take three. Since they tie, three must be best.”",
        "2 of 3. The collections are correct. A tie does not rule out a third, better solution. Ask for the greatest possible two-coin total.",
      ],
      [
        "“I get 7 + 7 + 1. Two coins can reach only 14 at most. This proves three coins are necessary.”",
        "2 of 3. The bound is valid. Ask the student to set the 7s aside and find another way to reach the same count.",
      ],
    ],
    next: "With unlimited coins worth 1, 5 and 7, make 10. Prove the minimum and decide whether largest-first always works.",
    key: "Largest-first needs 7 + 1 + 1 + 1. Two 5s work, and there is no 10 coin. That proves the minimum of two and refutes the universal claim. A single success at 15 could never establish it.",
  },
  quantitative: {
    color: "#633989",
    title: "Which comparison answers the question?",
    lesson: "Hidden differences between groups",
    outcome:
      "Separate observed overall success from a comparison at a common job mix. Explain the limits of a causal claim.",
    launch:
      "Use the repair records below. Which shop had the higher overall success rate? Which would you predict to lead on a future batch split equally between easy and hard jobs, assuming the rates within each group persist?",
    student:
      "A fixed 66 of 100 and B fixed 74 of 100. B is better for every customer, so I would choose B even for a batch with half easy jobs.",
    diagnosis:
      "The totals are right. The prediction carries the old mix into a new setting. Ask the student to name the denominator for each rate and to separate actual performance from a forecast.",
    choices: [
      [
        "“Check whether 66 and 74 were added correctly.”",
        "The arithmetic stands. Recounting cannot explain the reversal. Ask for the number of hard jobs each shop actually handled.",
      ],
      [
        "“A leads in both groups. Does that prove A causes better outcomes?”",
        "A useful challenge after comparing rates. Shop assignments were not randomized. Even within a difficulty category, jobs might differ in age or available parts.",
      ],
      [
        "“Give both shops 50 easy and 50 hard jobs. How many successes would each rate predict?”",
        "This holds the mix fixed. For A, expect 45 + 30 = 75. For B, expect 40 + 25 = 65. Ask why the comparison changes even though none of the subgroup rates do.",
      ],
    ],
    rehearse:
      "Make two rows of 100 jobs. First label the actual easy and hard counts. Then replace both rows with the same split. Have a partner say which quantity changed and identify a remaining uncertainty about shop quality.",
    check:
      "On short routes, X delivered 9 of 10 on time and Y delivered 32 of 40. On long routes, X delivered 24 of 40 on time and Y delivered 5 of 10. Compare observed rates and forecast rates for equal numbers of short and long trips. Can the records establish a cause?",
    criteria: [
      "Reports observed rates X 33/50 = 66% and Y 37/50 = 74%.",
      "Uses equal weights to get X 75% and Y 65%, explaining that the observed route mixes differed.",
      "Gives a specific limit on causal inference, such as different weather, traffic or vehicle assignments.",
    ],
    work: [
      [
        "“Y has 74% against 66%. For equal routes X would lead 75% to 65% because X had more long routes. This proves X’s drivers are more skilled.”",
        "2 of 3. The rates and mixing explanation work. Ask what else might vary between the fleets even within one distance category.",
      ],
      [
        "“X was 66%, Y was 74%. Traffic could differ, so we cannot say why. I would predict the same percentages next time.”",
        "2 of 3. The prediction ignores the new mix. Ask for expected counts on 100 short and 100 long trips for each fleet.",
      ],
    ],
    next: "On short and long routes, X is on time 90% and 60% of the time respectively. Y is on time 80% and 50%. Predict each fleet’s rate if 25% of trips are short and 75% are long. Compare the gap with the gap for an equal mix.",
    key: "X gives 0.25 × 90% + 0.75 × 60% = 67.5%. Y gives 0.25 × 80% + 0.75 × 50% = 57.5%. The gap stays at 10 points because the within-group gaps are both 10 points. If the gap changes, check whether each fleet received identical weights.",
  },
};

const css = `
*{box-sizing:border-box}
html{font:17px/1.55 system-ui,sans-serif;color:#15344b;background:#eef2f4}
body{margin:auto;max-width:830px;background:white;border-top:7px solid var(--accent);padding:clamp(14px,5vw,52px);overflow-wrap:anywhere}
header{margin-bottom:1.2rem}
h1,h2{font:normal clamp(2rem,6vw,3.25rem)/1.12 Georgia,serif;letter-spacing:-.02em;margin:.4em 0}
h2{font-size:clamp(1.6rem,4vw,2rem)}
h3{font-size:1.03rem;margin:1.25rem 0 .3rem;color:var(--accent)}
p{margin:.4rem 0 1rem}
.tag{font-size:.8rem;color:var(--accent);font-weight:750;letter-spacing:.05em;text-transform:uppercase}
a{color:var(--accent);text-underline-offset:4px}
nav{display:flex;flex-wrap:wrap;column-gap:1.3rem}
nav a{padding:.65rem 0;font-weight:650}
section{border-top:1px solid #abbcc2;padding:1.2rem 0;scroll-margin:8px}
blockquote,aside{border-left:4px solid var(--accent);padding:1rem;background:#eef3f6;margin:1rem 0}
blockquote{font:1.17rem/1.45 Georgia,serif}
summary{cursor:pointer;min-height:48px;padding:.75rem 0;font-weight:650;color:var(--accent)}
details{border-bottom:1px solid #c8d5d9}
details[open] summary{text-decoration:underline;text-underline-offset:4px}
:focus-visible{outline:3px solid #ad4100;outline-offset:3px}
li{margin:.6rem 0}
ol{padding-left:1.4rem}
li::marker{color:var(--accent);font-weight:bold}
table{border-collapse:collapse;table-layout:fixed;width:100%;font:inherit;font-size:.92rem;text-align:center;margin-bottom:1rem}
th,td{padding:.45rem .2rem;border:1px solid #c4d2da}
th{background:#e5edf0}
caption{font-size:.85rem;font-weight:700;margin-bottom:.4rem;text-align:left}
@media(max-width:450px){html{font-size:16px}table{font-size:.86rem}}
@media print{
html,body{background:white;max-width:none;font-size:11pt;padding:0}
nav,footer{display:none}
h2,h3,summary{break-after:avoid}
blockquote,table,li,details{break-inside:avoid}
details::details-content{display:block;content-visibility:visible}
section{padding:.5rem 0}
}
`;

const escapeText = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const explain = (prompt, content) =>
  `<details><summary>${escapeText(prompt)}</summary><p>${escapeText(content)}</p></details>`;

function dataTable([labels, ...rows]) {
  return `<table><caption>Lesson data</caption><thead><tr>${labels.map((x) => `<th scope="col">${escapeText(x)}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(([first, ...rest]) => `<tr><th scope="row">${escapeText(first)}</th>${rest.map((x) => `<td>${escapeText(x)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

export function training(slug, book) {
  const c = cases[slug];
  const units = book.semesters.flatMap((s) => s.units);
  const unit = units.find((u) => u.lessons.some((l) => l.title === c?.lesson));
  if (!unit) throw new Error("Missing professional learning case for " + slug);
  const lesson = unit.lessons.find((l) => l.title === c.lesson);
  const lessonName = escapeText(lesson.title);
  const title = escapeText(book.title);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeText(c.title)} · ${title} teacher workshop</title>
<style>body{--accent:${c.color}}${css}</style></head><body id="top">
<header>
<div class="tag">Teacher workshop · ${title}</div>
<h1>${escapeText(c.title)}</h1>
<p>${escapeText(c.outcome)}</p>
<p><strong>Lesson</strong> · ${escapeText(unit.title)} / ${lessonName}</p>
<nav aria-label="Workshop sections"><a href="#case">Student work</a><a href="#scoring">Scoring</a><a href="#transfer">Next lesson</a><a href="#facilitate">Two-hour plan</a></nav>
</header>
<main>
<p><strong>Self-paced · 30 minutes.</strong> Use paper for your solution, a question you would ask the learner and two scores. Work down the page, opening each response after you have made your own decision. For a group, start with the <a href="#facilitate">facilitator plan</a>.</p>
<section id="case">
<div class="tag">01 · 12 minutes</div>
<h2>Find the last step you trust</h2>
<p>${escapeText(c.launch)}</p>
${slug === "quantitative" ? dataTable(lesson.table) : ""}
<p>Work independently first. Mark the step where a different answer becomes plausible.</p>
<h3>Sample student reasoning</h3>
<blockquote>“${escapeText(c.student)}”</blockquote>
<p>Underline a correct idea. Circle the first claim that needs evidence. Write two possible explanations for that claim, then choose a question below and open it for feedback.</p>
${c.choices.map(([q, feedback]) => explain(q, feedback)).join("")}
${explain("Compare your diagnosis", c.diagnosis)}
<details><summary>Check the worked lesson</summary>
<p>${escapeText(lesson.idea)}</p><p>${escapeText(lesson.example)}</p>
${slug !== "quantitative" ? dataTable(lesson.table) : ""}
<p><strong>Teaching note.</strong> ${escapeText(lesson.teach)}</p></details>
<h3>Rehearse the response</h3>
<p>${escapeText(c.rehearse)} If working alone, write the reply you expect from the student and a follow-up if the first error persists.</p>
</section>
<section id="scoring">
<div class="tag">02 · 12 minutes</div>
<h2>Score the evidence</h2>
<p>${escapeText(c.check)}</p>
<p>Write a full solution. Give each sample below one point per distinct criterion demonstrated, accepting equivalent reasoning. Record the words or calculation that earned each point.</p>
<details><summary>Show the three scoring criteria</summary><ol>${c.criteria.map((item) => `<li>${escapeText(item)}</li>`).join("")}</ol></details>
${c.work.map(([sample, feedback], i) => `<article><h3>Response ${i + 1}</h3><blockquote>“${escapeText(sample)}”</blockquote>${explain("Compare score and feedback for response " + (i + 1), feedback)}</article>`).join("")}
<p>Choose the smallest useful prompt for each learner. Would the same prompt help both? Identify the evidence that would change your choice.</p>
</section>
<section id="transfer">
<div class="tag">03 · 6 minutes</div>
<h2>Check for independent transfer</h2>
<p>Give this short check without the worked example. Ask learners to justify one decision in writing.</p>
<aside>${escapeText(c.next)}</aside>
${explain("Check the reasoning and plan a response", c.key)}
<h3>Plan the next class</h3>
<p>Record the lesson date, the first question you will ask and the feature of the written work you will check. Keep one anonymous response showing each distinct strategy. Separate independent solutions from solutions completed with a prompt.</p>
<p>When the explanation is missing, repeat the representation from the rehearsal and ask the learner to explain each mark. For a complete solution, have the learner change one given and predict which part of the reasoning survives. Recheck with a new example after a delay.</p>
</section>
<section id="facilitate">
<div class="tag">Facilitator guide · 120 minutes</div>
<h2>Lead a two-hour workshop</h2>
<p><strong>Prepare.</strong> Give each participant this page, paper and a pencil. Keep feedback closed until a group has committed to an answer. For remote sessions, share the file in advance and use pairs in breakout rooms. Provide a written response option for every discussion.</p>
<p><strong>Success evidence.</strong> Each participant leaves with a defensible diagnosis, a tested teaching question, two scores justified against the criteria and a plan to check unassisted reasoning.</p>
<ol>
<li><strong>0–10 · Solve.</strong> Display the <a href="#case">opening problem</a>. Allow silent work, then ask partners to exchange solutions. Collect two different methods or representations.</li>
<li><strong>10–25 · Diagnose.</strong> Read the sample reasoning aloud. Invite each pair to name one sound step and one uncertain inference. Sort comments into what the student wrote and what the team suspects.</li>
<li><strong>25–45 · Rehearse.</strong> ${escapeText(c.rehearse)} Switch teacher and student roles halfway through. Compare a question that gives away the method with one that reveals the learner’s reasoning.</li>
<li><strong>45–55 · Debrief.</strong> Open the three responses and the worked lesson. Have pairs revise a prompt, then name a reply that would show progress.</li>
<li><strong>55–65 · Break.</strong> Leave the scoring problem available for anyone who wants to preview it.</li>
<li><strong>65–85 · Calibrate.</strong> Use the <a href="#scoring">scoring task</a>. Solve, reveal the criteria and score both samples independently. For each disputed point, ask which line earns it. Open the feedback last.</li>
<li><strong>85–105 · Adapt.</strong> Try the <a href="#transfer">independent check</a>. Create a second version by changing a quantity or condition. Trade with another pair to verify the solution and look for unintended shortcuts.</li>
<li><strong>105–120 · Commit to a classroom test.</strong> Share the first question, expected student explanation and follow-up date. Ask partners to identify what they could observe if the learner succeeded independently.</li>
</ol>
<h3>For instructional leaders</h3>
<p>At the next team meeting, compare anonymized work from the original check and the delayed version. Record how many learners justified the key step independently, with a prompt or not yet. Choose one prompt to revise and agree on the next check. A change in the counts alone cannot identify its cause.</p>
</section></main><footer><a href="#top">Return to workshop overview</a></footer></body></html>`;
}
