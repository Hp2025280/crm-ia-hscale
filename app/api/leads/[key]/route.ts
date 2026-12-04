import type { NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/db/admin";
import { handleLeadForm } from "@/lib/leads/form";

/**
 * Lead form endpoint for landing pages: POST /api/leads/<form key>
 * Accepts JSON or a regular HTML form post. Landing pages live on other domains, so CORS
 * is open; the unguessable key in the URL identifies the tenant and the form.
 */

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function POST(request: NextRequest, ctx: RouteContext<"/api/leads/[key]">) {
  const { key } = await ctx.params;

  let payload: unknown;
  const type = request.headers.get("content-type") ?? "";
  try {
    if (type.includes("application/json")) {
      payload = await request.json();
    } else {
      payload = Object.fromEntries(
        [...(await request.formData()).entries()].filter(([, v]) => typeof v === "string"),
      );
    }
  } catch {
    return Response.json({ ok: false, error: "Unreadable body" }, { status: 400, headers: CORS });
  }

  const result = await handleLeadForm(createSupabaseAdminClient(), {
    key,
    payload,
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
    userAgent: request.headers.get("user-agent"),
  });

  if (!result.ok) {
    return Response.json(
      { ok: false, error: result.error, fields: result.fields ?? [] },
      { status: result.status, headers: CORS },
    );
  }
  return Response.json({ ok: true }, { status: result.created ? 201 : 200, headers: CORS });
}
