import { Fragment } from "react";
import { useRouterState } from "@tanstack/react-router";
import { buttonClass } from "../../../ui/Button";
import { PageSection } from "../../../ui/PageSection";
import { RowButton, RowList } from "../../../ui/RowList";
import { sheetOf, useSheet, useSheetNav } from "../../../nav/sheet";
import { PayLink } from "../../pay/link";
import { AddChildrenSheet } from "../AddChildren";
import { AddAction } from "../TutoringGroup";
import type { FamilyChild } from "../api";
import { accessUntil, sharedAccessOf } from "../access";
import { ChildSettingsSheet } from "../Child";
import type { FamilyPlace } from "../FamilyFrame";
import styles from "../Family.module.css";

/** The sheet a child's row opens (nav/sheet.ts). */
export const childSheet = (learner: string) => `child:${learner}`;

/** A child's line under their name: born, and their access or free
 * problems left. Access every child shares is Plan's to say, once. */
export function childMeta(child: FamilyChild, shared = false): string {
  const born = child.birthYear
    ? `Born ${child.birthYear}`
    : "Birth year not set";
  if (shared) return born;
  if (child.access.hasAccess) {
    const until = accessUntil(child);
    return until ? `${born} · Active through ${until}` : `${born} · Active`;
  }
  const left = child.access.freeAllowance.problems.remaining;
  return `${born} · ${left} free ${left === 1 ? "problem" : "problems"} left`;
}

/**
 * Settings › Children (the IA v2 spec, §3.1): a row a child, the whole of it opening
 * that child's settings in a sheet over Settings (founder, 2026-11-16), and
 * for the parent who buys, Continue with AMP beside a child whose free
 * problems are used, opening Pay over Settings. Adding a child is a sheet
 * too: consent is never asked first.
 */
export function ChildrenSection({ place }: { place: FamilyPlace }) {
  const { data } = place;
  const children = data?.children ?? [];
  const shared = sharedAccessOf(children);
  const sheets = useSheetNav();
  const open = useRouterState({
    select: (state) => sheetOf(state.location.state),
  });
  const adding = useSheet("add-children");
  const add = !!data?.capabilities.addChildren;
  const shown = children.find((child) => open === childSheet(child.id));
  return (
    <PageSection
      title="Children"
      titleId="family-children"
      data-settings-children=""
    >
      {children.length ? (
        <RowList label="Children">
          {children.map((child) => (
            <Fragment key={child.id}>
              <RowButton
                title={child.name}
                meta={childMeta(child, !!shared)}
                data-settings-child={child.id}
                data-child-settings-open={child.id}
                onClick={() => sheets.show(childSheet(child.id))}
              />
              {child.capabilities.continuePurchase &&
                !child.access.hasAccess &&
                child.access.freeAllowance.problems.remaining === 0 && (
                  <li className={styles.rowPay}>
                    <PayLink
                      learnerId={child.id}
                      className={buttonClass("primary")}
                      data-continue={child.id}
                    >
                      Continue with AMP
                    </PayLink>
                  </li>
                )}
            </Fragment>
          ))}
        </RowList>
      ) : (
        <p className={styles.footnote}>No children yet.</p>
      )}
      {add && (
        <div>
          <AddAction onClick={adding.show}>Add a child</AddAction>
        </div>
      )}
      {shown && (
        <ChildSettingsSheet
          place={place}
          child={shown}
          open
          onOpenChange={(next) => {
            if (!next) sheets.close(childSheet(shown.id));
          }}
        />
      )}
      {add && (
        <AddChildrenSheet
          open={adding.open}
          onOpenChange={adding.onOpenChange}
        />
      )}
    </PageSection>
  );
}
