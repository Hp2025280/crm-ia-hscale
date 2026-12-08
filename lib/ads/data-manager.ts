import "server-only";

import { createHash, createSign } from "node:crypto";
import { z } from "zod";

/**
 * Google Data Manager API (offline click conversions for Google Ads).
 * Docs: https://developers.google.com/data-manager/api — events:ingest.
 *
 * Plenum uses ONE Google Cloud service account (env GOOGLE_DATA_MANAGER_SERVICE_ACCOUNT_JSON).
 * Each tenant gives that service account access to its own Google Ads account; the tenant's
 * customer id and conversion action ids live in tenant_settings.google_ads (not secrets).
 */

export const INGEST_URL = "https://datamanager.googleapis.com/v1/events:ingest";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/datamanager";
export const MAX_EVENTS_PER_REQUEST = 2000;

const serviceAccountSchema = z.object({
  client_email: z.email(),
  private_key: z.string().includes("PRIVATE KEY"),
  project_id: z.string().min(1),
});

export type ServiceAccount = z.infer<typeof serviceAccountSchema>;

export function parseServiceAccount(json: string): ServiceAccount {
  return serviceAccountSchema.parse(JSON.parse(json));
}

// --- identifiers -----------------------------------------------------------------------------

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/** Google's rules: trim, lowercase; for gmail.com/googlemail.com also drop dots and +suffix. */
export function normalizeEmail(email: string): string {
  const [local = "", domain = ""] = email.trim().toLowerCase().split("@");
  if (domain === "gmail.com" || domain === "googlemail.com") {
    return `${local.split("+")[0]!.replaceAll(".", "")}@${domain}`;
  }
  return `${local}@${domain}`;
}

// --- request ---------------------------------------------------------------------------------

export type ConversionEvent = {
  transactionId: string;
  occurredAt: string;
  click: { gclid?: string | null; gbraid?: string | null; wbraid?: string | null };
  valueCents: number | null;
  phoneE164: string;
  email: string | null;
};

export type Destination = {
  customerId: string;
  loginCustomerId?: string | null;
  conversionActionId: string;
};

const digits = (id: string) => id.replace(/\D/g, "");

export function buildIngestRequest(
  destination: Destination,
  events: ConversionEvent[],
  validateOnly = false,
) {
  const login = destination.loginCustomerId ? digits(destination.loginCustomerId) : "";
  return {
    destinations: [
      {
        operatingAccount: { accountType: "GOOGLE_ADS", accountId: digits(destination.customerId) },
        ...(login ? { loginAccount: { accountType: "GOOGLE_ADS", accountId: login } } : {}),
        productDestinationId: digits(destination.conversionActionId),
      },
    ],
    encoding: "HEX",
    validateOnly,
    events: events.map((e) => {
      // One click identifier per event, gclid first.
      const adIdentifiers = e.click.gclid
        ? { gclid: e.click.gclid }
        : e.click.gbraid
          ? { gbraid: e.click.gbraid }
          : { wbraid: e.click.wbraid };
      const userIdentifiers = [
        ...(e.email ? [{ emailAddress: sha256Hex(normalizeEmail(e.email)) }] : []),
        { phoneNumber: sha256Hex(e.phoneE164) },
      ];
      return {
        adIdentifiers,
        eventTimestamp: new Date(e.occurredAt).toISOString(),
        transactionId: e.transactionId,
        ...(e.valueCents !== null ? { conversionValue: e.valueCents / 100, currency: "USD" } : {}),
        eventSource: "WEB",
        userData: { userIdentifiers },
      };
    }),
  };
}

// --- auth ------------------------------------------------------------------------------------

const base64url = (input: string | Buffer) => Buffer.from(input).toString("base64url");

let cachedToken: { email: string; token: string; expiresAt: number } | undefined;

/** OAuth access token for the service account (JWT bearer grant), cached until near expiry. */
export async function getAccessToken(account: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (
    cachedToken &&
    cachedToken.email === account.client_email &&
    cachedToken.expiresAt > now + 60
  ) {
    return cachedToken.token;
  }
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(
    JSON.stringify({
      iss: account.client_email,
      scope: SCOPE,
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    }),
  );
  const signature = createSign("RSA-SHA256")
    .update(`${header}.${claims}`)
    .sign(account.private_key, "base64url");

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${header}.${claims}.${signature}`,
    }),
  });
  const body = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
  };
  if (!response.ok || !body.access_token) {
    throw new DataManagerError(`token request failed (${response.status}): ${body.error ?? ""}`);
  }
  cachedToken = {
    email: account.client_email,
    token: body.access_token,
    expiresAt: now + (body.expires_in ?? 3600),
  };
  return body.access_token;
}

export class DataManagerError extends Error {
  override name = "DataManagerError";
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

/** Sends one ingest request. Returns Google's requestId. */
export async function ingestEvents(
  account: ServiceAccount,
  request: ReturnType<typeof buildIngestRequest>,
): Promise<string> {
  const token = await getAccessToken(account);
  const response = await fetch(INGEST_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-goog-user-project": account.project_id,
    },
    body: JSON.stringify(request),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new DataManagerError(
      `ingest failed (${response.status}): ${text.slice(0, 500)}`,
      response.status,
    );
  }
  const body = JSON.parse(text || "{}") as { requestId?: string };
  return body.requestId ?? "";
}
