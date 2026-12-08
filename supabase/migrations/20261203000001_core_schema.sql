-- H SCALE core schema (Phase 1).
--
-- Conventions
--   * Every table holding customer data has tenant_id and RLS (policies in a later migration).
--   * Child tables reference parents with composite keys (tenant_id, id), so a row can never
--     point to a parent that belongs to another tenant.
--   * Enumerations are text + CHECK (easy to extend in a migration, readable in the panel).
--   * Timestamps are timestamptz (UTC). Phone numbers are E.164.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create schema if not exists private;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- tenant_id is immutable once a row exists.
create or replace function private.prevent_tenant_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.tenant_id is distinct from old.tenant_id then
    raise exception 'tenant_id cannot be changed' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

-- Append-only tables (audit trail).
create or replace function private.prevent_modification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% is append-only', tg_table_name using errcode = 'insufficient_privilege';
end;
$$;

-- E.164: + followed by 8 to 15 digits, no leading zero.
create domain public.e164 as text
  check (value ~ '^\+[1-9][0-9]{7,14}$');

-- ---------------------------------------------------------------------------
-- Tenancy and access
-- ---------------------------------------------------------------------------

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  timezone text not null,
  status text not null default 'active' check (status in ('active', 'paused', 'offboarded')),
  ai_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on column public.tenants.timezone is 'IANA zone of the business, e.g. America/New_York.';
comment on column public.tenants.ai_enabled is 'Kill switch: when false the AI never replies for this tenant.';

-- Operational configuration of a tenant. Seeded by hand in the MVP; validated with zod in the app.
create table public.tenant_settings (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  business_hours jsonb not null default '{}'::jsonb,
  services jsonb not null default '[]'::jsonb,
  service_zips text[] not null default '{}',
  faq jsonb not null default '[]'::jsonb,
  tone text not null default '',
  cadence jsonb not null default '{}'::jsonb,
  templates jsonb not null default '{}'::jsonb,
  quiet_hours jsonb not null default '{"start": "08:00", "end": "21:00"}'::jsonb,
  updated_at timestamptz not null default now()
);

comment on column public.tenant_settings.business_hours is
  'Weekly schedule in the tenant timezone. The AI qualifies leads only outside these hours.';
comment on column public.tenant_settings.quiet_hours is
  'Window (lead local time) in which automated SMS may be sent (TCPA). Per-state overrides allowed.';

-- H SCALE staff with access to every tenant (support).
create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'manager', 'agent')),
  display_name text not null default '',
  alert_phone public.e164,
  receives_alerts boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, user_id),
  unique (tenant_id, id)
);

create index memberships_user_idx on public.memberships (user_id);

comment on column public.memberships.alert_phone is
  'Staff phone that receives SMS alerts (new lead, lead replied, emergency).';

-- Twilio numbers. The inbound "To" number resolves the tenant.
create table public.phone_numbers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  e164 public.e164 not null unique,
  twilio_messaging_service_sid text,
  twilio_phone_number_sid text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id)
);

create index phone_numbers_tenant_idx on public.phone_numbers (tenant_id);

-- Lead entry points. Forms post to /api/leads/<public key>; only the key hash is stored.
create table public.lead_sources (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  kind text not null check (kind in ('web_form', 'sms_inbound', 'phone', 'manual', 'other')),
  public_key_hash text unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, slug),
  unique (tenant_id, id)
);

comment on column public.lead_sources.public_key_hash is 'sha256 hex of the form key used in the endpoint URL.';

-- ---------------------------------------------------------------------------
-- Leads and compliance
-- ---------------------------------------------------------------------------

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  source_id uuid,
  phone public.e164 not null,
  first_name text,
  last_name text,
  email text,
  address_line1 text,
  address_line2 text,
  city text,
  state text check (state is null or state ~ '^[A-Z]{2}$'),
  zip text check (zip is null or zip ~ '^[0-9]{5}(-[0-9]{4})?$'),
  timezone text,
  property_type text not null default 'unknown'
    check (property_type in ('residential', 'commercial', 'unknown')),
  service_type text not null default 'unknown'
    check (service_type in ('repair', 'replacement', 'new_installation', 'maintenance',
                            'duct_cleaning', 'other', 'unknown')),
  urgency text not null default 'unknown'
    check (urgency in ('emergency', 'urgent', 'normal', 'low', 'unknown')),
  qualification jsonb not null default '{}'::jsonb,
  stage text not null default 'new'
    check (stage in ('new', 'contacting', 'qualified', 'appointment_requested',
                     'appointment_confirmed', 'won', 'lost', 'dormant')),
  lost_reason text,
  assigned_user_id uuid references auth.users (id) on delete set null,
  next_action text,
  next_action_at timestamptz,
  first_human_attempt_at timestamptz,
  last_inbound_at timestamptz,
  last_outbound_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, phone),
  unique (tenant_id, id),
  foreign key (tenant_id, source_id) references public.lead_sources (tenant_id, id)
);

create index leads_tenant_stage_idx on public.leads (tenant_id, stage);
create index leads_tenant_next_action_idx on public.leads (tenant_id, next_action_at);

comment on column public.leads.qualification is
  'Answers collected during qualification (service-specific questions). Unknown answers stay "unknown".';
comment on column public.leads.first_human_attempt_at is 'Speed-to-lead KPI: first human call attempt.';

-- Proof of consent (TCPA). Immutable.
create table public.consents (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  lead_id uuid not null,
  source_id uuid,
  phone public.e164 not null,
  channels text[] not null check (channels <@ array['sms', 'calls']::text[] and cardinality(channels) > 0),
  consent_text text not null,
  consent_text_version text not null,
  captured_at timestamptz not null,
  ip inet,
  user_agent text,
  page_url text,
  created_at timestamptz not null default now(),
  -- No cascade: consent proof must outlive accidental deletes.
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id),
  foreign key (tenant_id, source_id) references public.lead_sources (tenant_id, id)
);

create index consents_tenant_phone_idx on public.consents (tenant_id, phone);

-- Opt-outs are per tenant and phone (not per lead): STOP must hold even if the lead is recreated.
create table public.opt_outs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  phone public.e164 not null,
  channel text not null default 'sms' check (channel in ('sms', 'calls')),
  source text not null check (source in ('stop_keyword', 'natural_language', 'manual', 'carrier')),
  message_id uuid,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_source text check (revoked_source is null or revoked_source in ('start_keyword', 'manual'))
);

-- At most one active opt-out per tenant, phone and channel.
create unique index opt_outs_active_uniq
  on public.opt_outs (tenant_id, phone, channel)
  where revoked_at is null;

-- ---------------------------------------------------------------------------
-- Conversations and messages
-- ---------------------------------------------------------------------------

-- One SMS thread per lead.
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  lead_id uuid not null,
  state text not null default 'ai_active'
    check (state in ('ai_active', 'human_control', 'opted_out', 'closed')),
  assigned_user_id uuid references auth.users (id) on delete set null,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, lead_id),
  unique (tenant_id, id),
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade
);

create index conversations_tenant_state_idx on public.conversations (tenant_id, state, last_message_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  conversation_id uuid not null,
  lead_id uuid not null,
  direction text not null check (direction in ('inbound', 'outbound')),
  sender_type text not null check (sender_type in ('lead', 'ai', 'human', 'system')),
  sender_user_id uuid references auth.users (id) on delete set null,
  body text not null,
  template_key text,
  from_e164 public.e164 not null,
  to_e164 public.e164 not null,
  twilio_sid text unique,
  dedup_key text,
  status text not null
    check (status in ('received', 'queued', 'sending', 'sent', 'delivered', 'undelivered',
                      'failed', 'blocked')),
  blocked_reason text,
  error_code text,
  error_message text,
  num_segments integer,
  sent_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, dedup_key),
  unique (tenant_id, id),
  foreign key (tenant_id, conversation_id) references public.conversations (tenant_id, id) on delete cascade,
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade,
  check (direction = 'inbound' or dedup_key is not null),
  check (direction = 'outbound' or (sender_type = 'lead' and twilio_sid is not null)),
  check (status <> 'blocked' or blocked_reason is not null)
);

create index messages_conversation_idx on public.messages (tenant_id, conversation_id, created_at);

comment on column public.messages.twilio_sid is 'Twilio MessageSid. Unique: inbound webhooks are idempotent.';
comment on column public.messages.dedup_key is 'Required on outbound: the send gate refuses a second send with the same key.';
comment on column public.messages.blocked_reason is
  'Why the send gate refused to send (opted_out, human_control, ai_disabled, quiet_hours, rate_limit, duplicate).';

alter table public.opt_outs
  add constraint opt_outs_message_fk foreign key (tenant_id, message_id)
  references public.messages (tenant_id, id) on delete set null (message_id);

-- Hand-offs from the AI (or the system) to a human, with a summary.
create table public.handoffs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  lead_id uuid not null,
  conversation_id uuid not null,
  reason text not null
    check (reason in ('lead_requested_human', 'lead_replied', 'qualified', 'emergency',
                      'ai_uncertain', 'out_of_scope', 'other')),
  summary text not null default '',
  requested_by text not null check (requested_by in ('ai', 'system', 'human')),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade,
  foreign key (tenant_id, conversation_id) references public.conversations (tenant_id, id) on delete cascade
);

create index handoffs_open_idx on public.handoffs (tenant_id, created_at) where resolved_at is null;

-- ---------------------------------------------------------------------------
-- Human work: call tasks and staff alerts
-- ---------------------------------------------------------------------------

-- Calls the attendant must make. The cadence advances when she records the outcome.
create table public.call_tasks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  lead_id uuid not null,
  kind text not null
    check (kind in ('first_call', 'second_call', 'day1_call', 'day5_call', 'callback', 'manual')),
  due_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'in_progress', 'completed', 'cancelled')),
  assigned_user_id uuid references auth.users (id) on delete set null,
  started_at timestamptz,
  started_by uuid references auth.users (id) on delete set null,
  ended_at timestamptz,
  outcome text
    check (outcome is null or outcome in ('answered', 'no_answer', 'voicemail', 'busy',
                                          'wrong_number', 'callback_requested')),
  notes text,
  cancelled_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade,
  check (status <> 'completed' or (outcome is not null and ended_at is not null)),
  check (ended_at is null or started_at is null or ended_at >= started_at)
);

-- No duplicated open task of the same kind for a lead (retried jobs cannot create twins).
create unique index call_tasks_open_kind_uniq
  on public.call_tasks (tenant_id, lead_id, kind)
  where status in ('pending', 'in_progress') and kind <> 'manual';

create index call_tasks_queue_idx on public.call_tasks (tenant_id, status, due_at);

comment on column public.call_tasks.started_at is 'Set when the attendant clicks "Call" in the panel.';
comment on column public.call_tasks.ended_at is 'Set when she records the outcome; ended_at - started_at approximates call time.';

create table public.staff_alerts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  lead_id uuid,
  kind text not null
    check (kind in ('new_lead', 'lead_replied', 'emergency', 'handoff', 'call_due',
                    'appointment_request', 'integration_error')),
  title text not null,
  body text not null default '',
  sms_sent_at timestamptz,
  acknowledged_at timestamptz,
  acknowledged_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade
);

create index staff_alerts_open_idx on public.staff_alerts (tenant_id, created_at desc)
  where acknowledged_at is null;

-- ---------------------------------------------------------------------------
-- Appointment requests (the AI records a preference; a human confirms)
-- ---------------------------------------------------------------------------

create table public.appointment_requests (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  lead_id uuid not null,
  service_type text not null default 'unknown'
    check (service_type in ('repair', 'replacement', 'new_installation', 'maintenance',
                            'duct_cleaning', 'other', 'unknown')),
  preferred_date date,
  preferred_period text not null default 'any'
    check (preferred_period in ('morning', 'afternoon', 'evening', 'any')),
  preferred_notes text,
  status text not null default 'requested'
    check (status in ('requested', 'confirmed', 'change_requested', 'cancelled', 'completed',
                      'no_show')),
  confirmed_start timestamptz,
  confirmed_end timestamptz,
  confirmed_by uuid references auth.users (id) on delete set null,
  technician_name text,
  external_calendar_ref text,
  created_by text not null check (created_by in ('ai', 'human')),
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade,
  -- Only a human confirms (enforced again by RLS: the AI uses no user session).
  check (status not in ('confirmed', 'completed', 'no_show')
         or (confirmed_start is not null and confirmed_end is not null and confirmed_by is not null)),
  check (confirmed_end is null or confirmed_start is null or confirmed_end > confirmed_start)
);

-- At most one open appointment request per lead.
create unique index appointment_requests_open_uniq
  on public.appointment_requests (tenant_id, lead_id)
  where status in ('requested', 'confirmed', 'change_requested');

comment on column public.appointment_requests.external_calendar_ref is
  'Reference in the external calendar once one is connected (after the MVP decision).';

-- ---------------------------------------------------------------------------
-- Scheduled automation (mirror of Inngest work, visible in the panel)
-- ---------------------------------------------------------------------------

create table public.scheduled_jobs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  lead_id uuid not null,
  kind text not null check (kind in ('cadence_sms', 'cadence_call', 'appointment_reminder')),
  step_key text not null,
  cycle integer not null default 1 check (cycle >= 1),
  run_at timestamptz not null,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'done', 'skipped', 'cancelled', 'failed')),
  skip_reason text,
  inngest_event_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, lead_id, step_key, cycle),
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade
);

create index scheduled_jobs_due_idx on public.scheduled_jobs (tenant_id, status, run_at);

comment on column public.scheduled_jobs.cycle is 'Cadence cycle; a closed lead that comes back starts cycle 2.';

-- ---------------------------------------------------------------------------
-- updated_at and tenant_id immutability triggers
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'tenants', 'tenant_settings', 'memberships', 'phone_numbers', 'lead_sources', 'leads',
    'conversations', 'messages', 'call_tasks', 'appointment_requests', 'scheduled_jobs'
  ] loop
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function private.set_updated_at()', t);
  end loop;

  foreach t in array array[
    'tenant_settings', 'memberships', 'phone_numbers', 'lead_sources', 'leads', 'consents',
    'opt_outs', 'conversations', 'messages', 'handoffs', 'call_tasks', 'staff_alerts',
    'appointment_requests', 'scheduled_jobs'
  ] loop
    execute format(
      'create trigger prevent_tenant_change before update on public.%I
         for each row execute function private.prevent_tenant_change()', t);
  end loop;
end;
$$;

create trigger consents_append_only before update or delete on public.consents
  for each row execute function private.prevent_modification();
