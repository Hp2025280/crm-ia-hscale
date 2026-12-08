import * as Sentry from "@sentry/nextjs";
import {
  sentryDataCollection,
  sentryDsn,
  sentryTracesSampleRate,
} from "@/lib/observability/sentry-options";

Sentry.init({
  dsn: sentryDsn,
  enabled: Boolean(sentryDsn),
  environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
  tracesSampleRate: sentryTracesSampleRate,
  dataCollection: sentryDataCollection,
});
