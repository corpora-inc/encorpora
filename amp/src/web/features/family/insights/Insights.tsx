import { useQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  FAMILY_QUESTIONS_A_DAY,
  FREE_QUESTIONS,
  type InsightAnswer,
  type InsightStatus,
} from "../../../../ai/insights/contracts";
import { closeTo } from "../../../lib/return-to";
import { EntityLink } from "../../../nav/links";
import { Button, buttonClass } from "../../../ui/Button";
import { EmptyState } from "../../../ui/EmptyState";
import { CloseControl, LayerBackProvider } from "../../../ui/LayerControls";
import type { FamilyChild } from "../api";
import { FamilyFrame, familyHref, useFamilyPlace } from "../FamilyFrame";
import { PayLink } from "../../pay/link";
import { useAskAbout } from "./about";
import { familyInsights, insightStatusOptions } from "./api";
import { AskMark } from "./AskMark";
import mark from "./AskMark.module.css";
import { Conversation, Questions, useWindowFrame } from "./Conversation";
import styles from "./Insights.module.css";

export { loadInsights } from "./api";

/** The child a skill in an answer is for: the one its own paragraph names;
 * else the only one the answer opens, or the one whose page the question
 * came from. Nobody when that leaves more than one. */
export function childFor(
  skill: string,
  answer: Pick<InsightAnswer, "records" | "suggestion" | "actions">,
  children: readonly Pick<FamilyChild, "id" | "name">[],
  from: string | undefined,
): string | undefined {
  const paragraphs = `${answer.records}\n${answer.suggestion ?? ""}`
    .toLowerCase()
    .split(/\n+/)
    .filter((text) => text.includes(skill.toLowerCase()));
  for (const text of paragraphs) {
    const words = new Set(text.match(/[\p{L}\p{N}]+/gu));
    const named = children.filter((child) =>
      (child.name.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).every((part) =>
        words.has(part),
      ),
    );
    if (named.length === 1) return named[0]!.id;
  }
  const kids = answer.actions.flatMap(({ to }) =>
    to.kind === "child" ? [to.learner] : [],
  );
  return kids.length > 1 ? undefined : (kids[0] ?? from);
}

/** What a parent usually wants to know, about their own kids. */
export function firstQuestions(names: readonly string[]): string[] {
  const [first] = names;
  if (!first) return [];
  return names.length > 1
    ? [
        "How is everyone doing?",
        ...names.slice(0, 3).map((name) => `What should ${name} work on next?`),
      ]
    : [
        `What should ${first} work on this week?`,
        `How is ${first} doing?`,
        `Which skills is ${first} Strong on?`,
      ];
}

/**
 * Insights (`/family/<family>/ask`): a parent asks about their kids' practice
 * and reads two labeled parts, what the records say and what the AI suggests
 * (docs/ai-help.md). It has the whole window: its own bar with the cross
 * back, over the conversation. Before the first question it says what is
 * sent and who writes the answer.
 */
export function FamilyInsightsScreen() {
  const place = useFamilyPlace();
  const { data, family, session } = place;
  const router = useRouter();
  const asking = familyInsights(session, family);
  const status = useQuery({
    ...insightStatusOptions(session, asking),
    enabled: !!data?.capabilities.askInsights,
  });
  const frame = useWindowFrame();
  const children = data?.children ?? [];
  const about = useAskAbout((state) => state.child);
  const one = children.find((child) => child.id === about);
  if (data && !data.capabilities.askInsights)
    return (
      <FamilyFrame place={place}>
        <EmptyState
          title="Questions aren’t available on this account"
          action={
            <Link
              to="/$"
              params={{ _splat: familyHref(family) }}
              className={buttonClass("primary")}
            >
              Open Today
            </Link>
          }
        />
      </FamilyFrame>
    );
  return (
    <FamilyFrame place={place} loading={!!data && status.isPending} immersive>
      <div ref={frame} className={styles.screen} data-insights="">
        <header className={styles.bar}>
          <h1 className={styles.title}>
            <span className={mark.orb}>
              <AskMark />
            </span>
            Ask AMP
          </h1>
          <LayerBackProvider
            value={() => closeTo(router, `/${familyHref(family)}`)}
          >
            <CloseControl />
          </LayerBackProvider>
        </header>
        <Conversation
          place={asking}
          start={(ask) => (
            <Start>
              <h2>What would you like to know?</h2>
              <Questions
                questions={firstQuestions(
                  (one ? [one] : children).map((child) => child.name),
                )}
                ask={ask}
              />
              <p className={styles.fine}>
                AI answers from your kids’ records, sent without their names.
              </p>
            </Start>
          )}
          open={({ label, to }, answer) => {
            if (to.kind === "child")
              return (
                <Link
                  to="/$"
                  params={{ _splat: familyHref(family, `kids/${to.learner}`) }}
                  className={buttonClass("secondary")}
                >
                  {label}
                </Link>
              );
            if (to.kind !== "skill") return null;
            const id = childFor(label, answer, children, one?.id);
            const child = children.find((entry) => entry.id === id);
            return (
              <EntityLink
                entity={{ kind: "skill", id: to.skill }}
                // The skill offers this child's practice.
                with={{ for: id }}
                className={buttonClass("secondary")}
              >
                {child && children.length > 1
                  ? `${child.name}: ${label}`
                  : label}
              </EntityLink>
            );
          }}
          instead={
            <div className={styles.suggestions} role="group" aria-label="Open">
              {children.map((child) => (
                <Link
                  key={child.id}
                  to="/$"
                  params={{ _splat: familyHref(family, `kids/${child.id}`) }}
                  className={styles.suggestion}
                >
                  {child.name}’s progress
                </Link>
              ))}
            </div>
          }
          done={(none, restart) => (
            <Done
              none={none}
              family={family}
              restart={restart}
              buyer={
                data?.capabilities.manageBilling
                  ? children.find((child) => !child.access.hasAccess)
                  : undefined
              }
            />
          )}
        />
      </div>
    </FamilyFrame>
  );
}

/** Nothing asked yet: the mark, over what there is to do. */
const Start = ({ children }: { children: ReactNode }) => (
  <div className={styles.start}>
    <span className={mark.orb}>
      <AskMark />
    </span>
    {children}
  </div>
);

/** Why there is no question box now, and what to do instead. */
function Done({
  none,
  family,
  restart,
  buyer,
}: {
  none: InsightStatus["none"];
  family: string;
  restart: () => void;
  buyer: FamilyChild | undefined;
}) {
  return (
    <div className={styles.done} data-insights-done="">
      <p>
        {!none
          ? "Start a new set of questions."
          : none === "free"
            ? `You’ve asked your ${FREE_QUESTIONS} free questions. With AMP, ask ${FAMILY_QUESTIONS_A_DAY} a day.`
            : none === "today"
              ? "That’s all the questions for today. Ask more tomorrow."
              : "AI answers are paused until tomorrow."}
      </p>
      {!none ? (
        <Button variant="primary" onClick={restart}>
          New questions
        </Button>
      ) : none === "free" && buyer ? (
        <PayLink learnerId={buyer.id} className={buttonClass("primary")}>
          Get access
        </PayLink>
      ) : (
        <Link
          to="/$"
          params={{ _splat: familyHref(family) }}
          className={buttonClass("secondary")}
        >
          Open Today
        </Link>
      )}
    </div>
  );
}
