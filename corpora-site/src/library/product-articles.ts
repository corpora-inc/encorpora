import type { Article } from "./types.js";
import { workbookImages } from "./workbook-images.js";

export const productArticles: Article[] = [
  {
    path: "/personalized-workbooks/",
    label: "Infinite personalized math workbooks",
    title: "The next workbook belongs to this learner.",
    description:
      "Infinite, personalized math workbooks made from each learner’s levels in AMP. Choose the length, areas and paper size, with fresh problems and worked answers.",
    introduction:
      "AMP makes printable workbooks from a learner’s working levels: fresh problems, clear diagrams, room to work and a complete worked key.",
    image: {
      src: "/product/workbook-practice-page.webp",
      alt: "An actual AMP workbook page with mathematical diagrams and space to work",
      caption: "An actual AMP workbook page.",
      width: 1020,
      height: 1320,
    },
    sections: [
      {
        id: "personal",
        title: "Made from the learner’s own levels.",
        paragraphs: [
          "AMP keeps a separate working level in each area of mathematics. A workbook draws on all of them, so paper follows the same path as online practice.",
        ],
      },
      {
        id: "controls",
        title: "You choose the session.",
        paragraphs: [
          "Pick 30, 45 or 60 minutes, US Letter or A4, the difficulty, and the areas to include. AMP prepares the problems, a short lesson if you want one, and the worked answers.",
        ],
        shot: "workbook-controls",
      },
      {
        id: "paper",
        title: "Work on paper. Check with the key.",
        images: workbookImages,
        paragraphs: [
          "The key shows the reasoning as well as the answer. Record the paper results in AMP and they inform what comes next.",
        ],
      },
      {
        id: "free",
        title: "Print one today.",
        links: [{ href: "/workbooks/", label: "Free workbooks by grade" }, { href: "/plans/", label: "Free and paid access" }],
        paragraphs: [
          "The free library has a workbook for every level, with no account or email. A free AMP account makes five personalized workbooks. Paid access makes as many as you want.",
        ],
      },
    ],
    related: ["/workbooks/", "/amp/how-it-works/", "/tutors/", "/plans/"],
  },
  {
    path: "/tutors/",
    label: "AMP for tutors",
    title: "One teaching license. A room full of starting points.",
    description:
      "Use one AMP adult license to practice at any math level, switch practice profiles and prepare personalized workbooks for tutoring sessions.",
    introduction:
      "Practice profiles let you work at any student’s level from your own account, and prepare a workbook to match.",
    sections: [
      {
        id: "profiles",
        title: "Set up the learner you want to teach.",
        paragraphs: [
          "Choose a grade and pace, then adjust each area of mathematics. Save the profile under a name and switch to it when you prepare or teach.",
        ],
        shot: "practice-profile",
      },
      {
        id: "copy",
        title: "Rehearse from a student’s levels.",
        paragraphs: [
          "If you can see a student’s record in AMP, copy their levels into a profile once and work through likely problems. The student’s own answers and progress do not change.",
        ],
      },
      {
        id: "workbooks",
        title: "Bring a prepared workbook.",
        paragraphs: [
          "Choose the profile, length, paper size and areas. AMP makes fresh problems with worked answers.",
        ],
        shot: "workbook-controls",
      },
      {
        id: "license",
        title: "What one license covers.",
        paragraphs: [
          "An individual adult license covers your own learning, your practice profiles and their workbooks. Students who sign in and keep their own progress need their own access, through their family or school.",
          "To try it, create a free account and choose “I’m learning for myself”.",
        ],
      },
    ],
    related: [
      "/personalized-workbooks/",
      "/adult-learners/",
      "/plans/",
      "/workbooks/",
    ],
  },
  {
    path: "/adult-learners/",
    label: "AMP for adult learners",
    title: "Pick up mathematics where it becomes useful.",
    description:
      "Rebuild math foundations and progress through precalculus with AMP: adaptive practice, clear explanations and printable workbooks for adults.",
    introduction:
      "AMP follows your level separately in each area of mathematics, so you can repair fractions while you move ahead in algebra.",
    sections: [
      {
        id: "starting",
        title: "Start anywhere from counting to precalculus.",
        paragraphs: [
          "Create a free account and choose “I’m learning for myself”. Your answers set the level in each area.",
        ],
        shot: "progress",
      },
      {
        id: "meaning",
        title: "See why a procedure works.",
        paragraphs: [
          "Every problem has a hint, a lesson and a worked explanation beside it. Use them, then try a fresh problem on your own.",
        ],
        diagram: "loop",
      },
      {
        id: "explore",
        title: "Try another level.",
        paragraphs: [
          "Practice profiles let you review earlier material or preview a later course. Your own progress stays separate.",
        ],
      },
      {
        id: "access",
        title: "Free to start.",
        paragraphs: [
          "Free access includes online practice and five personalized workbooks. An individual plan continues your access. Parents with a paid child and teachers at a licensed school practice at no extra charge.",
        ],
      },
    ],
    sample: 2,
    related: [
      "/plans/",
      "/workbooks/",
      "/philosophy/adaptive-learning/",
      "/personalized-workbooks/",
    ],
  },
];
