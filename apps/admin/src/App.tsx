import { ALLERGEN_LABELS } from '@club/core';
import { DEMO_DISHES, DEMO_OFFERS, DEMO_RULES, DEMO_VENUE, formatPrice } from '@club/demo-data';
import {
  BarChart3,
  CalendarClock,
  ChefHat,
  Gift,
  LayoutDashboard,
  MessageSquareText,
  QrCode,
  ScanLine,
  Settings,
  ShieldCheck,
  Users,
  Wheat,
  type LucideIcon,
} from 'lucide-react';
import type { StaffVenue } from '@club/backend';
import { useEffect, useState } from 'react';
import { backend } from './backend';
import { Redeem } from './Redeem';
import { SignIn } from './SignIn';
import { Tables } from './Tables';

type ScreenId =
  | 'redeem'
  | 'today'
  | 'menu'
  | 'allergens'
  | 'offers'
  | 'journeys'
  | 'messages'
  | 'guests'
  | 'tables'
  | 'insights'
  | 'settings';
const NAV: { id: ScreenId; label: string; icon: LucideIcon; phase?: number }[] = [
  { id: 'redeem', label: 'Redeem', icon: ScanLine },
  { id: 'today', label: 'Today', icon: LayoutDashboard },
  { id: 'menu', label: 'Menu', icon: ChefHat },
  { id: 'allergens', label: 'Allergens', icon: Wheat },
  { id: 'offers', label: 'Offers', icon: Gift },
  { id: 'journeys', label: 'Journeys', icon: CalendarClock },
  { id: 'messages', label: 'Messages', icon: MessageSquareText, phase: 2 },
  { id: 'guests', label: 'Guests', icon: Users, phase: 3 },
  { id: 'tables', label: 'Tables and QR', icon: QrCode },
  { id: 'insights', label: 'Insights', icon: BarChart3, phase: 3 },
  { id: 'settings', label: 'Settings', icon: Settings, phase: 2 },
];

/** Staff gate: live mode needs a signed-in user who is active staff at a venue. Demo mode signs in as a demo manager. */
export function App() {
  const [venue, setVenue] = useState<StaffVenue | null | undefined>(undefined);
  const load = () =>
    backend
      .isSignedIn()
      .then((ok) => (ok || backend.mode === 'demo' ? backend.getStaffVenues() : []))
      .then((v) => setVenue(v[0] ?? null))
      .catch(() => setVenue(null));
  useEffect(() => {
    load();
  }, []);
  if (venue === undefined) return <p className="p-10 text-ink-300">Loading…</p>;
  if (venue === null) {
    return backend.mode === 'live' ? <SignInOrNoAccess onSignedIn={load} /> : null;
  }
  return <Console venue={venue} />;
}

function SignInOrNoAccess({ onSignedIn }: { onSignedIn: () => void }) {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    backend.isSignedIn().then(setSignedIn);
  }, []);
  if (!signedIn) return <SignIn onSignedIn={onSignedIn} />;
  return (
    <div className="p-10 text-ink-300">
      <p>This account is not staff at any venue. Ask your manager to add you.</p>
      <button
        className="mt-4 underline"
        onClick={() => backend.signOut().then(() => setSignedIn(false))}
      >
        Sign out
      </button>
    </div>
  );
}

const SERVER_SCREENS: ScreenId[] = ['redeem', 'tables'];

function Console({ venue }: { venue: StaffVenue }) {
  const isManager = venue.role === 'manager' || venue.role === 'owner';
  const nav = isManager ? NAV : NAV.filter((n) => SERVER_SCREENS.includes(n.id));
  const [screen, setScreen] = useState<ScreenId>('redeem');
  const current = nav.find((n) => n.id === screen) ?? nav[0]!;
  return (
    <div className="flex min-h-dvh">
      <aside className="glass sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-1 border-y-0 border-l-0 p-4 md:flex">
        <div className="mb-6 px-2">
          <p className="text-xs uppercase tracking-[0.25em] text-gold-400">Finch Club</p>
          <p className="font-semibold">{venue.venueName}</p>
        </div>
        <nav aria-label="Console" className="flex flex-col gap-1">
          {nav.map((n) => (
            <button
              key={n.id}
              onClick={() => setScreen(n.id)}
              aria-current={screen === n.id ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition ${screen === n.id ? 'bg-gold-500/15 text-gold-300' : 'text-ink-300 hover:bg-ink-800 hover:text-ink-100'}`}
            >
              <n.icon className="size-4" aria-hidden />
              <span className="flex-1 text-left">{n.label}</span>
              {n.phase && <span className="text-[10px] text-ink-500">P{n.phase}</span>}
            </button>
          ))}
        </nav>
        <div className="mt-auto space-y-2 px-2 text-[11px] leading-relaxed text-ink-500">
          <p>
            Signed in as {venue.role}
            {backend.mode === 'demo' ? ' (demo mode)' : ''}
          </p>
          {backend.mode === 'live' && (
            <button
              className="underline"
              onClick={() => backend.signOut().then(() => location.reload())}
            >
              Sign out
            </button>
          )}
          <p>{DEMO_VENUE.disclaimer}</p>
        </div>
      </aside>

      <div className="flex-1 p-6 md:p-10">
        <select
          className="glass mb-6 w-full rounded-xl p-2 md:hidden"
          value={screen}
          onChange={(e) => setScreen(e.target.value as ScreenId)}
          aria-label="Screen"
        >
          {nav.map((n) => (
            <option key={n.id} value={n.id}>
              {n.label}
            </option>
          ))}
        </select>
        <h1 className="mb-6 text-2xl font-semibold tracking-tight">{current.label}</h1>
        {screen === 'redeem' && <Redeem venueId={venue.venueId} />}
        {screen === 'tables' && <Tables />}
        {screen === 'today' && <Today />}
        {screen === 'menu' && <MenuScreen />}
        {screen === 'allergens' && <AllergenScreen />}
        {screen === 'offers' && <OffersScreen />}
        {screen === 'journeys' && <JourneysScreen />}
        {current.phase && <Planned phase={current.phase} label={current.label} />}
      </div>
    </div>
  );
}

const Card = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <div className={`glass rounded-[var(--radius-card)] p-5 ${className}`}>{children}</div>
);

function Today() {
  const tiles = [
    { label: 'Menu scans', value: '—' },
    { label: 'New members', value: '—' },
    { label: 'Rewards redeemed', value: '—' },
    { label: 'Low-score alerts', value: '—' },
  ];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tiles.map((t) => (
          <Card key={t.label}>
            <p className="text-xs text-ink-500">{t.label}</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums">{t.value}</p>
          </Card>
        ))}
      </div>
      <Card>
        <p className="text-sm text-ink-300">
          Live numbers arrive when the database is connected (Phase 1). Every tile reads from the
          <code className="mx-1 rounded bg-ink-800 px-1">analytics</code> views, which already exist
          and are covered by tests.
        </p>
      </Card>
    </div>
  );
}

function MenuScreen() {
  const [available, setAvailable] = useState<Record<string, boolean>>({});
  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-ink-500">
          <tr>
            <th className="p-4">Dish</th>
            <th>Menu</th>
            <th className="text-right">Price</th>
            <th className="p-4 text-center">Available</th>
          </tr>
        </thead>
        <tbody>
          {DEMO_DISHES.map((d) => {
            const on = available[d.id] ?? true;
            return (
              <tr key={d.id} className="border-t border-ink-800">
                <td className="p-4">
                  <span className="font-medium">{d.dishName}</span>
                  <span className="block text-xs text-ink-500">{d.section}</span>
                </td>
                <td className="text-ink-300">{d.menu}</td>
                <td className="text-right tabular-nums">{formatPrice(d.pricePence)}</td>
                <td className="p-4 text-center">
                  <button
                    role="switch"
                    aria-checked={on}
                    aria-label={`${d.dishName} available`}
                    onClick={() => setAvailable((s) => ({ ...s, [d.id]: !on }))}
                    className={`relative h-6 w-11 rounded-full transition ${on ? 'bg-ok/70' : 'bg-ink-700'}`}
                  >
                    <span
                      className={`absolute top-0.5 size-5 rounded-full bg-white transition ${on ? 'left-5' : 'left-0.5'}`}
                    />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

function AllergenScreen() {
  return (
    <div className="space-y-4">
      <Card className="flex items-start gap-3">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-ok" aria-hidden />
        <p className="text-sm text-ink-300">
          Each dish needs all 14 allergens declared and a manager sign-off before guests or the AI
          can see them. Any later change withdraws the sign-off automatically (enforced in the
          database, not just this screen).
        </p>
      </Card>
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-ink-500">
              <th className="sticky left-0 bg-ink-900 p-3 text-left">Dish</th>
              {Object.values(ALLERGEN_LABELS).map((l) => (
                <th key={l} className="p-2 font-normal [writing-mode:vertical-rl]">
                  {l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DEMO_DISHES.map((d) => (
              <tr key={d.id} className="border-t border-ink-800">
                <td className="sticky left-0 bg-ink-900 p-3 text-sm">{d.dishName}</td>
                {d.rows.map((r) => (
                  <td
                    key={r.allergen}
                    className="text-center"
                    title={`${ALLERGEN_LABELS[r.allergen]}: ${r.presence.replace('_', ' ')}`}
                  >
                    {r.presence === 'contains' ? (
                      <span className="text-bad">●</span>
                    ) : r.presence === 'may_contain' ? (
                      <span className="text-warn">◐</span>
                    ) : (
                      <span className="text-ink-700">·</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="text-xs text-ink-500">
        ● contains · ◐ may contain · sample data for a fictional pub
      </p>
    </div>
  );
}

function OffersScreen() {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {DEMO_OFFERS.map((o) => (
        <Card key={o.key}>
          <p className="text-xs uppercase tracking-widest text-gold-400">{o.key}</p>
          <p className="mt-1 text-lg font-medium">{o.name}</p>
          <p className="text-sm text-ink-300">“{o.text}”</p>
          <dl className="mt-4 grid grid-cols-3 gap-2 text-xs">
            <div>
              <dt className="text-ink-500">Valid</dt>
              <dd>{o.validDays} days</dd>
            </div>
            <div>
              <dt className="text-ink-500">Starts</dt>
              <dd>{o.startsAfterHours ? `after ${o.startsAfterHours}h` : 'at once'}</dd>
            </div>
            <div>
              <dt className="text-ink-500">Days</dt>
              <dd>{o.days}</dd>
            </div>
          </dl>
        </Card>
      ))}
    </div>
  );
}

function JourneysScreen() {
  return (
    <Card>
      <ol className="relative space-y-6 border-l border-ink-700 pl-6">
        {DEMO_RULES.map((r) => (
          <li key={r.name}>
            <span
              className="absolute -left-[5px] mt-1.5 size-2.5 rounded-full bg-gold-500"
              aria-hidden
            />
            <p className="font-medium">{r.name}</p>
            <p className="text-sm text-ink-300">
              {r.when} · {r.channel} · priority {r.priority}
            </p>
          </li>
        ))}
      </ol>
      <p className="mt-6 text-xs text-ink-500">
        Guard rails on every send: opted-in channel only, quiet hours 21:00 to 09:00, at most 2
        marketing messages a week.
      </p>
    </Card>
  );
}

function Planned({ phase, label }: { phase: number; label: string }) {
  return (
    <Card>
      <p className="text-sm text-ink-300">
        {label} is planned for Phase {phase}. See the build plan in the README.
      </p>
    </Card>
  );
}
