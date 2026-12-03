import type { RedeemResult, RewardCheck } from '@club/backend';
import { formatCode, normaliseCode, REWARD_PROBLEM_TEXT } from '@club/core';
import { Camera, CheckCircle2, XCircle } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { backend } from './backend';

const dateFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

/** Built for a phone behind the bar: scan or type, check what it is, then confirm. Two taps, no guest data browsing. */
export function Redeem({ venueId }: { venueId: string }) {
  const [code, setCode] = useState('');
  const [check, setCheck] = useState<RewardCheck | null>(null);
  const [done, setDone] = useState<RedeemResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [scanning, setScanning] = useState(false);
  const canScan = typeof BarcodeDetector !== 'undefined' && !!navigator.mediaDevices;

  const reset = () => {
    setCode('');
    setCheck(null);
    setDone(null);
    setError('');
  };
  const runCheck = async (value: string) => {
    setBusy(true);
    setError('');
    setDone(null);
    try {
      setCheck(await backend.checkReward(venueId, value));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    runCheck(code);
  };
  const redeem = async () => {
    setBusy(true);
    setError('');
    try {
      setDone(await backend.redeemReward(venueId, code));
      setCheck(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-4">
      {backend.mode === 'demo' && (
        <p className="rounded-xl bg-gold-500/10 p-3 text-xs text-gold-300">
          Demo mode: join in the guest app on this device, then enter the code shown there.
        </p>
      )}
      <form onSubmit={submit} className="glass space-y-3 rounded-[var(--radius-card)] p-5">
        <label className="block text-sm text-ink-300" htmlFor="code">
          Reward code
        </label>
        <input
          id="code"
          autoFocus
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={formatCode(code)}
          onChange={(e) => {
            setCode(normaliseCode(e.target.value).slice(0, 8));
            setCheck(null);
            setDone(null);
          }}
          placeholder="XXXX XXXX"
          className="w-full rounded-xl border border-ink-700 bg-ink-900 px-4 py-4 text-center font-mono text-3xl tracking-[0.3em] outline-none focus:border-gold-400"
        />
        <div className="flex gap-2">
          <button
            disabled={busy || code.length !== 8}
            className="flex-1 rounded-full bg-gold-500 py-3 font-medium text-ink-950 disabled:opacity-50"
          >
            {busy && !check ? 'Checking…' : 'Check code'}
          </button>
          {canScan && (
            <button
              type="button"
              onClick={() => setScanning((v) => !v)}
              aria-pressed={scanning}
              aria-label="Scan QR code"
              className="rounded-full border border-ink-700 px-4 text-ink-300"
            >
              <Camera className="size-5" />
            </button>
          )}
        </div>
        {scanning && (
          <Scanner
            onCode={(v) => {
              const c = normaliseCode(v).slice(0, 8);
              setCode(c);
              setScanning(false);
              runCheck(c);
            }}
          />
        )}
      </form>

      {check && (
        <div
          className={`glass space-y-3 rounded-[var(--radius-card)] p-5 ${check.ok ? 'border-ok/40' : 'border-bad/40'}`}
          aria-live="polite"
        >
          {check.reason === 'not_found' ? (
            <p className="flex items-center gap-2 text-bad">
              <XCircle className="size-5" /> {REWARD_PROBLEM_TEXT.not_found}
            </p>
          ) : (
            <>
              <p className="text-xs uppercase tracking-widest text-ink-500">
                For {check.guestFirstName}
              </p>
              <p className="text-xl font-semibold">{check.offer}</p>
              <p className="text-ink-300">{check.guestText}</p>
              {check.ageCheckRequired && (
                <p className="rounded-lg bg-warn/10 p-2 text-sm text-warn">
                  Alcohol reward: check ID if the guest looks under 25.
                </p>
              )}
              {check.ok ? (
                <button
                  onClick={redeem}
                  disabled={busy}
                  className="w-full rounded-full bg-ok/80 py-3 font-medium text-ink-950 disabled:opacity-50"
                >
                  {busy ? 'Redeeming…' : 'Redeem now'}
                </button>
              ) : (
                <p className="flex items-center gap-2 text-bad">
                  <XCircle className="size-5" />
                  {REWARD_PROBLEM_TEXT[check.reason!]}
                  {check.redeemedAt ? ` (${dateFmt.format(new Date(check.redeemedAt))})` : ''}
                </p>
              )}
            </>
          )}
        </div>
      )}

      {done && (
        <div
          className="glass space-y-3 rounded-[var(--radius-card)] p-5 text-center"
          aria-live="assertive"
        >
          {done.ok ? (
            <>
              <CheckCircle2 className="mx-auto size-10 text-ok" />
              <p className="text-xl font-semibold">Redeemed: {done.offer}</p>
              <p className="text-sm text-ink-300">+{done.pointsAdded} points added to the guest.</p>
            </>
          ) : (
            <p className="text-bad">
              {done.reason ? REWARD_PROBLEM_TEXT[done.reason] : 'Could not redeem.'}
            </p>
          )}
          <button
            onClick={reset}
            className="w-full rounded-full border border-ink-700 py-3 text-sm text-ink-300"
          >
            Next guest
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-bad/10 p-3 text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}

function Scanner({ onCode }: { onCode: (value: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    let stream: MediaStream | undefined;
    let stop = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const detector = new BarcodeDetector!({ formats: ['qr_code'] });
        while (!stop) {
          const found = await detector.detect(video.current);
          if (found[0]?.rawValue) {
            onCode(found[0].rawValue);
            break;
          }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch {
        setProblem('Camera not available. Type the code instead.');
      }
    })();
    return () => {
      stop = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onCode]);
  return problem ? (
    <p className="text-sm text-warn">{problem}</p>
  ) : (
    <video
      ref={video}
      muted
      playsInline
      className="w-full rounded-xl"
      aria-label="Camera preview"
    />
  );
}
