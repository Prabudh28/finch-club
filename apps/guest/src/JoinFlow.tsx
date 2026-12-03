import { DEMO_OTP, type Contact, type JoinResult } from '@club/backend';
import { DEMO_VENUE } from '@club/demo-data';
import { useEffect, useState, type FormEvent } from 'react';
import { backend } from './backend';
import { RewardPass } from './RewardPass';
import { ghostBtn, inputCls, primaryBtn } from './Sheet';

type Step = 'contact' | 'code' | 'details' | 'done';

// Phone codes need an SMS provider configured in Supabase Auth; email codes work on the free tier.
const phoneEnabled =
  import.meta.env.VITE_PHONE_SIGNIN === 'true' || !import.meta.env.VITE_SUPABASE_URL;

const toE164 = (raw: string) => {
  const d = raw.replace(/[^\d+]/g, '');
  if (d.startsWith('+')) return d;
  if (d.startsWith('07')) return `+44${d.slice(1)}`;
  if (d.startsWith('44')) return `+${d}`;
  return d;
};

/**
 * Join in about 20 seconds: verify a phone or email with a one-time code, then a first name and two
 * separate, unticked consent boxes. The welcome reward does not depend on either box.
 */
export function JoinFlow({
  onJoined,
  start = 'contact',
}: {
  onJoined: () => void;
  /** 'details' when the guest arrives back from the emailed sign-in link already verified. */
  start?: Step;
}) {
  const [step, setStep] = useState<Step>(start);
  const [via, setVia] = useState<'email' | 'phone'>('email');
  const [value, setValue] = useState('');
  const [otp, setOtp] = useState('');
  const [name, setName] = useState('');
  const [sms, setSms] = useState(false);
  const [email, setEmail] = useState(false);
  const [bday, setBday] = useState({ day: '', month: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<JoinResult | null>(null);

  const contact: Contact =
    via === 'email' ? { email: value.trim().toLowerCase() } : { phone: toE164(value) };
  // Tapping the emailed link in another tab signs this one in too: move straight on to the details.
  useEffect(() => backend.onSignedIn(() => setStep((s) => (s === 'code' ? 'details' : s))), []);
  const viaLink = backend.mode === 'live' && 'email' in contact;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const submitContact = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      await backend.sendCode(contact);
      setStep('code');
    });
  };
  const submitCode = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      await backend.verifyCode(contact, otp);
      setStep('details');
    });
  };
  const submitDetails = (e: FormEvent) => {
    e.preventDefault();
    const day = Number(bday.day),
      month = Number(bday.month);
    const birthday = day && month ? { day, month } : undefined;
    run(async () => {
      const r = await backend.join({ firstName: name, smsOptIn: sms, emailOptIn: email, birthday });
      setResult(r);
      setStep('done');
      onJoined();
    });
  };

  return (
    <div className="space-y-4 text-sm">
      {backend.mode === 'demo' && step !== 'done' && (
        <p className="rounded-xl bg-gold-500/10 p-3 text-xs text-gold-300">
          Demo mode: no message is sent. Use any details and the code {DEMO_OTP}.
        </p>
      )}

      {step === 'contact' && (
        <form onSubmit={submitContact} className="space-y-4">
          <p className="text-ink-300">
            Your next starter is on us. We just need to check it's really you.
          </p>
          <div role="radiogroup" aria-label="Contact method" className="grid grid-cols-2 gap-2">
            {(phoneEnabled ? (['email', 'phone'] as const) : (['email'] as const)).map((v) => (
              <button
                type="button"
                role="radio"
                aria-checked={via === v}
                key={v}
                onClick={() => {
                  setVia(v);
                  setValue('');
                }}
                className={`rounded-full py-2 ${via === v ? 'bg-gold-500 text-ink-950' : 'border border-ink-700 text-ink-300'}`}
              >
                {v === 'email' ? 'Email' : 'Mobile'}
              </button>
            ))}
          </div>
          <label className="block space-y-1">
            <span className="text-ink-300">
              {via === 'email' ? 'Email address' : 'Mobile number'}
            </span>
            <input
              required
              autoFocus
              className={inputCls}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              type={via === 'email' ? 'email' : 'tel'}
              autoComplete={via === 'email' ? 'email' : 'tel'}
              placeholder={via === 'email' ? 'you@example.com' : '07700 900123'}
            />
          </label>
          <button className={primaryBtn} disabled={busy || !value}>
            {busy ? 'Sending…' : 'Send me a code'}
          </button>
        </form>
      )}

      {step === 'code' && (
        <form onSubmit={submitCode} className="space-y-4">
          <p className="text-ink-300">
            {viaLink ? (
              <>
                We emailed a sign-in link to {contact.email}. Tap it to carry on. If the email shows
                a 6-digit code instead, enter it here.
              </>
            ) : (
              <>We sent a 6-digit code to {'email' in contact ? contact.email : contact.phone}.</>
            )}
          </p>
          <input
            required
            autoFocus={!viaLink}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            aria-label="6-digit code"
            className={`${inputCls} text-center font-mono text-2xl tracking-[0.5em]`}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
          />
          <button className={primaryBtn} disabled={busy || otp.length !== 6}>
            {busy ? 'Checking…' : 'Confirm'}
          </button>
          <button
            type="button"
            className={ghostBtn}
            onClick={() => {
              setStep('contact');
              setOtp('');
            }}
          >
            Use a different {via === 'email' ? 'email' : 'number'}
          </button>
        </form>
      )}

      {step === 'details' && (
        <form onSubmit={submitDetails} className="space-y-4">
          <label className="block space-y-1">
            <span className="text-ink-300">First name</span>
            <input
              required
              autoFocus
              maxLength={60}
              autoComplete="given-name"
              className={inputCls}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <fieldset className="space-y-1">
            <legend className="text-ink-300">Birthday treat (optional, day and month only)</legend>
            <div className="grid grid-cols-2 gap-2">
              <input
                aria-label="Birthday day"
                inputMode="numeric"
                placeholder="Day"
                maxLength={2}
                className={inputCls}
                value={bday.day}
                onChange={(e) => setBday({ ...bday, day: e.target.value.replace(/\D/g, '') })}
              />
              <select
                aria-label="Birthday month"
                className={inputCls}
                value={bday.month}
                onChange={(e) => setBday({ ...bday, month: e.target.value })}
              >
                <option value="">Month</option>
                {[
                  'Jan',
                  'Feb',
                  'Mar',
                  'Apr',
                  'May',
                  'Jun',
                  'Jul',
                  'Aug',
                  'Sep',
                  'Oct',
                  'Nov',
                  'Dec',
                ].map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </fieldset>
          <fieldset className="space-y-3 rounded-xl border border-ink-700 p-4">
            <legend className="px-1 text-ink-300">Offers (optional)</legend>
            <label className={`flex gap-3 ${via !== 'phone' ? 'opacity-50' : ''}`}>
              <input
                type="checkbox"
                className="mt-1 size-4 accent-gold-500"
                checked={sms}
                disabled={via !== 'phone'}
                onChange={(e) => setSms(e.target.checked)}
              />
              <span>
                Text me offers and news from {DEMO_VENUE.name}. Reply STOP to opt out at any time.
                {via !== 'phone' && ' (Needs a verified mobile.)'}
              </span>
            </label>
            <label className={`flex gap-3 ${via !== 'email' ? 'opacity-50' : ''}`}>
              <input
                type="checkbox"
                className="mt-1 size-4 accent-gold-500"
                checked={email}
                disabled={via !== 'email'}
                onChange={(e) => setEmail(e.target.checked)}
              />
              <span>
                Email me offers and news from {DEMO_VENUE.name}. Unsubscribe at any time.
                {via !== 'email' && ' (Needs a verified email.)'}
              </span>
            </label>
            <p className="text-xs text-ink-500">
              Your free starter doesn't depend on these. We never share your details.
            </p>
          </fieldset>
          <button className={primaryBtn} disabled={busy || !name.trim()}>
            {busy ? 'Joining…' : 'Join and get my starter'}
          </button>
        </form>
      )}

      {step === 'done' && result?.status === 'joined' && (
        <div className="space-y-4">
          <p className="text-ink-300">
            Welcome to the Finch Club, {name.trim()}.
            {backend.mode === 'demo'
              ? ' In demo mode it works straight away; in the live pub it starts tomorrow.'
              : ' It starts tomorrow, so come back soon.'}
          </p>
          <RewardPass
            offerName="Welcome starter"
            code={result.code}
            activeFrom={result.activeFrom}
            expiresAt={result.expiresAt}
          />
          <p className="text-xs text-ink-500">Lost it? Open My rewards to get a fresh code.</p>
        </div>
      )}
      {step === 'done' && result?.status === 'already_member' && (
        <p className="text-ink-300">
          You're already a member. Open My rewards to see your rewards.
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-bad/10 p-3 text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
