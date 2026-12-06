import { createContext, useContext, type ReactNode } from "react";
import type { TermId } from "../glossary/types";
import {
  blockValue,
  type GlossaryBlockValue,
  type GlossaryValue,
} from "../web/ui/glossary-context";

/* How a library page's texts link their glossary words (library/glossary.tsx
 * gives the definitions): the contexts ReadingMath reads, and the word. */

export type TermScope = {
  glossary: GlossaryValue;
  /** Makes each definition's id unique on the page. */
  prefix: string;
};
export const TermScopeContext = createContext<TermScope | null>(null);
const BlockContext = createContext<GlossaryBlockValue | null>(null);

export const definitionId = (scope: TermScope, id: TermId) =>
  `${scope.prefix}-${id}`;

/** Texts that link only the first use of each term among them (the app's
 * GlossaryBlock). */
export function LibraryGlossaryBlock({
  texts,
  children,
}: {
  texts: readonly string[];
  children: ReactNode;
}) {
  const scope = useContext(TermScopeContext);
  return (
    <BlockContext.Provider
      value={scope ? blockValue(texts, scope.glossary) : null}
    >
      {children}
    </BlockContext.Provider>
  );
}

/** Where a text links its words: the scope, its block and its place in the
 * block. Null outside a block, or for a text the block doesn't hold. */
export function useTermLinks(text: string) {
  const scope = useContext(TermScopeContext);
  const block = useContext(BlockContext);
  if (!scope || !block) return null;
  const index = block.texts.indexOf(text);
  return index < 0 ? null : { scope, block, index };
}

/** A glossary word in running text: the app's look (glossary-term.css),
 * opening its definition. */
export function LibraryTerm({
  scope,
  id,
  text,
}: {
  scope: TermScope;
  id: TermId;
  text: string;
}) {
  // The last word keeps its "?" (Term.tsx).
  const cut = text.lastIndexOf(" ") + 1;
  return (
    <button
      type="button"
      className="glossary-term"
      popoverTarget={definitionId(scope, id)}
      aria-label={`${text}, what does this mean?`}
    >
      {text.slice(0, cut)}
      <span className="glossary-term-end">
        {text.slice(cut)}
        <span className="glossary-term-mark" aria-hidden="true">
          ?
        </span>
      </span>
    </button>
  );
}
