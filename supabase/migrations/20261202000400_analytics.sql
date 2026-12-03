-- Gilded Finch Club: analytics layer (medallion style)
-- bronze = raw tables in public; silver = cleaned, one row per guest/visit; gold = metrics the console shows.
-- Views use security_invoker so row-level security still applies: managers only see their venue.

create schema if not exists analytics;
grant usage on schema analytics to authenticated;

-- Silver: one row per guest with lifecycle facts.
create view analytics.guest_lifecycle with (security_invoker = true) as
select
  g.id as guest_id,
  g.venue_id,
  g.created_at as joined_at,
  date_trunc('month', g.created_at)::date as cohort_month,
  count(v.id) as visits,
  min(v.created_at) as first_visit_at,
  max(v.created_at) as last_visit_at,
  count(r.id) filter (where r.redeemed_at is not null) as rewards_redeemed,
  public.has_consent(g.id, 'sms') as sms_opt_in,
  public.has_consent(g.id, 'email') as email_opt_in
from public.guests g
left join public.visits v on v.guest_id = g.id
left join public.rewards r on r.redeemed_visit_id = v.id
group by g.id;

-- Gold: monthly cohort retention (share of a joining month's guests who came back in month N).
create view analytics.cohort_retention with (security_invoker = true) as
with activity as (
  select l.venue_id, l.cohort_month, l.guest_id,
         (extract(year from age(date_trunc('month', v.created_at), l.cohort_month)) * 12
          + extract(month from age(date_trunc('month', v.created_at), l.cohort_month)))::int as month_n
  from analytics.guest_lifecycle l
  join public.visits v on v.guest_id = l.guest_id
),
sizes as (
  select venue_id, cohort_month, count(*) as cohort_size
  from analytics.guest_lifecycle group by 1, 2
)
select a.venue_id, a.cohort_month, a.month_n, s.cohort_size,
       count(distinct a.guest_id) as active_guests,
       round(count(distinct a.guest_id)::numeric / s.cohort_size, 4) as retention
from activity a join sizes s using (venue_id, cohort_month)
group by a.venue_id, a.cohort_month, a.month_n, s.cohort_size;

-- Gold: daily funnel from scan to join to redemption.
create view analytics.daily_funnel with (security_invoker = true) as
with days as (
  select venue_id, created_at::date as day from public.visits
  union select venue_id, created_at::date from public.guests
  union select venue_id, redeemed_at::date from public.rewards where redeemed_at is not null
)
select d.venue_id, d.day,
  (select count(*) from public.visits v where v.venue_id = d.venue_id and v.source = 'scan' and v.created_at::date = d.day) as scans,
  (select count(*) from public.guests g where g.venue_id = d.venue_id and g.created_at::date = d.day) as joins,
  (select count(*) from public.rewards r where r.venue_id = d.venue_id and r.redeemed_at::date = d.day) as redemptions
from days d;

grant select on all tables in schema analytics to authenticated;
grant execute on function public.has_consent(uuid, public.channel) to authenticated;
