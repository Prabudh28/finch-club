import type { DiningTable } from '@club/backend';
import { QrCode } from '@club/ui/qr';
import { Printer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { backend } from './backend';

/** Guest app address the QR codes point to. Defaults to the sibling /guest/ folder on the same site. */
const guestUrl = import.meta.env.VITE_GUEST_URL ?? new URL('../guest/', location.href).href;

export function Tables() {
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [area, setArea] = useState('all');
  useEffect(() => {
    backend
      .getTables()
      .then(setTables)
      .catch(() => setTables([]));
  }, []);
  const areas = useMemo(() => ['all', ...new Set(tables.map((t) => t.area))], [tables]);
  const shown = tables.filter((t) => area === 'all' || t.area === area);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {areas.map((a) => (
          <button
            key={a}
            onClick={() => setArea(a)}
            aria-pressed={area === a}
            className={`rounded-full px-4 py-2 text-sm capitalize ${area === a ? 'bg-gold-500 text-ink-950' : 'glass text-ink-300'}`}
          >
            {a}
          </button>
        ))}
        <button
          onClick={() => window.print()}
          className="ml-auto flex items-center gap-2 rounded-full border border-ink-700 px-4 py-2 text-sm text-ink-300"
        >
          <Printer className="size-4" /> Print {shown.length} cards
        </button>
      </div>
      <p className="text-xs text-ink-500 print:hidden">
        Each card opens the menu for that table: {guestUrl}?t=…
      </p>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 print:grid-cols-3 print:gap-6">
        {shown.map((t) => (
          <figure
            key={t.qrSlug}
            className="glass flex break-inside-avoid flex-col items-center gap-2 rounded-[var(--radius-card)] p-4 text-center print:border print:border-black print:bg-white print:text-black"
          >
            <QrCode
              value={`${guestUrl}?t=${t.qrSlug}`}
              size={140}
              label={`QR code for table ${t.label}`}
            />
            <figcaption>
              <p className="text-lg font-semibold">Table {t.label.replace(/^T/, '')}</p>
              <p className="text-xs text-ink-500 print:text-black">
                Scan for the menu and allergens
              </p>
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
