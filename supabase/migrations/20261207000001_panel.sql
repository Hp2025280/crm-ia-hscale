-- Phase 4a: what the staff panel needs on top of the core schema.

-- Free-text notes the team keeps on a lead.
alter table public.leads add column notes text not null default ''
  check (length(notes) <= 10000);

-- Live updates in the panel (inbox, call queue, alerts, visit requests).
-- Supabase Realtime applies RLS to postgres_changes, so each user only receives rows of
-- tenants they belong to.
alter publication supabase_realtime add table
  public.messages,
  public.conversations,
  public.leads,
  public.call_tasks,
  public.staff_alerts,
  public.handoffs,
  public.appointment_requests;
