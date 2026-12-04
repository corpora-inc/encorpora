/**
 * The people of the local design preview (`scripts/design-personas.ts` seeds
 * them; `/dev/personas` signs in as each). Development only: the router adds
 * the switcher only when `import.meta.env.DEV`, so none of this reaches a
 * production bundle. Every name is made up, and the passphrase opens accounts
 * that exist only in a loopback database.
 */
export const PERSONA_PASSPHRASE = "design pass persona passphrase";
export const PERSONA_DOMAIN = "personas.amp.test";

export type PersonaGroup = "Adults" | "Families" | "Teaching";
export type PreviewPersona = {
  slug: string;
  group: PersonaGroup;
  /** The account's own name, as a real sign-up would carry it. */
  name: string;
  /** What this person is, in a few words. */
  label: string;
  /** What state they are in: day 0, day 1, weeks in. */
  stage: string;
  /** Where the switcher sends them; "/" lets the app decide. */
  home: string;
  /** False: seeded for browser checks only. The switcher opens a fresh
   * "New user" in its place, so a click never shows a last run's leftovers. */
  switcher?: false;
  /** A class's student, who has no address: the token of their printed
   * card, which the switcher opens (`/c#<token>`) in place of an email
   * sign-in. The seed puts it on the student's card. */
  card?: string;
};

/** The class student's card (`class-student` below): loopback-only, like the
 * passphrase, and in the shape of a real card's token. */
export const PREVIEW_STUDENT_CARD =
  "design-preview-class-student-card-000000000";

export const personaEmail = (slug: string) => `${slug}@${PERSONA_DOMAIN}`;

/** "New user" on `/dev/personas`: a brand-new account each click, through the
 * real sign-up. The address is unique, on the persona domain. */
export const newUserEmail = (now = Date.now()) =>
  `new-${now}@${PERSONA_DOMAIN}`;
export const NEW_USER_EMAIL = /^new-[a-z0-9]{1,24}@personas\.amp\.test$/;
/** The development server's confirmation of a new user's address
 * (`scripts/dev-new-user.ts`, registered only by `vite serve`): what the
 * emailed link does for a real person before they first sign in. */
export const NEW_USER_CONFIRM_PATH = "/__amp-dev/personas/confirm-new-user";

export const PREVIEW_PERSONAS: readonly PreviewPersona[] = [
  {
    slug: "signed-up",
    group: "Adults",
    name: "Robin Achterberg",
    label: "Just signed up",
    stage: "No place yet: “What brings you to AMP?”",
    home: "/",
    switcher: false,
  },
  {
    slug: "adult-new",
    group: "Adults",
    name: "Rowan Ellery",
    label: "Adult learner, day 0",
    stage: "Chose “Myself”, no answers yet",
    home: "/",
  },
  {
    slug: "adult-day1",
    group: "Adults",
    name: "Noel Brandt",
    label: "Adult learner, day 1",
    stage: "One session yesterday, free problems",
    home: "/",
  },
  {
    slug: "adult-3wk",
    group: "Adults",
    name: "Mara Quill",
    label: "Adult learner, 3 weeks",
    stage: "Paid, three weeks of practice",
    home: "/",
  },
  {
    slug: "adult-paused",
    group: "Adults",
    name: "Iris Calder",
    label: "Adult learner, free problems used",
    stage: "100 free problems over a week: the pause and Continue",
    home: "/",
  },
  {
    slug: "adult-19",
    group: "Adults",
    name: "Learner at 19",
    label: "Adult learner, 19 free problems",
    stage: "One answer from checkpoint 20",
    home: "/",
  },
  {
    slug: "adult-89",
    group: "Adults",
    name: "Learner at 89",
    label: "Adult learner, 89 free problems",
    stage: "One answer from checkpoint 90, the last",
    home: "/",
  },
  {
    slug: "parent-new",
    group: "Families",
    name: "Tess Harlow",
    label: "Parent, day 0",
    stage: "Two unnamed children, no answers yet",
    home: "/",
  },
  {
    slug: "parent-one",
    group: "Families",
    name: "Corin Vale",
    label: "Parent, one child, day 0",
    stage: "One unnamed child, no answers yet: the first eight to a result",
    home: "/",
  },
  {
    slug: "parent-esa",
    group: "Families",
    name: "Marisol Fenn",
    label: "Parent with Arizona ESA",
    stage:
      "Came through Arizona ESA; one child at 39 free problems: checkpoint 30's card, one answer from 40, Plans, paying by funds",
    home: "/",
  },
  {
    slug: "parent-29",
    group: "Families",
    name: "Parent at 29",
    label: "Parent, child at 29 free problems",
    stage:
      "One child, Wren, one answer from checkpoint 30: the child's view, Show a grown-up, the grown-up view and its plan",
    home: "/",
  },
  {
    slug: "parent-day1",
    group: "Families",
    name: "Lena Ashby",
    label: "Parent, day 1",
    stage: "One unnamed child, one session yesterday",
    home: "/",
  },
  {
    slug: "family",
    group: "Families",
    name: "Jonah Pell",
    label: "Homeschool family",
    stage:
      "Pip (K), Wren (4), Theo (10); paid, weeks of history, second parent",
    home: "/",
  },
  {
    slug: "second-parent",
    group: "Families",
    name: "Ivy Pell",
    label: "Second parent",
    stage: "Joined the Pell family by invitation",
    home: "/",
  },
  {
    slug: "tutor",
    group: "Teaching",
    name: "Avery Lund",
    label: "Tutor, class of 6",
    stage: "Six students from other families, five weeks",
    home: "/",
  },
  {
    slug: "teacher",
    group: "Teaching",
    name: "Dana Calloway",
    label: "Teacher, class of 24",
    stage: "The teacher demo: Grade 5, twelve weeks",
    home: "/",
  },
  {
    slug: "teacher-class",
    group: "Teaching",
    name: "Elena Marsh",
    label: "Teacher, licensed class",
    stage: "A real class of 24, twelve weeks in (no demo bar)",
    home: "/",
  },
  {
    slug: "teacher-pilot",
    group: "Teaching",
    name: "Owen Sato",
    label: "Teacher, class pilot",
    stage: "A school class of 6 in its free pilot: the school card",
    home: "/",
  },
  {
    slug: "class-student",
    group: "Teaching",
    name: "A student",
    label: "Class student",
    stage: "In the pilot class, by a printed card: no asks, no prices",
    home: "/",
    card: PREVIEW_STUDENT_CARD,
  },
  {
    slug: "school",
    group: "Teaching",
    name: "Imogen Hale",
    label: "School leader",
    stage: "The demo school: six classes, twelve weeks",
    home: "/",
  },
];
