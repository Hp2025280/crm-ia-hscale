import { z } from "zod";

/**
 * Parts of tenant_settings that owners and managers edit in the panel (Settings and
 * Automations). Pure module: shared by the server actions, the forms and the jobs.
 */

export const US_TIMEZONES = [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Phoenix",
  "America/Los_Angeles",
  "America/Anchorage",
  "Pacific/Honolulu",
] as const;

export const WEEK_DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];

/**
 * Templates the panel may edit, with the placeholders each one may use. Compliance texts
 * (HELP, STOP/START confirmations, emergency) are not here: only the H SCALE team changes them.
 */
export const EDITABLE_TEMPLATES = {
  welcome_in_hours: ["first_name"],
  welcome_after_hours: ["first_name"],
  day0_followup: ["first_name"],
  day3_check_in: ["first_name"],
  day7_close: ["first_name"],
  appointment_confirmed: ["first_name", "date", "start", "end", "address"],
  appointment_reminder: ["first_name", "date", "start", "end", "address"],
} as const satisfies Record<string, readonly string[]>;

export type EditableTemplate = keyof typeof EDITABLE_TEMPLATES;

export const LOCKED_TEMPLATES = [
  "help",
  "opt_out_confirmation",
  "opt_in_confirmation",
  "emergency",
] as const;

/** First texts to a lead must carry opt-out instructions (CTIA). */
export const TEMPLATES_REQUIRING_STOP: readonly EditableTemplate[] = [
  "welcome_in_hours",
  "welcome_after_hours",
];

/** Placeholders used in a template that the template may not use. */
export function unknownPlaceholders(key: EditableTemplate, text: string): string[] {
  const allowed: readonly string[] = EDITABLE_TEMPLATES[key];
  const used = [...text.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1] ?? "");
  return [...new Set(used.filter((p) => !allowed.includes(p)))];
}

/** Toggles and timings of the automations page. Missing keys fall back to the playbook defaults. */
export const automationsSchema = z.object({
  new_lead_alert: z.object({ on: z.boolean() }).default({ on: true }),
  no_contact_alert: z
    .object({ on: z.boolean(), minutes: z.int().min(5).max(240) })
    .default({ on: true, minutes: 15 }),
  post_visit_followup: z
    .object({ on: z.boolean(), days: z.int().min(1).max(30) })
    .default({ on: true, days: 1 }),
  visit_reminder: z
    .object({ on: z.boolean(), hours: z.int().min(1).max(72) })
    .default({ on: true, hours: 24 }),
  stalled_alert: z
    .object({ on: z.boolean(), days: z.int().min(1).max(60) })
    .default({ on: true, days: 5 }),
});

export type Automations = z.infer<typeof automationsSchema>;
export type AutomationKey = keyof Automations;

export const AUTOMATION_KEYS = [
  "new_lead_alert",
  "no_contact_alert",
  "post_visit_followup",
  "visit_reminder",
  "stalled_alert",
] as const satisfies readonly AutomationKey[];

/** Automations that already run today; the others are stored for Phase 5. */
export const LIVE_AUTOMATIONS: readonly AutomationKey[] = ["new_lead_alert"];

/** One step of the new-lead cadence (tenant_settings.cadence.steps). */
export const cadenceStepSchema = z.looseObject({
  key: z.string().min(1),
  channel: z.enum(["sms", "call"]),
  offset_minutes: z.int().min(0).optional(),
  offset_days: z.int().min(0).optional(),
  enabled: z.boolean().optional(),
});

export const cadenceSchema = z.looseObject({
  stop_on: z.array(z.string()).default([]),
  steps: z.array(cadenceStepSchema).default([]),
});

export type Cadence = z.infer<typeof cadenceSchema>;
export type CadenceStep = z.infer<typeof cadenceStepSchema>;

/** Steps that run today (Phase 4); the rest of the cadence runs in Phase 5. */
export const LIVE_CADENCE_STEPS = ["welcome_sms", "first_call"] as const;

/** A step is on unless it was switched off in the panel. */
export function isStepEnabled(cadence: Cadence, key: string): boolean {
  return cadence.steps.find((s) => s.key === key)?.enabled !== false;
}
