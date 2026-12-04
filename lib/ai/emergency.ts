/**
 * Deterministic emergency detection, run BEFORE any model call (rule 5).
 *
 * Patterns are deliberately specific: "gas" alone is not an emergency in HVAC ("gas furnace"),
 * but "smell gas" is. Anything matched here gets the fixed reviewed text and an immediate alert
 * to a human. The Haiku classifier is a second net for phrasings these patterns miss.
 */

const PATTERNS: Array<{ key: string; re: RegExp }> = [
  // English
  { key: "gas_smell", re: /\b(smell(s|ing)?( of| like)? gas|gas smell|gas odou?r|rotten eggs?)\b/ },
  { key: "gas_leak", re: /\bgas (is )?leak(s|ing)?\b|\bleak(ing)? gas\b/ },
  { key: "carbon_monoxide", re: /\bcarbon monoxide\b|\bco (alarm|detector|monitor)\b/ },
  { key: "smoke", re: /\bsmok(e|ing|y)\b/ },
  { key: "sparks", re: /\bspark(s|ing|ed)?\b/ },
  // Not bare "fire": "the furnace won't fire up" is a normal repair request.
  { key: "fire", re: /\b(on fire|caught fire|catching fire|a fire|flames?)\b/ },
  {
    key: "burning_smell",
    re: /\bburn(ing|t)? (smell|odou?r)\b|\bsmell(s|ing)? (like )?(burning|something burning)\b/,
  },
  // Portuguese (accents removed by normalize)
  { key: "gas_smell", re: /\bcheiro (forte )?de gas\b|\bvazamento de gas\b|\bvazando gas\b/ },
  { key: "carbon_monoxide", re: /\bmonoxido\b|\balarme de co\b/ },
  { key: "smoke", re: /\bfumaca\b/ },
  { key: "sparks", re: /\bfaisca(s)?\b|\bsoltando faisca\b/ },
  { key: "fire", re: /\b(fogo|incendio|pegando fogo|chamas?)\b/ },
  { key: "burning_smell", re: /\bcheiro de queimado\b/ },
];

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

/** Keys of the emergency patterns found in the text (empty when none). */
export function detectEmergency(text: string): string[] {
  const normalized = normalize(text);
  const found = new Set<string>();
  for (const { key, re } of PATTERNS) {
    if (re.test(normalized)) found.add(key);
  }
  return [...found];
}
