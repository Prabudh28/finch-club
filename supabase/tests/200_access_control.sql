-- Row-level security and privilege tests. Each block states the rule it proves.
begin;

-- Anonymous guests can read the menu ---------------------------------------------------
set local role anon;
do $$ begin
  assert (select count(*) from public.menu_items) = 22, 'anon should see all 22 seeded dishes';
  assert (select count(*) from public.allergen_declarations) = 22 * 14, 'anon should see approved allergen rows';
end $$;

-- Anonymous guests cannot read guest data ---------------------------------------------------
do $$ begin
  perform 1 from public.guests;
  raise exception 'anon read guests';
exception when insufficient_privilege then null;
end $$;
reset role;

-- Servers cannot browse guests (data minimisation) ----------------------------------------------
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
do $$ begin
  assert (select count(*) from public.guests) = 0, 'server must not see guests';
  assert (select count(*) from public.consents) = 0, 'server must not see consents';
end $$;

-- Servers cannot change prices ---------------------------------------------------------------------
do $$ declare n int; begin
  update public.menu_items set price_pence = 1 where name = 'Margherita';
  get diagnostics n = row_count;
  assert n = 0, 'server price update must affect no rows';
end $$;

-- Supervisors can 86 a dish but not change its price ---------------------------------------------
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000003';
do $$ declare n int; begin
  update public.menu_items set is_available = false where name = 'Margherita';
  get diagnostics n = row_count;
  assert n = 1, 'supervisor should be able to 86 a dish';
  begin
    update public.menu_items set price_pence = 1 where name = 'Margherita';
    raise exception 'supervisor changed a price';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Managers see their own guests and can edit dishes; edits are audited ---------------------------
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
do $$ begin
  assert (select count(*) from public.guests) = 1, 'manager should see 1 guest';
  update public.menu_items set price_pence = 1250 where name = 'Margherita';
  assert (select count(*) from public.audit_log where table_name = 'menu_items' and after ->> 'price_pence' = '1250') = 1,
    'price change should be in the audit log';
end $$;

-- Managers cannot set the allergen approval stamp directly ------------------------------------
do $$ begin
  update public.menu_items set allergens_approved_at = now() where name = 'Margherita';
  raise exception 'manager bypassed allergen approval';
exception when insufficient_privilege then null;
end $$;

-- Changing an allergen withdraws approval, which hides the dish's allergen rows from guests -------------
update public.allergen_declarations set presence = 'contains'
 where allergen = 'sesame' and menu_item_id = (select id from public.menu_items where name = 'Margherita');
do $$ begin
  assert (select allergens_approved_at from public.menu_items where name = 'Margherita') is null,
    'allergen edit must reset approval';
end $$;
reset role;
set local request.jwt.claim.sub = '';
set local role anon;
do $$ begin
  assert (select count(*) from public.allergen_declarations a join public.menu_items i on i.id = a.menu_item_id
          where i.name = 'Margherita') = 0, 'unapproved allergen rows must be hidden from guests';
end $$;
reset role;

-- Approval needs a complete 14-allergen matrix ---------------------------------------------------------
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
do $$ declare v uuid := (select id from public.menu_items where name = 'Margherita'); begin
  delete from public.allergen_declarations where menu_item_id = v and allergen = 'lupin';
  begin
    perform public.approve_allergens(v);
    raise exception 'approved an incomplete matrix';
  exception when check_violation then null;
  end;
  insert into public.allergen_declarations (menu_item_id, allergen, presence) values (v, 'lupin', 'free');
  perform public.approve_allergens(v);
  assert (select allergens_approved_by from public.menu_items where id = v) = '20000000-0000-4000-8000-000000000001',
    'approval should record the manager';
end $$;

-- Tenancy: a manager of another pub sees and changes nothing here --------------------------------------
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000005';
do $$ declare n int; begin
  assert (select count(*) from public.guests) = 0, 'other venue manager must not see guests';
  assert (select count(*) from public.audit_log where venue_id = '00000000-0000-4000-8000-000000000001') = 0, 'other venue manager must not see this pub''s audit log';
  update public.menu_items set price_pence = 1 where name = 'Margherita';
  get diagnostics n = row_count;
  assert n = 0, 'other venue manager must not edit dishes';
end $$;

-- Guests see only themselves ------------------------------------------------------------------------------
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000004';
do $$ begin
  assert (select count(*) from public.guests) = 1, 'guest should see own row';
  assert (select count(*) from public.staff) = 0, 'guest must not see staff';
end $$;

rollback;
