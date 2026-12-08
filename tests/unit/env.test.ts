import { describe, expect, it } from "vitest";
import { EnvError, parsePublicEnv, parseServerEnv } from "@/lib/env";

const valid = {
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  SUPABASE_SECRET_KEY: "sb_secret_test",
};

describe("parseServerEnv", () => {
  it("accepts the minimal Phase 0 configuration and applies defaults", () => {
    const env = parseServerEnv(valid);
    expect(env.NODE_ENV).toBe("development");
    expect(env.ANTHROPIC_MODEL_CONVERSATION).toBe("claude-sonnet-5-5");
    expect(env.ANTHROPIC_MODEL_CLASSIFIER).toBe("claude-haiku-5-5");
    expect(env.TWILIO_AUTH_TOKEN).toBeUndefined();
  });

  it("treats empty strings from .env files as missing", () => {
    const env = parseServerEnv({ ...valid, TWILIO_ACCOUNT_SID: "" });
    expect(env.TWILIO_ACCOUNT_SID).toBeUndefined();
  });

  it("fails with a readable message naming the missing variable", () => {
    const missing: Record<string, string | undefined> = {
      ...valid,
      SUPABASE_SECRET_KEY: undefined,
    };
    expect(() => parseServerEnv(missing)).toThrow(EnvError);
    expect(() => parseServerEnv(missing)).toThrow(/SUPABASE_SECRET_KEY/);
  });

  it("rejects malformed URLs", () => {
    expect(() => parseServerEnv({ ...valid, NEXT_PUBLIC_SUPABASE_URL: "not-a-url" })).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL/,
    );
  });
});

describe("parsePublicEnv", () => {
  it("never includes server secrets", () => {
    const env = parsePublicEnv(valid);
    expect(env).not.toHaveProperty("SUPABASE_SECRET_KEY");
  });
});

describe("SMS provider rules", () => {
  it("defaults to the simulator in development", () => {
    expect(parseServerEnv(valid).SMS_PROVIDER).toBe("simulator");
  });
  it("requires Twilio credentials when SMS_PROVIDER=twilio", () => {
    expect(() => parseServerEnv({ ...valid, SMS_PROVIDER: "twilio" })).toThrow(
      /TWILIO_ACCOUNT_SID/,
    );
  });
  it("allows SMS turned off in production", () => {
    expect(
      parseServerEnv({ ...valid, NODE_ENV: "production", SMS_PROVIDER: "off" }).SMS_PROVIDER,
    ).toBe("off");
  });
  it("refuses the simulator in production", () => {
    expect(() => parseServerEnv({ ...valid, NODE_ENV: "production" })).toThrow(
      /must be twilio or off in production/,
    );
  });
});
