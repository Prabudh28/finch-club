import {
  ALLERGENS,
  ALLERGEN_LABELS,
  answerAllergenQuestion,
  excludeByAllergens,
  SERVER_REMINDER,
  type Allergen,
} from '@club/core';
import { DEMO_VENUE, formatPrice, type MenuDish } from '@club/demo-data';
import { Gift, Info, Search, Sparkles, Ticket, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { backend } from './backend';
import { JoinFlow } from './JoinFlow';
import { MyRewards } from './MyRewards';
import { matchesWords, parseQuery } from './search';
import { Sheet } from './Sheet';

const params = new URLSearchParams(location.search);
const qrSlug = params.get('t');
// Links in messages: ?r=1 opens the guest's rewards, ?manage=1 their message preferences (same sheet).
const openRewardsOnLoad = params.has('r') || params.has('manage');

export function App() {
  const [menu, setMenu] = useState<string>('Main');
  const [query, setQuery] = useState('');
  const [avoid, setAvoid] = useState<Allergen[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [open, setOpen] = useState<MenuDish | null>(null);
  const [bannerOpen, setBannerOpen] = useState(true);
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinStart, setJoinStart] = useState<'contact' | 'details'>('contact');
  const [rewardsOpen, setRewardsOpen] = useState(openRewardsOnLoad);
  const [menuItems, setMenuItems] = useState<MenuDish[]>([]);
  const [loadError, setLoadError] = useState('');
  const [table, setTable] = useState<string | null>(null);
  const [isMember, setIsMember] = useState(false);

  useEffect(() => {
    backend
      .getMenu()
      .then(setMenuItems)
      .catch(() => setLoadError('The menu could not load. Please ask your server for a menu.'));
    backend
      .getMembership()
      .then(async (m) => {
        setIsMember(!!m);
        // Back from the emailed sign-in link: verified but not joined yet, so finish joining.
        if (!m && backend.mode === 'live' && (await backend.isSignedIn())) {
          setJoinStart('details');
          setJoinOpen(true);
        }
      })
      .catch(() => undefined);
    if (qrSlug) {
      backend.logScan(qrSlug).catch(() => undefined);
      backend
        .getTables()
        .then((ts) => setTable(ts.find((t) => t.qrSlug === qrSlug)?.label ?? null))
        .catch(() => undefined);
    }
  }, []);
  const refreshMember = () =>
    backend
      .getMembership()
      .then((m) => setIsMember(!!m))
      .catch(() => setIsMember(false));

  const parsed = useMemo(() => parseQuery(query), [query]);
  const activeAvoid = useMemo(
    () => [...new Set([...avoid, ...parsed.avoid])],
    [avoid, parsed.avoid],
  );

  const dishes = useMemo(() => {
    const searching = query.trim().length > 0;
    let list = menuItems.filter((d) => (searching ? true : d.menu === menu));
    list = list.filter((d) => matchesWords(d, parsed.words));
    list = list.filter((d) => parsed.dietary.every((x) => d.dietary.includes(x)));
    return excludeByAllergens(list, activeAvoid);
  }, [menuItems, menu, query, parsed, activeAvoid]);

  const sections = useMemo(() => {
    const m = new Map<string, MenuDish[]>();
    for (const d of dishes) m.set(d.section, [...(m.get(d.section) ?? []), d]);
    return [...m.entries()];
  }, [dishes]);

  return (
    <div className="mx-auto min-h-dvh max-w-xl px-4 pb-28 pt-6">
      <header className="mb-5 flex items-start justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-gold-400">
            {table ? `Table ${table.replace(/^T/, '')}` : 'Welcome'}
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">{DEMO_VENUE.name}</h1>
          <p className="text-sm text-ink-300">{DEMO_VENUE.tagline}</p>
        </div>
        {isMember && (
          <button
            onClick={() => setRewardsOpen(true)}
            className="glass flex items-center gap-2 rounded-full px-4 py-2 text-sm text-gold-300"
          >
            <Ticket className="size-4" aria-hidden /> My rewards
          </button>
        )}
      </header>

      <AnimatePresence>
        {bannerOpen && !isMember && (
          <motion.aside
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, height: 0, marginBottom: 0 }}
            className="glass mb-5 flex items-center gap-3 rounded-[var(--radius-card)] p-4"
            aria-label="Join offer"
          >
            <Gift className="size-6 shrink-0 text-gold-400" aria-hidden />
            <button className="flex-1 text-left text-sm" onClick={() => setJoinOpen(true)}>
              <span className="font-medium">Join the Finch Club</span>
              <span className="block text-ink-300">and your next starter is on us.</span>
            </button>
            <button
              className="rounded-full p-1 text-ink-300 hover:text-ink-100"
              onClick={() => setBannerOpen(false)}
              aria-label="Dismiss offer"
            >
              <X className="size-4" />
            </button>
          </motion.aside>
        )}
      </AnimatePresence>

      <label className="glass flex items-center gap-2 rounded-full px-4 py-3">
        <Sparkles className="size-4 text-gold-400" aria-hidden />
        <span className="sr-only">Ask the menu</span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ask the menu: “chicken, gluten free”"
          className="w-full bg-transparent text-sm outline-none placeholder:text-ink-500"
        />
        {query ? (
          <button onClick={() => setQuery('')} aria-label="Clear search">
            <X className="size-4 text-ink-300" />
          </button>
        ) : (
          <Search className="size-4 text-ink-500" aria-hidden />
        )}
      </label>

      {parsed.avoid.length > 0 && (
        <p className="mt-2 px-2 text-xs text-ink-300">
          Hiding dishes that contain{' '}
          {parsed.avoid.map((a) => ALLERGEN_LABELS[a].toLowerCase()).join(', ')}. {SERVER_REMINDER}
        </p>
      )}

      {!query && (
        <nav className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1" aria-label="Menus">
          {DEMO_VENUE.menus.map((m) => (
            <button
              key={m}
              onClick={() => setMenu(m)}
              aria-pressed={menu === m}
              className={`shrink-0 rounded-full px-4 py-2 text-sm transition ${menu === m ? 'bg-gold-500 text-ink-950' : 'glass text-ink-300 hover:text-ink-100'}`}
            >
              {m}
            </button>
          ))}
        </nav>
      )}

      <div className="mt-4 flex items-center justify-between">
        <button
          onClick={() => setShowFilters((v) => !v)}
          className="text-sm text-gold-300 underline-offset-4 hover:underline"
          aria-expanded={showFilters}
        >
          {avoid.length ? `Allergen filter (${avoid.length})` : 'Filter by allergen'}
        </button>
        <span className="text-xs text-ink-500">{dishes.length} dishes</span>
      </div>
      {showFilters && (
        <fieldset className="mt-3 flex flex-wrap gap-2">
          <legend className="sr-only">Hide dishes containing</legend>
          {ALLERGENS.map((a) => {
            const on = avoid.includes(a);
            return (
              <button
                key={a}
                aria-pressed={on}
                onClick={() => setAvoid((cur) => (on ? cur.filter((x) => x !== a) : [...cur, a]))}
                className={`rounded-full border px-3 py-1 text-xs ${on ? 'border-gold-400 bg-gold-500/15 text-gold-300' : 'border-ink-700 text-ink-300'}`}
              >
                {ALLERGEN_LABELS[a]}
              </button>
            );
          })}
        </fieldset>
      )}

      <main className="mt-6 space-y-8">
        {loadError && (
          <p role="alert" className="text-center text-bad">
            {loadError}
          </p>
        )}
        {!loadError && sections.length === 0 && (
          <p className="text-center text-ink-300">
            Nothing matches that. Try another search or ask your server.
          </p>
        )}
        {sections.map(([section, items]) => (
          <section key={section} aria-labelledby={`s-${section}`}>
            <h2
              id={`s-${section}`}
              className="mb-3 text-xs uppercase tracking-[0.2em] text-ink-500"
            >
              {section}
            </h2>
            <ul className="space-y-3">
              {items.map((d, i) => (
                <motion.li
                  key={d.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                >
                  <button
                    onClick={() => setOpen(d)}
                    className="glass w-full rounded-[var(--radius-card)] p-4 text-left transition hover:border-gold-500/40"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-medium">{d.dishName}</span>
                      <span className="text-sm tabular-nums text-gold-300">
                        {formatPrice(d.pricePence)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-ink-300">{d.description}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {d.dietary.map((x) => (
                        <span
                          key={x}
                          className="rounded-full bg-ok/10 px-2 py-0.5 text-[11px] text-ok"
                        >
                          {x}
                        </span>
                      ))}
                      {d.rows
                        .filter((r) => r.presence === 'contains')
                        .map((r) => (
                          <span
                            key={r.allergen}
                            className="rounded-full bg-ink-800 px-2 py-0.5 text-[11px] text-ink-300"
                          >
                            {ALLERGEN_LABELS[r.allergen]}
                          </span>
                        ))}
                    </div>
                  </button>
                </motion.li>
              ))}
            </ul>
          </section>
        ))}
      </main>

      <footer className="mt-12 space-y-2 text-center text-xs text-ink-500">
        <p className="flex items-center justify-center gap-1">
          <Info className="size-3" aria-hidden /> {SERVER_REMINDER}
        </p>
        <p>
          {DEMO_VENUE.disclaimer}
          {backend.mode === 'demo' ? ' Running in offline demo mode.' : ''}
        </p>
      </footer>

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.dishName ?? ''}>
        {open && <DishDetail dish={open} />}
      </Sheet>
      <Sheet open={joinOpen} onClose={() => setJoinOpen(false)} title="Join the Finch Club">
        {joinOpen && <JoinFlow onJoined={refreshMember} start={joinStart} />}
      </Sheet>
      <Sheet open={rewardsOpen} onClose={() => setRewardsOpen(false)} title="My rewards">
        {rewardsOpen && (
          <MyRewards
            onLeft={() => {
              setRewardsOpen(false);
              refreshMember();
            }}
          />
        )}
      </Sheet>
    </div>
  );
}

function DishDetail({ dish }: { dish: MenuDish }) {
  const contains = dish.rows.filter((r) => r.presence === 'contains');
  const may = dish.rows.filter((r) => r.presence === 'may_contain');
  return (
    <div className="space-y-4 text-sm">
      <p className="text-ink-300">{dish.description}</p>
      <p className="text-lg text-gold-300">{formatPrice(dish.pricePence)}</p>
      <div>
        <h3 className="mb-2 font-medium">Allergens</h3>
        <p className="text-ink-300">
          {contains.length
            ? `Contains: ${contains.map((r) => ALLERGEN_LABELS[r.allergen]).join(', ')}.`
            : 'Contains none of the 14 main allergens.'}
          {may.length
            ? ` May contain: ${may.map((r) => ALLERGEN_LABELS[r.allergen]).join(', ')}.`
            : ''}
        </p>
        <p className="mt-2 text-ink-300">{answerAllergenQuestion(dish, 'gluten').text}</p>
      </div>
      <p className="rounded-xl bg-warn/10 p-3 text-xs text-warn">
        Sample allergen data for a fictional pub. {SERVER_REMINDER}
      </p>
    </div>
  );
}
