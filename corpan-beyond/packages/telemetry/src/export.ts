/**
 * srs-benchmark export. The public benchmark's log format
 * (card_id, review_th, delta_t, rating) keeps our scheduler measurable
 * against published algorithms on equal terms.
 */
import { toSrsBenchmarkRows, type ReviewEvent } from "@corpan-beyond/schema";

export const SRS_BENCHMARK_HEADER = "card_id,review_th,delta_t,rating";

function csvField(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/**
 * Deterministic: cards in first-seen order, each card's reviews in time
 * order, exactly as the schema's row builder emits them.
 */
export function srsBenchmarkCsv(events: readonly ReviewEvent[]): string {
  const lines = toSrsBenchmarkRows(events).map(
    (row) => `${csvField(row.card_id)},${row.review_th},${row.delta_t},${row.rating}`,
  );
  return [SRS_BENCHMARK_HEADER, ...lines].join("\n") + "\n";
}
