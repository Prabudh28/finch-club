import type { JourneyOverview, OutboxMessage } from '@club/backend';
import { describeJourney, smsSegments, SUPPRESS_REASON_TEXT } from '@club/core';
import { Mail, MessageSquare, Play, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { backend } from './backend';

const when = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

const STATUS_STYLE: Record<OutboxMessage['status'], string> = {
  queued: 'bg-gold-500/15 text-gold-300',
  sent: 'bg-ok/15 text-ok',
  delivered: 'bg-ok/15 text-ok',
  failed: 'bg-bad/15 text-bad',
  suppressed: 'bg-ink-800 text-ink-300',
};

/** Journeys (rules on/off with last-7-day outcomes) and the outbox. Managers only. */
export function Journeys({ venueId, view }: { venueId: string; view: 'journeys' | 'messages' }) {
  const [data, setData] = useState<JourneyOverview | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      backend
        .getJourneys(venueId)
        .then(setData)
        .catch((e: Error) => setError(e.message)),
    [venueId],
  );
  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (id: string, active: boolean) => {
    setData((d) => d && { ...d, rules: d.rules.map((r) => (r.id === id ? { ...r, active } : r)) });
    await backend.setJourneyActive(id, active).catch((e: Error) => setError(e.message));
    load();
  };
  const runNow = async () => {
    setBusy(true);
    setNote('');
    try {
      const r = await backend.runJourneysNow(venueId);
      setNote(
        r.queued + r.suppressed === 0
          ? 'Nothing new to send right now.'
          : `${r.queued} queued, ${r.suppressed} held back by the guard rails.`,
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not run journeys');
    } finally {
      setBusy(false);
    }
  };

  if (error) return <p className="text-bad">{error}</p>;
  if (!data) return <p className="text-ink-300">Loading…</p>;

  return (
    <div className="space-y-6">
      <div className="glass flex flex-wrap items-center gap-4 rounded-[var(--radius-card)] p-5">
        <ShieldCheck className="size-5 shrink-0 text-ok" aria-hidden />
        <p className="min-w-0 flex-1 text-sm text-ink-300">
          Every message checks consent for its channel, quiet hours (21:00 to 09:00) and a cap of 2
          a week, and each guest gets at most one message per run. Runs every hour.{' '}
          {!data.sendingEnabled && (
            <strong className="text-ink-100">
              No sender is connected yet, so queued messages wait here and nothing reaches guests.
            </strong>
          )}
        </p>
        <button
          onClick={runNow}
          disabled={busy}
          className="flex items-center gap-2 rounded-full bg-gold-500 px-4 py-2 text-sm font-medium text-ink-950 disabled:opacity-60"
        >
          <Play className="size-4" aria-hidden />
          {busy ? 'Running…' : 'Run now'}
        </button>
        {note && (
          <p role="status" className="w-full text-sm text-gold-300">
            {note}
          </p>
        )}
      </div>

      {view === 'journeys' && (
        <div className="glass overflow-x-auto rounded-[var(--radius-card)]">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-ink-500">
              <tr>
                <th className="p-4">Journey</th>
                <th>When</th>
                <th>Channel</th>
                <th className="text-right">Queued, 7 days</th>
                <th className="text-right">Held back</th>
                <th className="p-4 text-center">On</th>
              </tr>
            </thead>
            <tbody>
              {data.rules.map((r) => (
                <tr key={r.id} className="border-t border-ink-800">
                  <td className="p-4 font-medium">{r.name}</td>
                  <td className="text-ink-300">{describeJourney(r.trigger, r.timing)}</td>
                  <td className="text-ink-300">{r.channel === 'email' ? 'Email' : 'SMS'}</td>
                  <td className="text-right tabular-nums">{r.queued7d}</td>
                  <td className="text-right tabular-nums text-ink-300">{r.suppressed7d}</td>
                  <td className="p-4 text-center">
                    <button
                      role="switch"
                      aria-checked={r.active}
                      aria-label={`${r.name} on`}
                      onClick={() => toggle(r.id, !r.active)}
                      className={`relative h-6 w-11 rounded-full transition ${r.active ? 'bg-ok/70' : 'bg-ink-700'}`}
                    >
                      <span
                        className={`absolute top-0.5 size-5 rounded-full bg-white transition ${r.active ? 'left-5' : 'left-0.5'}`}
                      />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <section aria-label="Outbox" className="space-y-3">
        <h2 className="text-sm text-ink-500">
          Outbox{view === 'journeys' ? ', latest' : ''} ({data.messages.length})
        </h2>
        {data.messages.length === 0 && (
          <p className="glass rounded-[var(--radius-card)] p-5 text-sm text-ink-300">
            No messages yet. Press Run now to see what the journeys would send.
          </p>
        )}
        {(view === 'journeys' ? data.messages.slice(0, 5) : data.messages).map((m) => (
          <article key={m.id} className="glass rounded-[var(--radius-card)] p-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              {m.channel === 'email' ? (
                <Mail className="size-4 text-ink-500" aria-label="Email" />
              ) : (
                <MessageSquare className="size-4 text-ink-500" aria-label="SMS" />
              )}
              <span className="font-medium">{m.guest}</span>
              <span className="text-ink-500">{m.rule ?? 'Manual'}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_STYLE[m.status]}`}>
                {m.status === 'queued' && !data.sendingEnabled ? 'waiting for sender' : m.status}
              </span>
              <span className="ml-auto text-xs text-ink-500">
                {m.status === 'suppressed' ? 'checked' : 'due'}{' '}
                {when.format(new Date(m.status === 'suppressed' ? m.createdAt : m.scheduledFor))}
              </span>
            </div>
            {m.status === 'suppressed' ? (
              <p className="mt-2 text-sm text-ink-300">
                Held back: {SUPPRESS_REASON_TEXT[m.reason ?? ''] ?? m.reason}
              </p>
            ) : (
              <>
                <p className="mt-2 text-sm text-ink-100">{m.body}</p>
                {m.channel === 'sms' && (
                  <p className="mt-1 text-xs text-ink-500">
                    {smsSegments(m.body).length} characters, {smsSegments(m.body).segments} SMS
                  </p>
                )}
              </>
            )}
          </article>
        ))}
      </section>
    </div>
  );
}
