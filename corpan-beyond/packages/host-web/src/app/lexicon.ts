/**
 * Host-authored vocabulary content for the E12/E5/E11/E4 wiring: a small
 * English lexicon with the relations the engines need. Facts here are
 * content, not evidence claims: cognateWith records loanword origin
 * (gairaigo for Japanese), confusableSets record the semantic clusters the
 * never-batch rule interleaves, and pronunciations are katakana readings
 * used only as an E4 scaffold for learners whose native script is not
 * Latin. Bands mirror the placement bands so savings credit can seed
 * coverage honestly (seeded, never mastered).
 */
import type { PlacementBand } from "@corpan-beyond/engine-placement";
import type { Lexeme } from "@corpan-beyond/engine-vocabulary";
import type { LexemeCore } from "@corpan-beyond/engine-register";

export interface VocabEntry extends Lexeme {
  /** Plain-English definition. A real product localizes this into the
   * learner's language; the reference host states that on screen. */
  gloss: string;
  /** Katakana reading, served only through the E4 scaffold decision. */
  pronunciation: string;
  band: PlacementBand;
}

export const LEXICON: readonly VocabEntry[] = [
  { id: "vx-door", lemma: "door", gloss: "what you open to enter a room", pronunciation: "ドア", band: "A0", frequencyRank: 1, cognateWith: ["ja"] },
  { id: "vx-milk", lemma: "milk", gloss: "a white drink from cows", pronunciation: "ミルク", band: "A0", frequencyRank: 2, cognateWith: ["ja"] },
  { id: "vx-bread", lemma: "bread", gloss: "baked food made from flour", pronunciation: "ブレッド", band: "A0", frequencyRank: 3 },
  { id: "vx-walk", lemma: "walk", gloss: "to move on your feet", pronunciation: "ウォーク", band: "A0", frequencyRank: 4 },
  { id: "vx-table", lemma: "table", gloss: "furniture you eat or work at", pronunciation: "テーブル", band: "A1", frequencyRank: 5, cognateWith: ["ja"] },
  { id: "vx-camera", lemma: "camera", gloss: "what you take photos with", pronunciation: "カメラ", band: "A1", frequencyRank: 6, cognateWith: ["ja"] },
  { id: "vx-hotel", lemma: "hotel", gloss: "a place you pay to sleep in while traveling", pronunciation: "ホテル", band: "A1", frequencyRank: 7, cognateWith: ["ja"] },
  { id: "vx-taxi", lemma: "taxi", gloss: "a car you pay to ride in", pronunciation: "タクシー", band: "A1", frequencyRank: 8, cognateWith: ["ja"] },
  { id: "vx-juice", lemma: "juice", gloss: "a drink pressed from fruit", pronunciation: "ジュース", band: "A1", frequencyRank: 9, cognateWith: ["ja"] },
  { id: "vx-fall", lemma: "fall", gloss: "the season after summer", pronunciation: "フォール", band: "A1", frequencyRank: 10 },
  { id: "vx-news", lemma: "news", gloss: "reports about recent events", pronunciation: "ニュース", band: "A2", frequencyRank: 11, cognateWith: ["ja"] },
  { id: "vx-borrow", lemma: "borrow", gloss: "to take something you will give back", pronunciation: "バロウ", band: "A2", frequencyRank: 12, confusableSets: ["sem-borrow-lend"] },
  { id: "vx-lend", lemma: "lend", gloss: "to give something that will come back to you", pronunciation: "レンド", band: "A2", frequencyRank: 13, confusableSets: ["sem-borrow-lend"] },
  { id: "vx-teach", lemma: "teach", gloss: "to help someone else learn", pronunciation: "ティーチ", band: "A2", frequencyRank: 14, confusableSets: ["sem-teach-learn"] },
  { id: "vx-learn", lemma: "learn", gloss: "to get new knowledge or skill", pronunciation: "ラーン", band: "A2", frequencyRank: 15, confusableSets: ["sem-teach-learn"] },
  { id: "vx-promise", lemma: "promise", gloss: "to say you will surely do something", pronunciation: "プロミス", band: "A2", frequencyRank: 16 },
  { id: "vx-achieve", lemma: "achieve", gloss: "to succeed in doing something", pronunciation: "アチーブ", band: "B1", frequencyRank: 17 },
  { id: "vx-decrease", lemma: "decrease", gloss: "to become smaller", pronunciation: "ディクリース", band: "B1", frequencyRank: 18 },
  { id: "vx-reliable", lemma: "reliable", gloss: "able to be trusted", pronunciation: "リライアブル", band: "B1", frequencyRank: 19 },
  { id: "vx-queue", lemma: "queue", gloss: "a line of people waiting", pronunciation: "キュー", band: "B1", frequencyRank: 20 },
  { id: "vx-purchase", lemma: "purchase", gloss: "to buy something", pronunciation: "パーチェス", band: "B1", frequencyRank: 21 },
  { id: "vx-thorough", lemma: "thorough", gloss: "complete and careful", pronunciation: "サーロウ", band: "B2", frequencyRank: 22 },
  { id: "vx-assess", lemma: "assess", gloss: "to judge the value or quality of something", pronunciation: "アセス", band: "B2", frequencyRank: 23 },
] as const;

export const lexiconById: ReadonlyMap<string, VocabEntry> = new Map(
  LEXICON.map((entry) => [entry.id, entry]),
);

/** E11 cores: one meaning, several surfaces. Only entries whose form
 * genuinely varies by variety or register carry one. */
export const REGISTER_CORES: Readonly<Record<string, LexemeCore>> = {
  "vx-fall": {
    coreId: "vx-fall",
    gloss: "the season after summer",
    surfaces: [
      { form: "fall", variety: "en-US", register: "neutral" },
      { form: "autumn", variety: "en-GB", register: "neutral" },
    ],
  },
  "vx-queue": {
    coreId: "vx-queue",
    gloss: "a line of people waiting",
    surfaces: [{ form: "queue", variety: "en-GB", register: "neutral" }],
  },
  "vx-purchase": {
    coreId: "vx-purchase",
    gloss: "to buy something",
    surfaces: [{ form: "purchase", variety: "en-US", register: "formal" }],
  },
};

/** The variety this host serves. Item-level, per the language-data
 * honesty rule; a product would take it from the course settings. */
export const TARGET_VARIETY = "en-US";

const BAND_ORDER: readonly PlacementBand[] = ["A0", "A1", "A2", "B1", "B2", "C1"];

export const bandAtMost = (band: PlacementBand, ceiling: PlacementBand): boolean =>
  BAND_ORDER.indexOf(band) <= BAND_ORDER.indexOf(ceiling);
