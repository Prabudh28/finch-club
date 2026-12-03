import { describe, expect, it } from 'vitest';
import { DEMO_OTP, DEMO_VENUE_ID, DemoBackend, memoryStore } from '../src';

const make = (now = new Date('2026-12-03T12:00:00Z')) =>
  new DemoBackend(memoryStore(), () => now, 0);

describe('DemoBackend', () => {
  it('runs the whole journey: code, join, check, redeem, re-redeem', async () => {
    const b = make();
    const contact = { email: 'mary@example.com' };
    await b.sendCode(contact);
    await expect(b.verifyCode(contact, '000000')).rejects.toThrow(DEMO_OTP);
    await b.verifyCode(contact, DEMO_OTP);
    const joined = await b.join({ firstName: ' Mary ', smsOptIn: true, emailOptIn: true });
    expect(joined.status).toBe('joined');
    if (joined.status !== 'joined') return;

    const m = await b.getMembership();
    expect(m).toMatchObject({ firstName: 'Mary', smsOptIn: false, emailOptIn: true });
    expect(m!.rewards[0]!.codeHint).toBe(joined.code.slice(-3));

    expect(await b.join({ firstName: 'Mary', smsOptIn: false, emailOptIn: false })).toEqual({
      status: 'already_member',
    });

    const check = await b.checkReward(DEMO_VENUE_ID, joined.code.toLowerCase());
    expect(check).toMatchObject({ ok: true, guestFirstName: 'Mary', offer: 'Welcome starter' });
    expect(await b.redeemReward(DEMO_VENUE_ID, joined.code)).toMatchObject({
      ok: true,
      pointsAdded: 10,
    });
    expect(await b.redeemReward(DEMO_VENUE_ID, joined.code)).toMatchObject({
      ok: false,
      reason: 'already_redeemed',
    });
    expect((await b.getMembership())!.points).toBe(10);
  });

  it('cannot join without verifying a code', async () => {
    await expect(
      make().join({ firstName: 'Tom', smsOptIn: false, emailOptIn: false }),
    ).rejects.toThrow('one-time code');
  });

  it('revealing a code kills the previous one', async () => {
    const b = make();
    await b.sendCode({ phone: '+447700900123' });
    await b.verifyCode({ phone: '+447700900123' }, DEMO_OTP);
    const j = await b.join({ firstName: 'Ava', smsOptIn: true, emailOptIn: false });
    if (j.status !== 'joined') throw new Error('expected join');
    expect((await b.getMembership())!.smsOptIn).toBe(true);
    const fresh = await b.revealCode(j.rewardId);
    expect((await b.checkReward(DEMO_VENUE_ID, j.code)).reason).toBe('not_found');
    expect((await b.checkReward(DEMO_VENUE_ID, fresh)).ok).toBe(true);
  });

  it('records consent changes and supports deletion', async () => {
    const b = make();
    await b.sendCode({ email: 'x@example.com' });
    await b.verifyCode({ email: 'x@example.com' }, DEMO_OTP);
    await b.join({ firstName: 'X', smsOptIn: false, emailOptIn: true });
    await b.setConsent('email', false);
    expect((await b.getMembership())!.emailOptIn).toBe(false);
    await b.deleteMembership();
    expect(await b.getMembership()).toBeNull();
  });

  it('refuses expired rewards and codes from another venue', async () => {
    const start = new Date('2026-12-03T12:00:00Z');
    let now = start;
    const b = new DemoBackend(memoryStore(), () => now, 0);
    await b.sendCode({ email: 'e@example.com' });
    await b.verifyCode({ email: 'e@example.com' }, DEMO_OTP);
    const j = await b.join({ firstName: 'E', smsOptIn: false, emailOptIn: false });
    if (j.status !== 'joined') throw new Error('expected join');
    expect((await b.checkReward('another-venue', j.code)).reason).toBe('not_found');
    now = new Date(start.getTime() + 15 * 864e5);
    expect((await b.checkReward(DEMO_VENUE_ID, j.code)).reason).toBe('expired');
  });

  it('plays journeys through the guard rails, once per event', async () => {
    const b = make();
    expect(await b.runJourneysNow()).toEqual({ queued: 3, suppressed: 2 });
    const o = await b.getJourneys();
    expect(o.sendingEnabled).toBe(false);
    const mary = o.messages.find((m) => m.guest === 'Mary')!;
    expect(mary).toMatchObject({ status: 'suppressed', reason: 'no_consent', body: '' });
    expect(o.messages.find((m) => m.guest === 'Cara')).toMatchObject({ reason: 'weekly_cap' });
    expect(o.messages.find((m) => m.guest === 'Ann')!.body).toMatch(
      /^Happy almost-birthday, Ann\./,
    );
    expect(await b.runJourneysNow()).toEqual({ queued: 0, suppressed: 0 });
  });

  it('holds messages during quiet hours and skips journeys that are off', async () => {
    const b = make(new Date('2026-12-03T22:30:00Z'));
    await b.setJourneyActive('j-birthday', false);
    expect(await b.runJourneysNow()).toEqual({ queued: 2, suppressed: 1 });
    const o = await b.getJourneys();
    expect(o.rules.find((r) => r.id === 'j-birthday')!.active).toBe(false);
    expect(o.messages.find((m) => m.guest === 'Eve')!.scheduledFor).toBe(
      '2026-12-04T09:00:00.000Z',
    );
  });
});
