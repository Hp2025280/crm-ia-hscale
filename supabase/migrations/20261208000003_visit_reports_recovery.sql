-- Plenum visual rebuild (V3): visit reports with photos, 4-option quotes, financing plans and the
-- sales-recovery cadence.

-- ---------------------------------------------------------------------------
-- Visit reports. One per visit (a report without a visit is allowed for walk-ins).
-- Written by the signed-in staff member (RLS checks author_user_id = auth.uid()).
-- ---------------------------------------------------------------------------
create table public.visit_reports (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  lead_id uuid not null,
  appointment_id uuid,
  author_user_id uuid references auth.users (id) on delete set null,
  diagnosis text not null default '' check (length(diagnosis) <= 4000),
  work text not null default '' check (length(work) <= 4000),
  recommended text not null default '' check (length(recommended) <= 500),
  quote_cents bigint check (quote_cents is null or quote_cents between 0 and 100000000),
  customer_notes text not null default '' check (length(customer_notes) <= 4000),
  objections text[] not null default '{}'
    check (objections <@ array['price', 'spouse', 'quotes', 'timing', 'financing', 'trust',
                               'notnow', 'other']::text[]),
  outcome text not null
    check (outcome in ('visited', 'estimate', 'followup', 'won', 'lost')),
  lost_reason text
    check (lost_reason is null or lost_reason in ('price', 'competitor', 'timing', 'nofinance',
                                                  'nodecision', 'noresponse', 'notfit', 'other')),
  next_step text check (next_step is null or next_step in ('call', 'sms', 'email', 'quote', 'visit')),
  next_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  -- A visit that did not close needs the reason.
  check (outcome not in ('followup', 'lost') or lost_reason is not null),
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade,
  foreign key (tenant_id, appointment_id)
    references public.appointment_requests (tenant_id, id) on delete set null (appointment_id)
);

create unique index visit_reports_appointment_uniq
  on public.visit_reports (tenant_id, appointment_id) where appointment_id is not null;
create index visit_reports_lead_idx on public.visit_reports (tenant_id, lead_id, created_at desc);
create index visit_reports_recent_idx on public.visit_reports (tenant_id, created_at desc);

create trigger set_updated_at before update on public.visit_reports
  for each row execute function private.set_updated_at();
create trigger prevent_tenant_change before update on public.visit_reports
  for each row execute function private.prevent_tenant_change();

alter table public.visit_reports enable row level security;
create policy tenant_read on public.visit_reports for select to authenticated
  using (tenant_id in (select private.accessible_tenant_ids()));
create policy author_insert on public.visit_reports for insert to authenticated
  with check (tenant_id in (select private.accessible_tenant_ids())
              and author_user_id = (select auth.uid()));
revoke all on public.visit_reports from anon;

-- ---------------------------------------------------------------------------
-- Report photos. Files live in the private "visit-photos" bucket under
-- <tenant_id>/<report_id>/<uuid>.<ext>; the panel uploads and signs URLs on the server
-- (admin client, tenant from the membership). Panel users only read the rows.
-- ---------------------------------------------------------------------------
create table public.report_photos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  report_id uuid not null,
  storage_path text not null unique check (storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|heic)$'),
  category text not null default 'before'
    check (category in ('before', 'during', 'after', 'problem', 'label')),
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp', 'image/heic')),
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  created_at timestamptz not null default now(),
  check (split_part(storage_path, '/', 1) = tenant_id::text),
  foreign key (tenant_id, report_id) references public.visit_reports (tenant_id, id) on delete cascade
);

create index report_photos_report_idx on public.report_photos (tenant_id, report_id);
create trigger prevent_tenant_change before update on public.report_photos
  for each row execute function private.prevent_tenant_change();

alter table public.report_photos enable row level security;
create policy tenant_read on public.report_photos for select to authenticated
  using (tenant_id in (select private.accessible_tenant_ids()));
revoke all on public.report_photos from anon;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('visit-photos', 'visit-photos', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Quote with 4 options (Essential, Intermediate A, Intermediate B, Premium). Only the owner
-- builds quotes, so writes go through an owner-checked server action (admin client).
-- ---------------------------------------------------------------------------
create table public.lead_quotes (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  lead_id uuid not null,
  options jsonb not null default '[]'::jsonb
    check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) <= 4),
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (tenant_id, lead_id),
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade
);

create trigger set_updated_at before update on public.lead_quotes
  for each row execute function private.set_updated_at();
create trigger prevent_tenant_change before update on public.lead_quotes
  for each row execute function private.prevent_tenant_change();

alter table public.lead_quotes enable row level security;
create policy tenant_read on public.lead_quotes for select to authenticated
  using (tenant_id in (select private.accessible_tenant_ids()));
revoke all on public.lead_quotes from anon;

-- ---------------------------------------------------------------------------
-- Financing plans (simulator) and the recovery follow-up cadence, edited by owners and
-- managers. Empty = Plenum defaults (lib/recovery).
-- ---------------------------------------------------------------------------
alter table public.tenant_settings
  add column financing jsonb not null default '[]'::jsonb
    check (jsonb_typeof(financing) = 'array'),
  add column recovery_cadence jsonb not null default '[]'::jsonb
    check (jsonb_typeof(recovery_cadence) = 'array');
