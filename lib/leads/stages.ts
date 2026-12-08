/**
 * Funnel stages, in pipeline order. Plenum's stages plus appointment_requested (the AI asked for
 * a visit, a human still has to confirm) and dormant (cadence ended without an answer).
 * "appointment_confirmed" is Plenum's "booked". Must match leads_stage_check.
 */
export const LEAD_STAGES = [
  "new",
  "contacting",
  "qualified",
  "appointment_requested",
  "appointment_confirmed",
  "visited",
  "estimate",
  "recovery",
  "won",
  "lost",
  "dormant",
] as const;

export type LeadStage = (typeof LEAD_STAGES)[number];

/** Column colors from Plenum (STAGE_COLOR). */
export const STAGE_COLOR: Record<LeadStage, string> = {
  new: "#2b6fd6",
  contacting: "#5b8fd0",
  qualified: "#7a6ad0",
  appointment_requested: "#9a7ad0",
  appointment_confirmed: "#c98200",
  visited: "#0f8fb5",
  estimate: "#d3772a",
  recovery: "#d3442a",
  won: "#128a58",
  lost: "#7a8aa0",
  dormant: "#a3b1c2",
};

export const ROLES = ["owner", "manager", "sales", "tech", "office"] as const;
export type Role = (typeof ROLES)[number];
