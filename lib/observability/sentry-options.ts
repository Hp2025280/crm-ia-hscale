import type { DataCollection } from "@sentry/core";

/**
 * Shared Sentry options. Lead data (phones, addresses, SMS bodies, AI prompts)
 * must never be sent to Sentry, so every data collection category is off.
 */
export const sentryDataCollection: DataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  genAI: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
};

export const sentryDsn = process.env.NEXT_PUBLIC_SENTRY_DSN || undefined;

export const sentryTracesSampleRate = process.env.NODE_ENV === "development" ? 1.0 : 0.1;
