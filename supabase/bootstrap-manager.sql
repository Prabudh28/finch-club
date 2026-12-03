-- Run once in the Supabase SQL editor after the manager has signed in to the console once
-- (that creates their auth user). Replace the email address, then run.
insert into public.staff (venue_id, user_id, role, display_name)
select v.id, u.id, 'manager', 'Manager'
from public.venues v, auth.users u
where v.slug = 'gilded-finch' and u.email = 'replace-with-manager@example.com'
on conflict (venue_id, user_id) do update set role = 'manager', active = true;
