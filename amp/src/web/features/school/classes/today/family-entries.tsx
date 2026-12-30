import { Link } from "@tanstack/react-router";
import type { ApprovalRowResource } from "../../../../../family/approval-contracts";
import { buttonClass } from "../../../../ui/Button";
import type { FeedEntry } from "./Feed";

const students = (n: number) => (n === 1 ? "1 student" : `${n} students`);

/** A tutoring group's other families on its Today: whose parent hasn't
 * approved, and whose hasn't been asked. Each leads to the list that says
 * who. Nothing once every family is in. */
export function familyEntries(
  rows: readonly ApprovalRowResource[],
  place: { org: string; class: string },
): FeedEntry[] {
  const count = (...states: ApprovalRowResource["status"][]) =>
    rows.filter((row) => states.includes(row.status)).length;
  const waiting = count("waiting", "expired");
  const uninvited = count("unnamed");
  const see = (label: string) => (
    <Link
      to="/school/$org/classes/$class/roster"
      params={place}
      className={buttonClass("secondary")}
    >
      {label}
    </Link>
  );
  return [
    ...(waiting
      ? [
          {
            id: "families-waiting",
            title: `${students(waiting)} waiting for a parent to approve`,
            detail: "Send the link again, or copy it and send it yourself.",
            mark: "status" as const,
            actions: see("See who"),
          },
        ]
      : []),
    ...(uninvited
      ? [
          {
            id: "families-invite",
            title: `Invite the parents of ${students(uninvited)}`,
            detail:
              "Students can practice meanwhile. Each parent gets a link to approve and add their child’s name.",
            mark: "status" as const,
            actions: see("Invite parents"),
          },
        ]
      : []),
  ];
}
