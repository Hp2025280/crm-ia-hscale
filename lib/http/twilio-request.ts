import "server-only";

import { isValidTwilioSignature, webhookBaseUrl } from "@/lib/sms/provider";

/**
 * Reads a Twilio webhook (application/x-www-form-urlencoded) and validates its signature
 * against the public URL Twilio called. Returns null when the signature is invalid.
 */
export async function readSignedTwilioForm(
  request: Request,
): Promise<Record<string, string> | null> {
  const form = await request.formData();
  const params: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") params[key] = value;
  }

  const { pathname, search } = new URL(request.url);
  const publicUrl = `${webhookBaseUrl()}${pathname}${search}`;
  const signature = request.headers.get("x-twilio-signature");
  return isValidTwilioSignature(signature, publicUrl, params) ? params : null;
}

/** Empty TwiML: we never reply inline (replies go through the send gate). */
export function emptyTwiml(): Response {
  return new Response('<?xml version="1.0" encoding="UTF-8"?><Response></Response>', {
    status: 200,
    headers: { "Content-Type": "text/xml" },
  });
}
