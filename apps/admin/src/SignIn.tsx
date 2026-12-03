import { useEffect, useState, type FormEvent } from 'react';
import { backend } from './backend';

/** Staff sign in with the emailed link (or a one-time code where custom SMTP sends one). Access comes from the staff table, not from this screen. */
export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => backend.onSignedIn(onSignedIn), [onSignedIn]);
  const run = (fn: () => Promise<void>) => (e: FormEvent) => {
    e.preventDefault();
    setError('');
    fn().catch((err: Error) => setError(err.message));
  };
  const input =
    'w-full rounded-xl border border-ink-700 bg-ink-900 px-4 py-3 outline-none focus:border-gold-400';
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <form
        className="glass w-full max-w-sm space-y-4 rounded-[var(--radius-card)] p-6"
        onSubmit={
          sent
            ? run(async () => {
                await backend.verifyCode({ email }, code);
                onSignedIn();
              })
            : run(async () => {
                await backend.sendCode({ email });
                setSent(true);
              })
        }
      >
        <p className="text-xs uppercase tracking-[0.25em] text-gold-400">Finch Club</p>
        <h1 className="text-xl font-semibold">Staff sign in</h1>
        <input
          className={input}
          type="email"
          required
          placeholder="you@pub.co.uk"
          value={email}
          disabled={sent}
          onChange={(e) => setEmail(e.target.value)}
          aria-label="Work email"
        />
        {sent && (
          <p className="text-sm text-ink-300">
            Check your email and tap the sign-in link. If the email shows a 6-digit code instead,
            enter it below.
          </p>
        )}
        {sent && (
          <input
            className={`${input} text-center font-mono tracking-[0.4em]`}
            inputMode="numeric"
            required
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            aria-label="6-digit code"
          />
        )}
        <button className="w-full rounded-full bg-gold-500 py-3 font-medium text-ink-950">
          {sent ? 'Sign in with code' : 'Email me a sign-in link'}
        </button>
        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
