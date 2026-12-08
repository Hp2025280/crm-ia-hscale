import "server-only";

import { randomUUID } from "node:crypto";
import twilio from "twilio";
import { serverEnv } from "@/lib/env";

/**
 * The only module that talks to the SMS carrier. Callers go through lib/sms/send.ts (leads)
 * or lib/alerts/staff.ts (staff); nothing else may import this.
 */

export type ProviderSendInput = {
  from: string;
  to: string;
  body: string;
  messagingServiceSid: string | null;
};

export type ProviderSendResult = {
  sid: string;
  status: "queued" | "sending" | "sent";
  numSegments: number | null;
};

export class ProviderError extends Error {
  override name = "ProviderError";
  constructor(
    message: string,
    readonly code: string | null,
  ) {
    super(message);
  }
}

export function webhookBaseUrl(): string {
  const env = serverEnv();
  return (env.TWILIO_WEBHOOK_BASE_URL ?? env.NEXT_PUBLIC_APP_URL).replace(/\/$/, "");
}

export function statusCallbackUrl(): string {
  return `${webhookBaseUrl()}/api/webhooks/twilio/status`;
}

export function isSimulator(): boolean {
  return serverEnv().SMS_PROVIDER === "simulator";
}

async function sendWithTwilio(input: ProviderSendInput): Promise<ProviderSendResult> {
  const env = serverEnv();
  const client = twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN);
  try {
    const message = await client.messages.create({
      to: input.to,
      body: input.body,
      statusCallback: statusCallbackUrl(),
      ...(input.messagingServiceSid
        ? { messagingServiceSid: input.messagingServiceSid }
        : { from: input.from }),
    });
    const status =
      message.status === "sending" || message.status === "sent" ? message.status : "queued";
    return {
      sid: message.sid,
      status,
      numSegments: message.numSegments ? Number(message.numSegments) : null,
    };
  } catch (error) {
    const err = error as { message?: string; code?: number | string };
    throw new ProviderError(
      err.message ?? "Twilio request failed",
      err.code ? String(err.code) : null,
    );
  }
}

/** Local development: pretends the carrier accepted the message. Never used in production. */
async function sendWithSimulator(input: ProviderSendInput): Promise<ProviderSendResult> {
  void input;
  return { sid: `SIM${randomUUID().replaceAll("-", "")}`, status: "sent", numSegments: 1 };
}

export async function providerSend(input: ProviderSendInput): Promise<ProviderSendResult> {
  const provider = serverEnv().SMS_PROVIDER;
  // SMS_PROVIDER=off (production before A2P approval): nothing is sent and nothing pretends to be.
  if (provider === "off") throw new ProviderError("SMS is turned off (SMS_PROVIDER=off)", "sms_off");
  return provider === "simulator" ? sendWithSimulator(input) : sendWithTwilio(input);
}

/** Validates the X-Twilio-Signature header of a webhook request. */
export function isValidTwilioSignature(
  signature: string | null,
  url: string,
  params: Record<string, string>,
): boolean {
  const token = serverEnv().TWILIO_AUTH_TOKEN;
  if (!signature || !token) return false;
  return twilio.validateRequest(token, signature, url, params);
}
