/**
 * Sales metrics for the Dashboard (same definitions as the Plenum reference). Pure functions:
 * the page loads the rows and passes "now", so they are easy to test.
 */

export type MetricLead = {
  id: string;
  created_at: string;
  stage: string;
  deal_value_cents: number | null;
  won_at: string | null;
  first_human_attempt_at: string | null;
  lost_reason: string | null;
  assigned_user_id: string | null;
  source_id: string | null;
};

export type MetricVisit = { lead_id: string; status: string; confirmed_start: string | null };

/** Lead ids that reached a stage at some point (from stage_changed events). */
export type Reached = { estimate: Set<string>; recovery: Set<string> };

const BOOKED_STAGES = new Set([
  "appointment_requested",
  "appointment_confirmed",
  "visited",
  "estimate",
  "recovery",
  "won",
]);
const VISITED_STAGES = new Set(["visited", "estimate", "recovery", "won"]);
const ESTIMATE_STAGES = new Set(["estimate", "recovery", "won"]);
export const OPEN_QUOTE_STAGES = new Set(["estimate", "recovery"]);

export type Metrics = {
  total: number;
  contacted: number;
  booked: number;
  visitedLeads: number;
  est: number;
  won: number;
  rev: number;
  rec: number;
  visits: number;
  lost: MetricLead[];
  avgRespMs: number | null;
  contactRate: number;
  bookRate: number;
  closeRate: number;
  ticket: number;
};

const ms = (iso: string | null) => (iso ? Date.parse(iso) : NaN);
const inRange = (t: number, from: number, to: number) => t >= from && t < to;

export function computeMetrics(
  leads: MetricLead[],
  visits: MetricVisit[],
  reached: Reached,
  from: number,
  to: number,
): Metrics {
  const requested = new Set(visits.map((v) => v.lead_id));
  const completed = new Set(visits.filter((v) => v.status === "completed").map((v) => v.lead_id));
  const cohort = leads.filter((l) => inRange(ms(l.created_at), from, to));

  const contacted = cohort.filter((l) => l.first_human_attempt_at || l.stage !== "new").length;
  const booked = cohort.filter((l) => requested.has(l.id) || BOOKED_STAGES.has(l.stage)).length;
  const visitedLeads = cohort.filter(
    (l) => completed.has(l.id) || VISITED_STAGES.has(l.stage),
  ).length;
  const est = cohort.filter(
    (l) => ESTIMATE_STAGES.has(l.stage) || reached.estimate.has(l.id) || reached.recovery.has(l.id),
  ).length;

  // Revenue counts by the day the job was won, whatever the lead's arrival date.
  const wonInRange = leads.filter((l) => l.stage === "won" && inRange(ms(l.won_at), from, to));
  const rev = wonInRange.reduce((a, l) => a + (l.deal_value_cents ?? 0), 0);
  const rec = wonInRange
    .filter((l) => reached.recovery.has(l.id))
    .reduce((a, l) => a + (l.deal_value_cents ?? 0), 0);

  const responses = cohort
    .filter((l) => l.first_human_attempt_at)
    .map((l) => ms(l.first_human_attempt_at) - ms(l.created_at))
    .filter((d) => d >= 0);
  const avgRespMs = responses.length
    ? responses.reduce((a, d) => a + d, 0) / responses.length
    : null;

  const visitCount = visits.filter(
    (v) => v.status === "completed" && inRange(ms(v.confirmed_start), from, to),
  ).length;

  const total = cohort.length;
  return {
    total,
    contacted,
    booked,
    visitedLeads,
    est,
    won: wonInRange.length,
    rev,
    rec,
    visits: visitCount,
    lost: cohort.filter((l) => l.stage === "lost"),
    avgRespMs,
    contactRate: total ? contacted / total : 0,
    bookRate: total ? booked / total : 0,
    closeRate: est ? wonInRange.length / est : 0,
    ticket: wonInRange.length ? rev / wonInRange.length : 0,
  };
}

/** Change vs the previous period, as Plenum shows it ("▲ 12%"); null when not meaningful. */
export function delta(
  cur: number,
  prev: number | null | undefined,
  lowerIsBetter = false,
): { cls: "up" | "dn" | "fl"; text: string } | null {
  if (prev === null || prev === undefined || !Number.isFinite(prev)) return null;
  if (prev === 0 && cur === 0) return null;
  if (prev === 0) return { cls: "up", text: "new" };
  const ch = ((cur - prev) / Math.abs(prev)) * 100;
  if (Math.abs(ch) < 0.5) return { cls: "fl", text: "0%" };
  const good = lowerIsBetter ? ch < 0 : ch > 0;
  return { cls: good ? "up" : "dn", text: `${ch > 0 ? "▲" : "▼"} ${Math.abs(ch).toFixed(0)}%` };
}

/** Splits [from, to) into n buckets: closed revenue and new leads per bucket. */
export function buckets(
  leads: MetricLead[],
  from: number,
  to: number,
  n: number,
): { starts: number[]; rev: number[]; cnt: number[] } {
  const size = (to - from) / n;
  const rev = new Array<number>(n).fill(0);
  const cnt = new Array<number>(n).fill(0);
  const starts = Array.from({ length: n }, (_, i) => from + i * size);
  for (const l of leads) {
    let i = Math.floor((ms(l.created_at) - from) / size);
    if (i >= 0 && i < n) cnt[i] = (cnt[i] ?? 0) + 1;
    if (l.stage === "won" && l.won_at) {
      i = Math.floor((ms(l.won_at) - from) / size);
      if (i >= 0 && i < n) rev[i] = (rev[i] ?? 0) + (l.deal_value_cents ?? 0);
    }
  }
  return { starts, rev, cnt };
}

export function formatDuration(msValue: number): string {
  const min = Math.round(msValue / 60000);
  if (min < 60) return `${min} min`;
  const h = msValue / 3600000;
  if (h < 48) return `${h.toFixed(h < 10 ? 1 : 0)} h`;
  return `${(h / 24).toFixed(1)} d`;
}

export function pct(value: number): string {
  return `${Math.round(value * 100)}%`;
}
