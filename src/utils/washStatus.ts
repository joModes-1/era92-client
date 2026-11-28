/**
 * Wash statuses in words a customer reads. The raw codes ("in_progress",
 * "requested") used to be shown as they came from the server, which reads
 * as unfinished.
 */
const LABELS: Record<string, string> = {
  requested: 'Booked',
  in_progress: 'Washing',
  ready: 'Ready',
  settled: 'Paid',
  cancelled: 'Cancelled',
  disputed: 'Under review',
  reversed: 'Refunded',
};

export function washStatusLabel(status?: string | null): string {
  if (!status) return '';
  return LABELS[status] ?? status.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

/** Statuses that never cost the customer anything. */
export function isUnpaidOutcome(status?: string | null): boolean {
  return status === 'cancelled' || status === 'reversed';
}

/**
 * "24 Nov" from a server timestamp, in the phone's own time zone. Slicing
 * the ISO string gave the UTC date, which is the day before for anything
 * after 9 p.m. in Uganda.
 */
export function shortDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/** "2026-11" — the phone's local month of a server timestamp. */
export function localMonthKey(iso?: string | null): string {
  if (!iso) return 'unknown';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return 'unknown';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
