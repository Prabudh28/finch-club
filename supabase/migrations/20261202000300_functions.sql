-- Gilded Finch Club: business functions and triggers

-- updated_at ----------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger menu_items_touch before update on public.menu_items
  for each row execute function public.touch_updated_at();

-- Supervisors may only toggle availability ("86 a dish"); everything else needs a manager.
create or replace function public.menu_items_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or public.has_venue_role(old.venue_id, 'manager') then
    return new;
  end if;
  if (to_jsonb(new) - 'is_available' - 'updated_at') is distinct from (to_jsonb(old) - 'is_available' - 'updated_at') then
    raise exception 'Only a manager can change dish details' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger menu_items_guard before update on public.menu_items
  for each row execute function public.menu_items_guard();

-- Allergen safety: any change to a dish's allergen rows withdraws its approval ----------
create or replace function public.reset_allergen_approval() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.menu_items
     set allergens_approved_at = null, allergens_approved_by = null
   where id = coalesce(new.menu_item_id, old.menu_item_id);
  return null;
end $$;
create trigger allergen_change_resets_approval
  after insert or update or delete on public.allergen_declarations
  for each row execute function public.reset_allergen_approval();

-- A manager signs off a dish's full 14-allergen matrix. Refuses incomplete matrices.
create or replace function public.approve_allergens(p_item uuid) returns timestamptz
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_venue uuid;
  v_count int;
  v_at timestamptz := now();
begin
  select venue_id into v_venue from public.menu_items where id = p_item;
  if v_venue is null then raise exception 'Dish not found' using errcode = 'P0002'; end if;
  if not public.has_venue_role(v_venue, 'manager') then
    raise exception 'Only a manager can approve allergens' using errcode = '42501';
  end if;
  select count(*) into v_count from public.allergen_declarations where menu_item_id = p_item;
  if v_count <> 14 then
    raise exception 'All 14 allergens must be declared before approval (found %)', v_count using errcode = '23514';
  end if;
  update public.menu_items
     set allergens_approved_at = v_at, allergens_approved_by = public.current_staff_id(v_venue)
   where id = p_item;
  return v_at;
end $$;

-- Audit log ------------------------------------------------------------------
create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
  v_venue uuid := nullif(v_row ->> 'venue_id', '')::uuid;
begin
  if v_venue is null and tg_table_name = 'allergen_declarations' then
    select venue_id into v_venue from public.menu_items where id = (v_row ->> 'menu_item_id')::uuid;
  end if;
  insert into public.audit_log (venue_id, actor, table_name, row_pk, action, before, after)
  values (
    v_venue, auth.uid(), tg_table_name,
    coalesce(v_row ->> 'id', concat_ws(':', v_row ->> 'menu_item_id', v_row ->> 'allergen')),
    lower(tg_op),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return null;
end $$;

create trigger audit_menu_items after insert or update or delete on public.menu_items
  for each row execute function public.audit_row();
create trigger audit_allergens after insert or update or delete on public.allergen_declarations
  for each row execute function public.audit_row();
create trigger audit_offers after insert or update or delete on public.offers
  for each row execute function public.audit_row();
create trigger audit_rules after insert or update or delete on public.journey_rules
  for each row execute function public.audit_row();
create trigger audit_templates after insert or update or delete on public.message_templates
  for each row execute function public.audit_row();
create trigger audit_staff after insert or update or delete on public.staff
  for each row execute function public.audit_row();
create trigger audit_venues after update on public.venues
  for each row execute function public.audit_row();

-- Consent ledger is append-only ------------------------------------------------
create or replace function public.forbid_change() returns trigger language plpgsql as $$
begin raise exception '% is append-only', tg_table_name using errcode = '42501'; end $$;
create trigger consents_append_only before update or delete on public.consents
  for each row execute function public.forbid_change();

-- Guests record their own choice; staff and managers cannot grant consent on a guest's behalf.
create or replace function public.set_consent(p_channel public.channel, p_granted boolean, p_wording text, p_source text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_guest public.guests;
begin
  select * into v_guest from public.guests where auth_user_id = auth.uid();
  if v_guest.id is null then raise exception 'Not signed in as a guest' using errcode = '42501'; end if;
  insert into public.consents (venue_id, guest_id, channel, status, wording, source)
  values (v_guest.venue_id, v_guest.id, p_channel,
          case when p_granted then 'granted'::public.consent_status else 'withdrawn' end,
          p_wording, p_source);
end $$;

-- Callable by the server, the guest themself, or a manager of the guest's venue; null otherwise.
create or replace function public.has_consent(p_guest uuid, p_channel public.channel)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when exists (
      select 1 from public.guests g
      where g.id = p_guest
        and (auth.role() = 'service_role' or g.auth_user_id = auth.uid() or public.has_venue_role(g.venue_id, 'manager'))
    )
    then coalesce((select c.status = 'granted' from public.guest_current_consent c
                   where c.guest_id = p_guest and c.channel = p_channel), false)
  end
$$;

-- Rewards --------------------------------------------------------------------
-- Codes: 8 characters from an alphabet without look-alikes (no 0/O, 1/I/L).
create or replace function public.generate_code() returns text language plpgsql volatile as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea := uuid_send(gen_random_uuid());
  out text := '';
begin
  for i in 0..7 loop
    out := out || substr(alphabet, (get_byte(bytes, i) % length(alphabet)) + 1, 1);
  end loop;
  return out;
end $$;

create or replace function public.hash_code(p_code text) returns text language sql immutable as $$
  select encode(sha256(convert_to(upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g')), 'UTF8')), 'hex')
$$;

-- Issues an offer to a guest. Called by the server (service role) or a manager.
-- Returns the plain code exactly once; only its hash is stored.
create or replace function public.issue_reward(p_guest uuid, p_offer_key text)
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
  if auth.role() is distinct from 'service_role' and not public.has_venue_role(v_guest.venue_id, 'manager') then
    raise exception 'Not allowed to issue rewards' using errcode = '42501';
  end if;
  select * into v_offer from public.offers
   where venue_id = v_guest.venue_id and key = p_offer_key and active;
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

-- Staff redeem a code at the bar. Row lock makes double redemption impossible.
create or replace function public.redeem_reward(p_venue uuid, p_code text, p_table uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_staff uuid := public.current_staff_id(p_venue);
  v_reward public.rewards;
  v_offer public.offers;
  v_tz text;
  v_dow int;
  v_visit uuid;
  v_points int;
begin
  if v_staff is null then raise exception 'Only staff can redeem rewards' using errcode = '42501'; end if;

  select * into v_reward from public.rewards
   where venue_id = p_venue and code_hash = public.hash_code(p_code)
   for update;
  if v_reward.id is null then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if v_reward.redeemed_at is not null then
    return jsonb_build_object('ok', false, 'reason', 'already_redeemed', 'redeemed_at', v_reward.redeemed_at);
  end if;
  if now() < v_reward.active_from then
    return jsonb_build_object('ok', false, 'reason', 'not_active_yet', 'active_from', v_reward.active_from);
  end if;
  if now() >= v_reward.expires_at then
    return jsonb_build_object('ok', false, 'reason', 'expired', 'expired_at', v_reward.expires_at);
  end if;

  select * into v_offer from public.offers where id = v_reward.offer_id;
  select timezone, coalesce((settings ->> 'points_per_visit')::int, 0) into v_tz, v_points
    from public.venues where id = p_venue;
  v_dow := extract(isodow from now() at time zone v_tz);
  if not (v_dow = any (v_offer.valid_weekdays)) then
    return jsonb_build_object('ok', false, 'reason', 'not_valid_today');
  end if;

  insert into public.visits (venue_id, guest_id, table_id, source)
  values (p_venue, v_reward.guest_id, p_table, 'staff_checkin') returning id into v_visit;

  update public.rewards set redeemed_at = now(), redeemed_by = v_staff, redeemed_visit_id = v_visit
   where id = v_reward.id;
  update public.guests set points = points + v_points, last_visit_at = now() where id = v_reward.guest_id;

  return jsonb_build_object(
    'ok', true, 'reward_id', v_reward.id, 'offer', v_offer.name,
    'guest_text', v_offer.guest_facing_text, 'age_check_required', v_offer.requires_age_check,
    'points_added', v_points
  );
end $$;

-- Function privileges -----------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on function public.has_venue_role(uuid, public.staff_role), public.staff_role_rank(public.staff_role),
  public.current_staff_id(uuid) to anon, authenticated;
grant execute on function public.approve_allergens(uuid), public.set_consent(public.channel, boolean, text, text),
  public.issue_reward(uuid, text), public.redeem_reward(uuid, text, uuid) to authenticated;
grant execute on function public.issue_reward(uuid, text), public.has_consent(uuid, public.channel) to service_role;
