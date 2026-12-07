import {
  ATTRIBUTION_COOKIE,
  ATTRIBUTION_MAX_AGE_DAYS,
  CLICK_PARAMS,
  UTM_PARAMS,
} from "@/lib/leads/attribution";

/**
 * Browser side of ad attribution: the first visit with a click id or UTM parameters is stored
 * in a first-party cookie for 90 days, so a lead who comes back later is still attributed.
 * A new ad click replaces the stored one (last click wins).
 */

export type StoredAttribution = Record<string, string>;

function readCookie(): StoredAttribution {
  const raw = document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${ATTRIBUTION_COOKIE}=`))
    ?.slice(ATTRIBUTION_COOKIE.length + 1);
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(decodeURIComponent(raw));
    return value && typeof value === "object" ? (value as StoredAttribution) : {};
  } catch {
    return {};
  }
}

export function captureAttribution(): StoredAttribution {
  const params = new URLSearchParams(window.location.search);
  const fromUrl: StoredAttribution = {};
  for (const key of [...CLICK_PARAMS, ...UTM_PARAMS]) {
    const value = params.get(key);
    if (value) fromUrl[key] = value.slice(0, 300);
  }

  const stored = readCookie();
  if (Object.keys(fromUrl).length === 0 && Object.keys(stored).length > 0) return stored;

  const current: StoredAttribution = {
    ...fromUrl,
    landing_url: (window.location.origin + window.location.pathname).slice(0, 1000),
    first_seen_at: new Date().toISOString(),
  };
  if (document.referrer && !document.referrer.startsWith(window.location.origin)) {
    current.referrer = document.referrer.slice(0, 1000);
  }
  const maxAge = ATTRIBUTION_MAX_AGE_DAYS * 24 * 60 * 60;
  document.cookie = `${ATTRIBUTION_COOKIE}=${encodeURIComponent(JSON.stringify(current))}; Max-Age=${maxAge}; Path=/; SameSite=Lax${window.location.protocol === "https:" ? "; Secure" : ""}`;
  return current;
}
