-- Align visit report loss reasons with the High Flow playbook v1.0 ("Status e motivos de perda"):
-- competitor, price, timing, scope, withdrew, not eligible. "No response" is not a loss (the
-- lead goes to Dormant), and financing is not a separate reason.

update public.visit_reports set lost_reason = 'price' where lost_reason = 'nofinance';
update public.visit_reports set lost_reason = 'other'
  where lost_reason in ('nodecision', 'noresponse');

alter table public.visit_reports
  drop constraint visit_reports_lost_reason_check,
  add constraint visit_reports_lost_reason_check
    check (lost_reason is null or lost_reason in ('price', 'competitor', 'timing', 'scope',
                                                  'withdrew', 'notfit', 'other'));

-- Lead loss reasons are free text in older rows; map the panel's retired keys the same way.
update public.leads set lost_reason = 'price' where lost_reason = 'nofinance';
update public.leads set lost_reason = 'other' where lost_reason in ('nodecision', 'noresponse');
