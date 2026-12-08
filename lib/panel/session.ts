import "server-only";

import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/db/server";

import type { Role } from "@/lib/leads/stages";

export type PanelRole = Role;

/** Owners and managers run the company settings (AI switch, team). */
export function isManager(role: PanelRole): boolean {
  return role === "owner" || role === "manager";
}

export type PanelContext = {
  /** Supabase client acting as the signed-in user (RLS applies). */
  db: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  userId: string;
  email: string;
  tenantId: string;
  role: PanelRole;
  displayName: string;
  tenant: { name: string; timezone: string; aiEnabled: boolean };
};

/**
 * The signed-in staff member and their company. Redirects to /login when there is no session
 * or no membership. The tenant comes from the membership row, never from the URL or a form.
 *
 * Reads the request, so call it inside a Suspense boundary (or from a Server Action).
 */
export const getPanelContext = cache(async (): Promise<PanelContext> => {
  // Per-request data (session, clock): never part of a prerendered shell.
  await connection();
  const db = await createSupabaseServerClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/login");

  // MVP: one company per staff member. With several memberships we take the oldest.
  const { data: membership, error } = await db
    .from("memberships")
    .select("tenant_id, role, display_name, tenants (name, timezone, ai_enabled)")
    .eq("user_id", user.id)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!membership?.tenants) redirect("/login?error=no_access");

  return {
    db,
    userId: user.id,
    email: user.email ?? "",
    tenantId: membership.tenant_id,
    role: membership.role as PanelRole,
    displayName: membership.display_name || user.email || "",
    tenant: {
      name: membership.tenants.name,
      timezone: membership.tenants.timezone,
      aiEnabled: membership.tenants.ai_enabled,
    },
  };
});

/** Pages a role may not open send the user back to My Day (e.g. technicians only see the agenda). */
export function requireRole(ctx: PanelContext, roles: PanelRole[]): void {
  if (!roles.includes(ctx.role)) redirect("/");
}
