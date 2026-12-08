/**
 * Service categories a lead can ask for. Must match the check constraints on leads.service_type,
 * appointment_requests.service_type and landing_pages.service_type.
 */
export const SERVICE_TYPES = [
  "repair",
  "replacement",
  "new_installation",
  "maintenance",
  "duct_cleaning",
  "heat_pump",
  "mini_split",
  "hybrid_heating",
  "indoor_air_quality",
  "other",
] as const;

export type ServiceType = (typeof SERVICE_TYPES)[number];

/** Stored on a lead before the service is known. */
export const LEAD_SERVICE_TYPES = [...SERVICE_TYPES, "unknown"] as const;

export type LeadServiceType = (typeof LEAD_SERVICE_TYPES)[number];
