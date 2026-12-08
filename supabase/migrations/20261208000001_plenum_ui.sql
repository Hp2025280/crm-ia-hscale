-- Plenum visual rebuild (V1): Plenum's funnel stages and team roles, and generic tasks
-- ("New task" on My Day).

-- ---------------------------------------------------------------------------
-- Stages. Plenum: new, contacting, qualified, booked, visited, estimate, recovery, won, lost.
-- "booked" is our appointment_confirmed; appointment_requested and dormant stay.
-- ---------------------------------------------------------------------------
alter table public.leads drop constraint leads_stage_check;
alter table public.leads add constraint leads_stage_check
  check (stage in ('new', 'contacting', 'qualified', 'appointment_requested',
                   'appointment_confirmed', 'visited', 'estimate', 'recovery',
                   'won', 'lost', 'dormant'));

-- ---------------------------------------------------------------------------
-- Roles. Plenum: owner, manager, sales, tech, office. The old "agent" (front desk) is "office".
-- ---------------------------------------------------------------------------
alter table public.memberships drop constraint memberships_role_check;
update public.memberships set role = 'office' where role = 'agent';
alter table public.memberships add constraint memberships_role_check
  check (role in ('owner', 'manager', 'sales', 'tech', 'office'));

-- ---------------------------------------------------------------------------
-- Tasks created by staff (follow-ups, reminders). Calls stay in call_tasks.
-- ---------------------------------------------------------------------------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  lead_id uuid,
  title text not null check (length(title) between 1 and 300),
  due_at timestamptz not null,
  assigned_user_id uuid references auth.users (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade
);

create index tasks_open_idx on public.tasks (tenant_id, due_at) where done_at is null;

create trigger set_updated_at before update on public.tasks
  for each row execute function private.set_updated_at();
create trigger prevent_tenant_change before update on public.tasks
  for each row execute function private.prevent_tenant_change();

alter table public.tasks enable row level security;
create policy tenant_read on public.tasks for select to authenticated
  using (tenant_id in (select private.accessible_tenant_ids()));
create policy tenant_insert on public.tasks for insert to authenticated
  with check (tenant_id in (select private.accessible_tenant_ids()));
create policy tenant_update on public.tasks for update to authenticated
  using (tenant_id in (select private.accessible_tenant_ids()))
  with check (tenant_id in (select private.accessible_tenant_ids()));
create policy tenant_delete on public.tasks for delete to authenticated
  using (tenant_id in (select private.accessible_tenant_ids()));
revoke all on public.tasks from anon;

alter publication supabase_realtime add table public.tasks;

-- ---------------------------------------------------------------------------
-- Technician as a team member (the panel shows a technician only their own visits).
-- technician_name stays as the display text used in SMS.
-- ---------------------------------------------------------------------------
alter table public.appointment_requests
  add column technician_user_id uuid,
  add constraint appointment_requests_technician_fkey
    foreign key (tenant_id, technician_user_id)
    references public.memberships (tenant_id, user_id)
    on delete set null (technician_user_id);

create index appointment_requests_technician_idx
  on public.appointment_requests (tenant_id, technician_user_id, confirmed_start);
