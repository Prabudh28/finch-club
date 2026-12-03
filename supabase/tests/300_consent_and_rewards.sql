-- Consent ledger and reward lifecycle tests.
begin;

-- Guests record consent through set_consent(); the ledger is append-only ------------------------
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000004';
select public.set_consent('sms', true, 'Text me offers from The Gilded Finch', 'join_form');
select public.set_consent('email', false, 'Email me offers from The Gilded Finch', 'join_form');
do $$ begin
  assert public.has_consent('30000000-0000-4000-8000-000000000001', 'sms'), 'sms consent should be granted';
  assert not public.has_consent('30000000-0000-4000-8000-000000000001', 'email'), 'email consent should be off';
end $$;
select public.set_consent('sms', false, 'STOP', 'sms_stop');
do $$ begin
  assert not public.has_consent('30000000-0000-4000-8000-000000000001', 'sms'), 'STOP should withdraw sms consent';
end $$;
reset role;
do $$ begin
  update public.consents set status = 'granted';
  raise exception 'consent ledger was edited';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  delete from public.consents;
  raise exception 'consent ledger rows were deleted directly';
exception when insufficient_privilege then null;
end $$;

-- Staff cannot grant consent on a guest's behalf -----------------------------------------------
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
do $$ begin
  insert into public.consents (venue_id, guest_id, channel, status, wording, source)
  values ('00000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'sms', 'granted', 'x', 'x');
  raise exception 'manager inserted consent';
exception when insufficient_privilege then null;
end $$;

-- A stranger cannot probe someone else's consent --------------------------------------------------
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000006';
do $$ begin
  assert public.has_consent('30000000-0000-4000-8000-000000000001', 'sms') is null, 'stranger must get null';
end $$;

-- Servers cannot issue rewards ----------------------------------------------------------------------
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
do $$ begin
  perform public.issue_reward('30000000-0000-4000-8000-000000000001', 'birthday');
  raise exception 'server issued a reward';
exception when insufficient_privilege then null;
end $$;
reset role;

-- The server (service role) issues rewards; the plain code is returned once and only hashed at rest --------
set local request.jwt.claim.role = 'service_role';
create temporary table issued as
  select 'welcome' as offer, * from public.issue_reward('30000000-0000-4000-8000-000000000001', 'welcome')
  union all
  select 'birthday', * from public.issue_reward('30000000-0000-4000-8000-000000000001', 'birthday');
do $$ begin
  assert (select count(*) from public.rewards where code_hash in (select public.hash_code(code) from issued)) = 2,
    'rewards should be stored by hash';
  assert not exists (select 1 from public.rewards r join issued i on r.code_hash = i.code), 'plain code must not be stored';
  begin
    perform public.issue_reward('30000000-0000-4000-8000-000000000001', 'welcome');
    raise exception 'issued welcome twice';
  exception when check_violation then null;
  end;
end $$;
set local request.jwt.claim.role = '';
grant select on issued to authenticated;

-- Staff redeem: the welcome reward is not active until tomorrow; the birthday one works once ----------
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
do $$
declare
  welcome text := (select code from issued where offer = 'welcome');
  bday text := (select code from issued where offer = 'birthday');
  r jsonb;
begin
  r := public.redeem_reward('00000000-0000-4000-8000-000000000001', welcome);
  assert r ->> 'reason' = 'not_active_yet', 'welcome reward should start tomorrow, got ' || r::text;

  r := public.redeem_reward('00000000-0000-4000-8000-000000000001', lower(bday));
  assert (r ->> 'ok')::boolean, 'birthday reward should redeem (case-insensitive), got ' || r::text;
  assert (r ->> 'points_added')::int = 10, 'redemption adds visit points';

  r := public.redeem_reward('00000000-0000-4000-8000-000000000001', bday);
  assert r ->> 'reason' = 'already_redeemed', 'second redemption must fail';

  r := public.redeem_reward('00000000-0000-4000-8000-000000000001', 'NOTACODE');
  assert r ->> 'reason' = 'not_found', 'unknown code must fail';
end $$;

-- Staff at another pub cannot redeem this pub's codes ------------------------------------------------
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000005';
do $$ declare r jsonb; begin
  r := public.redeem_reward('00000000-0000-4000-8000-000000000002', (select code from issued where offer = 'welcome'));
  assert r ->> 'reason' = 'not_found', 'code must not work at another venue';
end $$;
reset role;

-- Expired rewards are refused ------------------------------------------------------------------------
update public.rewards set active_from = now() - interval '20 days', expires_at = now() - interval '6 days'
 where code_hash = (select public.hash_code(code) from issued where offer = 'welcome');
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
do $$ declare r jsonb; begin
  r := public.redeem_reward('00000000-0000-4000-8000-000000000001', (select code from issued where offer = 'welcome'));
  assert r ->> 'reason' = 'expired', 'expired reward must fail';
end $$;

-- Analytics views return data for managers and respect RLS ----------------------------------------------
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
do $$ begin
  assert (select visits from analytics.guest_lifecycle where guest_id = '30000000-0000-4000-8000-000000000001') = 1,
    'lifecycle should count the redemption visit';
  assert (select count(*) from analytics.cohort_retention) >= 1, 'cohort retention should have a row';
  assert (select sum(redemptions) from analytics.daily_funnel) = 1, 'funnel should count 1 redemption';
end $$;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000005';
do $$ begin
  assert (select count(*) from analytics.guest_lifecycle) = 0, 'other venue sees no analytics';
end $$;

rollback;
