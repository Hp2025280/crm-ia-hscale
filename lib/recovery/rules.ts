import { z } from "zod";

/**
 * Visit reports, quotes, financing and sales recovery (Plenum rules). Pure module: shared by
 * server actions, pages and forms.
 */

export const OBJECTIONS = [
  "price",
  "spouse",
  "quotes",
  "timing",
  "financing",
  "trust",
  "notnow",
  "other",
] as const;
export type Objection = (typeof OBJECTIONS)[number];

/**
 * Playbook v1.0 "Status e motivos de perda": competitor, price, timing, scope, withdrew, not
 * eligible. "No response" is not a loss — the lead goes to Dormant.
 */
export const LOSS_REASONS = [
  "price",
  "competitor",
  "timing",
  "scope",
  "withdrew",
  "notfit",
  "other",
] as const;
export type LossReason = (typeof LOSS_REASONS)[number];

export const OUTCOMES = ["visited", "estimate", "followup", "won", "lost"] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const NEXT_STEPS = ["call", "sms", "email", "quote", "visit"] as const;
export type NextStep = (typeof NEXT_STEPS)[number];

export const PHOTO_CATEGORIES = ["before", "during", "after", "problem", "label"] as const;
export type PhotoCategory = (typeof PHOTO_CATEGORIES)[number];

export const PHOTO_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
} as const;
/** Per photo, after the browser downscales it (Server Action body limit is 4 MB). */
export const MAX_PHOTO_BYTES = 3_800_000;
export const MAX_PHOTOS_PER_REPORT = 12;

export const CHANNELS = ["call", "sms", "email"] as const;
export type Channel = (typeof CHANNELS)[number];

export const ATTEMPT_OUTCOMES = [
  "noanswer",
  "talked",
  "callback",
  "interested",
  "notinterested",
] as const;
export type AttemptOutcome = (typeof ATTEMPT_OUTCOMES)[number];

/** Lead stage after a report, by outcome (Plenum). null = keep the current stage. */
export function stageAfterReport(current: string, outcome: Outcome): string | null {
  if (outcome === "won") return "won";
  if (outcome === "lost") return "lost";
  if (outcome === "estimate") return "estimate";
  if (outcome === "followup") return "recovery";
  // "visited": only moves leads that were still before the visit.
  const before = [
    "new",
    "contacting",
    "qualified",
    "appointment_requested",
    "appointment_confirmed",
  ];
  return before.includes(current) ? "visited" : null;
}

/* ---------- financing ---------- */

export const financingPlanSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().min(1).max(60),
  apr: z.number().min(0).max(40),
  months: z.int().min(1).max(240),
});
export type FinancingPlan = z.infer<typeof financingPlanSchema>;
export const financingSchema = z.array(financingPlanSchema).max(6);

/**
 * Plans the company approved. There are no defaults: the playbook says lender, APR and terms
 * must be confirmed before the simulator is turned on, so with no plans it stays hidden.
 */
export function financingPlans(stored: unknown): FinancingPlan[] {
  const parsed = financingSchema.safeParse(stored);
  return parsed.success ? parsed.data : [];
}

/** Monthly payment (amortized). Amounts in cents. */
export function monthlyPayment(principalCents: number, apr: number, months: number): number {
  if (principalCents <= 0 || months <= 0) return 0;
  const r = apr / 1200;
  return r ? (principalCents * r) / (1 - (1 + r) ** -months) : principalCents / months;
}

/* ---------- recovery cadence ---------- */

const DAY = 86_400_000;

export const recoveryStepSchema = z.object({
  day: z.int().min(0).max(365),
  ch: z.enum(CHANNELS),
});
export type RecoveryStep = z.infer<typeof recoveryStepSchema>;
export const recoveryCadenceSchema = z.array(recoveryStepSchema).min(1).max(12);

/**
 * High Flow playbook v1.0, "Cadência pós-orçamento": day 0 Richard sends the proposal (SMS or
 * e-mail), day 1 call, day 3 call or SMS, day 5 Júlia + Richard, day 7 and day 14 Júlia. Day
 * 60–90 reactivation is the Reactivation tab (see reactivationEligible).
 */
export const DEFAULT_RECOVERY_CADENCE: RecoveryStep[] = [
  { day: 0, ch: "sms" },
  { day: 1, ch: "call" },
  { day: 3, ch: "call" },
  { day: 5, ch: "call" },
  { day: 7, ch: "call" },
  { day: 14, ch: "call" },
];

/** Playbook: reactivate eligible opportunities after 60–90 days. */
export const REACTIVATION_DAYS = 60;

/**
 * Reactivation list (playbook day 60–90): dormant opportunities (no response after the cycle)
 * and losses for timing ("later"). Confirmed losses for other reasons are not chased ("não
 * insistir"), and nobody who opted out is listed.
 */
export function reactivationEligible(
  lead: { stage: string; lost_reason: string | null; updated_at: string },
  now: number,
  optedOut: boolean,
): boolean {
  if (optedOut) return false;
  if (Date.parse(lead.updated_at) > now - REACTIVATION_DAYS * DAY) return false;
  return lead.stage === "dormant" || (lead.stage === "lost" && lead.lost_reason === "timing");
}

export function recoveryCadence(stored: unknown): RecoveryStep[] {
  const parsed = recoveryCadenceSchema.safeParse(stored);
  return parsed.success ? [...parsed.data].sort((a, b) => a.day - b.day) : DEFAULT_RECOVERY_CADENCE;
}

/** Step for the next contact after `attempts` attempts (the last step repeats). */
export function nextStep(cadence: RecoveryStep[], attempts: number): RecoveryStep {
  return cadence[Math.min(attempts, cadence.length - 1)] ?? { day: 0, ch: "call" };
}

/**
 * When the next follow-up is due after logging attempt number `attempts` (1-based count after
 * the attempt). null = cadence completed.
 */
export function nextFollowUpAt(
  cadence: RecoveryStep[],
  attempts: number,
  now: number,
): Date | null {
  if (attempts >= cadence.length) return null;
  const prev = cadence[attempts - 1]?.day ?? 0;
  const next = cadence[attempts]?.day ?? prev;
  return new Date(now + Math.max(1, next - prev) * DAY);
}

/** Priority for the recovery list: value, overdue days and urgency (Plenum formula). */
export function recoveryPriority(
  lead: { deal_value_cents: number | null; next_action_at: string | null; urgency: string },
  now: number,
): number {
  const overdueDays = lead.next_action_at
    ? Math.max(0, (now - Date.parse(lead.next_action_at)) / DAY)
    : 0;
  const temp =
    lead.urgency === "emergency" || lead.urgency === "urgent"
      ? 8
      : lead.urgency === "normal"
        ? 3
        : 0;
  return (lead.deal_value_cents ?? 0) / 100 / 1000 + overdueDays * 2 + temp;
}

/* ---------- 4-option quote ---------- */

export const QUOTE_NAMES: readonly (readonly [string, string])[] = [
  // Playbook v1.0 "Quatro opções de instalação" (names suggested by H; Richard defines scope).
  ["Essential", "Essential"],
  ["Comfort", "Comfort"],
  ["Advanced", "Advanced"],
  ["Elite", "Elite"],
];

export const quoteOptionSchema = z.object({
  name: z.string().trim().max(60),
  desc: z.string().trim().max(500),
  price_cents: z.int().min(0).max(100_000_000),
  warranty: z.string().trim().max(120),
  chosen: z.boolean(),
});
export type QuoteOption = z.infer<typeof quoteOptionSchema>;
export const quoteOptionsSchema = z
  .array(quoteOptionSchema)
  .length(4)
  .refine((o) => o.filter((x) => x.chosen).length <= 1, { message: "one_chosen" });

export function emptyQuote(locale: "en" | "pt"): QuoteOption[] {
  const i = locale === "pt" ? 1 : 0;
  return QUOTE_NAMES.map((n) => ({
    name: n[i] ?? "",
    desc: "",
    price_cents: 0,
    warranty: "",
    chosen: false,
  }));
}
