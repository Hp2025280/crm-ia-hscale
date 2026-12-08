import type { TemplateVars } from "@/lib/sms/templates";

/**
 * Values for the "appointment_confirmed" SMS template. The lead is in the US, so the text is
 * always in English and in the company's timezone. A missing address stays empty, which makes
 * the template refuse to render: we never send "at ." to a lead.
 */
export function confirmationVars(
  lead: {
    first_name: string | null;
    address_line1: string | null;
    city: string | null;
    state: string | null;
  },
  start: Date,
  end: Date,
  timeZone: string,
): TemplateVars {
  const date = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(start);
  const time = (d: Date) =>
    new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(d);
  const address = lead.address_line1
    ? [lead.address_line1, lead.city, lead.state].filter(Boolean).join(", ")
    : null;
  return { first_name: lead.first_name, date, start: time(start), end: time(end), address };
}
