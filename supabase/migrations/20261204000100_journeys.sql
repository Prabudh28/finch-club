-- Phase 3a: the journey engine. Rules turn guest events (birthday coming up, reward about to expire,
-- a visit, a lapse) into messages, through the same guard rails as packages/core/src/guardrails.ts:
-- consent per channel, quiet hours, a weekly cap, and one message per guest per run (lowest priority wins).
-- Messages land in an outbox (public.messages, status 'queued'). Nothing leaves the database until a
-- sender is connected (see docs/adr/0005-journeys-and-outbox.md).

-- Each event is handled once: (guest, dedupe_key) is unique, so re-running the engine is always safe.
alter table public.messages
  add column dedupe_key text,
  add column template_key text,
  add column reward_id uuid references public.rewards (id) on delete set null;
create unique index messages_guest_dedupe on public.messages (guest_id, dedupe_key) where dedupe_key is not null;
create index messages_venue_created on public.messages (venue_id, created_at desc);

alter table public.journey_rules drop constraint journey_rules_trigger_check;
alter table public.journey_rules add constraint journey_rules_trigger_check check (trigger in (
  'guest.joined', 'reward.unredeemed', 'guest.birthday_upcoming', 'guest.lapsed', 'visit.milestone',
  'visit.review_prompt', 'feedback.low_score', 'referral.qualified'
));

-- Fills {field} placeholders. A field with no value is an error, never a blank in a guest's message.
create or replace function internal.render_template(p_body text, p_values jsonb)
returns text language plpgsql immutable as $$
declare v_out text := p_body; m text[];
begin
  for m in select regexp_matches(p_body, '\{([a-z_]+)\}', 'g') loop
    if p_values ->> m[1] is null then
      raise exception 'Missing template field %', m[1] using errcode = '22023';
    end if;
    v_out := replace(v_out, '{' || m[1] || '}', p_values ->> m[1]);
  end loop;
  return v_out;
end $$;

-- Default journeys and templates for a venue. Idempotent: adds only what is missing, never overwrites
-- a manager's edits. Called by the seed and below for venues that already exist.
create or replace function internal.install_default_journeys(p_venue uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.offers set max_per_guest = 100 where venue_id = p_venue and key = 'birthday' and max_per_guest = 1;
  update public.offers set max_per_guest = 12 where venue_id = p_venue and key = 'winback' and max_per_guest = 1;

  insert into public.message_templates (venue_id, key, channel, subject, body) values
    (p_venue, 'welcome', 'email', 'Your free starter is ready',
     'Thanks for joining the Finch Club, {first_name}. Your free starter is ready from {active_from} until {expiry_date}: {reward_link} Unsubscribe: {unsubscribe_link}'),
    (p_venue, 'reminder_5_days', 'email', 'Your free starter runs out soon',
     'Hi {first_name}, your reward at {venue_name} runs out on {expiry_day}. {reward_link} Unsubscribe: {unsubscribe_link}'),
    (p_venue, 'reminder_last_day', 'sms', null,
     '{first_name}, last chance: your reward at {venue_name} ends tomorrow. {reward_link} Reply STOP to opt out'),
    (p_venue, 'birthday', 'email', 'A birthday treat from us',
     'Happy almost-birthday, {first_name}. There''s a dessert on us any time until {expiry_date}: {reward_link} Unsubscribe: {unsubscribe_link}'),
    (p_venue, 'winback', 'email', 'We miss you',
     'It''s been a while, {first_name}. 2 for 1 mains Monday to Thursday until {expiry_date}: {reward_link} Unsubscribe: {unsubscribe_link}'),
    (p_venue, 'review_prompt', 'sms', null,
     'Thanks for coming in today, {first_name}. If you enjoyed it, a quick review helps us a lot: {review_link} Reply STOP to opt out'),
    (p_venue, 'review_prompt', 'email', 'How was your visit?',
     'Thanks for coming in today, {first_name}. If you enjoyed it, a quick review helps us a lot: {review_link} Unsubscribe: {unsubscribe_link}')
  on conflict (venue_id, key, channel) do nothing;

  insert into public.journey_rules (venue_id, name, trigger, timing, action, channel, priority)
  select p_venue, 'Review prompt', 'visit.review_prompt', '{"hours_after": 2, "min_days_between": 90}',
         '{"send": "review_prompt"}', 'sms', 50
  where not exists (select 1 from public.journey_rules where venue_id = p_venue and trigger = 'visit.review_prompt');
end $$;

-- Everything that wants to message a guest right now, one row per event. Pure read: no side effects.
create or replace function internal.journey_candidates(p_venue public.venues, p_now timestamptz)
returns table (rule_id uuid, guest_id uuid, priority smallint, channel public.channel, template_key text,
               offer_key text, reward_id uuid, dedupe_key text, respect_guard_rails boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  with ctx as (
    select (p_now at time zone p_venue.timezone) as local_ts,
           (p_now at time zone p_venue.timezone)::date as today
  ),
  rules as (
    select r.*, r.action ->> 'send' as tkey, r.action ->> 'issue_offer' as okey
    from public.journey_rules r where r.venue_id = p_venue.id and r.active
  )
  -- Birthday coming up in N days (day and month only; 29 February celebrates on the 28th in other years).
  select r.id, g.id, r.priority, r.channel, r.tkey, r.okey, null::uuid,
         'birthday:' || extract(year from c.today + (r.timing ->> 'days_before')::int), r.respect_guard_rails
  from rules r cross join ctx c
  join public.guests g on g.venue_id = p_venue.id and g.birthday_month is not null
  cross join lateral (select c.today + (r.timing ->> 'days_before')::int as d) t
  where r.trigger = 'guest.birthday_upcoming'
    and ((g.birthday_month = extract(month from t.d) and g.birthday_day = extract(day from t.d))
      or (g.birthday_month = 2 and g.birthday_day = 29 and extract(month from t.d) = 2 and extract(day from t.d) = 28
          and extract(day from (date_trunc('year', t.d) + interval '2 months' - interval '1 day')) = 28))

  union all
  -- A live reward with exactly N days left (in the venue's calendar).
  select r.id, w.guest_id, r.priority, r.channel, r.tkey, null, w.id,
         'reward:' || w.id || ':' || (r.timing ->> 'days_before_expiry'), r.respect_guard_rails
  from rules r cross join ctx c
  join public.rewards w on w.venue_id = p_venue.id and w.redeemed_at is null
   and w.active_from <= p_now and w.expires_at > p_now
  where r.trigger = 'reward.unredeemed'
    and (w.expires_at at time zone p_venue.timezone)::date - c.today = (r.timing ->> 'days_before_expiry')::int

  union all
  -- No visit for N days. Once per lapse, and only inside the optional send window.
  select r.id, g.id, r.priority, r.channel, r.tkey, r.okey, null,
         'lapsed:' || to_char(g.last_visit_at, 'YYYYMMDD'), r.respect_guard_rails
  from rules r cross join ctx c
  join public.guests g on g.venue_id = p_venue.id and g.last_visit_at is not null
  where r.trigger = 'guest.lapsed'
    and g.last_visit_at < p_now - make_interval(days => (r.timing ->> 'days_since_visit')::int)
    and (r.timing -> 'send_window' is null or (
      extract(isodow from c.local_ts)::int in (select jsonb_array_elements_text(r.timing #> '{send_window,weekdays}')::int)
      and c.local_ts::time >= coalesce((r.timing #>> '{send_window,time}')::time, '00:00')))

  union all
  -- Just joined: the welcome message points at the welcome reward that join_club issued.
  select r.id, g.id, r.priority, r.channel, r.tkey, null,
         (select w.id from public.rewards w join public.offers o on o.id = w.offer_id
           where w.guest_id = g.id and o.key = 'welcome' order by w.issued_at desc limit 1),
         'joined', r.respect_guard_rails
  from rules r
  join public.guests g on g.venue_id = p_venue.id
  where r.trigger = 'guest.joined'
    and g.created_at <= p_now - make_interval(hours => coalesce((r.timing ->> 'delay_hours')::int, 0))
    and g.created_at > p_now - interval '2 days'

  union all
  -- A visit a few hours ago: ask for a review, at most once every N days per guest.
  select r.id, v.guest_id, r.priority, r.channel, r.tkey, null, null,
         'review:' || v.id, r.respect_guard_rails
  from rules r
  join public.visits v on v.venue_id = p_venue.id and v.guest_id is not null
  where r.trigger = 'visit.review_prompt'
    and p_venue.google_review_url is not null
    and v.created_at <= p_now - make_interval(hours => coalesce((r.timing ->> 'hours_after')::int, 2))
    and v.created_at > p_now - make_interval(hours => coalesce((r.timing ->> 'hours_after')::int, 2) + 24)
    and not exists (
      select 1 from public.messages m
      where m.guest_id = v.guest_id and m.template_key = r.tkey and m.status <> 'suppressed'
        and m.created_at > p_now - make_interval(days => coalesce((r.timing ->> 'min_days_between')::int, 90)))
$$;

-- The engine. Safe to run any number of times: each event is recorded once, whatever the outcome.
create or replace function internal.run_journeys(p_venue uuid default null, p_now timestamptz default now())
returns table (venue_id uuid, queued int, suppressed int)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v public.venues;
  c record;
  g public.guests;
  w public.rewards;
  t public.message_templates;
  v_local timestamp; v_lt time; v_qs time; v_qe time; v_quiet boolean; v_when timestamptz;
  v_cap int; v_url text; v_ch public.channel; v_reason text; v_body text; v_values jsonb;
  v_msg uuid; v_rid uuid; v_q int; v_s int; v_recent int;
begin
  for v in select * from public.venues where p_venue is null or id = p_venue loop
    v_q := 0; v_s := 0;
    v_local := p_now at time zone v.timezone;
    v_lt := v_local::time;
    v_qs := coalesce((v.settings #>> '{quiet_hours,start}')::time, '21:00');
    v_qe := coalesce((v.settings #>> '{quiet_hours,end}')::time, '09:00');
    v_quiet := case when v_qs = v_qe then false
                    when v_qs < v_qe then v_lt >= v_qs and v_lt < v_qe
                    else v_lt >= v_qs or v_lt < v_qe end;
    -- During quiet hours the message is queued for the moment they end.
    v_when := case when v_quiet
                   then ((v_local::date + case when v_lt >= v_qe then 1 else 0 end) + v_qe) at time zone v.timezone
                   else p_now end;
    v_cap := coalesce((v.settings ->> 'weekly_message_cap')::int, 2);
    v_url := coalesce(v.settings ->> 'guest_url', '');

    for c in
      select distinct on (x.guest_id) x.*
      from internal.journey_candidates(v, p_now) x
      where not exists (select 1 from public.messages m where m.guest_id = x.guest_id and m.dedupe_key = x.dedupe_key)
      order by x.guest_id, x.priority, x.rule_id
    loop
      -- Claim the event first so a parallel run cannot handle it twice.
      insert into public.messages (venue_id, guest_id, rule_id, channel, body, status, dedupe_key, template_key, reward_id, scheduled_for)
      values (v.id, c.guest_id, c.rule_id, coalesce(c.channel, 'sms'), '', 'suppressed', c.dedupe_key, c.template_key, c.reward_id, v_when)
      on conflict (guest_id, dedupe_key) where dedupe_key is not null do nothing
      returning id into v_msg;
      continue when v_msg is null;

      select * into g from public.guests where id = c.guest_id;
      v_reason := null; v_body := ''; w := null;

      -- Rewards are issued when the rule fires, even if no message can be sent: the guest still sees it in the app.
      if c.offer_key is not null then
        begin
          -- Two statements: a row inserted by a function is not visible to the query that called it.
          select i.reward_id into v_rid from internal.issue_reward(g.id, c.offer_key) i;
          select * into w from public.rewards where id = v_rid;
        exception when others then
          v_reason := 'offer_unavailable';
        end;
      elsif c.reward_id is not null then
        select * into w from public.rewards where id = c.reward_id;
      end if;

      -- Channel: the rule's own first, then the other, but only with contact details, consent and a template.
      select ch into v_ch from (values (coalesce(c.channel, 'sms'::public.channel), 1),
                                       (case coalesce(c.channel, 'sms') when 'sms' then 'email'::public.channel else 'sms' end, 2)) o(ch, rank)
       where (case ch when 'sms' then g.phone_e164 is not null else g.email is not null end)
         and exists (select 1 from public.guest_current_consent k where k.guest_id = g.id and k.channel = o.ch and k.status = 'granted')
         and exists (select 1 from public.message_templates mt where mt.venue_id = v.id and mt.key = c.template_key and mt.channel = o.ch)
       order by rank limit 1;

      if v_reason is null and v_ch is null then
        v_reason := case when exists (select 1 from public.guest_current_consent k where k.guest_id = g.id and k.status = 'granted')
                         then 'no_template' else 'no_consent' end;
      end if;

      if v_reason is null and c.respect_guard_rails then
        select count(*) into v_recent from public.messages m
         where m.guest_id = g.id and m.status in ('queued', 'sent', 'delivered')
           and m.created_at > p_now - interval '7 days';
        if v_recent >= v_cap then v_reason := 'weekly_cap'; end if;
      end if;

      if v_reason is null then
        select * into t from public.message_templates mt where mt.venue_id = v.id and mt.key = c.template_key and mt.channel = v_ch;
        v_values := jsonb_build_object(
          'first_name', g.first_name,
          'venue_name', v.name,
          'reward_link', v_url || '?r=1',
          'unsubscribe_link', v_url || '?manage=1',
          'review_link', v.google_review_url);
        if w.id is not null then
          v_values := v_values || jsonb_build_object(
            'active_from', to_char(w.active_from at time zone v.timezone, 'Dy FMDD Mon'),
            'expiry_date', to_char(w.expires_at at time zone v.timezone, 'Dy FMDD Mon'),
            'expiry_day', to_char(w.expires_at at time zone v.timezone, 'FMDay'));
        end if;
        begin
          v_body := internal.render_template(t.body, v_values);
        exception when others then
          v_reason := 'template_error';
        end;
      end if;

      update public.messages
         set channel = coalesce(v_ch, channel),
             body = v_body,
             status = (case when v_reason is null then 'queued' else 'suppressed' end)::public.message_status,
             suppress_reason = v_reason,
             reward_id = coalesce(w.id, reward_id)
       where id = v_msg;
      if v_reason is null then v_q := v_q + 1; else v_s := v_s + 1; end if;
    end loop;

    venue_id := v.id; queued := v_q; suppressed := v_s;
    return next;
  end loop;
end $$;

-- Console: run now (managers) and one call for the Journeys screen.
create or replace function public.run_journeys_now(p_venue uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r record;
begin
  if not public.has_venue_role(p_venue, 'manager') then
    raise exception 'Only managers can run journeys' using errcode = '42501';
  end if;
  select * into r from internal.run_journeys(p_venue);
  return jsonb_build_object('queued', coalesce(r.queued, 0), 'suppressed', coalesce(r.suppressed, 0));
end $$;

create or replace function public.journey_overview(p_venue uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.has_venue_role(p_venue, 'manager') then
    raise exception 'Only managers can see journeys' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'sending_enabled', coalesce((select (settings ->> 'sending_enabled')::boolean from public.venues where id = p_venue), false),
    'rules', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'name', r.name, 'trigger', r.trigger, 'timing', r.timing, 'channel', r.channel,
        'priority', r.priority, 'active', r.active,
        'queued_7d', (select count(*) from public.messages m where m.rule_id = r.id and m.status in ('queued', 'sent', 'delivered') and m.created_at > now() - interval '7 days'),
        'suppressed_7d', (select count(*) from public.messages m where m.rule_id = r.id and m.status = 'suppressed' and m.created_at > now() - interval '7 days')
      ) order by r.priority) from public.journey_rules r where r.venue_id = p_venue), '[]'::jsonb),
    'messages', coalesce((
      select jsonb_agg(x order by x ->> 'created_at' desc) from (
        select jsonb_build_object(
          'id', m.id, 'guest', g.first_name, 'rule', r.name, 'channel', m.channel, 'status', m.status,
          'reason', m.suppress_reason, 'body', m.body, 'scheduled_for', m.scheduled_for, 'created_at', m.created_at) x
        from public.messages m
        join public.guests g on g.id = m.guest_id
        left join public.journey_rules r on r.id = m.rule_id
        where m.venue_id = p_venue
        order by m.created_at desc limit 50) s), '[]'::jsonb)
  );
end $$;

revoke all on function internal.render_template(text, jsonb) from public;
revoke all on function internal.install_default_journeys(uuid) from public;
revoke all on function internal.journey_candidates(public.venues, timestamptz) from public;
revoke all on function internal.run_journeys(uuid, timestamptz) from public;
revoke all on function public.run_journeys_now(uuid) from public, anon;
revoke all on function public.journey_overview(uuid) from public, anon;
grant execute on function public.run_journeys_now(uuid) to authenticated;
grant execute on function public.journey_overview(uuid) to authenticated;

-- Existing venues get the new defaults. The demo pub's links point at the published guest app.
select internal.install_default_journeys(id) from public.venues;
update public.venues
   set settings = settings || jsonb_build_object('guest_url', 'https://prabudh28.github.io/finch-club/guest/')
 where slug = 'gilded-finch' and not settings ? 'guest_url';

-- Hourly run where pg_cron is available (Supabase has it). Never fails the migration if it is not.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    execute $q$select cron.schedule('finch-journeys', '5 * * * *', 'select internal.run_journeys()')$q$;
  else
    raise notice 'pg_cron not available: run internal.run_journeys() from another scheduler';
  end if;
exception when others then
  raise notice 'pg_cron not scheduled: %', sqlerrm;
end $$;
