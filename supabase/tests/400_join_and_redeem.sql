-- Phase 1: sign-up, code re-reveal, staff check and erasure.
begin;

insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-000000000010', 'tom@example.com'),
  ('10000000-0000-4000-8000-000000000011', null);

-- Signing up needs a verified identity -----------------------------------------------------------
set local role authenticated;
set local request.jwt.claim.sub = '';
do $$ begin
  perform public.join_club('gilded-finch', 'Tom');
  raise exception 'joined without signing in';
exception when insufficient_privilege then null;
end $$;

-- Tom joins with a verified email, opts into email only -------------------------------------------
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000010';
set local request.jwt.claims = '{"email": "Tom@Example.com"}';
create temporary table joined as
  select public.join_club('gilded-finch', '  Tom ', true, true, 3::smallint, 9::smallint) as r;
do $$
declare r jsonb := (select r from joined);
begin
  assert r ->> 'status' = 'joined', 'expected joined, got ' || r::text;
  assert length(r ->> 'code') = 8, 'a welcome code is returned once';
  assert (select email from public.guests where auth_user_id = auth.uid()) = 'tom@example.com', 'email comes from the token, lower-cased';
  assert (select first_name from public.guests where auth_user_id = auth.uid()) = 'Tom', 'name is trimmed';
  -- SMS opt-in is ignored without a verified phone; email opt-in is recorded with its wording.
  assert not public.has_consent((r ->> 'guest_id')::uuid, 'sms'), 'no sms consent without a phone';
  assert public.has_consent((r ->> 'guest_id')::uuid, 'email'), 'email consent granted';
  assert (select wording from public.consents where guest_id = (r ->> 'guest_id')::uuid and channel = 'email')
    like 'Email me offers and news from The Gilded Finch%', 'consent wording stored';
  assert (select count(*) from public.rewards where guest_id = (r ->> 'guest_id')::uuid) = 1, 'one welcome reward';
end $$;

-- Joining again issues nothing new ------------------------------------------------------------------
do $$ begin
  assert public.join_club('gilded-finch', 'Tom') ->> 'status' = 'already_member', 'second join is a no-op';
  assert (select count(*) from public.rewards r join public.guests g on g.id = r.guest_id where g.auth_user_id = auth.uid()) = 1,
    'still one reward';
end $$;

-- Phone sign-up: Supabase sends phone without "+"; opting into SMS works --------------------------
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000011';
set local request.jwt.claims = '{"phone": "447700900999"}';
do $$ declare r jsonb := public.join_club('gilded-finch', 'Ava', true, false); begin
  assert (select phone_e164 from public.guests where id = (r ->> 'guest_id')::uuid) = '+447700900999', 'phone normalised';
  assert public.has_consent((r ->> 'guest_id')::uuid, 'sms'), 'sms consent granted';
end $$;

-- Mary's phone number cannot be claimed by someone else --------------------------------------------
set local request.jwt.claims = '{"phone": "447700900123"}';
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000006';
do $$ begin
  perform public.join_club('gilded-finch', 'Not Mary');
  raise exception 'claimed another member''s number';
exception when unique_violation then null;
end $$;

-- Re-revealing a code replaces the old one ----------------------------------------------------------
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000010';
set local request.jwt.claims = '{"email": "tom@example.com"}';
create temporary table revealed as
  select public.reveal_reward_code(((select r from joined) ->> 'reward_id')::uuid) as code;
do $$ begin
  assert (select code from revealed) <> (select r ->> 'code' from joined), 'a new code is issued';
end $$;

-- Another user cannot reveal Tom's code --------------------------------------------------------------
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000004';
do $$ begin
  perform public.reveal_reward_code(((select r from joined) ->> 'reward_id')::uuid);
  raise exception 'revealed someone else''s code';
exception when no_data_found then null;
end $$;
reset role;
grant select on joined, revealed to authenticated;

-- Make the welcome reward usable now (it normally starts 12 hours after joining).
update public.rewards set active_from = now() - interval '1 hour'
 where id = ((select r from joined) ->> 'reward_id')::uuid;

-- Staff check shows details and changes nothing; the old code is dead, the new one works --------------
set local role authenticated;
set local request.jwt.claims = '{}';
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
do $$
declare
  old_code text := (select r ->> 'code' from joined);
  new_code text := (select code from revealed);
  c jsonb;
begin
  assert public.check_reward('00000000-0000-4000-8000-000000000001', old_code) ->> 'reason' = 'not_found', 'old code is dead';
  c := public.check_reward('00000000-0000-4000-8000-000000000001', new_code);
  assert (c ->> 'ok')::boolean and c ->> 'guest_first_name' = 'Tom' and c ->> 'offer' = 'Welcome starter', 'check shows details: ' || c::text;
  assert public.check_reward('00000000-0000-4000-8000-000000000001', new_code) ->> 'ok' = 'true', 'check has no side effects';
  assert (public.redeem_reward('00000000-0000-4000-8000-000000000001', new_code) ->> 'ok')::boolean, 'redeem works';
  assert public.check_reward('00000000-0000-4000-8000-000000000001', new_code) ->> 'reason' = 'already_redeemed', 'then shows used';
end $$;

-- Guests cannot use the staff check ---------------------------------------------------------------------
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000010';
do $$ begin
  perform public.check_reward('00000000-0000-4000-8000-000000000001', 'ABCDEFGH');
  raise exception 'guest used staff check';
exception when insufficient_privilege then null;
end $$;

-- Scans are logged anonymously ----------------------------------------------------------------------------
reset role;
set local role anon;
select public.log_scan('gf-t12');
reset role;
do $$ begin
  assert (select count(*) from public.visits where source = 'scan' and table_id = (select id from public.dining_tables where qr_slug = 'gf-t12')) = 1,
    'scan logged against table 12';
end $$;

-- Right to erasure -----------------------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000010';
do $$ begin
  assert public.delete_my_membership('gilded-finch'), 'membership deleted';
  assert (select count(*) from public.guests where auth_user_id = auth.uid()) = 0, 'guest row gone';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.consents c where not exists (select 1 from public.guests g where g.id = c.guest_id)) = 0,
    'consent rows deleted with the guest';
  assert (select count(*) from public.visits where source = 'staff_checkin' and guest_id is null) >= 1, 'visit kept, anonymised';
end $$;

-- The internal schema is not callable from the API roles ---------------------------------------------------
set local role authenticated;
do $$ begin
  perform internal.issue_reward('30000000-0000-4000-8000-000000000001', 'birthday');
  raise exception 'internal function was callable';
exception when insufficient_privilege then null;
end $$;

rollback;
