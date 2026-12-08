import { createSupabaseAdminClient } from "@/lib/db/admin";
import { readSignedTwilioForm } from "@/lib/http/twilio-request";
import { handleStatusCallback, statusCallbackSchema } from "@/lib/sms/status";

/** Twilio delivery status callback (set per message by lib/sms/provider.ts). */
export async function POST(request: Request) {
  const params = await readSignedTwilioForm(request);
  if (!params) return new Response("Invalid signature", { status: 403 });

  const parsed = statusCallbackSchema.safeParse(params);
  if (!parsed.success) return new Response("Invalid payload", { status: 400 });

  await handleStatusCallback(createSupabaseAdminClient(), parsed.data);
  return new Response(null, { status: 204 });
}
