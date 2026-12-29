import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import type { RewardReport } from "../../../rewards/class-contracts";
import { useSessionOrNull } from "../../lib/session";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { DataGrid, type DataGridColumn } from "../../ui/DataGrid";
import { EmptyState } from "../../ui/EmptyState";
import { Meter } from "../../ui/Meter";
import { Segmented } from "../../ui/Segmented";
import { StatRow, StatTile } from "../../ui/StatTile";
import { savedWords } from "../market/units";
import { useScreenView } from "../school/view-store";
import { rewardReportOptions } from "./api";
import { periodOf, rewardRange, type RewardPeriod } from "./period";
import type { RewardWords } from "./RewardsControls";
import styles from "./Rewards.module.css";

type Row = RewardReport["students"][number];
const PERIODS: { value: RewardPeriod; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "week", label: "7 days" },
  { value: "month", label: "28 days" },
];

const minutes = (value: number) =>
  value >= 60
    ? `${Math.floor(value / 60)} h ${Math.round(value % 60)} min`
    : value > 0 && value < 1
      ? "under 1 min"
      : `${Math.round(value)} min`;
/** Banked seconds as minutes: the bank is time. */
const banked = (seconds: number) => minutes(seconds / 60);
const percent = (share: number) => `${Math.round(share * 100)}%`;
/** The class's share: its market minutes over market and practice. */
function classShare(rows: readonly Row[]) {
  const market = rows.reduce((sum, row) => sum + row.marketMinutes, 0);
  const practice = rows.reduce((sum, row) => sum + row.practiceMinutes, 0);
  return {
    market,
    practice,
    share: market + practice > 0 ? market / (market + practice) : null,
  };
}

/** The share as a short bar and its percent: length carries it, one hue,
 * so no color reads as a verdict. Nothing yet is a dash, in the same room. */
function Share({ row }: { row: Row }) {
  return (
    <span className={styles.share}>
      {row.rewardShare === null ? (
        <span className={styles.shareTrack} aria-hidden="true" />
      ) : (
        <Meter
          bare
          value={Math.round(row.rewardShare * 100)}
          label={`${row.name}: share of time spent playing`}
        />
      )}
      <span className={styles.sharePercent}>
        {row.rewardShare === null ? "–" : percent(row.rewardShare)}
      </span>
    </span>
  );
}

const columns = (words: RewardWords): DataGridColumn<Row>[] => [
  {
    id: "name",
    header: words.one[0]!.toUpperCase() + words.one.slice(1),
    width: 150,
    grow: true,
    compare: (a, b) => a.name.localeCompare(b.name),
    cell: (row) => (
      <span className={styles.name}>
        <span>{row.name}</span>
        {row.leftOff && <Badge>Left off</Badge>}
      </span>
    ),
  },
  {
    id: "share",
    header: "Share playing",
    width: 170,
    compare: (a, b) => (a.rewardShare ?? -1) - (b.rewardShare ?? -1),
    firstSort: "descending",
    cell: (row) => <Share row={row} />,
    cellLabel: (row) =>
      row.rewardShare === null ? "No time yet" : percent(row.rewardShare),
  },
  {
    id: "practice",
    header: "Practice",
    width: 96,
    align: "end",
    compare: (a, b) => a.practiceMinutes - b.practiceMinutes,
    firstSort: "descending",
    cell: (row) => minutes(row.practiceMinutes),
  },
  {
    id: "market",
    // The visit's whole clock, avatar items and games together.
    header: "Played",
    width: 96,
    align: "end",
    compare: (a, b) => a.marketMinutes - b.marketMinutes,
    firstSort: "descending",
    cell: (row) => minutes(row.marketMinutes),
  },
  {
    id: "games",
    // Part of the market's minutes, not beside them.
    header: "In games",
    headerDetail: "of played",
    width: 96,
    align: "end",
    compare: (a, b) => a.gameMinutes - b.gameMinutes,
    firstSort: "descending",
    cell: (row) => minutes(row.gameMinutes),
  },
  {
    id: "earned",
    header: "Earned",
    width: 84,
    align: "end",
    compare: (a, b) => a.earnedSeconds - b.earnedSeconds,
    firstSort: "descending",
    cell: (row) => banked(row.earnedSeconds),
  },
  {
    id: "spent",
    header: "Spent",
    width: 84,
    align: "end",
    compare: (a, b) => a.spentSeconds - b.spentSeconds,
    firstSort: "descending",
    cell: (row) => banked(row.spentSeconds),
  },
];

/** One row on a phone: the name and the share on one line, then the
 * minutes, then the time earned and spent. Every row the same height. */
function Card({ row }: { row: Row }) {
  return (
    <div className={styles.card}>
      <span className={styles.cardHead}>
        <span className={styles.name}>
          <strong>{row.name}</strong>
          {row.leftOff && <Badge>Left off</Badge>}
        </span>
        <Share row={row} />
      </span>
      <span className={styles.cardLine}>
        {/* Games are inside the minutes played, never a third part. */}
        Practiced {minutes(row.practiceMinutes)} · played{" "}
        {minutes(row.marketMinutes)} ({minutes(row.gameMinutes)} in games)
      </span>
      <span className={styles.cardLine}>
        {banked(row.earnedSeconds)} earned, {banked(row.spentSeconds)} spent
      </span>
    </div>
  );
}

/** Rows the size of the real ones, while the first read is on its way. */
function Skeleton({ count }: { count: number }) {
  return (
    <div className={styles.skeleton} aria-busy="true" aria-label="Loading">
      <div className={`amp-skeleton ${styles.skeletonStats}`} />
      {Array.from({ length: Math.max(1, count) }, (_, index) => (
        <div key={index} className={`amp-skeleton ${styles.skeletonRow}`} />
      ))}
    </div>
  );
}

/**
 * Per student, for the period chosen: time earned and spent, minutes in
 * the market and in games beside minutes practicing, and the market's share
 * of that time, the number to read first. The period is this screen's view
 * (school/view-store.ts): Back, Forward and a refresh keep it.
 */
export function RewardsReport({
  classId,
  words,
  expected,
}: {
  classId: string;
  words: RewardWords;
  /** How many rows to hold room for before the first read. */
  expected: number;
}) {
  const session = useSessionOrNull();
  const [view, setView] = useScreenView<{ period: string }>();
  const period = periodOf(view.period);
  const report = useQuery({
    ...rewardReportOptions(session, classId, rewardRange(period)),
    placeholderData: keepPreviousData,
  });
  useEffect(() => {
    if (report.isError)
      console.error("The rewards report didn't load", report.error);
  }, [report.isError, report.error]);
  const data = report.data;
  const total = data ? classShare(data.students) : null;
  return (
    <div className={styles.report} data-rewards-report="">
      <div className={styles.periods}>
        <Segmented
          label="Period"
          options={PERIODS}
          value={period}
          compact
          dense
          onChange={(next) => setView({ period: next })}
        />
      </div>
      {data && total ? (
        <div
          className={styles.reportBody}
          aria-busy={report.isPlaceholderData || undefined}
        >
          <StatRow label={`The whole ${words.place}`}>
            <StatTile
              label="Share playing"
              value={total.share === null ? "–" : percent(total.share)}
            />
            <StatTile label="Practiced" value={minutes(total.practice)} />
            <StatTile label="Played" value={minutes(total.market)} />
          </StatRow>
          {data.students.length ? (
            <DataGrid
              label={`Games by ${words.one}`}
              columns={columns(words)}
              rows={data.students}
              rowKey={(row) => row.personId}
              defaultSort={{ column: "name", direction: "ascending" }}
              card={(row) => <Card row={row} />}
              cardLayout="list"
              cardEstimate={96}
              rowHeight={52}
            />
          ) : (
            <EmptyState title={`No ${words.many} yet`}>
              {`${words.many[0]!.toUpperCase()}${words.many.slice(1)} added to this ${words.place} show here.`}
            </EmptyState>
          )}
        </div>
      ) : report.isError ? (
        <EmptyState
          title="The report didn’t load"
          action={
            <Button variant="primary" onClick={() => void report.refetch()}>
              Try again
            </Button>
          }
        >
          Check your connection, then try again.
        </EmptyState>
      ) : (
        <Skeleton count={expected} />
      )}
    </div>
  );
}

/**
 * A family's children on their Games page: the time each has to play now,
 * then what they practiced, earned and played in the period chosen. A few
 * rows, never a table.
 */
export function FamilyGamesReport({
  classId,
  on,
  entry,
  order,
}: {
  classId: string;
  /** Games are on for the family. */
  on: boolean;
  /** The children as Today lists them, by roster person. */
  order: readonly (string | undefined)[];
  /** Seconds a child must have saved before they can play. */
  entry: number;
}) {
  const session = useSessionOrNull();
  const [view, setView] = useScreenView<{ period: string }>();
  const period = periodOf(view.period);
  const report = useQuery({
    ...rewardReportOptions(session, classId, rewardRange(period)),
    placeholderData: keepPreviousData,
  });
  useEffect(() => {
    if (report.isError)
      console.error("What the kids played didn't load", report.error);
  }, [report.isError, report.error]);
  if (!report.data)
    return report.isError ? (
      <p>
        What the kids played didn’t load.{" "}
        <Button variant="quiet" onClick={() => void report.refetch()}>
          Try again
        </Button>
      </p>
    ) : (
      <Skeleton count={3} />
    );
  const rows = [...report.data.students].sort(
    (a, b) => order.indexOf(a.personId) - order.indexOf(b.personId),
  );
  return (
    <div className={styles.report} data-family-games-report="">
      <div className={styles.periods}>
        <Segmented
          label="Period"
          options={PERIODS}
          value={period}
          compact
          dense
          onChange={(next) => setView({ period: next })}
        />
      </div>
      <ul className={styles.kids} aria-label="Your kids">
        {rows.map((row) => (
          <li key={row.personId} className={styles.kid}>
            <strong>{row.name}</strong>
            <span className={styles.kidTime}>
              {row.leftOff || !on
                ? "Off"
                : row.balanceSeconds > 0 && row.balanceSeconds >= entry
                  ? `${Math.floor(row.balanceSeconds / 60)} min to play`
                  : `${savedWords(row.balanceSeconds, entry)} earned`}
            </span>
            <span className={styles.cardLine}>
              {[
                row.practiceMinutes > 0
                  ? `Practiced ${minutes(row.practiceMinutes)}`
                  : // No minutes, but something earned or played: a server
                    // from before any answer counted as practice sends none
                    // for a few quick answers, and time is also earned in a
                    // game. Nothing is said about practice either way.
                    row.earnedSeconds <= 0 &&
                    row.gameMinutes <= 0 &&
                    "No practice",
                row.earnedSeconds > 0 && `earned ${banked(row.earnedSeconds)}`,
                row.gameMinutes > 0 && `played ${minutes(row.gameMinutes)}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
