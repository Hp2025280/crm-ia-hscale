import { z } from "zod";

/**
 * Environment validation. Every variable the app reads must be declared here.
 *
 * Variables for integrations not built yet are optional for now. Each phase that
 * starts using an integration moves its variables to required (see docs/ROADMAP.md).
 */

const optionalString = z
  .string()
  .trim()
  .transform((v) => (v === "" ? undefined : v))
  .optional();

/** Safe to expose to the browser (NEXT_PUBLIC_*). */
export const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  NEXT_PUBLIC_SENTRY_DSN: optionalString,
});

/** Server only. Never import the parsed result into client components. */
export const serverEnvSchema = publicEnvSchema.extend({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  // Supabase (admin access, bypasses RLS — use only in trusted server code)
  SUPABASE_SECRET_KEY: z.string().min(1),

  // Inngest — in local dev set INNGEST_DEV=1 and leave the keys empty
  INNGEST_DEV: optionalString,
  INNGEST_EVENT_KEY: optionalString,
  INNGEST_SIGNING_KEY: optionalString,

  // Anthropic (Phase 3)
  ANTHROPIC_API_KEY: optionalString,
  ANTHROPIC_MODEL_CONVERSATION: z.string().default("claude-sonnet-5-5"),
  ANTHROPIC_MODEL_CLASSIFIER: z.string().default("claude-haiku-5-5"),

  // SMS (Phase 2). "simulator" never calls Twilio (local development only).
  SMS_PROVIDER: z.enum(["twilio", "simulator", "off"]).default("simulator"),
  TWILIO_ACCOUNT_SID: optionalString,
  TWILIO_AUTH_TOKEN: optionalString,
  // Public base URL Twilio calls (signature validation and status callbacks). Defaults to
  // NEXT_PUBLIC_APP_URL; set it to the tunnel URL when testing real SMS locally.
  TWILIO_WEBHOOK_BASE_URL: z
    .url()
    .optional()
    .or(z.literal("").transform(() => undefined)),

  // Google Ads offline conversions (Phase 4c): Data Manager API service account key (the whole
  // JSON, one line). Empty = conversions stay queued in ad_conversion_uploads.
  GOOGLE_DATA_MANAGER_SERVICE_ACCOUNT_JSON: optionalString,
  // "1" = send with validateOnly (Google checks the request but records nothing).
  GOOGLE_DATA_MANAGER_VALIDATE_ONLY: optionalString,

  // Google Calendar OAuth (after MVP)
  GOOGLE_OAUTH_CLIENT_ID: optionalString,
  GOOGLE_OAUTH_CLIENT_SECRET: optionalString,

  // Encrypts OAuth refresh tokens at rest (after MVP)
  TOKEN_ENCRYPTION_KEY: optionalString,

  // Sentry source map upload (build time only)
  SENTRY_AUTH_TOKEN: optionalString,
  SENTRY_ORG: optionalString,
  SENTRY_PROJECT: optionalString,
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

/** Rules that involve more than one variable. */
function crossCheck(env: ServerEnv): string[] {
  const problems: string[] = [];
  if (env.SMS_PROVIDER === "twilio" && (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN)) {
    problems.push("  - SMS_PROVIDER=twilio requires TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN");
  }
  if (env.NODE_ENV === "production" && env.SMS_PROVIDER === "simulator") {
    problems.push("  - SMS_PROVIDER must be twilio or off in production (never simulator)");
  }
  return problems;
}

export class EnvError extends Error {
  override name = "EnvError";
}

function format(error: z.ZodError): string {
  return error.issues.map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`).join("\n");
}

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse(source);
  if (!result.success) {
    throw new EnvError(
      `Invalid or missing environment variables:\n${format(result.error)}\n` +
        `Copy .env.example to .env.local and fill in the values (see docs/SETUP.md).`,
    );
  }
  const problems = crossCheck(result.data);
  if (problems.length > 0) {
    throw new EnvError(`Invalid environment configuration:\n${problems.join("\n")}`);
  }
  return result.data;
}

export function parsePublicEnv(source: Record<string, string | undefined>): PublicEnv {
  const result = publicEnvSchema.safeParse(source);
  if (!result.success) {
    throw new EnvError(`Invalid public environment variables:\n${format(result.error)}`);
  }
  return result.data;
}

let cachedServerEnv: ServerEnv | undefined;

/** Parsed server env, validated once per process. */
export function serverEnv(): ServerEnv {
  cachedServerEnv ??= parseServerEnv(process.env);
  return cachedServerEnv;
}

/**
 * Parsed public env. NEXT_PUBLIC_* values are inlined at build time only when
 * referenced literally, so they are listed one by one here.
 */
export function publicEnv(): PublicEnv {
  return parsePublicEnv({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  });
}
