import { formatCode } from '@club/core';
import { QrCode } from '@club/ui/qr';

const dateFmt = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

/** What the guest shows at the bar: a QR the staff screen can scan, plus the code to read aloud. */
export function RewardPass({
  offerName,
  code,
  activeFrom,
  expiresAt,
}: {
  offerName: string;
  code: string;
  activeFrom: string;
  expiresAt: string;
}) {
  const startsLater = new Date(activeFrom) > new Date();
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-gold-500/40 bg-gold-500/5 p-5 text-center">
      <p className="text-xs uppercase tracking-[0.25em] text-gold-400">{offerName}</p>
      <QrCode value={code} size={176} label={`Reward code ${formatCode(code)}`} />
      <p className="font-mono text-2xl tracking-[0.2em]">{formatCode(code)}</p>
      <p className="text-sm text-ink-300">
        {startsLater
          ? `Valid from ${dateFmt.format(new Date(activeFrom))} until ${dateFmt.format(new Date(expiresAt))}`
          : `Valid until ${dateFmt.format(new Date(expiresAt))}`}
      </p>
      <p className="text-xs text-ink-500">Show this at the bar. Each code works once.</p>
    </div>
  );
}
