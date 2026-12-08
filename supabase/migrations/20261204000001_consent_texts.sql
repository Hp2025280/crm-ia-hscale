-- Consent texts shown on lead forms, by version. The form sends only the version; the server
-- stores the exact text it knows for that version (the client never supplies the legal text).
alter table public.tenant_settings
  add column consent_texts jsonb not null default '{}'::jsonb;

comment on column public.tenant_settings.consent_texts is
  'Map of version -> consent text shown next to the form checkbox (must cover SMS and calls).';
