-- Gilded Finch Club: core schema
-- Every business table carries venue_id so one deployment can serve many pubs (multi-tenant).
-- Row-level security is enabled in the next migration.

create type public.staff_role as enum ('server', 'supervisor', 'manager', 'owner');
create type public.channel as enum ('sms', 'email');
create type public.consent_status as enum ('granted', 'withdrawn');
create type public.allergen as enum (
  'celery', 'gluten', 'crustaceans', 'eggs', 'fish', 'lupin', 'milk',
  'molluscs', 'mustard', 'tree_nuts', 'peanuts', 'sesame', 'soya', 'sulphites'
);
create type public.allergen_presence as enum ('contains', 'may_contain', 'free');
create type public.visit_source as enum ('scan', 'staff_checkin', 'till');
create type public.offer_kind as enum ('free_item', 'percent_off', 'fixed_off', 'points_multiplier');
create type public.message_status as enum ('queued', 'sent', 'delivered', 'failed', 'suppressed');
create type public.referral_status as enum ('shared', 'joined', 'qualified', 'rewarded');

-- Venues -------------------------------------------------------------------
create table public.venues (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,60}$'),
  name text not null,
  timezone text not null default 'Europe/London',
  address text,
  google_review_url text,
  brand jsonb not null default '{}'::jsonb,
  -- Guard rails the manager can edit without code.
  settings jsonb not null default jsonb_build_object(
    'quiet_hours', jsonb_build_object('start', '21:00', 'end', '09:00'),
    'weekly_message_cap', 2,
    'points_per_visit', 10,
    'inactive_guest_retention_months', 24
  ),
  created_at timestamptz not null default now()
);

create table public.venue_hours (
  venue_id uuid not null references public.venues (id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7), -- ISO: 1 = Monday
  opens time not null,
  closes time not null, -- may be earlier than opens when closing after midnight
  kitchen_closes time,
  primary key (venue_id, weekday)
);

create table public.staff (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.staff_role not null default 'server',
  display_name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (venue_id, user_id)
);

create table public.dining_tables (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  label text not null,
  area text not null default 'bar',
  qr_slug text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  active boolean not null default true,
  unique (venue_id, label)
);

-- Menu ---------------------------------------------------------------------
create table public.menus (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  name text not null,
  sort smallint not null default 0,
  available_weekdays smallint[] not null default '{1,2,3,4,5,6,7}',
  available_from time,
  available_to time,
  active boolean not null default true,
  unique (venue_id, name)
);

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  menu_id uuid not null references public.menus (id) on delete cascade,
  name text not null,
  description text not null default '',
  price_pence integer not null check (price_pence >= 0),
  section text not null default 'Mains',
  tags text[] not null default '{}',          -- e.g. chicken, beef, spicy
  dietary text[] not null default '{}' check (dietary <@ array['vegan', 'vegetarian']),
  calories integer check (calories is null or calories >= 0),
  photo_url text,
  sort smallint not null default 0,
  is_available boolean not null default true, -- the "86" toggle
  -- Allergen approval: reset automatically whenever the allergen rows change.
  allergens_approved_by uuid references public.staff (id) on delete set null,
  allergens_approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.menu_items (venue_id, menu_id);
create index on public.menu_items using gin (tags);

create table public.allergen_declarations (
  menu_item_id uuid not null references public.menu_items (id) on delete cascade,
  allergen public.allergen not null,
  presence public.allergen_presence not null,
  note text,
  primary key (menu_item_id, allergen)
);

-- Guests and consent ---------------------------------------------------------
create table public.guests (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  auth_user_id uuid references auth.users (id) on delete set null,
  first_name text not null check (length(first_name) between 1 and 60),
  phone_e164 text check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  email text check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone_verified_at timestamptz,
  email_verified_at timestamptz,
  -- Data minimisation: day and month only, never the year.
  birthday_month smallint check (birthday_month between 1 and 12),
  birthday_day smallint check (birthday_day between 1 and 31),
  tier text not null default 'regular',
  points integer not null default 0 check (points >= 0),
  last_visit_at timestamptz,
  created_at timestamptz not null default now(),
  check (phone_e164 is not null or email is not null),
  check ((birthday_month is null) = (birthday_day is null))
);
create unique index guests_venue_phone on public.guests (venue_id, phone_e164) where phone_e164 is not null;
create unique index guests_venue_email on public.guests (venue_id, lower(email)) where email is not null;

-- Append-only ledger: the current state is the latest row per guest and channel.
create table public.consents (
  id bigint generated always as identity primary key,
  venue_id uuid not null references public.venues (id) on delete cascade,
  guest_id uuid not null references public.guests (id) on delete cascade,
  channel public.channel not null,
  status public.consent_status not null,
  wording text not null,     -- exact text the guest saw
  source text not null,      -- e.g. 'join_form', 'sms_stop', 'unsubscribe_link'
  created_at timestamptz not null default now()
);
create index on public.consents (guest_id, channel, created_at desc);

create view public.guest_current_consent with (security_invoker = true) as
select distinct on (guest_id, channel) guest_id, venue_id, channel, status, created_at
from public.consents
order by guest_id, channel, created_at desc, id desc;

-- Visits ---------------------------------------------------------------------
create table public.visits (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  guest_id uuid references public.guests (id) on delete set null,
  table_id uuid references public.dining_tables (id) on delete set null,
  source public.visit_source not null,
  created_at timestamptz not null default now()
);
create index on public.visits (venue_id, created_at desc);
create index on public.visits (guest_id, created_at desc);

-- Offers and rewards ---------------------------------------------------------
create table public.offers (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9_]{3,40}$'), -- e.g. welcome, birthday, referral
  name text not null,
  guest_facing_text text not null,
  kind public.offer_kind not null,
  value numeric(8, 2) not null default 0 check (value >= 0),
  valid_days smallint not null default 14 check (valid_days between 1 and 365),
  activation_delay_hours smallint not null default 0 check (activation_delay_hours between 0 and 168),
  valid_weekdays smallint[] not null default '{1,2,3,4,5,6,7}',
  max_per_guest smallint not null default 1 check (max_per_guest >= 1),
  requires_age_check boolean not null default false, -- set for any alcohol reward
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (venue_id, key)
);

create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  guest_id uuid not null references public.guests (id) on delete cascade,
  offer_id uuid not null references public.offers (id) on delete restrict,
  code_hash text not null unique,   -- sha256 of the code; the plain code is never stored
  code_hint text not null,          -- last 3 characters, for staff to confirm
  issued_at timestamptz not null default now(),
  active_from timestamptz not null,
  expires_at timestamptz not null,
  redeemed_at timestamptz,
  redeemed_by uuid references public.staff (id) on delete set null,
  redeemed_visit_id uuid references public.visits (id) on delete set null,
  check (expires_at > active_from),
  check ((redeemed_at is null) = (redeemed_by is null) or redeemed_at is not null)
);
create index on public.rewards (guest_id);
create index on public.rewards (venue_id, expires_at) where redeemed_at is null;

-- Journeys and messages ------------------------------------------------------
create table public.message_templates (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  key text not null,
  channel public.channel not null,
  subject text,            -- email only
  body text not null,
  unique (venue_id, key, channel)
);

create table public.journey_rules (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  name text not null,
  trigger text not null check (trigger in (
    'guest.joined', 'reward.unredeemed', 'guest.birthday_upcoming',
    'guest.lapsed', 'visit.milestone', 'feedback.low_score', 'referral.qualified'
  )),
  timing jsonb not null default '{}'::jsonb,       -- e.g. {"days_before_expiry": 5}
  conditions jsonb not null default '[]'::jsonb,   -- list of {field, op, value}
  action jsonb not null,                           -- e.g. {"send": "reminder_5_days"} or {"issue_offer": "birthday"}
  channel public.channel,
  priority smallint not null default 50,           -- lower runs first when two rules collide
  respect_guard_rails boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  guest_id uuid not null references public.guests (id) on delete cascade,
  rule_id uuid references public.journey_rules (id) on delete set null,
  channel public.channel not null,
  body text not null,
  status public.message_status not null default 'queued',
  suppress_reason text,
  provider_id text,
  scheduled_for timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.messages (guest_id, created_at desc);
create index on public.messages (status, scheduled_for) where status = 'queued';

-- Feedback and referrals -----------------------------------------------------
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  visit_id uuid references public.visits (id) on delete set null,
  guest_id uuid references public.guests (id) on delete set null,
  score smallint not null check (score between 1 and 5),
  tags text[] not null default '{}',
  comment text check (length(comment) <= 2000),
  manager_notified_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  referrer_guest_id uuid not null references public.guests (id) on delete cascade,
  friend_guest_id uuid references public.guests (id) on delete set null,
  share_code text not null unique,
  status public.referral_status not null default 'shared',
  created_at timestamptz not null default now(),
  qualified_at timestamptz,
  check (friend_guest_id is null or friend_guest_id <> referrer_guest_id)
);

-- Audit ----------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  venue_id uuid,
  actor uuid,
  table_name text not null,
  row_pk text,
  action text not null,
  before jsonb,
  after jsonb,
  at timestamptz not null default now()
);
create index on public.audit_log (venue_id, at desc);
