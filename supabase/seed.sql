-- Local development seed: pilot tenant High Flow (Massachusetts).
-- Source: "High Flow Sales & Operations Playbook" v1.0 (2026-12-02).
--
-- DEV ONLY. The phone number and the form key below are local fixtures, not real Twilio or
-- production values. Production onboarding is done by hand (docs/SETUP.md).
--
-- Pending from the pilot (keep in sync with docs/STATUS.md):
--   * business days/hours (Julia 8:00-15:00 confirmed; days TBD)
--   * service ZIP codes (empty = the AI cannot confirm the area and hands off to a human)
--   * fees/prices: the AI must not mention any value until Richard confirms

insert into public.tenants (id, name, slug, timezone, status, ai_enabled)
values ('00000000-0000-4000-8000-000000000001', 'High Flow', 'high-flow', 'America/New_York',
        'active', true);

insert into public.tenant_settings
  (tenant_id, business_hours, services, service_zips, faq, tone, cadence, templates, quiet_hours)
values (
  '00000000-0000-4000-8000-000000000001',

  -- Business hours (tenant timezone). Days are PROVISIONAL until High Flow confirms.
  '{
     "timezone": "America/New_York",
     "provisional": true,
     "weekly": {
       "mon": [{"start": "08:00", "end": "15:00"}],
       "tue": [{"start": "08:00", "end": "15:00"}],
       "wed": [{"start": "08:00", "end": "15:00"}],
       "thu": [{"start": "08:00", "end": "15:00"}],
       "fri": [{"start": "08:00", "end": "15:00"}],
       "sat": [],
       "sun": []
     }
   }'::jsonb,

  -- Services and the questions the AI may ask (playbook pp. 08-09). Ask only 4-6 questions that
  -- were not answered yet; record "unknown" and move on.
  '[
     {"key": "repair", "name": "Repair", "questions": [
       "Is your system completely down, or is it still running?",
       "When did the issue start?",
       "Is your home without heat or cooling right now?",
       "Do you know the type and approximate age of your system?",
       "Has another technician looked at it recently?"]},
     {"key": "replacement", "name": "Replacement", "questions": [
       "Is the existing system still working?",
       "How old is the system, approximately?",
       "Have you had any recent repairs?",
       "Are you replacing one system or more than one?",
       "When are you hoping to complete the project?"]},
     {"key": "new_installation", "name": "New installation", "questions": [
       "Is this a new construction project or an existing home being renovated?",
       "What type of heating and cooling system are you considering?",
       "Approximately how large is the property, and how many levels does it have?",
       "What is the project timeline? Is the site ready for an assessment?"]},
     {"key": "maintenance", "name": "Maintenance", "questions": [
       "How many systems do you have, and what type are they?",
       "When was your last maintenance service?",
       "Are you currently experiencing any issues, or is this routine maintenance?"]},
     {"key": "duct_cleaning", "name": "Duct cleaning", "questions": [
       "What prompted you to reach out: dust, odors, a renovation, or something else?",
       "How many systems and floors does the property have?",
       "When were the ducts last cleaned, if you know?",
       "Is there access to the attic, basement or other relevant areas?"]},
     {"key": "heat_pump", "name": "Heat pump", "questions": [
       "Are you looking to replace an existing system or add a heat pump to your home?",
       "What do you heat with today: oil, gas, propane, electric or something else?",
       "Approximately how large is the home, and how many levels does it have?",
       "Are you interested in Mass Save rebates for this project?",
       "When are you hoping to complete the project?"]},
     {"key": "mini_split", "name": "Ductless mini-split", "questions": [
       "How many rooms or areas would you like to heat or cool?",
       "Is this for a home without ductwork, an addition, or a specific problem room?",
       "Do you have any heating or cooling system in those areas today?",
       "When are you hoping to complete the project?"]},
     {"key": "hybrid_heating", "name": "Hybrid heating", "questions": [
       "What heating system do you have today, and roughly how old is it?",
       "Are you looking to keep your current furnace or boiler as a backup?",
       "Approximately how large is the home?",
       "When are you hoping to complete the project?"]},
     {"key": "indoor_air_quality", "name": "Indoor air quality", "questions": [
       "What are you noticing: dust, allergies, humidity, odors or something else?",
       "What type of heating and cooling system does the home have?",
       "How many floors does the property have?"]}
   ]'::jsonb,

  '{}',

  '[
     {"topic": "prices_and_fees",
      "answer": "Do not mention any price, fee, discount or warranty. If the lead asks whether the estimate visit is free or about financing, send the approved offer text exactly as written and nothing else about it. For anything else about cost, say the team will go over the details."},
     {"topic": "estimates",
      "answer": "Richard reviews replacement and installation options in person. Do not promise dates; the team confirms the visit."},
     {"topic": "same_day",
      "answer": "Do not promise same-day service. Say the team will check availability and confirm."},
     {"topic": "who_will_contact",
      "answer": "A member of the High Flow team will contact the customer during business hours."}
   ]'::jsonb,

  'Friendly, short and professional American English. Listen first, acknowledge the problem, ask one question at a time. Identify as "the High Flow team"; never claim to be a person. Never diagnose, never give repair instructions, never invent availability or prices.',

  -- New-lead cadence (playbook p. 11). Days count from the lead arrival. Calls become tasks for
  -- the attendant and move to the next business hours when needed; SMS respect quiet hours.
  '{
     "stop_on": ["lead_replied", "appointment_requested", "declined", "opted_out", "human_control"],
     "steps": [
       {"key": "welcome_sms",     "channel": "sms",  "offset_minutes": 0, "template_in_hours": "welcome_in_hours", "template_after_hours": "welcome_after_hours"},
       {"key": "first_call",      "channel": "call", "offset_minutes": 0},
       {"key": "second_call",     "channel": "call", "after": "first_call_no_answer", "offset_minutes": 20},
       {"key": "day0_followup",   "channel": "sms",  "offset_minutes": 150,  "template": "day0_followup"},
       {"key": "day1_call",       "channel": "call", "offset_days": 1},
       {"key": "day3_sms",        "channel": "sms",  "offset_days": 3,      "template": "day3_check_in"},
       {"key": "day5_call",       "channel": "call", "offset_days": 5},
       {"key": "day7_close_sms",  "channel": "sms",  "offset_days": 7,      "template": "day7_close", "then_stage": "dormant"}
     ]
   }'::jsonb,

  -- Fixed, reviewed texts. Placeholders in {braces}. The AI never writes these.
  -- emergency: approved by Vitor on 2026-12-04.
  '{
     "welcome_in_hours": "Hi {first_name}, this is the High Flow team. Thanks for reaching out about your HVAC system. We''ll try to call you shortly. If another time works better, just reply here. Reply STOP to opt out.",
     "welcome_after_hours": "Hi {first_name}, thanks for contacting High Flow. Our office is currently closed. We''ll follow up during our next business hours. You can reply here with details about your HVAC issue. Reply STOP to opt out.",
     "day0_followup": "Hi {first_name}, Julia from High Flow again. Still having trouble with your system? Reply with a good time and I''ll call you.",
     "day3_check_in": "Hi {first_name}, just checking whether you still need help with your HVAC system. Would you like us to find a time for a visit?",
     "day7_close": "Hi {first_name}, I''ll close your request for now. If you still need help, just reply here and we''ll be happy to assist.",
     "appointment_confirmed": "Hi {first_name}, your High Flow appointment is confirmed for {date}, between {start} and {end}, at {address}. If you need to reschedule, just reply to this message. Thank you!",
     "appointment_reminder": "Hi {first_name}, a quick reminder of your High Flow appointment tomorrow between {start} and {end}. Please let us know if anything has changed or if there are special access instructions.",
     "help": "High Flow: HVAC service requests by text. Call {business_phone} for help. Msg frequency varies. Msg & data rates may apply. Reply STOP to opt out.",
     "opt_out_confirmation": "You are unsubscribed from High Flow texts and will not receive more messages. Reply START to resubscribe.",
     "opt_in_confirmation": "You are resubscribed to High Flow texts. Reply STOP to opt out.",
     "emergency": "High Flow safety alert: If you smell gas, see smoke, sparks or fire, or a carbon monoxide alarm is sounding, get everyone out of the home now. From outside, call 911 and your gas company. Do not use light switches or open flames. Our team has been alerted."
   }'::jsonb,

  '{"start": "08:00", "end": "21:00"}'::jsonb
);

-- Consent text (DRAFT: pending legal review before go-live). Must cover texts and calls.
update public.tenant_settings
set consent_texts = jsonb_build_object(
  'draft-2026-12-04',
  'By checking this box, I agree to receive text messages and phone calls from High Flow about my HVAC request at the phone number provided, including messages sent using automated technology. Consent is not a condition of purchase. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help.'
)
where tenant_id = '00000000-0000-4000-8000-000000000001';

-- Approved offer text (Vitor, 2026-12-07) and Google Ads ids. The AW tag id is public (it is on
-- highflowhvac.com). Customer id and conversion action ids are filled in at onboarding
-- (docs/SETUP.md); while empty, conversions stay queued as "skipped".
update public.tenant_settings
set approved_offer_text = 'Yes, the estimate visit is free. Financing options are available, and the team will go over details.',
    google_ads = '{
      "tag_id": "AW-16813540170",
      "lead_conversion_label": "",
      "call_conversion_label": "",
      "customer_id": "",
      "login_customer_id": "",
      "conversion_actions": {"qualified": "", "appointment_confirmed": "", "won": ""}
    }'::jsonb,
    -- Business phone from highflowhvac.com (to be confirmed by High Flow).
    landing = '{"phone": "+17744708229", "consent_version": "draft-2026-12-04"}'::jsonb
where tenant_id = '00000000-0000-4000-8000-000000000001';

-- DEV ONLY fixture number (555-01xx is reserved for fiction). No Twilio SIDs.
insert into public.phone_numbers (id, tenant_id, e164, is_active)
values ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000001',
        '+16175550100', true);

-- DEV ONLY form key: "dev-only-high-flow-web-form" (stored as sha256).
insert into public.lead_sources (id, tenant_id, slug, name, kind, public_key_hash)
values
  ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000001',
   'website-form', 'Website form', 'web_form',
   encode(extensions.digest('dev-only-high-flow-web-form', 'sha256'), 'hex')),
  ('00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000001',
   'inbound-sms', 'Inbound SMS', 'sms_inbound', null),
  ('00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000001',
   'manual', 'Manual entry', 'manual', null),
  ('00000000-0000-4000-8000-000000000204', '00000000-0000-4000-8000-000000000001',
   'landing-pages', 'Landing pages (ads)', 'web_form', null),
  -- Public pages on the landing hosts (/book and /callback), found by slug.
  ('00000000-0000-4000-8000-000000000205', '00000000-0000-4000-8000-000000000001',
   'booking-page', 'Booking link', 'web_form', null),
  ('00000000-0000-4000-8000-000000000206', '00000000-0000-4000-8000-000000000001',
   'callback-page', 'Call-back link', 'web_form', null);

-- Landing pages. Production host go.highflowhvac.com (DNS pending); the .localhost host works in
-- any browser without editing /etc/hosts.
insert into public.landing_domains (host, tenant_id)
values ('go.highflowhvac.com', '00000000-0000-4000-8000-000000000001'),
       ('go.highflowhvac.localhost', '00000000-0000-4000-8000-000000000001');

insert into public.landing_pages (tenant_id, slug, source_id, service_type, content)
values
  ('00000000-0000-4000-8000-000000000001', 'hvac', '00000000-0000-4000-8000-000000000204', 'unknown',
   '{"headline": "Heating & Cooling Service on Cape Cod",
     "subheadline": "Repairs, replacements and new systems for homes in Cape Cod, Plymouth County and the Islands.",
     "bullets": ["Free estimate visit", "Financing options available", "Licensed, local team", "Mass Save partner"],
     "cta": "Request a visit"}'::jsonb),
  ('00000000-0000-4000-8000-000000000001', 'heat-pumps', '00000000-0000-4000-8000-000000000204', 'heat_pump',
   '{"headline": "Heat Pumps on Cape Cod",
     "subheadline": "Efficient heating and cooling for your home, with help navigating Mass Save rebates.",
     "bullets": ["Free estimate visit", "Mass Save partner", "Financing options available", "Licensed, local team"],
     "cta": "Get my free estimate"}'::jsonb),
  ('00000000-0000-4000-8000-000000000001', 'repair', '00000000-0000-4000-8000-000000000204', 'repair',
   '{"headline": "Heating or AC Not Working?",
     "subheadline": "Tell us what is going on and our team will reach out to schedule a visit.",
     "bullets": ["Local Cape Cod team", "Furnaces, boilers, heat pumps and AC", "Licensed technicians"],
     "cta": "Request service"}'::jsonb),
  ('00000000-0000-4000-8000-000000000001', 'mini-splits', '00000000-0000-4000-8000-000000000204', 'mini_split',
   '{"headline": "Ductless Mini-Splits on Cape Cod",
     "subheadline": "Comfort for additions, bonus rooms and homes without ductwork.",
     "bullets": ["Free estimate visit", "Financing options available", "Mass Save partner"],
     "cta": "Get my free estimate"}'::jsonb);

-- DEV ONLY panel users (local database only; production users are invited from the Team page).
--   owner@highflow.test / FzU3Z5A-6ioJ   (owner)
--   agent@highflow.test / 9El5Nb5b-ut-   (agent)
insert into auth.users
  (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
   raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
   confirmation_token, recovery_token, email_change_token_new, email_change)
values
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000301',
   'authenticated', 'authenticated', 'owner@highflow.test',
   extensions.crypt('FzU3Z5A-6ioJ', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000302',
   'authenticated', 'authenticated', 'agent@highflow.test',
   extensions.crypt('9El5Nb5b-ut-', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       now(), now(), now()
from auth.users u
where u.id in ('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000302');

insert into public.memberships (tenant_id, user_id, role, display_name, receives_alerts)
values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000301',
   'owner', 'Vitor (dev)', false),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000302',
   'office', 'Julia (dev)', false);
