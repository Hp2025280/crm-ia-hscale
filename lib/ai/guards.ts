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

// Offering financing is only allowed inside the approved offer text ("I can't discuss financing"
// is fine).
const FINANCING =
  /\b(?:offer|have|provide|0\s?%|zero[- ]interest|no[- ]interest)\w*\b[^.!?]{0,20}\bfinancing\b|\bfinancing (?:is |are )?(?:available|options)\b/i;

const CONFIRMATION = [
  /\byou(?:'| a)re (?:all )?(?:set|booked|scheduled|confirmed)\b/i,
  /\b(?:appointment|visit) (?:is|has been) (?:confirmed|booked|scheduled|set)\b/i,
  /\b(?:i|we)(?:'ve| have)? (?:booked|scheduled|confirmed) (?:you|your|a|the)\b/i,
  /\bconfirmed for\b/i,
  /\bsee you (?:on|at|tomorrow|today|then)\b/i,
  /\b(?:technician|tech|richard) will (?:be there|arrive|come) (?:on|at|tomorrow|today)\b/i,
];

const PERSONA = [/\bmy name is\b/i, /\b(?:i am|i'm|this is) (?:julia|richard)\b/i];

/**
 * approvedOfferText: the tenant's reviewed text about free estimates and financing. When the reply
 * contains it word for word, that part is exempt from the price check; the rest is still checked.
 */
export function checkAiReply(text: string, approvedOfferText = ""): GuardViolation[] {
  const reply = text.trim();
  if (!reply) return ["empty"];
  const violations: GuardViolation[] = [];
  if (reply.length > MAX_AI_REPLY_CHARS) violations.push("too_long");
  const offer = approvedOfferText.trim();
  const priceChecked = offer ? reply.split(offer).join(" ") : reply;
  if (PRICE.some((re) => re.test(priceChecked)) || FINANCING.test(priceChecked)) {
    violations.push("mentions_price");
  }
  if (CONFIRMATION.some((re) => re.test(reply))) violations.push("confirms_appointment");
  if (PERSONA.some((re) => re.test(reply))) violations.push("claims_to_be_a_person");
  return violations;
}
