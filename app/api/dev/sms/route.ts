import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/db/admin";
import { devToolsEnabled } from "@/lib/dev";
import { handleInboundSms } from "@/lib/sms/inbound";
import { toE164 } from "@/lib/sms/phone";

/** SMS simulator API (local development only). */

const notFound = () => new Response("Not found", { status: 404 });

export async function GET(request: NextRequest) {
  if (!devToolsEnabled()) return notFound();
  const db = createSupabaseAdminClient();

  const numbers = await db.from("phone_numbers").select("tenant_id, e164").eq("is_active", true);
  if (numbers.error) throw numbers.error;

  const business = toE164(request.nextUrl.searchParams.get("business"));
  const lead = toE164(request.nextUrl.searchParams.get("lead"));
  const tenantId = numbers.data.find((n) => n.e164 === business)?.tenant_id;
  if (!tenantId || !lead) return Response.json({ numbers: numbers.data, messages: [] });

  const leadRow = await db
    .from("leads")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("phone", lead)
    .maybeSingle();
  if (leadRow.error) throw leadRow.error;
  if (!leadRow.data) return Response.json({ numbers: numbers.data, messages: [] });

  const messages = await db
    .from("messages")
    .select("id, direction, sender_type, body, status, blocked_reason, template_key, created_at")
    .eq("tenant_id", tenantId)
    .eq("lead_id", leadRow.data.id)
    .order("created_at");
  if (messages.error) throw messages.error;
  return Response.json({ numbers: numbers.data, messages: messages.data });
}

const postSchema = z.object({
  business: z.string(),
  lead: z.string(),
  body: z.string().min(1).max(1600),
});

export async function POST(request: Request) {
  if (!devToolsEnabled()) return notFound();
  const parsed = postSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Invalid input" }, { status: 400 });

  const result = await handleInboundSms(createSupabaseAdminClient(), {
    MessageSid: `SMSIM${randomUUID().replaceAll("-", "")}`,
    From: parsed.data.lead,
    To: parsed.data.business,
    Body: parsed.data.body,
  });
  return Response.json(result);
}
