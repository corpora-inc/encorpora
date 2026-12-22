/** What AMP may do with learning records, in one place: the public notice,
 * the terms clause, the in-app ask, and the version and date the server
 * records (docs/data-use.md). The legal page, the app and the server all read
 * these, so what is shown and what is recorded can't drift. No server
 * imports: the site and the app bundle this.
 *
 * A change to any word is a new `version`. A change of `version` or
 * `effective` also needs a migration that replaces
 * `amp_research_grant_terms_basis()` (0197), which records both when an
 * account opens; tests/data-use.test.ts fails until they agree. */

/** The standing study's code, as the export names it (`--study amp`). */
export const DATA_USE_STUDY = "amp";

/** The first day an account opens under these terms (Eastern time). Never
 * earlier than the day both the notice and the sign-up line are live: the
 * server can't tell which page an account was made from. */
const effective = "2026-12-24";

/** "December 24, 2026". */
export const effectiveLabel = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
}).format(new Date(`${effective}T00:00:00Z`));

export const dataUse = {
  version: "data-use-2026-12-v1",
  effective,
  /** Every version of this file, public. */
  history:
    "https://github.com/corpora-inc/encorpora/commits/main/amp/src/policy/data-use.ts",
  notice: {
    heading: "Improving AMP and research",
    /** The second carries the three conditions under which the FTC treats data
     * as de-identified: reasonable de-identification, a public commitment not
     * to re-identify, and recipients barred by contract from trying (FTC,
     * Protecting Consumer Privacy in an Era of Rapid Change, 2012, p. 21). */
    paragraphs: [
      "AMP uses practice records (problems, answers, time spent, help used, workbooks and the skill estimates worked out from them) to run the service and to measure and improve how well it teaches.",
      "AMP also studies how people learn math, and shares practice records with researchers at universities and research organizations for that purpose. Shared records carry a study ID in place of a name. They hold no name, email, birth date or account ID, and a study ID cannot be traced back without a key that only AMP holds. AMP does not try to identify anyone from these records, and researchers agree in writing not to try. AMP may publish findings and statistics that describe groups, never a person.",
    ],
    who: {
      heading: "Who this covers:",
      items: [
        `An account opened on or after ${effectiveLabel}: practice from the day it opens.`,
        "An account opened earlier: only if an adult on the account says yes in AMP. A yes includes earlier practice.",
        "A child under 13: only while a parent’s verified consent is in force. Until then the child’s records are used only inside Corpora, to run AMP and to measure and improve it, and are in no research file.",
        "Students who use AMP through a school: the school’s data agreement applies, not this section.",
      ],
    },
    stop: "An adult can turn research use off at any time in Account, Privacy. Records already shared stay with the researchers. A study that asks for more, such as names, demographics or outside test scores, asks for its own permission.",
  },
  terms: {
    heading: "Learning records",
    paragraph:
      "You allow Corpora to use the practice records your account creates to run AMP, to measure and improve it, and for research on how people learn math, as the privacy notice describes. You can turn research use off in Account, Privacy.",
  },
  /** Asked once of an adult on an account opened earlier. */
  ask: {
    heading: "Practice records and research",
    body: "AMP now studies how people learn math and shares practice records with researchers, under a study ID and never a name, email or birth date.",
    notice: "Privacy notice",
    yes: "Yes, include our practice",
    no: "No thanks",
  },
  /** After a yes, while no verified parental consent is in force. */
  under13: "Children under 13 are included once you confirm as their parent.",
} as const;
