import * as Sentry from "@sentry/nextjs";
import {
  sentryDataCollection,
  sentryDsn,
  sentryTracesSampleRate,
} from "@/lib/observability/sentry-options";

Sentry.init({
  dsn: sentryDsn,
  enabled: Boolean(sentryDsn),
  tracesSampleRate: sentryTracesSampleRate,
  dataCollection: sentryDataCollection,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
