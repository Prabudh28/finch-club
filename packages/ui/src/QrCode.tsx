import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

/** Renders text as an inline SVG QR code (medium error correction, works on printed table cards). */
export function QrCode({
  value,
  size = 192,
  label,
}: {
  value: string;
  size?: number;
  label: string;
}) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let live = true;
    QRCode.toString(value, {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 1,
      color: { dark: '#0b0c0f', light: '#ffffff' },
    })
      .then((s) => live && setSvg(s))
      .catch(() => live && setSvg(''));
    return () => {
      live = false;
    };
  }, [value]);
  return (
    <div
      role="img"
      aria-label={label}
      style={{ width: size, height: size }}
      className="overflow-hidden rounded-xl bg-white p-2 [&>svg]:h-full [&>svg]:w-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
