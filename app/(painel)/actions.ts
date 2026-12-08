"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/db/server";
import { LOCALE_COOKIE, LOCALES } from "@/lib/i18n/dictionaries";
import { getPanelContext, isManager } from "@/lib/panel/session";

export async function signOut(): Promise<void> {
  const db = await createSupabaseServerClient();
  await db.auth.signOut();
  redirect("/login");
}

export async function setLocale(locale: string): Promise<void> {
  const parsed = z.enum(LOCALES).parse(locale);
  (await cookies()).set(LOCALE_COOKIE, parsed, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  refresh();
}

/** Company-wide AI kill switch. RLS allows it for owners and managers only. */
export async function setAiEnabled(enabled: boolean): Promise<{ ok: boolean }> {
  const ctx = await getPanelContext();
  if (!isManager(ctx.role)) return { ok: false };
  const { error } = await ctx.db
    .from("tenants")
    .update({ ai_enabled: z.boolean().parse(enabled) })
    .eq("id", ctx.tenantId);
  if (error) return { ok: false };
  refresh();
  return { ok: true };
}
