-- Demo data for a FICTIONAL pub. Not affiliated with any real venue or brand.
-- Allergen information here is SAMPLE DATA for demonstration only and must never be shown as real.

insert into public.venues (id, slug, name, address, google_review_url, brand)
values (
  '00000000-0000-4000-8000-000000000001', 'gilded-finch', 'The Gilded Finch',
  'Fictional demo venue, North London',
  'https://example.com/review',
  '{"primary": "#C8A24A", "background": "#0E0F12", "font": "Inter", "tagline": "Your local, a little bit golden."}'
);

insert into public.venue_hours (venue_id, weekday, opens, closes, kitchen_closes)
select '00000000-0000-4000-8000-000000000001', d, '12:00',
       case when d in (5, 6) then '00:00'::time else '23:00'::time end,
       case when d = 7 then '20:00'::time else '21:30'::time end
from generate_series(1, 7) d;

insert into public.dining_tables (venue_id, label, area, qr_slug)
select '00000000-0000-4000-8000-000000000001', 'T' || n,
       case when n <= 8 then 'bar' when n <= 18 then 'dining room' else 'garden' end,
       'gf-t' || n
from generate_series(1, 24) n;

-- Menus
insert into public.menus (id, venue_id, name, sort, available_weekdays, available_from, available_to) values
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000001', 'Main', 1, '{1,2,3,4,5,6,7}', '12:00', '21:30'),
  ('00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-000000000001', 'Sunday Roast', 2, '{7}', '12:00', '20:00'),
  ('00000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-000000000001', 'Burgers', 3, '{1,2,3,4,5,6,7}', '12:00', '21:30'),
  ('00000000-0000-4000-8000-0000000000a4', '00000000-0000-4000-8000-000000000001', 'Pizza', 4, '{1,2,3,4,5,6,7}', '12:00', '21:30'),
  ('00000000-0000-4000-8000-0000000000a5', '00000000-0000-4000-8000-000000000001', 'Drinks', 5, '{1,2,3,4,5,6,7}', null, null);

-- Dishes: (menu, section, name, description, price in pence, tags, dietary, contains[], may_contain[])
create temporary table seed_items (
  menu text, section text, name text, description text, price int, tags text[], dietary text[],
  contains text[], may_contain text[]
);
insert into seed_items values
  ('Main', 'Starters', 'Crispy chilli chicken bites', 'Buttermilk chicken, sweet chilli glaze, spring onion', 750, '{chicken,spicy}', '{}', '{gluten,milk,eggs,soya}', '{sesame}'),
  ('Main', 'Starters', 'Garlic and herb flatbread', 'Wood-fired flatbread, garlic butter, parsley', 595, '{bread}', '{vegetarian}', '{gluten,milk}', '{sesame}'),
  ('Main', 'Starters', 'Salt and pepper squid', 'Lemon mayo, pea shoots', 795, '{seafood}', '{}', '{molluscs,gluten,eggs,mustard}', '{crustaceans,fish}'),
  ('Main', 'Starters', 'Roasted tomato soup', 'Basil oil, toasted seeds (bread on request)', 625, '{soup}', '{vegan,vegetarian}', '{celery}', '{sesame}'),
  ('Main', 'Mains', 'Beer-battered fish and chips', 'Haddock, chunky chips, mushy peas, tartare', 1695, '{fish,classic}', '{}', '{fish,gluten,eggs,mustard,sulphites}', '{}'),
  ('Main', 'Mains', 'Chicken, leek and ham pie', 'Shortcrust pastry, mash, greens, gravy', 1595, '{chicken,pie,classic}', '{}', '{gluten,milk,eggs,celery,mustard,sulphites}', '{}'),
  ('Main', 'Mains', 'Grilled chicken salad', 'Charred chicken breast, gem lettuce, avocado, lemon dressing', 1450, '{chicken,salad,light}', '{}', '{mustard}', '{}'),
  ('Main', 'Mains', 'Sausage and mash', 'Pork sausages, buttery mash, red onion gravy', 1495, '{pork,classic}', '{}', '{gluten,milk,sulphites,celery}', '{}'),
  ('Main', 'Mains', 'Chickpea and spinach curry', 'Coconut curry, basmati rice, coriander', 1395, '{curry,spicy}', '{vegan,vegetarian}', '{mustard}', '{peanuts,tree_nuts}'),
  ('Main', 'Mains', '8oz sirloin steak', 'Chips, grilled tomato, peppercorn sauce', 2695, '{beef,steak}', '{}', '{milk,sulphites,celery}', '{}'),
  ('Main', 'Desserts', 'Sticky toffee pudding', 'Toffee sauce, vanilla ice cream', 725, '{dessert}', '{vegetarian}', '{gluten,milk,eggs}', '{tree_nuts}'),
  ('Main', 'Desserts', 'Dark chocolate brownie', 'Vegan brownie, berry compote, oat ice cream', 695, '{dessert,chocolate}', '{vegan,vegetarian}', '{gluten,soya}', '{tree_nuts,peanuts}'),
  ('Sunday Roast', 'Roasts', 'Roast beef', 'Yorkshire pudding, roast potatoes, seasonal veg, gravy', 1995, '{beef,roast}', '{}', '{gluten,milk,eggs,celery,sulphites}', '{}'),
  ('Sunday Roast', 'Roasts', 'Roast chicken', 'Half chicken, stuffing, roast potatoes, seasonal veg, gravy', 1795, '{chicken,roast}', '{}', '{gluten,milk,eggs,celery,sulphites}', '{}'),
  ('Sunday Roast', 'Roasts', 'Nut roast', 'Cashew and lentil roast, vegan gravy', 1595, '{roast}', '{vegan,vegetarian}', '{tree_nuts,celery,mustard}', '{peanuts}'),
  ('Burgers', 'Burgers', 'Classic beef burger', 'Brioche bun, cheddar, pickles, burger sauce, fries', 1595, '{beef,burger}', '{}', '{gluten,milk,eggs,mustard,sesame}', '{}'),
  ('Burgers', 'Burgers', 'Buttermilk chicken burger', 'Crispy chicken, slaw, chipotle mayo, fries', 1550, '{chicken,burger,spicy}', '{}', '{gluten,milk,eggs,mustard,sesame}', '{}'),
  ('Burgers', 'Burgers', 'Plant burger', 'Plant-based patty, vegan cheese, gem, tomato, fries', 1495, '{burger}', '{vegan,vegetarian}', '{gluten,soya,mustard,sesame}', '{}'),
  ('Pizza', 'Pizza', 'Margherita', 'Tomato, mozzarella, basil', 1195, '{pizza}', '{vegetarian}', '{gluten,milk}', '{}'),
  ('Pizza', 'Pizza', 'BBQ chicken pizza', 'Smoky BBQ base, chicken, red onion, peppers', 1495, '{chicken,pizza}', '{}', '{gluten,milk,mustard,celery}', '{}'),
  ('Drinks', 'Soft drinks', 'Elderflower presse', 'Sparkling, 275ml', 395, '{soft}', '{vegan,vegetarian}', '{}', '{}'),
  ('Drinks', 'Beer', 'House pale ale', '4.2%, pint', 625, '{beer,alcohol}', '{vegan,vegetarian}', '{gluten}', '{}');

insert into public.menu_items (venue_id, menu_id, name, description, price_pence, section, tags, dietary, sort)
select '00000000-0000-4000-8000-000000000001', m.id, s.name, s.description, s.price, s.section, s.tags, s.dietary,
       row_number() over (partition by s.menu order by s.section, s.name)
from seed_items s join public.menus m on m.name = s.menu and m.venue_id = '00000000-0000-4000-8000-000000000001';

insert into public.allergen_declarations (menu_item_id, allergen, presence, note)
select i.id, a,
       case when a::text = any (s.contains) then 'contains'::public.allergen_presence
            when a::text = any (s.may_contain) then 'may_contain'::public.allergen_presence
            else 'free'::public.allergen_presence end,
       case when a = 'gluten' and not ('gluten' = any (s.contains)) then 'Prepared in a kitchen that handles gluten' end
from seed_items s
join public.menu_items i on i.name = s.name
cross join unnest(enum_range(null::public.allergen)) a;

-- Demo approval stamp (seeded as if a manager had signed off).
update public.menu_items set allergens_approved_at = now() where venue_id = '00000000-0000-4000-8000-000000000001';

-- Offers (all values are manager-editable defaults)
insert into public.offers (venue_id, key, name, guest_facing_text, kind, value, valid_days, activation_delay_hours, valid_weekdays) values
  ('00000000-0000-4000-8000-000000000001', 'welcome', 'Welcome starter', 'A free starter on your next visit', 'free_item', 0, 14, 12, '{1,2,3,4,5,6,7}'),
  ('00000000-0000-4000-8000-000000000001', 'birthday', 'Birthday dessert', 'A dessert on us for your birthday', 'free_item', 0, 14, 0, '{1,2,3,4,5,6,7}'),
  ('00000000-0000-4000-8000-000000000001', 'referral', 'Bring a friend', '20% off food for you and your friend', 'percent_off', 20, 30, 0, '{1,2,3,4}'),
  ('00000000-0000-4000-8000-000000000001', 'winback', 'We miss you', '2 for 1 mains, Monday to Thursday', 'free_item', 0, 21, 0, '{1,2,3,4}');

insert into public.message_templates (venue_id, key, channel, subject, body) values
  ('00000000-0000-4000-8000-000000000001', 'welcome', 'sms', null, 'Thanks for joining the Finch Club, {first_name}. Your free starter is ready from {active_from} until {expiry_date}: {reward_link} Reply STOP to opt out'),
  ('00000000-0000-4000-8000-000000000001', 'reminder_5_days', 'sms', null, '{first_name}, your free starter at The Gilded Finch runs out on {expiry_day}. Fancy a Sunday roast this weekend? {reward_link} Reply STOP to opt out'),
  ('00000000-0000-4000-8000-000000000001', 'reminder_last_day', 'email', 'Last chance: your free starter', 'Hi {first_name}, your free starter ends tomorrow. Show {reward_link} at the bar. Unsubscribe: {unsubscribe_link}'),
  ('00000000-0000-4000-8000-000000000001', 'birthday', 'sms', null, 'Happy almost-birthday, {first_name}. There''s a dessert on us any time in the next 14 days: {reward_link} Reply STOP to opt out'),
  ('00000000-0000-4000-8000-000000000001', 'winback', 'sms', null, 'It''s been a while, {first_name}. 2 for 1 mains Mon to Thu for the next 3 weeks: {reward_link} Reply STOP to opt out');

insert into public.journey_rules (venue_id, name, trigger, timing, action, channel, priority) values
  ('00000000-0000-4000-8000-000000000001', 'Welcome reward', 'guest.joined', '{"delay_hours": 0}', '{"issue_offer": "welcome", "send": "welcome"}', 'sms', 10),
  ('00000000-0000-4000-8000-000000000001', 'Reminder, 5 days left', 'reward.unredeemed', '{"days_before_expiry": 5}', '{"send": "reminder_5_days"}', 'sms', 20),
  ('00000000-0000-4000-8000-000000000001', 'Reminder, last day', 'reward.unredeemed', '{"days_before_expiry": 1}', '{"send": "reminder_last_day"}', 'email', 30),
  ('00000000-0000-4000-8000-000000000001', 'Birthday treat', 'guest.birthday_upcoming', '{"days_before": 7}', '{"issue_offer": "birthday", "send": "birthday"}', 'sms', 15),
  ('00000000-0000-4000-8000-000000000001', 'Win-back', 'guest.lapsed', '{"days_since_visit": 45, "send_window": {"weekdays": [2,3,4], "time": "15:00"}}', '{"issue_offer": "winback", "send": "winback"}', 'sms', 40);

-- Defaults added in Phase 3a (review prompt, email versions of each message) and the guest app address for links.
select internal.install_default_journeys('00000000-0000-4000-8000-000000000001');
update public.venues
   set settings = settings || '{"guest_url": "https://prabudh28.github.io/finch-club/guest/"}'
 where id = '00000000-0000-4000-8000-000000000001';
