import type { ReactNode } from "react";
import type { ProblemLessonView } from "../content/problem-lessons";
import type { GlossaryCard } from "../glossary/types";
import { blockValue } from "../web/ui/glossary-context";
import { ReadingMath } from "./reading-math";
import { definitionId, TermScopeContext, type TermScope } from "./term-links";

export { LibraryGlossaryBlock } from "./term-links";

/*
 * Glossary words on a library page, as the app links them in a lesson
 * (web/ui/Glossary.tsx, Term.tsx): the first use of each term in a block of
 * texts reads with a dotted underline and a small "?", and opens its
 * definition. Here the word is a button with `popovertarget` and the
 * definition is in the document, a popover beside the block: it opens with
 * no script, by keyboard and pointer, and closes with Escape or a press
 * outside it. A browser without popovers shows the definitions after their
 * block. Definitions here don't link their own words.
 */

const ignore = () => {};
/** A payload's cards and lexicon, as the app's linker reads them. */
function scopeOf(lesson: ProblemLessonView, prefix: string): TermScope | null {
  if (!lesson.glossary?.length || !lesson.glossaryLexicon) return null;
  return {
    prefix,
    glossary: {
      cards: new Map(lesson.glossary.map((card) => [card.id, card])),
      lexicon: lesson.glossaryLexicon,
      open: ignore,
      openList: ignore,
    },
  };
}

/** One lesson's glossary on the page: its blocks link their words, and
 * the definitions of the words they link follow. `prefix` keeps its ids
 * apart from another rendering of the same lesson. */
export function LibraryGlossary({
  lesson,
  prefix,
  blocks,
  children,
}: {
  lesson: ProblemLessonView;
  prefix: string;
  /** Every block the lesson renders here, so only linked words get a
   * definition. */
  blocks: readonly (readonly string[])[];
  children: ReactNode;
}) {
  const scope = scopeOf(lesson, prefix);
  if (!scope) return <>{children}</>;
  const linked = new Set(
    blocks.flatMap((texts) => [
      ...blockValue(texts, scope.glossary).first.keys(),
    ]),
  );
  const cards = [...linked]
    .map((id) => scope.glossary.cards.get(id))
    .filter((card): card is GlossaryCard => !!card);
  return (
    <TermScopeContext.Provider value={scope}>
      {children}
      {cards.length > 0 && (
        <div className="library-terms">
          {cards.map((card) => (
            <Definition
              key={card.id}
              id={definitionId(scope, card.id)}
              card={card}
            />
          ))}
        </div>
      )}
    </TermScopeContext.Provider>
  );
}

/** A term's definition, as its card in the app says it. */
function Definition({ id, card }: { id: string; card: GlossaryCard }) {
  const title = `${id}-title`;
  return (
    <div
      id={id}
      popover="auto"
      className="library-term"
      role="dialog"
      aria-labelledby={title}
    >
      <div className="term-card-header">
        <div className="term-card-titles">
          <p className="term-card-title" id={title}>
            <ReadingMath text={card.term} />
          </p>
        </div>
        <button
          type="button"
          className="term-card-close"
          popoverTarget={id}
          popoverTargetAction="hide"
          aria-label="Close"
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M5.5 5.5l9 9m0-9-9 9" />
          </svg>
        </button>
      </div>
      <div className="term-card-body">
        <p className="term-card-plain">
          <ReadingMath text={card.plain} />
        </p>
        {card.example && (
          <p className="term-card-example">
            <span className="term-card-label">Example</span>
            <ReadingMath text={card.example} />
          </p>
        )}
      </div>
    </div>
  );
}
