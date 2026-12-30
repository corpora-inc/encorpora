/** Small presentational pieces shared by the screens. */
import type { ReactNode } from "react";

export function GradeBadge({ grade }: { grade: string }) {
  return (
    <span className={`badge grade-${grade.replace("*", "star")}`}>
      grade {grade}
    </span>
  );
}

export function FlagBadge({ flagId }: { flagId?: string | undefined }) {
  if (flagId === undefined) return null;
  return <span className="badge flag">experiment flag: {flagId}</span>;
}

export function Weightbar({ weight }: { weight: number }) {
  return (
    <span className="grow weightbar">
      <span style={{ width: `${Math.round(weight * 100)}%` }} />
    </span>
  );
}

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string | undefined;
}) {
  return <section className={className ? `card ${className}` : "card"}>{children}</section>;
}
