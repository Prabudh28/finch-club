-- Gilded Finch Club: access control
-- Principle: deny by default. Guests see only their own data, staff see only their venue,
-- and anything that changes money-like state (rewards, consent) goes through audited functions.

-- Helpers --------------------------------------------------------------------
create or replace function public.staff_role_rank(r public.staff_role)
returns int language sql immutable as $$
  select case r when 'server' then 1 when 'supervisor' then 2 when 'manager' then 3 when 'owner' then 4 end
$$;

-- True when the signed-in user is active staff at the venue with at least the given role.
create or replace function public.has_venue_role(p_venue uuid, p_min public.staff_role)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.staff s
    where s.venue_id = p_venue
      and s.user_id = auth.uid()
      and s.active
      and public.staff_role_rank(s.role) >= public.staff_role_rank(p_min)
  )
$$;

create or replace function public.current_staff_id(p_venue uuid)
returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select s.id from public.staff s where s.venue_id = p_venue and s.user_id = auth.uid() and s.active
$$;

-- Enable RLS everywhere -------------------------------------------------------
alter table public.venues enable row level security;
alter table public.venue_hours enable row level security;
alter table public.staff enable row level security;
alter table public.dining_tables enable row level security;
alter table public.menus enable row level security;
alter table public.menu_items enable row level security;
alter table public.allergen_declarations enable row level security;
alter table public.guests enable row level security;
alter table public.consents enable row level security;
alter table public.visits enable row level security;
alter table public.offers enable row level security;
alter table public.rewards enable row level security;
alter table public.message_templates enable row level security;
alter table public.journey_rules enable row level security;
alter table public.messages enable row level security;
alter table public.feedback enable row level security;
alter table public.referrals enable row level security;
alter table public.audit_log enable row level security;

-- Public menu (anyone who scans a QR) -----------------------------------------
create policy venues_public_read on public.venues for select using (true);
create policy hours_public_read on public.venue_hours for select using (true);
create policy tables_public_read on public.dining_tables for select using (active);
create policy menus_public_read on public.menus for select using (active or public.has_venue_role(venue_id, 'server'));
create policy items_public_read on public.menu_items for select using (true);
create policy offers_public_read on public.offers for select using (active or public.has_venue_role(venue_id, 'manager'));

-- Allergen rows are only public once a manager has approved the dish's matrix.
create policy allergens_public_read on public.allergen_declarations for select using (
  exists (
    select 1 from public.menu_items i
    where i.id = menu_item_id
      and (i.allergens_approved_at is not null or public.has_venue_role(i.venue_id, 'manager'))
  )
);

-- Manager-editable configuration ----------------------------------------------
create policy venues_manager_update on public.venues for update
  using (public.has_venue_role(id, 'manager')) with check (public.has_venue_role(id, 'manager'));
create policy hours_manager_write on public.venue_hours for all
  using (public.has_venue_role(venue_id, 'manager')) with check (public.has_venue_role(venue_id, 'manager'));
create policy tables_manager_write on public.dining_tables for all
  using (public.has_venue_role(venue_id, 'manager')) with check (public.has_venue_role(venue_id, 'manager'));
create policy menus_manager_write on public.menus for all
  using (public.has_venue_role(venue_id, 'manager')) with check (public.has_venue_role(venue_id, 'manager'));
create policy items_manager_write on public.menu_items for all
  using (public.has_venue_role(venue_id, 'manager')) with check (public.has_venue_role(venue_id, 'manager'));
-- Supervisors can mark a dish sold out (column grant below limits them to is_available).
create policy items_supervisor_86 on public.menu_items for update
  using (public.has_venue_role(venue_id, 'supervisor')) with check (public.has_venue_role(venue_id, 'supervisor'));
create policy allergens_manager_write on public.allergen_declarations for all
  using (exists (select 1 from public.menu_items i where i.id = menu_item_id and public.has_venue_role(i.venue_id, 'manager')))
  with check (exists (select 1 from public.menu_items i where i.id = menu_item_id and public.has_venue_role(i.venue_id, 'manager')));
create policy offers_manager_write on public.offers for all
  using (public.has_venue_role(venue_id, 'manager')) with check (public.has_venue_role(venue_id, 'manager'));
create policy templates_manager_all on public.message_templates for all
  using (public.has_venue_role(venue_id, 'manager')) with check (public.has_venue_role(venue_id, 'manager'));
create policy rules_manager_all on public.journey_rules for all
  using (public.has_venue_role(venue_id, 'manager')) with check (public.has_venue_role(venue_id, 'manager'));

-- Staff management: managers manage their venue; everyone sees their own row.
create policy staff_self_read on public.staff for select using (user_id = auth.uid() or public.has_venue_role(venue_id, 'manager'));
create policy staff_manager_write on public.staff for all
  using (public.has_venue_role(venue_id, 'manager')) with check (public.has_venue_role(venue_id, 'manager'));

-- Guest data: data minimisation means servers cannot browse guests -----------------
create policy guests_self_read on public.guests for select
  using (auth_user_id = auth.uid() or public.has_venue_role(venue_id, 'manager'));
create policy guests_self_update on public.guests for update
  using (auth_user_id = auth.uid()) with check (auth_user_id = auth.uid());
create policy guests_manager_delete on public.guests for delete using (public.has_venue_role(venue_id, 'manager'));

create policy consents_read on public.consents for select using (
  public.has_venue_role(venue_id, 'manager')
  or exists (select 1 from public.guests g where g.id = guest_id and g.auth_user_id = auth.uid())
);
-- No insert/update/delete policies on consents: changes go through set_consent() only.

create policy rewards_read on public.rewards for select using (
  public.has_venue_role(venue_id, 'manager')
  or exists (select 1 from public.guests g where g.id = guest_id and g.auth_user_id = auth.uid())
);
create policy visits_read on public.visits for select using (public.has_venue_role(venue_id, 'manager'));
create policy messages_read on public.messages for select using (public.has_venue_role(venue_id, 'manager'));
create policy referrals_read on public.referrals for select using (
  public.has_venue_role(venue_id, 'manager')
  or exists (select 1 from public.guests g where g.id = referrer_guest_id and g.auth_user_id = auth.uid())
);

-- Feedback: anyone can leave it (anonymous allowed); only managers read it.
create policy feedback_insert on public.feedback for insert with check (true);
create policy feedback_manager_read on public.feedback for select using (public.has_venue_role(venue_id, 'manager'));
create policy feedback_manager_update on public.feedback for update
  using (public.has_venue_role(venue_id, 'manager')) with check (public.has_venue_role(venue_id, 'manager'));

create policy audit_manager_read on public.audit_log for select using (public.has_venue_role(venue_id, 'manager'));

-- Table and column privileges --------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
grant select on public.venues, public.venue_hours, public.dining_tables, public.menus,
  public.menu_items, public.allergen_declarations, public.offers to anon, authenticated;
grant insert (venue_id, visit_id, guest_id, score, tags, comment) on public.feedback to anon, authenticated;
grant select on public.staff, public.guests, public.consents, public.guest_current_consent, public.rewards,
  public.visits, public.messages, public.referrals, public.feedback, public.audit_log,
  public.message_templates, public.journey_rules to authenticated;
grant update (name, timezone, address, google_review_url, brand, settings) on public.venues to authenticated;
grant insert, update, delete on public.venue_hours, public.dining_tables, public.menus,
  public.allergen_declarations, public.offers, public.message_templates, public.journey_rules,
  public.staff to authenticated;
grant insert, delete on public.menu_items to authenticated;
-- Approval columns are deliberately missing: only approve_allergens() can set them.
grant update (menu_id, name, description, price_pence, section, tags, dietary, calories,
  photo_url, sort, is_available) on public.menu_items to authenticated;
grant update (first_name, birthday_month, birthday_day) on public.guests to authenticated;
grant delete on public.guests to authenticated;
grant update (manager_notified_at) on public.feedback to authenticated;
