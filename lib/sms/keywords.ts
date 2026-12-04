/**
 * Deterministic detection of compliance keywords (runs before any AI).
 *
 * Exact keywords follow the carrier/Twilio defaults. When Twilio Advanced Opt-Out is on, Twilio
 * answers these itself (so we only record the state). Natural-language opt-outs are not seen by
 * Twilio, so we record them AND send the confirmation ourselves.
 */

export type ComplianceKeyword = "stop" | "start" | "help";

const STOP_WORDS = new Set([
  "stop",
  "stopall",
  "unsubscribe",
  "cancel",
  "end",
  "quit",
  "optout",
  "opt out",
  "revoke",
  "stop all",
]);
// "yes" is left out on purpose: it is a normal answer ("Would you like a visit?" -> "Yes").
const START_WORDS = new Set(["start", "unstop"]);
const HELP_WORDS = new Set(["help", "info"]);

function normalize(body: string): string {
  return body
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // strip accents (não -> nao)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s']/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The whole message is a single compliance keyword (e.g. "STOP", "Stop.", "help"). */
export function exactKeyword(body: string): ComplianceKeyword | null {
  const text = normalize(body);
  if (STOP_WORDS.has(text)) return "stop";
  if (START_WORDS.has(text)) return "start";
  if (HELP_WORDS.has(text)) return "help";
  return null;
}

/** Maps Twilio's OptOutType parameter (Advanced Opt-Out) to our keywords. */
export function fromTwilioOptOutType(value: string | undefined): ComplianceKeyword | null {
  switch (value?.toUpperCase()) {
    case "STOP":
      return "stop";
    case "START":
      return "start";
    case "HELP":
      return "help";
    default:
      return null;
  }
}

// Phrases (after normalization) that clearly ask to stop receiving messages, EN and PT.
// Kept specific on purpose: "my AC won't stop" must NOT opt the lead out.
const NATURAL_OPT_OUT_PATTERNS: RegExp[] = [
  /\bstop (texting|messaging|sending|contacting|calling)\b/,
  /\b(dont|don't|do not|pls dont|please dont|please don't) (text|message|contact|call)( me)?\b/,
  /\bno more (texts|messages|text messages)\b/,
  /\b(remove|delete|take) me (from|off)\b/,
  /\bunsubscribe me\b/,
  /\bleave me alone\b/,
  /\bnot interested,? (stop|please stop)\b/,
  /\bpar[ea]m? de (me )?(mandar|enviar|ligar|mandar mensagem)\b/,
  /\bnao (quero|desejo) (mais )?(receber|mensagens|mensagem|sms|contato)\b/,
  /\bnao me (mande|envie|ligue|mandem|enviem|liguem)\b/,
  /\bme (tire|remova|retire|descadastre)\b/,
  /\bdescadastr(ar|e|a)\b/,
];

export function isNaturalLanguageOptOut(body: string): boolean {
  const text = normalize(body);
  return NATURAL_OPT_OUT_PATTERNS.some((re) => re.test(text));
}
