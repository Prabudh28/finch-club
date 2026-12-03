-- Phase 3a: journey engine, guard rails and the outbox.
begin;

-- Guests at the demo pub. Mary (fixtures) has a phone and a 14 June birthday but no consent.
insert into public.guests (id, venue_id, first_name, phone_e164, email, birthday_month, birthday_day) values
  ('31000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'Ann', '+447700900201', null, 6, 14),
  ('31000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'Ben', '+447700900202', null, 6, 15),
  ('31000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', 'Cara', '+447700900203', null, 6, 14),
  ('31000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000001', 'Dan', '+447700900204', null, 6, 14),
  ('31000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000001', 'Eve', '+447700900205', null, null, null),
  ('31000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000001', 'Fay', null, 'fay@example.com', 6, 14);
update public.guests set created_at = '2026-01-01' where venue_id = '00000000-0000-4000-8000-000000000001';
insert into public.consents (venue_id, guest_id, channel, status, wording, source)
select '00000000-0000-4000-8000-000000000001', id, 'sms', 'granted', 'test wording', 'test'
from public.guests where first_name in ('Ann', 'Ben', 'Cara', 'Dan', 'Eve');
insert into public.consents (venue_id, guest_id, channel, status, wording, source) values
  ('00000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000006', 'email', 'granted', 'test wording', 'test');

-- Cara already had two messages this week: the weekly cap (2) stops a third.
insert into public.messages (venue_id, guest_id, channel, body, status, created_at) values
  ('00000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000003', 'sms', 'x', 'sent', '2026-06-05 12:00+00'),
  ('00000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000003', 'sms', 'x', 'sent', '2026-06-06 12:00+00');

-- Dan also has a reward with 5 days left: two rules fire, only the higher-priority one sends.
insert into public.rewards (venue_id, guest_id, offer_id, code_hash, code_hint, active_from, expires_at)
select '00000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000004', id, 'h-dan', 'DAN',
       '2026-06-01 10:00+00', '2026-06-12 20:00+00'
from public.offers where venue_id = '00000000-0000-4000-8000-000000000001' and key = 'welcome';

-- Eve visited three hours ago: the review prompt fires.
insert into public.visits (venue_id, guest_id, source, created_at) values
  ('00000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000005', 'staff_checkin', '2026-06-07 08:00+00');

-- Run at noon on Sunday 7 June (BST): birthdays on 14 June are 7 days away.
create temporary table run1 as select * from internal.run_journeys('00000000-0000-4000-8000-000000000001', '2026-06-07 11:00+00');

do $$
declare m public.messages;
begin
  -- Mary: no consent, so the message is recorded as suppressed, but her birthday treat is still issued.
  select * into m from public.messages where guest_id = '30000000-0000-4000-8000-000000000001';
  assert m.status = 'suppressed' and m.suppress_reason = 'no_consent', 'no consent must suppress: ' || row_to_json(m)::text;
  assert m.reward_id is not null, 'the birthday reward is issued even when no message can be sent';

  -- Ann: queued by SMS, rendered with her name and the reward's dates, due now.
  select * into m from public.messages where guest_id = '31000000-0000-4000-8000-000000000001';
  assert m.status = 'queued' and m.channel = 'sms', 'Ann should be queued by sms: ' || row_to_json(m)::text;
  assert m.body like 'Happy almost-birthday, Ann.%' and m.body like '%Reply STOP to opt out', m.body;
  assert m.body like '%https://prabudh28.github.io/finch-club/guest/?r=1%', 'reward link: ' || m.body;
  assert m.scheduled_for = '2026-06-07 11:00+00', 'outside quiet hours it is due at once';
  assert m.dedupe_key = 'birthday:2026';

  -- Cara: capped.
  select * into m from public.messages where guest_id = '31000000-0000-4000-8000-000000000003' and rule_id is not null;
  assert m.status = 'suppressed' and m.suppress_reason = 'weekly_cap', 'weekly cap: ' || row_to_json(m)::text;

  -- Dan: one message only, the birthday (priority 15 beats the reminder's 20).
  assert (select count(*) from public.messages where guest_id = '31000000-0000-4000-8000-000000000004') = 1,
    'one message per guest per run';
  assert (select dedupe_key from public.messages where guest_id = '31000000-0000-4000-8000-000000000004') = 'birthday:2026';

  -- Eve: review prompt with the venue's review link.
  select * into m from public.messages where guest_id = '31000000-0000-4000-8000-000000000005';
  assert m.status = 'queued' and m.body like '%https://example.com/review%', 'review prompt: ' || row_to_json(m)::text;

  -- Fay: the birthday rule prefers SMS, but she only gave an email and email consent.
  select * into m from public.messages where guest_id = '31000000-0000-4000-8000-000000000006';
  assert m.status = 'queued' and m.channel = 'email' and m.body like '%Unsubscribe: %?manage=1', 'email fallback: ' || row_to_json(m)::text;

  assert (select queued from run1) = 4 and (select suppressed from run1) = 2, 'run counts: ' || (select row_to_json(run1)::text from run1);
end $$;

-- Running again handles nothing twice, and the deferred reminder for Dan now goes (cap allows a second).
create temporary table run2 as select * from internal.run_journeys('00000000-0000-4000-8000-000000000001', '2026-06-07 11:05+00');
do $$ begin
  assert (select count(*) from public.messages where guest_id = '31000000-0000-4000-8000-000000000001') = 1, 'no duplicate for Ann';
  assert (select count(*) from public.rewards w join public.offers o on o.id = w.offer_id
           where w.guest_id = '31000000-0000-4000-8000-000000000001' and o.key = 'birthday') = 1, 'one birthday reward';
  assert (select count(*) from public.messages where guest_id = '31000000-0000-4000-8000-000000000004') = 2, 'Dan''s reminder follows';
  assert (select body from public.messages where guest_id = '31000000-0000-4000-8000-000000000004' and dedupe_key like 'reward:%')
         like '%runs out on Friday%', 'reminder names the expiry day';
end $$;

-- Quiet hours: at 06:30 BST on 8 June, Ben's birthday (15 June) is queued for 09:00.
select internal.run_journeys('00000000-0000-4000-8000-000000000001', '2026-06-08 05:30+00');
do $$ begin
  assert (select scheduled_for from public.messages where guest_id = '31000000-0000-4000-8000-000000000002')
         = '2026-06-08 08:00+00', 'queued for the end of quiet hours';
end $$;

-- A missing template field is an error, never a blank in a guest's message.
do $$ begin
  perform internal.render_template('Hi {first_name}', '{}'::jsonb);
  raise exception 'rendered with a missing field';
exception when invalid_parameter_value then null;
end $$;

-- Console access: managers only.
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
do $$ begin
  perform public.run_journeys_now('00000000-0000-4000-8000-000000000001');
  raise exception 'a server ran journeys';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform internal.run_journeys();
  raise exception 'internal engine was callable';
exception when insufficient_privilege then null;
end $$;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
do $$
declare o jsonb := public.journey_overview('00000000-0000-4000-8000-000000000001');
begin
  assert jsonb_array_length(o -> 'rules') = 6, 'six default journeys: ' || (o -> 'rules')::text;
  assert jsonb_array_length(o -> 'messages') >= 7, 'recent messages are listed';
  assert (o ->> 'sending_enabled')::boolean = false, 'nothing is sent until a sender is connected';
  assert (public.run_journeys_now('00000000-0000-4000-8000-000000000001') ->> 'queued') is not null;
end $$;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000005';
do $$ begin
  perform public.journey_overview('00000000-0000-4000-8000-000000000001');
  raise exception 'another pub''s manager read our journeys';
exception when insufficient_privilege then null;
end $$;
reset role;

rollback;
