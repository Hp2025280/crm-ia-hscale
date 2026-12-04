import { createSupabaseAdminClient } from "@/lib/db/admin";
import { emptyTwiml, readSignedTwilioForm } from "@/lib/http/twilio-request";
import { handleInboundSms, inboundSmsSchema } from "@/lib/sms/inbound";

/**
 * Twilio inbound SMS webhook. Validate signature → record → enqueue → 200.
 * Configure in Twilio: Messaging Service > Integration > "Send a webhook" to
 * <TWILIO_WEBHOOK_BASE_URL>/api/webhooks/twilio/sms (HTTP POST).
 */
export async function POST(request: Request) {
  const params = await readSignedTwilioForm(request);
  if (!params) return new Response("Invalid signature", { status: 403 });

  const parsed = inboundSmsSchema.safeParse(params);
  if (!parsed.success) return new Response("Invalid payload", { status: 400 });

  // Errors propagate as 500 so Twilio retries; MessageSid makes the retry idempotent.
  await handleInboundSms(createSupabaseAdminClient(), parsed.data);
  return emptyTwiml();
}
