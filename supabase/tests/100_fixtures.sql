-- Shared fixtures for the SQL tests (committed, so later test files can use them).
insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-000000000001', 'manager@example.com'),
  ('10000000-0000-4000-8000-000000000002', 'server@example.com'),
  ('10000000-0000-4000-8000-000000000003', 'supervisor@example.com'),
  ('10000000-0000-4000-8000-000000000004', 'guest@example.com'),
  ('10000000-0000-4000-8000-000000000005', 'other-manager@example.com'),
  ('10000000-0000-4000-8000-000000000006', 'stranger@example.com');

insert into public.venues (id, slug, name) values ('00000000-0000-4000-8000-000000000002', 'other-pub', 'Another Pub');

insert into public.staff (id, venue_id, user_id, role, display_name) values
  ('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'manager', 'Mo (manager)'),
  ('20000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'server', 'Sam (server)'),
  ('20000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'supervisor', 'Sue (supervisor)'),
  ('20000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000005', 'manager', 'Olu (other pub)');

insert into public.guests (id, venue_id, auth_user_id, first_name, phone_e164, phone_verified_at, birthday_month, birthday_day) values
  ('30000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004', 'Mary', '+447700900123', now(), 6, 14);

-- Helper used by tests: become a user for the rest of the transaction.
create or replace function pg_temp.noop() returns void language sql as $$ select $$;
