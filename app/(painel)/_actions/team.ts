"use server";

import { ROLES } from "@/lib/leads/stages";
import { refresh } from "next/cache";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/db/admin";
import { publicEnv } from "@/lib/env";
import { getPanelContext } from "@/lib/panel/session";
import { toE164 } from "@/lib/sms/phone";

/*
 * Team management. Memberships have no write policy for panel users, so these actions check
 * the role here and write with the admin client, always filtered by the caller's tenant.
 */

type Result = { ok: true } | { ok: false; error: string };

const roleSchema = z.enum(ROLES);

const memberSchema = z.object({
  displayName: z.string().trim().min(1).max(80),
  role: roleSchema,
  alertPhone: z.string().trim().max(30),
  receivesAlerts: z.boolean(),
});

export async function updateMember(
  membershipId: string,
  input: z.input<typeof memberSchema>,
): Promise<Result> {
  const id = z.uuid().safeParse(membershipId);
  const parsed = memberSchema.safeParse(input);
  if (!id.success || !parsed.success) return { ok: false, error: "invalid" };
  const alertPhone = parsed.data.alertPhone ? toE164(parsed.data.alertPhone) : null;
  if (parsed.data.alertPhone && !alertPhone) return { ok: false, error: "invalid_phone" };
  if (parsed.data.receivesAlerts && !alertPhone) return { ok: false, error: "invalid_phone" };

  const ctx = await getPanelContext();
  const admin = createSupabaseAdminClient();
  const { data: member } = await admin
    .from("memberships")
    .select("id, user_id, role")
    .eq("tenant_id", ctx.tenantId)
    .eq("id", id.data)
    .maybeSingle();
  if (!member) return { ok: false, error: "not_found" };

  const isSelf = member.user_id === ctx.userId;
  if (ctx.role !== "owner" && !isSelf) return { ok: false, error: "owner_only" };
  // Only owners change roles (including their own).
  const role = ctx.role === "owner" ? parsed.data.role : member.role;
  if (member.role === "owner" && role !== "owner" && (await ownerCount(ctx.tenantId)) <= 1) {
    return { ok: false, error: "last_owner" };
  }

  const { error } = await admin
    .from("memberships")
    .update({
      display_name: parsed.data.displayName,
      role,
      alert_phone: alertPhone,
      receives_alerts: parsed.data.receivesAlerts,
    })
    .eq("tenant_id", ctx.tenantId)
    .eq("id", member.id);
  if (error) throw error;
  refresh();
  return { ok: true };
}

const inviteSchema = z.object({
  email: z.email().max(320),
  displayName: z.string().trim().min(1).max(80),
  role: roleSchema,
});

/** Owner invites a new member: Supabase emails a link to /auth/confirm. */
export async function inviteMember(input: z.input<typeof inviteSchema>): Promise<Result> {
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const ctx = await getPanelContext();
  if (ctx.role !== "owner") return { ok: false, error: "owner_only" };
  const admin = createSupabaseAdminClient();
  const email = parsed.data.email.toLowerCase();

  const invited = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${publicEnv().NEXT_PUBLIC_APP_URL}/account/password`,
  });
  let userId = invited.data.user?.id ?? null;
  if (invited.error) {
    // Already has an account (e.g. member of another company): just add the membership.
    if (invited.error.code !== "email_exists") return { ok: false, error: "invite_failed" };
    userId = await findUserIdByEmail(email);
    if (!userId) return { ok: false, error: "invite_failed" };
  }

  const { error } = await admin.from("memberships").insert({
    tenant_id: ctx.tenantId,
    user_id: userId!,
    role: parsed.data.role,
    display_name: parsed.data.displayName,
  });
  if (error && error.code !== "23505") throw error;
  refresh();
  return { ok: true };
}

async function ownerCount(tenantId: string): Promise<number> {
  const { count, error } = await createSupabaseAdminClient()
    .from("memberships")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId)
    .eq("role", "owner");
  if (error) throw error;
  return count ?? 0;
}

async function findUserIdByEmail(email: string): Promise<string | null> {
  const admin = createSupabaseAdminClient();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) return null;
    const found = data.users.find((u) => u.email?.toLowerCase() === email);
    if (found) return found.id;
    if (data.users.length < 200) return null;
  }
  return null;
}
