/**
 * Last check on every AI-written SMS before it goes to sendSms (rule 4). The prompt already
 * forbids these things; this is the deterministic backstop. A reply that fails is NOT sent:
 * the conversation goes to a human instead.
 */

export const MAX_AI_REPLY_CHARS = 480; // ~3 SMS segments

export type GuardViolation =
  "empty" | "too_long" | "mentions_price" | "confirms_appointment" | "claims_to_be_a_person";

const PRICE = [
  /\$\s?\d/,
  /\b\d[\d,.]*\s?(dollars|bucks|usd)\b/i,
  /\b\d{1,3}\s?%\s?off\b/i,
  // Offering a discount — not merely the word ("I can't discuss discounts" is fine).
  /\b(give|offer|get|apply|take)\w* (you )?(a |an |the |some )?(\w+ )?discount\b/i,
  /\bdiscounted\b/i,
  /\bfree (estimate|quote|visit|service|diagnostic|inspection)s?\b/i,
  /\bno (charge|cost)\b/i,
];

const CONFIRMATION = [
  /\byou(?:'| a)re (?:all )?(?:set|booked|scheduled|confirmed)\b/i,
  /\b(?:appointment|visit) (?:is|has been) (?:confirmed|booked|scheduled|set)\b/i,
  /\b(?:i|we)(?:'ve| have)? (?:booked|scheduled|confirmed) (?:you|your|a|the)\b/i,
  /\bconfirmed for\b/i,
  /\bsee you (?:on|at|tomorrow|today|then)\b/i,
  /\b(?:technician|tech|richard) will (?:be there|arrive|come) (?:on|at|tomorrow|today)\b/i,
];

const PERSONA = [/\bmy name is\b/i, /\b(?:i am|i'm|this is) (?:julia|richard)\b/i];

export function checkAiReply(text: string): GuardViolation[] {
  const reply = text.trim();
  if (!reply) return ["empty"];
  const violations: GuardViolation[] = [];
  if (reply.length > MAX_AI_REPLY_CHARS) violations.push("too_long");
  if (PRICE.some((re) => re.test(reply))) violations.push("mentions_price");
  if (CONFIRMATION.some((re) => re.test(reply))) violations.push("confirms_appointment");
  if (PERSONA.some((re) => re.test(reply))) violations.push("claims_to_be_a_person");
  return violations;
}
