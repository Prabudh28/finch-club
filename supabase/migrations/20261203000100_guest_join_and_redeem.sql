-- Phase 1: guest sign-up, reward codes the guest can re-reveal, and a staff check-before-redeem flow.

-- Fix: the append-only guard blocked erasure. Consent rows may now be removed only by the cascade
-- from deleting their guest (a foreign-key action runs one trigger level deeper than a direct delete).
create or replace function public.consents_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;
  raise exception 'consents is append-only' using errcode = '42501';
end $$;
drop trigger consents_append_only on public.consents;
create trigger consents_append_only before update or delete on public.consents
  for each row execute function public.consents_guard();

-- Internal schema: not exposed through the Supabase API, callable only from other database functions.
create schema if not exists internal;
revoke all on schema internal from public, anon, authenticated;

-- Default consent wording. A venue can override it in settings.consent_wording.{sms,email}.
create or replace function internal.consent_wording(p_venue public.venues, p_channel public.channel)
returns text language sql stable as $$
  select coalesce(
    p_venue.settings #>> array['consent_wording', p_channel::text],
    case p_channel
      when 'sms' then format('Text me offers and news from %s. Reply STOP to opt out at any time.', p_venue.name)
      else format('Email me offers and news from %s. Unsubscribe at any time.', p_venue.name)
    end)
$$;

-- Issue without permission checks. Only other functions call this.
create or replace function internal.issue_reward(p_guest uuid, p_offer_key text)
returns table (reward_id uuid, code text, active_from timestamptz, expires_at timestamptz)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_guest public.guests;
  v_offer public.offers;
  v_code text := public.generate_code();
  v_from timestamptz;
  v_issued int;
begin
  select * into v_guest from public.guests where id = p_guest;
  if v_guest.id is null then raise exception 'Guest not found' using errcode = 'P0002'; end if;
  select * into v_offer from public.offers where venue_id = v_guest.venue_id and key = p_offer_key and active;
  if v_offer.id is null then raise exception 'No active offer %', p_offer_key using errcode = 'P0002'; end if;
  select count(*) into v_issued from public.rewards where guest_id = p_guest and offer_id = v_offer.id;
  if v_issued >= v_offer.max_per_guest then
    raise exception 'Offer limit reached for this guest' using errcode = '23514';
  end if;
  v_from := now() + make_interval(hours => v_offer.activation_delay_hours);
  reward_id := gen_random_uuid();
  insert into public.rewards (id, venue_id, guest_id, offer_id, code_hash, code_hint, active_from, expires_at)
  values (reward_id, v_guest.venue_id, p_guest, v_offer.id, public.hash_code(v_code), right(v_code, 3),
          v_from, v_from + make_interval(days => v_offer.valid_days));
  code := v_code; active_from := v_from; expires_at := v_from + make_interval(days => v_offer.valid_days);
  return next;
end $$;

-- Public wrapper keeps the original permission check (server or manager).
create or replace function public.issue_reward(p_guest uuid, p_offer_key text)
returns table (reward_id uuid, code text, active_from timestamptz, expires_at timestamptz)
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_venue uuid;
begin
  select venue_id into v_venue from public.guests where id = p_guest;
  if v_venue is null then raise exception 'Guest not found' using errcode = 'P0002'; end if;
  if auth.role() is distinct from 'service_role' and not public.has_venue_role(v_venue, 'manager') then
    raise exception 'Not allowed to issue rewards' using errcode = '42501';
  end if;
  return query select * from internal.issue_reward(p_guest, p_offer_key);
end $$;

-- Why a reward can or cannot be used right now. 'ok' when usable.
create or replace function internal.reward_problem(p_reward public.rewards)
returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_offer public.offers; v_tz text;
begin
  if p_reward.id is null then return 'not_found'; end if;
  if p_reward.redeemed_at is not null then return 'already_redeemed'; end if;
  if now() < p_reward.active_from then return 'not_active_yet'; end if;
  if now() >= p_reward.expires_at then return 'expired'; end if;
  select * into v_offer from public.offers where id = p_reward.offer_id;
  select timezone into v_tz from public.venues where id = p_reward.venue_id;
  if not (extract(isodow from now() at time zone v_tz)::int = any (v_offer.valid_weekdays)) then
    return 'not_valid_today';
  end if;
  return 'ok';
end $$;

-- Guest sign-up. The caller has already proved their email or phone with a one-time code (Supabase Auth),
-- so contact details come from the verified token, never from user input.
create or replace function public.join_club(
  p_venue_slug text,
  p_first_name text,
  p_sms_opt_in boolean default false,
  p_email_opt_in boolean default false,
  p_birthday_month smallint default null,
  p_birthday_day smallint default null
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_email text := nullif(lower(auth.jwt() ->> 'email'), '');
  v_phone text := nullif(auth.jwt() ->> 'phone', '');
  v_name text := btrim(p_first_name);
  v_venue public.venues;
  v_guest public.guests;
  v_reward record;
begin
  if v_uid is null then raise exception 'Sign in with a one-time code first' using errcode = '42501'; end if;
  if v_phone is not null and left(v_phone, 1) <> '+' then v_phone := '+' || v_phone; end if;
  if v_email is null and v_phone is null then
    raise exception 'A verified email or phone is required' using errcode = '22023';
  end if;
  if v_name is null or length(v_name) not between 1 and 60 then
    raise exception 'Please enter a first name' using errcode = '22023';
  end if;
  select * into v_venue from public.venues where slug = p_venue_slug;
  if v_venue.id is null then raise exception 'Unknown venue' using errcode = 'P0002'; end if;

  -- Already a member here: nothing new is issued.
  select * into v_guest from public.guests where venue_id = v_venue.id and auth_user_id = v_uid;
  if v_guest.id is not null then
    return jsonb_build_object('status', 'already_member', 'guest_id', v_guest.id);
  end if;

  -- A record with the same verified contact (e.g. added by staff) is linked rather than duplicated.
  select * into v_guest from public.guests
   where venue_id = v_venue.id
     and ((v_phone is not null and phone_e164 = v_phone) or (v_email is not null and lower(email) = v_email))
   for update;
  if v_guest.id is not null then
    if v_guest.auth_user_id is not null then
      raise exception 'These contact details belong to another member' using errcode = '23505';
    end if;
    update public.guests set auth_user_id = v_uid, first_name = v_name where id = v_guest.id returning * into v_guest;
  else
    insert into public.guests (venue_id, auth_user_id, first_name, phone_e164, email,
                               phone_verified_at, email_verified_at, birthday_month, birthday_day)
    values (v_venue.id, v_uid, v_name, v_phone, v_email,
            case when v_phone is not null then now() end, case when v_email is not null then now() end,
            p_birthday_month, p_birthday_day)
    returning * into v_guest;
  end if;

  -- Record both choices, yes or no, with the exact wording shown. Consent only counts for a verified channel.
  insert into public.consents (venue_id, guest_id, channel, status, wording, source)
  values
    (v_venue.id, v_guest.id, 'sms',
     case when p_sms_opt_in and v_phone is not null then 'granted'::public.consent_status else 'withdrawn' end,
     internal.consent_wording(v_venue, 'sms'), 'join_form'),
    (v_venue.id, v_guest.id, 'email',
     case when p_email_opt_in and v_email is not null then 'granted'::public.consent_status else 'withdrawn' end,
     internal.consent_wording(v_venue, 'email'), 'join_form');

  -- The welcome reward never depends on marketing consent.
  select * into v_reward from internal.issue_reward(v_guest.id, 'welcome');
  return jsonb_build_object(
    'status', 'joined', 'guest_id', v_guest.id, 'reward_id', v_reward.reward_id, 'code', v_reward.code,
    'active_from', v_reward.active_from, 'expires_at', v_reward.expires_at
  );
end $$;

-- The plain code is never stored, so a guest who lost it gets a fresh one; the old code stops working.
create or replace function public.reveal_reward_code(p_reward uuid)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare v_reward public.rewards; v_code text := public.generate_code();
begin
  select r.* into v_reward from public.rewards r join public.guests g on g.id = r.guest_id
   where r.id = p_reward and g.auth_user_id = auth.uid()
   for update of r;
  if v_reward.id is null then raise exception 'Reward not found' using errcode = 'P0002'; end if;
  if v_reward.redeemed_at is not null or now() >= v_reward.expires_at then
    raise exception 'This reward can no longer be used' using errcode = '22023';
  end if;
  update public.rewards set code_hash = public.hash_code(v_code), code_hint = right(v_code, 3) where id = p_reward;
  return v_code;
end $$;

-- Staff look before they redeem: who it belongs to and whether it can be used, with no side effects.
create or replace function public.check_reward(p_venue uuid, p_code text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_reward public.rewards; v_offer public.offers; v_name text; v_problem text;
begin
  if public.current_staff_id(p_venue) is null then
    raise exception 'Only staff can check rewards' using errcode = '42501';
  end if;
  select * into v_reward from public.rewards where venue_id = p_venue and code_hash = public.hash_code(p_code);
  v_problem := internal.reward_problem(v_reward);
  if v_problem = 'not_found' then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  select * into v_offer from public.offers where id = v_reward.offer_id;
  select first_name into v_name from public.guests where id = v_reward.guest_id;
  return jsonb_build_object(
    'ok', v_problem = 'ok', 'reason', nullif(v_problem, 'ok'), 'guest_first_name', v_name,
    'offer', v_offer.name, 'guest_text', v_offer.guest_facing_text,
    'age_check_required', v_offer.requires_age_check,
    'active_from', v_reward.active_from, 'expires_at', v_reward.expires_at, 'redeemed_at', v_reward.redeemed_at
  );
end $$;

-- Redeem now shares the same validation as check_reward.
create or replace function public.redeem_reward(p_venue uuid, p_code text, p_table uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_staff uuid := public.current_staff_id(p_venue);
  v_reward public.rewards;
  v_offer public.offers;
  v_problem text;
  v_visit uuid;
  v_points int;
begin
  if v_staff is null then raise exception 'Only staff can redeem rewards' using errcode = '42501'; end if;
  select * into v_reward from public.rewards
   where venue_id = p_venue and code_hash = public.hash_code(p_code)
   for update;
  v_problem := internal.reward_problem(v_reward);
  if v_problem <> 'ok' then
    return jsonb_build_object('ok', false, 'reason', v_problem, 'redeemed_at', v_reward.redeemed_at,
                              'active_from', v_reward.active_from, 'expired_at', v_reward.expires_at);
  end if;
  select * into v_offer from public.offers where id = v_reward.offer_id;
  select coalesce((settings ->> 'points_per_visit')::int, 0) into v_points from public.venues where id = p_venue;
  insert into public.visits (venue_id, guest_id, table_id, source)
  values (p_venue, v_reward.guest_id, p_table, 'staff_checkin') returning id into v_visit;
  update public.rewards set redeemed_at = now(), redeemed_by = v_staff, redeemed_visit_id = v_visit where id = v_reward.id;
  update public.guests set points = points + v_points, last_visit_at = now() where id = v_reward.guest_id;
  return jsonb_build_object(
    'ok', true, 'reward_id', v_reward.id, 'offer', v_offer.name, 'guest_text', v_offer.guest_facing_text,
    'age_check_required', v_offer.requires_age_check, 'points_added', v_points
  );
end $$;

-- Right to erasure: a guest can delete their membership. Visits stay as anonymous counts.
create or replace function public.delete_my_membership(p_venue_slug text)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  delete from public.guests g using public.venues v
   where g.venue_id = v.id and v.slug = p_venue_slug and g.auth_user_id = auth.uid();
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- A logged scan from a table QR (anonymous, no personal data) feeds the funnel.
create or replace function public.log_scan(p_qr_slug text)
returns void language sql security definer set search_path = public, pg_temp as $$
  insert into public.visits (venue_id, table_id, source)
  select t.venue_id, t.id, 'scan' from public.dining_tables t where t.qr_slug = p_qr_slug and t.active
$$;

revoke execute on all functions in schema internal from public, anon, authenticated;
revoke execute on function public.join_club(text, text, boolean, boolean, smallint, smallint),
  public.reveal_reward_code(uuid), public.check_reward(uuid, text), public.delete_my_membership(text),
  public.log_scan(text) from public, anon;
grant execute on function public.join_club(text, text, boolean, boolean, smallint, smallint),
  public.reveal_reward_code(uuid), public.check_reward(uuid, text), public.delete_my_membership(text)
  to authenticated;
grant execute on function public.log_scan(text) to anon, authenticated;
