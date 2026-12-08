-- Phase 4c: Google Ads landing pages, lead attribution and offline conversions.

-- ---------------------------------------------------------------------------
-- Service catalogue: services High Flow sells that had no category.
-- ---------------------------------------------------------------------------
alter table public.leads drop constraint leads_service_type_check;
alter table public.leads add constraint leads_service_type_check
  check (service_type in ('repair', 'replacement', 'new_installation', 'maintenance',
                          'duct_cleaning', 'heat_pump', 'mini_split', 'hybrid_heating',
                          'indoor_air_quality', 'other', 'unknown'));

alter table public.appointment_requests drop constraint appointment_requests_service_type_check;
alter table public.appointment_requests add constraint appointment_requests_service_type_check
  check (service_type in ('repair', 'replacement', 'new_installation', 'maintenance',
                          'duct_cleaning', 'heat_pump', 'mini_split', 'hybrid_heating',
                          'indoor_air_quality', 'other', 'unknown'));

alter table public.integration_errors drop constraint integration_errors_provider_check;
alter table public.integration_errors add constraint integration_errors_provider_check
  check (provider in ('twilio', 'anthropic', 'inngest', 'supabase', 'google_ads', 'other'));

-- ---------------------------------------------------------------------------
-- Deal value (sent to Google Ads with the "won" conversion).
-- ---------------------------------------------------------------------------
alter table public.leads
  add column deal_value_cents bigint check (deal_value_cents is null or deal_value_cents >= 0),
  add column won_at timestamptz;

-- ---------------------------------------------------------------------------
-- Tenant settings: fixed offer text the AI may send, Google Ads ids.
-- ---------------------------------------------------------------------------
alter table public.tenant_settings
  add column approved_offer_text text not null default '',
  add column google_ads jsonb not null default '{}'::jsonb,
  add column landing jsonb not null default '{}'::jsonb;

comment on column public.tenant_settings.approved_offer_text is
  'Reviewed text the AI may send verbatim when asked about free estimates or financing. Empty = never.';
comment on column public.tenant_settings.landing is
  'Landing page settings: business phone for click-to-call and the consent text version the form shows.';
comment on column public.tenant_settings.google_ads is
  'Public tag id (AW-...), conversion labels for the site tag, and Data Manager ids (customer id, conversion action ids). No secrets.';

-- ---------------------------------------------------------------------------
-- Landing pages. The tenant is resolved from the request host (landing_domains),
-- never from the URL path or a form field.
-- ---------------------------------------------------------------------------
create table public.landing_domains (
  host text primary key check (host ~ '^[a-z0-9.-]+$'),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.landing_pages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  source_id uuid not null,
  service_type text not null default 'unknown'
    check (service_type in ('repair', 'replacement', 'new_installation', 'maintenance',
                            'duct_cleaning', 'heat_pump', 'mini_split', 'hybrid_heating',
                            'indoor_air_quality', 'other', 'unknown')),
  content jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, slug),
  unique (tenant_id, id),
  foreign key (tenant_id, source_id) references public.lead_sources (tenant_id, id)
);

-- ---------------------------------------------------------------------------
-- Where a lead came from: one row per form submission.
-- ---------------------------------------------------------------------------
create table public.lead_attributions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  lead_id uuid not null,
  source_id uuid,
  gclid text check (length(gclid) <= 300),
  gbraid text check (length(gbraid) <= 300),
  wbraid text check (length(wbraid) <= 300),
  utm_source text check (length(utm_source) <= 200),
  utm_medium text check (length(utm_medium) <= 200),
  utm_campaign text check (length(utm_campaign) <= 200),
  utm_term text check (length(utm_term) <= 200),
  utm_content text check (length(utm_content) <= 200),
  landing_url text check (length(landing_url) <= 1000),
  referrer text check (length(referrer) <= 1000),
  first_seen_at timestamptz,
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade,
  foreign key (tenant_id, source_id) references public.lead_sources (tenant_id, id)
);

create index lead_attributions_lead_idx on public.lead_attributions (tenant_id, lead_id);
create index lead_attributions_campaign_idx on public.lead_attributions (tenant_id, utm_campaign);

-- ---------------------------------------------------------------------------
-- Offline conversions sent to Google Ads (Data Manager API). One row per lead and
-- conversion: a stage reached twice is never sent twice.
-- ---------------------------------------------------------------------------
create table public.ad_conversion_uploads (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  lead_id uuid not null,
  conversion text not null check (conversion in ('qualified', 'appointment_confirmed', 'won')),
  occurred_at timestamptz not null,
  value_cents bigint check (value_cents is null or value_cents >= 0),
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'skipped')),
  attempts integer not null default 0,
  request_id text,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, lead_id, conversion),
  foreign key (tenant_id, lead_id) references public.leads (tenant_id, id) on delete cascade
);

create index ad_conversion_uploads_pending_idx on public.ad_conversion_uploads (status, created_at);

-- Queue a conversion when an ad-attributed lead reaches a tracked stage.
create or replace function private.queue_ad_conversion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.stage is distinct from old.stage
     and new.stage in ('qualified', 'appointment_confirmed', 'won')
     and exists (
       select 1 from public.lead_attributions a
       where a.tenant_id = new.tenant_id and a.lead_id = new.id
     ) then
    insert into public.ad_conversion_uploads (tenant_id, lead_id, conversion, occurred_at, value_cents)
    values (new.tenant_id, new.id, new.stage, now(),
            case when new.stage = 'won' then new.deal_value_cents end)
    on conflict (tenant_id, lead_id, conversion) do nothing;
  end if;
  return new;
end;
$$;

create trigger queue_ad_conversion after update of stage on public.leads
  for each row execute function private.queue_ad_conversion();

-- ---------------------------------------------------------------------------
-- updated_at, immutable tenant_id, RLS (read for members; writes are server-only)
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['landing_pages', 'ad_conversion_uploads'] loop
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function private.set_updated_at()', t);
  end loop;
  foreach t in array array['landing_domains', 'landing_pages', 'lead_attributions',
                           'ad_conversion_uploads'] loop
    execute format(
      'create trigger prevent_tenant_change before update on public.%I
         for each row execute function private.prevent_tenant_change()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy tenant_read on public.%I for select to authenticated
         using (tenant_id in (select private.accessible_tenant_ids()))', t);
  end loop;
end;
$$;

revoke all on public.landing_domains, public.landing_pages, public.lead_attributions,
  public.ad_conversion_uploads from anon;
