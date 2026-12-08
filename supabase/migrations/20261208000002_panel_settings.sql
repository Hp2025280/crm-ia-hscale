-- Panel V2: automation toggles edited by owners and managers (Automations page).
-- Writes go through server actions with the admin client (role checked there); panel users
-- keep read-only access to tenant_settings through the existing tenant_read policy.

alter table public.tenant_settings
  add column automations jsonb not null default '{}'::jsonb
    check (jsonb_typeof(automations) = 'object');
