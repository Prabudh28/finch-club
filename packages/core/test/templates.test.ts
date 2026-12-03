import { describe, expect, it } from 'vitest';
import { hasOptOut, MissingFieldError, renderTemplate, smsSegments, templateFields } from '../src';

describe('templates', () => {
  const body = 'Hi {first_name}, your starter ends {expiry_day}. Reply STOP to opt out';
  it('lists and fills merge fields', () => {
    expect(templateFields(body)).toEqual(['first_name', 'expiry_day']);
    expect(renderTemplate(body, { first_name: 'Mary', expiry_day: 'Tuesday' })).toBe(
      'Hi Mary, your starter ends Tuesday. Reply STOP to opt out',
    );
  });
  it('refuses to send with a missing field rather than "Hi ,"', () => {
    expect(() => renderTemplate(body, { first_name: 'Mary' })).toThrow(MissingFieldError);
  });
  it('checks the opt-out wording', () => {
    expect(hasOptOut(body, 'sms')).toBe(true);
    expect(hasOptOut('Hi {first_name}', 'sms')).toBe(false);
    expect(hasOptOut('Bye {unsubscribe_link}', 'email')).toBe(true);
  });
});

describe('smsSegments', () => {
  it('counts GSM-7 messages', () => {
    expect(smsSegments('a'.repeat(160))).toMatchObject({ encoding: 'GSM-7', segments: 1 });
    expect(smsSegments('a'.repeat(161))).toMatchObject({ segments: 2 });
    expect(smsSegments('£€')).toMatchObject({ length: 3 });
  });
  it('switches to UCS-2 for emoji, which shrinks the segment size', () => {
    expect(smsSegments('Cheers 🍺')).toMatchObject({ encoding: 'UCS-2', segments: 1 });
    expect(smsSegments('🍺'.repeat(40))).toMatchObject({ encoding: 'UCS-2', segments: 2 });
  });
});
