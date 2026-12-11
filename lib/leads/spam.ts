/**
 * Spam signals for leads that come from a form. Deterministic and cheap: a lead with any
 * signal is still saved and the team is alerted (in the panel), but no automated text goes
 * out and no alert SMS wakes the team — a person decides. Stored in
 * `leads.qualification.spam_signals`.
 */

export const SPAM_SIGNALS = ["automated_browser", "zip_outside_area"] as const;
export type SpamSignal = (typeof SPAM_SIGNALS)[number];

/**
 * Headless browsers, scripts and crawlers. Real visitors send a normal browser user agent
 * (Chrome, Safari, Firefox, Edge, in-app browsers).
 */
const AUTOMATED_UA =
  /lightpanda|headless|phantomjs|puppeteer|playwright|selenium|webdriver|python-requests|python-urllib|aiohttp|httpx|curl\/|wget\/|go-http-client|okhttp|java\/|libwww|scrapy|\bbot\b|bot\/|crawler|spider/i;

export function isAutomatedUserAgent(userAgent: string | null | undefined): boolean {
  if (userAgent === null || userAgent === undefined) return false; // unknown, not suspicious
  const ua = userAgent.trim();
  if (ua === "") return true; // a browser always sends one
  return AUTOMATED_UA.test(ua);
}

export function assessLeadSpam(input: {
  userAgent: string | null | undefined;
  zip: string | null | undefined;
  serviceZips: readonly string[];
}): SpamSignal[] {
  const signals: SpamSignal[] = [];
  if (isAutomatedUserAgent(input.userAgent)) signals.push("automated_browser");
  const zip = input.zip?.slice(0, 5);
  if (zip && input.serviceZips.length > 0 && !input.serviceZips.includes(zip)) {
    signals.push("zip_outside_area");
  }
  return signals;
}

/** Reads the signals saved on a lead (unknown values are dropped). */
export function spamSignalsOf(qualification: unknown): SpamSignal[] {
  if (!qualification || typeof qualification !== "object" || Array.isArray(qualification)) {
    return [];
  }
  const raw = (qualification as { spam_signals?: unknown }).spam_signals;
  if (!Array.isArray(raw)) return [];
  return raw.filter((s): s is SpamSignal => (SPAM_SIGNALS as readonly string[]).includes(s));
}
