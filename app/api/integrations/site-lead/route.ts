import type { NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/db/admin";
import { handleSiteLead } from "@/lib/leads/form";

/**
 * Server-to-server lead intake: POST /api/integrations/site-lead
 * Called by the company's own website backend (WordPress plugin) right after its form saves
 * an entry. "Authorization: Bearer <secret>" identifies the tenant and the lead source; the
 * secret is never in a page, so there is no CORS here.
 */
export async function POST(request: NextRequest) {
  const auth = request.headers.get("authorization") ?? "";
  const secret = auth.startsWith("Bearer ") ? auth.slice("Bearer ".length).trim() : "";

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Unreadable body" }, { status: 400 });
  }

  const result = await handleSiteLead(createSupabaseAdminClient(), { secret, payload });
  if (!result.ok) {
    return Response.json(
      { ok: false, error: result.error, fields: "fields" in result ? (result.fields ?? []) : [] },
      { status: result.status },
    );
  }
  return Response.json({ ok: true }, { status: result.created ? 201 : 200 });
}
