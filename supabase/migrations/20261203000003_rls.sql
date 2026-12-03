-- Row Level Security.
--
-- Model
--   * The panel uses the logged-in user's session (role "authenticated"). A user sees only the
--     tenants they are a member of; platform admins (H SCALE staff) see every tenant.
--   * Webhooks, Inngest jobs and AI tools use the secret key (bypasses RLS) and must filter
--     tenant_id explicitly in every query (lib/db/admin.ts).
--   * Anonymous visitors (publishable key without session) have no access at all.
--   * There are no DELETE policies: nothing is deleted from the panel.
--   * Outbound messages, consents, opt-outs, AI runs and scheduled jobs are written only by the
--     server (send gate, webhooks, jobs), so the panel only reads them.

-- ---------------------------------------------------------------------------
-- Helper functions (private schema: not exposed through the Data API)
-- ---------------------------------------------------------------------------

create or replace function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid());
$$;

-- Tenants the current user can access.
create or replace function private.accessible_tenant_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.tenant_id from public.memberships m where m.user_id = auth.uid()
  union
  select t.id from public.tenants t
   where exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid());
$$;

create or replace function private.has_tenant_role(target_tenant uuid, roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
     where m.user_id = auth.uid() and m.tenant_id = target_tenant and m.role = any (roles)
  ) or exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid());
$$;

revoke all on schema private from public;
grant usage on schema private to authenticated;
revoke all on all functions in schema private from public;
grant execute on function private.is_platform_admin() to authenticated;
grant execute on function private.accessible_tenant_ids() to authenticated;
grant execute on function private.has_tenant_role(uuid, text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Only a human confirms appointments
-- ---------------------------------------------------------------------------
-- Server code (secret key, no user session) — which includes the AI — cannot move a request to
-- "confirmed". confirmed_by is always the user who did it.
create or replace function private.guard_appointment_confirmation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'confirmed'
     and (tg_op = 'INSERT' or old.status is distinct from 'confirmed'
          or new.confirmed_start is distinct from old.confirmed_start
          or new.confirmed_end is distinct from old.confirmed_end) then
    if auth.uid() is null then
      raise exception 'appointments can only be confirmed by a logged-in staff member'
        using errcode = 'insufficient_privilege';
    end if;
    new.confirmed_by := auth.uid();
  end if;
  return new;
end;
$$;

create trigger guard_confirmation before insert or update on public.appointment_requests
  for each row execute function private.guard_appointment_confirmation();

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;

-- The panel may change only the kill switch of the tenant record.
revoke update on public.tenants from authenticated;
grant update (ai_enabled) on public.tenants to authenticated;

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'tenants', 'tenant_settings', 'platform_admins', 'memberships', 'phone_numbers',
    'lead_sources', 'leads', 'consents', 'opt_outs', 'conversations', 'messages', 'handoffs',
    'call_tasks', 'staff_alerts', 'appointment_requests', 'scheduled_jobs', 'pipeline_events',
    'ai_runs', 'integration_errors', 'unrouted_messages'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Read access: members of the tenant (and platform admins)
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'tenant_settings', 'memberships', 'phone_numbers', 'lead_sources', 'leads', 'consents',
    'opt_outs', 'conversations', 'messages', 'handoffs', 'call_tasks', 'staff_alerts',
    'appointment_requests', 'scheduled_jobs', 'pipeline_events', 'ai_runs'
  ] loop
    execute format(
      'create policy tenant_read on public.%I for select to authenticated
         using (tenant_id in (select private.accessible_tenant_ids()))', t);
  end loop;
end;
$$;

create policy tenant_read on public.tenants for select to authenticated
  using (id in (select private.accessible_tenant_ids()));

create policy self_read on public.platform_admins for select to authenticated
  using (user_id = (select auth.uid()));

-- Errors without a tenant are visible to platform admins only.
create policy tenant_read on public.integration_errors for select to authenticated
  using (
    tenant_id in (select private.accessible_tenant_ids())
    or (tenant_id is null and (select private.is_platform_admin()))
  );

create policy platform_admin_read on public.unrouted_messages for select to authenticated
  using ((select private.is_platform_admin()));

-- ---------------------------------------------------------------------------
-- Write access from the panel
-- ---------------------------------------------------------------------------

-- Kill switch: owners and managers only.
create policy manager_update on public.tenants for update to authenticated
  using (private.has_tenant_role(id, array['owner', 'manager']))
  with check (private.has_tenant_role(id, array['owner', 'manager']));

-- Leads: create manually and edit.
create policy tenant_insert on public.leads for insert to authenticated
  with check (tenant_id in (select private.accessible_tenant_ids()));
create policy tenant_update on public.leads for update to authenticated
  using (tenant_id in (select private.accessible_tenant_ids()))
  with check (tenant_id in (select private.accessible_tenant_ids()));

-- Conversations: take over / give back to the AI.
create policy tenant_update on public.conversations for update to authenticated
  using (tenant_id in (select private.accessible_tenant_ids()))
  with check (tenant_id in (select private.accessible_tenant_ids()));

-- Hand-offs: mark as resolved.
create policy tenant_update on public.handoffs for update to authenticated
  using (tenant_id in (select private.accessible_tenant_ids()))
  with check (tenant_id in (select private.accessible_tenant_ids()));

-- Call tasks: start a call, record the outcome, schedule a callback.
create policy tenant_insert on public.call_tasks for insert to authenticated
  with check (tenant_id in (select private.accessible_tenant_ids()));
create policy tenant_update on public.call_tasks for update to authenticated
  using (tenant_id in (select private.accessible_tenant_ids()))
  with check (tenant_id in (select private.accessible_tenant_ids()));

-- Staff alerts: acknowledge.
create policy tenant_update on public.staff_alerts for update to authenticated
  using (tenant_id in (select private.accessible_tenant_ids()))
  with check (tenant_id in (select private.accessible_tenant_ids()));

-- Appointment requests: create, confirm, change, cancel.
create policy tenant_insert on public.appointment_requests for insert to authenticated
  with check (tenant_id in (select private.accessible_tenant_ids()));
create policy tenant_update on public.appointment_requests for update to authenticated
  using (tenant_id in (select private.accessible_tenant_ids()))
  with check (tenant_id in (select private.accessible_tenant_ids()));

-- Pipeline events written by staff are attributed to themselves.
create policy tenant_insert on public.pipeline_events for insert to authenticated
  with check (
    tenant_id in (select private.accessible_tenant_ids())
    and actor_type = 'human'
    and actor_user_id = (select auth.uid())
  );

-- Integration errors: mark as resolved.
create policy tenant_update on public.integration_errors for update to authenticated
  using (tenant_id in (select private.accessible_tenant_ids()))
  with check (tenant_id in (select private.accessible_tenant_ids()));

create policy platform_admin_update on public.unrouted_messages for update to authenticated
  using ((select private.is_platform_admin()))
  with check ((select private.is_platform_admin()));
