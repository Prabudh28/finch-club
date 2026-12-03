/** Message templates with {merge_fields}, edited by the manager in the console. */
const FIELD = /\{([a-z_]+)\}/g;

export function templateFields(body: string): string[] {
  return [...new Set([...body.matchAll(FIELD)].map((m) => m[1]!))];
}

export class MissingFieldError extends Error {
  constructor(public readonly fields: string[]) {
    super(`Missing merge fields: ${fields.join(', ')}`);
  }
}

export function renderTemplate(body: string, values: Record<string, string | number>): string {
  const missing = templateFields(body).filter((f) => values[f] === undefined || values[f] === '');
  if (missing.length) throw new MissingFieldError(missing);
  return body.replace(FIELD, (_, f: string) => String(values[f]));
}

// GSM-7 basic set plus the extension table (which costs two characters each).
const GSM7 = new Set(
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà',
);
const GSM7_EXT = new Set('^{}\\[~]|€');

/** SMS cost preview for the console: encoding, length and number of billable segments. */
export function smsSegments(text: string): {
  encoding: 'GSM-7' | 'UCS-2';
  length: number;
  segments: number;
} {
  const chars = [...text];
  const gsm = chars.every((c) => GSM7.has(c) || GSM7_EXT.has(c));
  if (gsm) {
    const length = chars.reduce((n, c) => n + (GSM7_EXT.has(c) ? 2 : 1), 0);
    return { encoding: 'GSM-7', length, segments: length <= 160 ? 1 : Math.ceil(length / 153) };
  }
  const length = text.length; // UTF-16 code units
  return { encoding: 'UCS-2', length, segments: length <= 70 ? 1 : Math.ceil(length / 67) };
}

/** PECR: every marketing SMS must offer a free, simple opt-out. */
export function hasOptOut(body: string, channel: 'sms' | 'email'): boolean {
  return channel === 'sms' ? /\bSTOP\b/.test(body) : /\{unsubscribe_link\}/.test(body);
}
