import type { Article, Source } from "./types.js";
import { workbookImages } from "./workbook-images.js";

const ies: Source = { title: "IES: Organizing Instruction and Study to Improve Student Learning", url: "https://ies.ed.gov/ncee/WWC/PracticeGuide/1/Published" };
const retrieval: Source = { title: "Dunlosky et al. (2013): Effective learning techniques", url: "https://pubmed.ncbi.nlm.nih.gov/26173288/" };
const interleaving: Source = { title: "Rohrer, Dedrick & Stershic (2015): Interleaved practice improves mathematics learning", url: "https://eric.ed.gov/?id=EJ1071568" };
const discovery: Source = { title: "Alfieri et al. (2011): Does discovery-based instruction enhance learning?", url: "https://eric.ed.gov/?id=EJ933606" };
const base = "/philosophy/";
export const philosophyArticles: Article[] = [
  {
    path: "/amp/how-it-works/", label: "How AMP works", title: "You put in the time. AMP does the rest.",
    description: "How AMP combines adaptive mixed practice, visual explanations and personalized workbooks into a complete math curriculum from counting to precalculus.",
    introduction: "AMP chooses the next problem, explains it, and brings earlier ideas back for review.",
    sample: 0,
    sections: [
      { id: "practice", title: "Each answer shapes what comes next.", shot: "practice", paragraphs: ["The next problem may be a new challenge, another view of an idea, a prerequisite worth repairing or an earlier skill due for review.", "Each area of mathematics has its own working level. A learner can move ahead in algebra while strengthening fractions."], diagram: "loop" },
      { id: "understanding", title: "Help sits beside the problem.", paragraphs: ["Every problem has a hint, a lesson and a worked explanation. Diagrams connect the symbols to quantities the learner can see."], sources: [ies], links: [{ href: "/philosophy/guided-discovery/", label: "Guided discovery" }, { href: "https://amp.corpora.inc/pathways", label: "Sample lessons" }] },
      { id: "retention", title: "Earlier ideas return.", paragraphs: ["Success opens further work, and earlier skills come back after a delay. Because practice is mixed, the learner has to recognize which method fits."], sources: [retrieval, interleaving], links: [{ href: "/science/", label: "The science" }, { href: "/philosophy/spiraling/", label: "Spiraling and mastery" }] },
      { id: "paper", title: "Infinite, personalized workbooks.", paragraphs: ["AMP makes printable workbooks from the learner's levels, each with a worked key. Record the paper results and they inform later practice."], images: workbookImages, links: [{ href: "/personalized-workbooks/", label: "Personalized workbooks" }, { href: "/workbooks/", label: "Print a free workbook" }] },
    ],
    related: [base + "mastery/", base + "spiraling/", base + "guided-discovery/", "/science/"],
    questions: [{ question: "Is AMP a complete curriculum or extra practice?", answer: "AMP is a complete mathematics curriculum from counting through precalculus. Families can also use it alongside another course." }, { question: "Do I need to plan each day's lesson?", answer: "No. AMP chooses the practice. You can also pick a topic or make a workbook for a focused session." }],
  },
  {
    path: base + "spiraling/", label: "Spiraling and spiral review", title: "Return to an idea. See more in it.",
    description: "What spiraling means in math, how AMP revisits earlier learning, and why adaptive review and mastery belong together.",
    introduction: "Spiraling, also spelled spiralling, means returning to an idea over time, often with greater depth or a new connection. AMP combines that return with adaptive practice, so review responds to the learner's work.",
    sample: 0,
    sections: [
      { id: "meaning", title: "A second encounter should have a purpose.", paragraphs: ["A learner first sees one half as one of two equal parts. Later, halves appear on a number line, in equivalent fractions, in division and in algebraic coefficients. The idea stays recognizable while its uses grow.", "A spiral curriculum arranges those returns across lessons. Spiral review brings previously taught material back into practice. AMP uses both the connections in mathematics and the evidence from a learner's answers to make repeated encounters useful."], example: { title: "One idea, growing connections", text: "Half a shape → 1/2 on a number line → 2/4 = 1/2 → half of 18 → (1/2)x. The quantity stays connected while the representation and task change." } },
      { id: "review", title: "Review follows the learner.", paragraphs: ["AMP's mixed practice can revisit a skill after a mistake or after help, and it schedules retrieval of previously successful work.", "Successful independent retrieval increases the interval before another scheduled review. When the learner needs support, the skill returns to practice."], diagram: "review", sources: [ies] },
      { id: "mastery", title: "Spiraling and mastery answer different questions.", paragraphs: ["Mastery asks whether the learner can understand and use the mathematics. Spiraling asks when an idea returns and how it connects to later work. AMP uses both: it advances from the learner's performance and keeps earlier mathematics in circulation."] },
    ],
    related: [base + "mastery/", base + "spaced-repetition/", base + "interleaving/", "/amp/how-it-works/"],
    questions: [{ question: "Is AMP spiraling or mastery-based?", answer: "AMP combines progress based on understanding with spaced, mixed review. Learners move ahead in areas where they are ready and revisit earlier ideas as part of continuing practice." }],
  },
  {
    path: base + "mastery/", label: "Mastery in mathematics", title: "Understanding that survives the next problem.",
    description: "AMP's approach to mastery: independent understanding, varied problems, useful feedback and review that keeps learning available.",
    introduction: "Mastery means being able to use an idea independently, in the situations where it belongs. AMP builds toward that through varied practice, explanations and returns to earlier learning.",
    sample: 1,
    sections: [
      { id: "meaning", title: "An answer is evidence. A pattern tells more.", paragraphs: ["A correct answer can come from understanding, a remembered procedure or a lucky choice. Repeated success across different problems gives a fuller picture. A learner who can explain an area model and use multiplication in a word problem has made a more useful connection than one who recognizes a single familiar example.", "AMP records practice by skill and distinguishes independent answers from answers given with help."] },
      { id: "progress", title: "A strength should open the next door.", paragraphs: ["Progress does not need to wait for every area to reach the same level. A learner can be ready for advanced geometry and need more fraction practice. AMP follows those areas separately."], diagram: "strands" },
      { id: "retention", title: "Keep the understanding available.", paragraphs: ["Mastery is maintained through use. A skill can feel easy immediately after instruction and be harder to retrieve a week later. AMP brings successful skills back after a delay so the learner practices recalling the method and recognizing when to use it."], sources: [retrieval] },
    ], related: [base + "spiraling/", base + "retrieval-practice/", base + "adaptive-learning/", "/science/"],
  },
  {
    path: base + "guided-discovery/", label: "Guided discovery", title: "Let the learner see why. Give them a way in.",
    description: "How AMP uses visual models, purposeful questions, hints and worked examples to help learners discover mathematical relationships.",
    introduction: "Guided discovery helps a learner notice a mathematical relationship with carefully chosen examples, questions and support. The guidance makes the reasoning reachable; the discovery makes it meaningful.",
    sample: 0,
    sections: [
      { id: "example", title: "Ask a question the picture can answer.", paragraphs: ["Suppose one of two equal parts is shaded. Divide each part in two without changing the shaded region. The learner can see that one half and two fourths name the same quantity. The symbols record a relationship the picture has made visible."], diagram: "discovery", example: { title: "A useful sequence of questions", text: "What stayed the same? What changed? How many equal parts are there now? How many are shaded? Why can both fractions describe the same amount?" } },
      { id: "guidance", title: "Support the next reasoning step.", paragraphs: ["A hint can point to the relevant quantity. A worked example can show how to organize the calculation. A concise lesson can connect the drawing to the notation.", "Research on discovery learning distinguishes unsupported searching from discovery supported by feedback, examples and explanations. AMP's philosophy is to offer useful guidance and then return the learner to an independent problem."], sources: [discovery] },
      { id: "practice", title: "Make the relationship useful in another setting.", paragraphs: ["Recognizing two fourths as one half is a beginning. The same relationship should work with a length, a set, a number line and a calculation. AMP's varied problem families help turn a single insight into something the learner can use."], sources: [ies] },
    ], related: [base + "mastery/", base + "retrieval-practice/", "/science/", "/amp/how-it-works/"],
  },
  {
    path: base + "spaced-repetition/", label: "Spaced repetition", title: "Remember it when you need it again.",
    description: "Why spacing math practice over time helps retention, and how AMP schedules returns to earlier skills from each learner's evidence.",
    introduction: "Spaced repetition distributes practice over time. Instead of doing every repetition in one sitting, the learner returns after a delay and retrieves the idea again.",
    sections: [
      { id: "why", title: "An easy finish today is only part of learning.", paragraphs: ["Immediately after a lesson, its method is fresh. After time has passed, the learner must recover the idea.", "Research syntheses identify distributed practice as a useful way to support long-term learning. The exact spacing depends on the task and when the knowledge will be needed."], sources: [retrieval, ies] },
      { id: "amp", title: "AMP connects the return to the evidence.", paragraphs: ["Skills with successful independent practice enter a retrieval schedule. Further independent success can lengthen the interval; an error or use of help brings the idea back into practicing. Review is part of mixed practice alongside newer work."], diagram: "review" },
      { id: "example", title: "Keep fractions available while learning equations.", paragraphs: ["A student working on equations may need to multiply by a fraction, compare negative numbers and recognize equivalent expressions. Earlier mathematics becomes the material of later mathematics."], example: { title: "A return with a reason", text: "After learning 3/4 + 1/4 = 1, revisit equal-denominator addition later with a different sum. On another day, use the idea to solve x + 2/5 = 1. Each encounter asks the learner to retrieve and apply the relationship." } },
    ], related: [base + "retrieval-practice/", base + "spiraling/", base + "interleaving/", "/science/"],
  },
  {
    path: base + "retrieval-practice/", label: "Retrieval practice", title: "Bring the idea back yourself.",
    description: "What retrieval practice means in mathematics and how AMP combines independent attempts, feedback and later review.",
    introduction: "Retrieval practice means bringing knowledge to mind and using it. In mathematics, that can mean recalling a fact, reconstructing a method or recognizing which relationship solves a problem.",
    sections: [
      { id: "active", title: "Turn recognition into usable knowledge.", paragraphs: ["Following a worked solution and producing a solution are different activities. Both belong in learning. After an explanation, an independent problem asks the learner to supply the reasoning rather than follow it.", "Research reviews find practice testing and retrieval useful for retention. In AMP, retrieval is woven into ordinary problems, with feedback and explanations available when the learner needs them."], sources: [retrieval, ies] },
      { id: "reconstruct", title: "A method can be reconstructed.", paragraphs: ["For 7 × 8, a learner might recall 56 or reason from 5 × 8 + 2 × 8. For a fraction comparison, they might draw a model or find a common denominator. Useful retrieval includes bringing a relationship back and applying it, not only reciting a fact."], example: { title: "Try, explain, return", text: "Solve 7 × 8. Explain how you know. Later, use 8 × 7 in an array or a word problem. The same fact becomes connected to its meaning and to different uses." } },
      { id: "feedback", title: "Help is part of the process.", paragraphs: ["When a learner needs a hint or lesson, AMP records that context. An assisted answer supports learning; an independent answer provides different evidence. A later return lets the learner show what they can do after the explanation."], diagram: "loop" },
    ], related: [base + "mastery/", base + "spaced-repetition/", base + "guided-discovery/", "/amp/how-it-works/"],
  },
  {
    path: base + "interleaving/", label: "Interleaving", title: "Learn which method fits.",
    description: "How interleaved math practice helps learners choose a strategy, and why AMP mixes useful problem types instead of drilling one page at a time.",
    introduction: "Interleaving means mixing different kinds of problems within practice. The learner has to identify the mathematics in front of them and choose an appropriate method.",
    sections: [
      { id: "choice", title: "The chapter heading should not do the thinking.", paragraphs: ["On a page called “Multiply fractions,” the operation is already supplied. In mixed practice, the learner must read the situation. Is this a part of a quantity, a comparison, a total or a missing value? Choosing the method is part of solving the problem."], example: { title: "Same numbers, different mathematics", text: "Find 3/4 of 20. Add 3/4 and 1/4. Place 3/4 on a number line. The fraction is familiar, but each question asks for a different relationship." } },
      { id: "research", title: "Practice recognizing the problem as well as solving it.", paragraphs: ["Classroom studies of interleaved mathematics practice investigate this choice of strategy. A randomized study with seventh-grade students found better later test performance from interleaved assignments than blocked practice."], sources: [interleaving] },
      { id: "amp", title: "Mix with a purpose.", paragraphs: ["AMP combines work near each learner's level with earlier review and targeted returns.", "Focused work still has a place when introducing or repairing an idea."], diagram: "strands" },
    ], related: [base + "spaced-repetition/", base + "adaptive-learning/", base + "mastery/", "/science/"],
  },
  {
    path: base + "adaptive-learning/", label: "Adaptive learning", title: "A learning path that listens.",
    description: "How AMP uses answers and separate working levels to adapt math practice, repair gaps and let strengths grow.",
    introduction: "Adaptive learning changes the next work in response to the learner. AMP follows separate areas of mathematics so a strength can keep growing while a weaker foundation gets attention.",
    sections: [
      { id: "uneven", title: "Real learners have uneven strengths.", shot: "progress", paragraphs: ["A fifth grader might understand geometry readily and need to revisit fraction operations. An adult returning to mathematics might remember algebra but find proportional reasoning unfamiliar. A single grade label cannot describe either learner well.", "AMP estimates working levels by mathematical area and updates them from answers. Starting choices provide an entry point; continuing practice supplies the evidence."], diagram: "strands" },
      { id: "evidence", title: "Use each answer without letting it tell the whole story.", paragraphs: ["One surprising answer should be considered alongside other work. AMP maintains a distribution of plausible working levels, updates it as evidence arrives and represents uncertainty."] },
      { id: "choice", title: "Choose the next useful encounter.", paragraphs: ["The scheduler balances progression with supporting work: prerequisites, revisits after difficulty, scheduled retrieval and exploration of less-observed skills. Lessons and hints are available beside the task."], diagram: "loop" },
    ], related: ["/science/", base + "mastery/", base + "spiraling/", "/amp/how-it-works/"],
  },
  {
    path: "/science/", label: "The science and the engine", title: "Learning principles. A precise practice system.",
    description: "The learning science and implementation behind AMP: retrieval, spacing, interleaving, guided examples and Bayesian estimates for adaptive mathematics.",
    introduction: "What the research says about practice, and what AMP does with it.",
    sections: [
      { id: "principles", title: "What the research informs.", paragraphs: ["Research syntheses support active retrieval and distributed practice. Mathematics studies investigate the value of mixing problem types. Instructional guidance emphasizes connecting concrete and abstract representations, and alternating examples with independent work.", "These findings inform AMP's design: mixed practice, scheduled returns, visual explanations and fresh problems."], sources: [ies, retrieval, interleaving, discovery] },
      { id: "bayes", title: "An estimate is a distribution, not a verdict.", paragraphs: ["AMP's Bayesian estimator keeps weights over possible working levels, separately for each area. After an answer, it multiplies each weight by how likely that answer would be at that level, then normalizes: updated weight ∝ previous weight × likelihood of the answer.", "The answer model has the form used in item-response theory: success becomes more likely as working level exceeds task level, with allowances for slips and guessing."], diagram: "strands" },
      { id: "uncertainty", title: "Evidence sharpens the picture.", paragraphs: ["Consistent answers narrow the range. Surprising answers or time away can widen it. The example below runs AMP's own estimator on a synthetic answer history; the band is in curriculum-level units."], diagram: "estimate", sources: [{ title: "AMP's Bayesian estimator (source code)", url: "https://github.com/corpora-inc/encorpora/blob/main/amp/src/learning/frontier.ts" }, { title: "AMP's reported uncertainty (source code)", url: "https://github.com/corpora-inc/encorpora/blob/main/amp/src/learning/frontier-report.ts" }] },
      { id: "evidence", title: "Helped answers count differently.", paragraphs: ["AMP records whether a learner used help. A helped answer supports learning; it is not treated as proof of independent success. Later practice checks whether the learner can use the idea alone."] },
      { id: "selection", title: "Progress and review together.", paragraphs: ["The scheduler chooses among work near the learner's frontier, prerequisite support, revisits after errors or help, due review and exploration. The review interval lengthens after spaced independent success and resets when more practice is needed."], diagram: "review" },
    ], related: [base + "adaptive-learning/", base + "guided-discovery/", base + "interleaving/", base + "spaced-repetition/"],
  },
];
