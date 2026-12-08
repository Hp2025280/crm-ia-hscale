-- Server-to-server lead intake (e.g. the WordPress plugin on the company's own site).
-- The secret travels in the Authorization header, never in a page or URL. Leads that come
-- this way have no SMS consent unless the site form collected one.

alter table public.lead_sources
  add column server_key_hash text unique;

comment on column public.lead_sources.server_key_hash is
  'sha256 hex of the secret a server sends as "Authorization: Bearer <secret>" to /api/integrations/site-lead.';
