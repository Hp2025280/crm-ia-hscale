-- Audit trail, AI runs, integration errors and unrouted inbound messages.

-- History of everything that happened to a lead and who did it. Append-only.
create table public.pipeline_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  lead_id uuid not null,
  type text not null check (length(type) > 0),
  from_value text,
  to_value text,
  actor_type text not null check (actor_type in ('system', 'ai', 'human', 'lead')),
  actor_user_id uuid references auth.users (id) on delete set null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade
);

create index pipeline_events_lead_idx on public.pipeline_events (tenant_id, lead_id, created_at);

create trigger pipeline_events_append_only before update on public.pipeline_events
  for each row execute function private.prevent_modification();

-- Every conversation state transition is recorded, whoever makes it.
create or replace function private.log_conversation_state_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.state is distinct from old.state then
    insert into public.pipeline_events
      (tenant_id, lead_id, type, from_value, to_value, actor_type, actor_user_id)
    values
      (new.tenant_id, new.lead_id, 'conversation_state_changed', old.state, new.state,
       case when auth.uid() is null then 'system' else 'human' end, auth.uid());
  end if;
  return new;
end;
$$;

create trigger log_state_change after update of state on public.conversations
  for each row execute function private.log_conversation_state_change();

-- Every model call: input, output, tools, model, tokens, latency.
create table public.ai_runs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  lead_id uuid,
  conversation_id uuid,
  trigger_message_id uuid,
  purpose text not null check (purpose in ('conversation', 'classification', 'extraction', 'summary')),
  model text not null,
  input jsonb not null,
  output jsonb,
  tool_calls jsonb not null default '[]'::jsonb,
  input_tokens integer,
  output_tokens integer,
  cache_read_tokens integer,
  cache_write_tokens integer,
  latency_ms integer,
  status text not null check (status in ('ok', 'error')),
  error text,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade,
  foreign key (tenant_id, conversation_id) references public.conversations (tenant_id, id) on delete cascade,
  foreign key (tenant_id, trigger_message_id) references public.messages (tenant_id, id) on delete set null (trigger_message_id)
);

create index ai_runs_conversation_idx on public.ai_runs (tenant_id, conversation_id, created_at);

create trigger ai_runs_append_only before update on public.ai_runs
  for each row execute function private.prevent_modification();

-- Failures of Twilio, Anthropic, Inngest etc. Shown in the panel. tenant_id is null when the
-- tenant could not be resolved (visible to platform admins only).
create table public.integration_errors (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants (id) on delete cascade,
  lead_id uuid,
  provider text not null check (provider in ('twilio', 'anthropic', 'inngest', 'supabase', 'other')),
  operation text not null,
  error_code text,
  message text not null,
  context jsonb not null default '{}'::jsonb,
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade,
  check (lead_id is null or tenant_id is not null)
);

create index integration_errors_open_idx on public.integration_errors (tenant_id, created_at desc)
  where resolved_at is null;

create trigger prevent_tenant_change before update on public.integration_errors
  for each row execute function private.prevent_tenant_change();

-- Inbound SMS to a number that is not registered. Never answered. Platform admins only.
create table public.unrouted_messages (
  id uuid primary key default gen_random_uuid(),
  from_e164 text not null,
  to_e164 text not null,
  body text not null,
  twilio_sid text not null unique,
  payload jsonb not null default '{}'::jsonb,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
