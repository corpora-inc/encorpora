/**
 * Host-authored content the engines deliberately do not supply: banded
 * placement questions, lesson copy for the article capsule's variants,
 * and language labels for the profile screen. All copy keeps the evidence
 * law: nothing here says "research shows", and experimental variants are
 * labeled as experiments where they are served.
 */
import type { PlacementBand } from "@corpan-beyond/engine-placement";

export interface PlacementItem {
  id: string;
  band: PlacementBand;
  word: string;
  choices: [string, string, string];
  /** Index into choices. */
  correct: 0 | 1 | 2;
}

export const PLACEMENT_ITEMS: readonly PlacementItem[] = [
  { id: "a0-water", band: "A0", word: "water", correct: 0, choices: ["something you drink", "a kind of chair", "a number"] },
  { id: "a0-red", band: "A0", word: "red", correct: 1, choices: ["an animal", "a color", "a day of the week"] },
  { id: "a0-eat", band: "A0", word: "eat", correct: 0, choices: ["to put food in your mouth", "to sleep at night", "to walk quickly"] },
  { id: "a1-yesterday", band: "A1", word: "yesterday", correct: 2, choices: ["the day after today", "every day", "the day before today"] },
  { id: "a1-kitchen", band: "A1", word: "kitchen", correct: 0, choices: ["the room where food is cooked", "a small animal", "a kind of weather"] },
  { id: "a1-cheap", band: "A1", word: "cheap", correct: 1, choices: ["very tall", "costing little money", "full of light"] },
  { id: "a2-borrow", band: "A2", word: "borrow", correct: 0, choices: ["to take something you will give back", "to buy something new", "to break something"] },
  { id: "a2-although", band: "A2", word: "although", correct: 2, choices: ["a kind of building", "a greeting", "a word that joins two contrasting ideas"] },
  { id: "a2-promise", band: "A2", word: "promise", correct: 0, choices: ["to say you will surely do something", "to forget something", "to cook a meal"] },
  { id: "b1-achieve", band: "B1", word: "achieve", correct: 1, choices: ["to fall asleep", "to succeed in doing something", "to make a loud noise"] },
  { id: "b1-decrease", band: "B1", word: "decrease", correct: 0, choices: ["to become smaller", "to become brighter", "to arrive late"] },
  { id: "b1-reliable", band: "B1", word: "reliable", correct: 2, choices: ["easily broken", "very expensive", "able to be trusted"] },
  { id: "b2-reluctant", band: "B2", word: "reluctant", correct: 0, choices: ["unwilling and hesitant", "extremely happy", "careless and fast"] },
  { id: "b2-thorough", band: "B2", word: "thorough", correct: 1, choices: ["loud and rude", "complete and careful", "quick and shallow"] },
  { id: "b2-assess", band: "B2", word: "assess", correct: 0, choices: ["to judge the value or quality of something", "to throw something away", "to repeat something"] },
  { id: "c1-ubiquitous", band: "C1", word: "ubiquitous", correct: 2, choices: ["extremely rare", "slightly damp", "found everywhere"] },
  { id: "c1-tacit", band: "C1", word: "tacit", correct: 0, choices: ["understood without being said", "spoken very loudly", "written in law"] },
  { id: "c1-exacerbate", band: "C1", word: "exacerbate", correct: 1, choices: ["to explain something clearly", "to make something worse", "to make something cheaper"] },
];

export interface ArticleExercise {
  id: string;
  prompt: string;
  choices: readonly ["a", "an", "the", "(no word)"];
  correct: 0 | 1 | 2 | 3;
}

const ARTICLE_CHOICES = ["a", "an", "the", "(no word)"] as const;

export const ARTICLE_EXERCISES: readonly ArticleExercise[] = [
  { id: "art-1", prompt: "I saw ___ elephant at the zoo.", choices: ARTICLE_CHOICES, correct: 1 },
  { id: "art-2", prompt: "She is ___ tallest student in the class.", choices: ARTICLE_CHOICES, correct: 2 },
  { id: "art-3", prompt: "He bought ___ new bicycle yesterday.", choices: ARTICLE_CHOICES, correct: 0 },
  { id: "art-4", prompt: "I love ___ music.", choices: ARTICLE_CHOICES, correct: 3 },
  { id: "art-5", prompt: "We waited almost ___ hour for the bus.", choices: ARTICLE_CHOICES, correct: 1 },
];

/** Lesson copy per capsule variant id. The engine chooses the variant. */
export const ARTICLE_LESSONS: Record<string, { title: string; body: string[] }> = {
  full: {
    title: "Articles: a, an, the",
    body: [
      "English puts a small word before most singular nouns. Use \"a\" or \"an\" the first time you mention something: \"I saw a dog.\" Use \"an\" when the next word starts with a vowel sound: \"an apple\", \"an hour\".",
      "Once the listener knows which one you mean, switch to \"the\": \"The dog was friendly.\" Also use \"the\" when there is only one: \"the sun\", \"the tallest student\".",
      "For general statements about plurals or uncountable things, use no article at all: \"I love music\", \"Dogs are loyal\".",
    ],
  },
  reduced: {
    title: "Articles: a quick contrast",
    body: [
      "Your language already has articles, so this is a contrast note, not a lesson. The main trap: English drops the article in general statements where your language keeps it. \"Life is short\", not \"the life is short\". \"I love music\", not \"the music\".",
      "Everything else works close to the way you expect: \"a\" for first mention, \"the\" for known or unique things.",
    ],
  },
  "concept-bridge": {
    title: "Articles as pointing (experiment)",
    body: [
      "This explanation is an experiment we are evaluating, served to you under a flag. Think of \"the\" as a pointing finger: you use it when you and your listener can both point at the same thing in your minds. \"A\" means the listener cannot point yet, so you are introducing something.",
      "If nobody could point at it even in principle, because you mean the thing in general, English uses no article: \"I love music\".",
    ],
  },
};

export const LANGUAGE_LABELS: Record<string, string> = {
  ja: "Japanese",
  es: "Spanish",
  pt: "Portuguese",
  fr: "French",
  it: "Italian",
  ro: "Romanian",
  ca: "Catalan",
  ko: "Korean",
  cmn: "Mandarin",
  yue: "Cantonese",
  ru: "Russian",
  pl: "Polish",
  cs: "Czech",
  uk: "Ukrainian",
  de: "German",
  nl: "Dutch",
  sv: "Swedish",
  no: "Norwegian",
  da: "Danish",
  hi: "Hindi",
  ur: "Urdu",
  bn: "Bengali",
  pa: "Punjabi",
  ta: "Tamil",
  te: "Telugu",
  kn: "Kannada",
  ml: "Malayalam",
  tr: "Turkish",
  fi: "Finnish",
  hu: "Hungarian",
  th: "Thai",
  vi: "Vietnamese",
  km: "Khmer",
  lo: "Lao",
  id: "Indonesian",
  ms: "Malay",
  tl: "Tagalog",
  jv: "Javanese",
  el: "Greek",
  ar: "Arabic",
  he: "Hebrew",
  fa: "Persian",
  en: "English",
};

export const languageLabel = (code: string): string =>
  LANGUAGE_LABELS[code] ?? code;
