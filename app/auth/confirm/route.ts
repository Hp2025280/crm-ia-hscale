import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/db/server";

const querySchema = z.object({
  token_hash: z.string().min(1).max(500),
  type: z.enum(["invite", "recovery"]),
});

/**
 * Link in the invite email. Verifies the one-time token on the server, which sets the session
 * cookies, then sends the new member to choose a password.
 */
export async function GET(request: NextRequest) {
  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  const url = request.nextUrl.clone();
  url.search = "";
  if (!parsed.success) {
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  const db = await createSupabaseServerClient();
  const { error } = await db.auth.verifyOtp(parsed.data);
  url.pathname = error ? "/login" : "/account/password";
  return NextResponse.redirect(url);
}
