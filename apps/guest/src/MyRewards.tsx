import type { Membership } from '@club/backend';
import { useCallback, useEffect, useState } from 'react';
import { backend } from './backend';
import { RewardPass } from './RewardPass';
import { ghostBtn } from './Sheet';

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

export function MyRewards({ onLeft }: { onLeft: () => void }) {
  const [m, setM] = useState<Membership | null | undefined>(undefined);
  const [shown, setShown] = useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const refresh = useCallback(
    () =>
      backend
        .getMembership()
        .then(setM)
        .catch((e: Error) => setError(e.message)),
    [],
  );
  useEffect(() => {
    refresh();
  }, [refresh]);

  if (m === undefined) return <p className="text-sm text-ink-300">Loading…</p>;
  if (m === null)
    return <p className="text-sm text-ink-300">You're not signed in as a member on this device.</p>;

  const reveal = async (id: string) => {
    try {
      const code = await backend.revealCode(id);
      setShown((s) => ({ ...s, [id]: code }));
      refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const toggle = async (channel: 'sms' | 'email', granted: boolean) => {
    try {
      await backend.setConsent(channel, granted);
      refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="space-y-6 text-sm">
      <div className="flex items-baseline justify-between">
        <p>Hi {m.firstName}</p>
        <p className="text-gold-300">
          <span className="text-2xl font-semibold tabular-nums">{m.points}</span> points
        </p>
      </div>

      <ul className="space-y-3">
        {m.rewards.map((r) => {
          const used = !!r.redeemedAt,
            expired = new Date(r.expiresAt) <= new Date();
          return (
            <li key={r.id} className="rounded-2xl border border-ink-700 p-4">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium">{r.offerName}</span>
                <span className={`text-xs ${used || expired ? 'text-ink-500' : 'text-ok'}`}>
                  {used
                    ? 'Used'
                    : expired
                      ? 'Expired'
                      : `Until ${dateFmt.format(new Date(r.expiresAt))}`}
                </span>
              </div>
              <p className="text-ink-300">{r.guestText}</p>
              {shown[r.id] ? (
                <div className="mt-3">
                  <RewardPass
                    offerName={r.offerName}
                    code={shown[r.id]!}
                    activeFrom={r.activeFrom}
                    expiresAt={r.expiresAt}
                  />
                </div>
              ) : (
                !used &&
                !expired && (
                  <button className={`${ghostBtn} mt-3`} onClick={() => reveal(r.id)}>
                    Show my code (ends …{r.codeHint})
                  </button>
                )
              )}
            </li>
          );
        })}
      </ul>
      {Object.keys(shown).length > 0 && (
        <p className="text-xs text-ink-500">
          Showing a code creates a fresh one; any older copy stops working.
        </p>
      )}

      <fieldset className="space-y-3 rounded-xl border border-ink-700 p-4">
        <legend className="px-1 text-ink-300">Messages</legend>
        <label className="flex items-center justify-between gap-3">
          <span>Text offers</span>
          <input
            type="checkbox"
            className="size-4 accent-gold-500"
            checked={m.smsOptIn}
            onChange={(e) => toggle('sms', e.target.checked)}
          />
        </label>
        <label className="flex items-center justify-between gap-3">
          <span>Email offers</span>
          <input
            type="checkbox"
            className="size-4 accent-gold-500"
            checked={m.emailOptIn}
            onChange={(e) => toggle('email', e.target.checked)}
          />
        </label>
      </fieldset>

      <div className="space-y-2">
        <button className={ghostBtn} onClick={() => backend.signOut().then(onLeft)}>
          Sign out on this device
        </button>
        {confirmDelete ? (
          <button
            className="w-full rounded-full bg-bad/20 px-5 py-3 text-sm text-bad"
            onClick={() => backend.deleteMembership().then(onLeft)}
          >
            Yes, delete my membership and data
          </button>
        ) : (
          <button
            className="w-full py-2 text-xs text-ink-500 underline"
            onClick={() => setConfirmDelete(true)}
          >
            Delete my membership
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="rounded-xl bg-bad/10 p-3 text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
