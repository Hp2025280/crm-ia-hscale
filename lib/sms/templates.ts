/**
 * Fixed, reviewed message texts. The AI never writes these.
 * Placeholders use {name}. Rendering fails if any placeholder is left without a value, so a
 * message like "confirmed for {date}" can never reach a lead.
 */

export class TemplateError extends Error {
  override name = "TemplateError";
}

export type TemplateVars = Record<string, string | null | undefined>;

/** Defaults applied before rendering (e.g. a lead without a first name). */
const DEFAULTS: TemplateVars = { first_name: "there" };

export function renderTemplate(template: string, vars: TemplateVars): string {
  const merged = { ...DEFAULTS, ...stripEmpty(vars) };
  const missing = new Set<string>();
  const text = template.replace(/\{([a-z_]+)\}/g, (_, key: string) => {
    const value = merged[key];
    if (value === undefined || value === null || value === "") {
      missing.add(key);
      return "";
    }
    return value;
  });
  if (missing.size > 0) {
    throw new TemplateError(`Missing template values: ${[...missing].join(", ")}`);
  }
  return text.replace(/\s+/g, " ").trim();
}

function stripEmpty(vars: TemplateVars): TemplateVars {
  return Object.fromEntries(
    Object.entries(vars).filter(([, v]) => v !== undefined && v !== null && v.trim() !== ""),
  );
}

export function getTemplate(templates: Record<string, string>, key: string): string {
  const template = templates[key];
  if (!template) throw new TemplateError(`Template "${key}" is not configured for this tenant`);
  if (template.startsWith("PENDING REVIEW")) {
    throw new TemplateError(`Template "${key}" is pending review and cannot be sent`);
  }
  return template;
}
