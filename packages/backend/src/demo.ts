import { generateCode, normaliseCode, rewardProblem } from '@club/core';
import { DEMO_DISHES, DEMO_OFFERS, DEMO_TABLES, DEMO_VENUE } from '@club/demo-data';
import type {
  Backend,
  Contact,
  JoinInput,
  JoinResult,
  Membership,
  RedeemResult,
  RewardCheck,
  StaffVenue,
} from './types';

/** The one-time code that works in demo mode. Shown on screen, because no SMS or email is sent. */
export const DEMO_OTP = '123456';
export const DEMO_VENUE_ID = '00000000-0000-4000-8000-000000000001';

interface StoredReward {
  id: string;
  offerKey: string;
  codeHash: string;
  codeHint: string;
  activeFrom: string;
  expiresAt: string;
  redeemedAt: string | null;
}
interface DemoState {
  pending: Contact | null;
  signedIn: Contact | null;
  guest: null | {
    firstName: string;
    points: number;
    contact: Contact;
    consents: { channel: 'sms' | 'email'; granted: boolean; wording: string; at: string }[];
    rewards: StoredReward[];
  };
  scans: number;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const memoryStore = (): KeyValueStore => {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
};

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Offline backend for the portfolio demo. Runs entirely in the browser with localStorage, applies the same
 * rules as the database (one welcome reward, hashed codes, single use, validity checks) and shares state
 * between the guest app and the staff screen on the same device.
 * Differences from live, shown in the UI: the one-time code is always 123456, and rewards start immediately.
 */
export class DemoBackend implements Backend {
  readonly mode = 'demo' as const;
  readonly venueSlug = DEMO_VENUE.slug;
  private key = 'finch-demo-state-v1';

  constructor(
    private store: KeyValueStore,
    private now: () => Date = () => new Date(),
    private latencyMs = 250,
  ) {}

  private load(): DemoState {
    const raw = this.store.getItem(this.key);
    return raw
      ? (JSON.parse(raw) as DemoState)
      : { pending: null, signedIn: null, guest: null, scans: 0 };
  }
  private save(s: DemoState) {
    this.store.setItem(this.key, JSON.stringify(s));
  }
  private async tick() {
    if (this.latencyMs) await delay(this.latencyMs);
  }

  async getMenu() {
    return DEMO_DISHES;
  }
  async getTables() {
    return DEMO_TABLES;
  }
  async logScan() {
    const s = this.load();
    s.scans++;
    this.save(s);
  }

  async sendCode(contact: Contact) {
    await this.tick();
    const s = this.load();
    s.pending = contact;
    this.save(s);
  }

  async verifyCode(contact: Contact, token: string) {
    await this.tick();
    const s = this.load();
    if (!s.pending || JSON.stringify(s.pending) !== JSON.stringify(contact))
      throw new Error('Please request a new code.');
    if (token.trim() !== DEMO_OTP)
      throw new Error(`That code is not right. In demo mode the code is ${DEMO_OTP}.`);
    s.pending = null;
    s.signedIn = contact;
    this.save(s);
  }

  async isSignedIn() {
    return !!this.load().signedIn;
  }
  onSignedIn() {
    return () => undefined;
  }
  async signOut() {
    const s = this.load();
    s.signedIn = null;
    this.save(s);
  }

  async join(input: JoinInput): Promise<JoinResult> {
    await this.tick();
    const s = this.load();
    if (!s.signedIn) throw new Error('Sign in with a one-time code first');
    const firstName = input.firstName.trim();
    if (!firstName || firstName.length > 60) throw new Error('Please enter a first name');
    if (s.guest) return { status: 'already_member' };
    const hasPhone = 'phone' in s.signedIn;
    const at = this.now().toISOString();
    const offer = DEMO_OFFERS.find((o) => o.key === 'welcome')!;
    const code = generateCode();
    const activeFrom = this.now();
    const expiresAt = new Date(activeFrom.getTime() + offer.validDays * 864e5);
    const reward: StoredReward = {
      id: crypto.randomUUID(),
      offerKey: offer.key,
      codeHash: await sha256(code),
      codeHint: code.slice(-3),
      activeFrom: activeFrom.toISOString(),
      expiresAt: expiresAt.toISOString(),
      redeemedAt: null,
    };
    s.guest = {
      firstName,
      points: 0,
      contact: s.signedIn,
      rewards: [reward],
      consents: [
        {
          channel: 'sms',
          granted: input.smsOptIn && hasPhone,
          wording: `Text me offers and news from ${DEMO_VENUE.name}. Reply STOP to opt out at any time.`,
          at,
        },
        {
          channel: 'email',
          granted: input.emailOptIn && !hasPhone,
          wording: `Email me offers and news from ${DEMO_VENUE.name}. Unsubscribe at any time.`,
          at,
        },
      ],
    };
    this.save(s);
    return {
      status: 'joined',
      rewardId: reward.id,
      code,
      activeFrom: reward.activeFrom,
      expiresAt: reward.expiresAt,
    };
  }

  async getMembership(): Promise<Membership | null> {
    const s = this.load();
    if (!s.signedIn || !s.guest) return null;
    const latest = (c: 'sms' | 'email') =>
      [...s.guest!.consents].reverse().find((x) => x.channel === c)?.granted ?? false;
    return {
      firstName: s.guest.firstName,
      points: s.guest.points,
      smsOptIn: latest('sms'),
      emailOptIn: latest('email'),
      rewards: s.guest.rewards.map((r) => {
        const o = DEMO_OFFERS.find((x) => x.key === r.offerKey)!;
        return {
          id: r.id,
          offerName: o.name,
          guestText: o.text,
          codeHint: r.codeHint,
          activeFrom: r.activeFrom,
          expiresAt: r.expiresAt,
          redeemedAt: r.redeemedAt,
        };
      }),
    };
  }

  async revealCode(rewardId: string) {
    await this.tick();
    const s = this.load();
    const r = s.signedIn ? s.guest?.rewards.find((x) => x.id === rewardId) : undefined;
    if (!r) throw new Error('Reward not found');
    if (r.redeemedAt || this.now() >= new Date(r.expiresAt))
      throw new Error('This reward can no longer be used');
    const code = generateCode();
    r.codeHash = await sha256(code);
    r.codeHint = code.slice(-3);
    this.save(s);
    return code;
  }

  async setConsent(channel: 'sms' | 'email', granted: boolean) {
    const s = this.load();
    if (!s.guest) throw new Error('Not a member');
    const prev = [...s.guest.consents].reverse().find((x) => x.channel === channel)!;
    s.guest.consents.push({
      channel,
      granted,
      wording: prev.wording,
      at: this.now().toISOString(),
    });
    this.save(s);
  }

  async deleteMembership() {
    const s = this.load();
    s.guest = null;
    s.signedIn = null;
    this.save(s);
  }

  async getStaffVenues(): Promise<StaffVenue[]> {
    return [{ venueId: DEMO_VENUE_ID, venueName: DEMO_VENUE.name, role: 'manager' }];
  }

  private async find(code: string) {
    const s = this.load();
    const hash = await sha256(normaliseCode(code));
    const reward = s.guest?.rewards.find((r) => r.codeHash === hash) ?? null;
    const offer = reward ? DEMO_OFFERS.find((o) => o.key === reward.offerKey)! : null;
    const problem = rewardProblem(
      reward && offer
        ? {
            activeFrom: new Date(reward.activeFrom),
            expiresAt: new Date(reward.expiresAt),
            redeemedAt: reward.redeemedAt ? new Date(reward.redeemedAt) : null,
            validWeekdays: offer.validWeekdays,
          }
        : null,
      this.now(),
      DEMO_VENUE.timezone,
    );
    return { s, reward, offer, problem };
  }

  async checkReward(venueId: string, code: string): Promise<RewardCheck> {
    await this.tick();
    if (venueId !== DEMO_VENUE_ID) return { ok: false, reason: 'not_found' };
    const { s, reward, offer, problem } = await this.find(code);
    if (!reward || !offer) return { ok: false, reason: 'not_found' };
    return {
      ok: !problem,
      reason: problem,
      guestFirstName: s.guest!.firstName,
      offer: offer.name,
      guestText: offer.text,
      ageCheckRequired: false,
      expiresAt: reward.expiresAt,
      redeemedAt: reward.redeemedAt,
    };
  }

  async redeemReward(venueId: string, code: string): Promise<RedeemResult> {
    await this.tick();
    if (venueId !== DEMO_VENUE_ID) return { ok: false, reason: 'not_found' };
    const { s, reward, offer, problem } = await this.find(code);
    if (problem || !reward || !offer) return { ok: false, reason: problem };
    reward.redeemedAt = this.now().toISOString();
    s.guest!.points += 10;
    this.save(s);
    return { ok: true, reason: null, offer: offer.name, pointsAdded: 10, ageCheckRequired: false };
  }
}
