-- Plenum visual rebuild (V4): public "Book a visit" and "Call me back" pages on the tenant's
-- landing hosts (/book, /callback). The customer only *requests* a visit; a human confirms it.

alter table public.appointment_requests
  drop constraint appointment_requests_created_by_check,
  add constraint appointment_requests_created_by_check
    check (created_by in ('ai', 'human', 'lead'));
