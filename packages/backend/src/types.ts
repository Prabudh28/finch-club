import type { MenuDish } from '@club/demo-data';
import type { RewardProblem } from '@club/core';

export type Contact = { email: string } | { phone: string };

export interface JoinInput {
  firstName: string;
  smsOptIn: boolean;
  emailOptIn: boolean;
  birthday?: { month: number; day: number };
}

export type JoinResult =
  | { status: 'joined'; rewardId: string; code: string; activeFrom: string; expiresAt: string }
  | { status: 'already_member' };

export interface GuestReward {
  id: string;
  offerName: string;
  guestText: string;
  codeHint: string;
  activeFrom: string;
  expiresAt: string;
  redeemedAt: string | null;
}

export interface Membership {
  firstName: string;
  points: number;
  smsOptIn: boolean;
  emailOptIn: boolean;
  rewards: GuestReward[];
}

export interface StaffVenue {
  venueId: string;
  venueName: string;
  role: 'server' | 'supervisor' | 'manager' | 'owner';
}

export interface RewardCheck {
  ok: boolean;
  reason: RewardProblem | null;
  guestFirstName?: string;
  offer?: string;
  guestText?: string;
  ageCheckRequired?: boolean;
  expiresAt?: string;
  redeemedAt?: string | null;
}

export interface RedeemResult {
  ok: boolean;
  reason: RewardProblem | null;
  offer?: string;
  pointsAdded?: number;
  ageCheckRequired?: boolean;
}

export interface DiningTable {
  label: string;
  area: string;
  qrSlug: string;
}

export interface JourneyRule {
  id: string;
  name: string;
  trigger: string;
  timing: Record<string, unknown>;
  channel: 'sms' | 'email' | null;
  priority: number;
  active: boolean;
  queued7d: number;
  suppressed7d: number;
}

export type MessageStatus = 'queued' | 'sent' | 'delivered' | 'failed' | 'suppressed';

export interface OutboxMessage {
  id: string;
  guest: string;
  rule: string | null;
  channel: 'sms' | 'email';
  status: MessageStatus;
  reason: string | null;
  body: string;
  scheduledFor: string;
  createdAt: string;
}

export interface JourneyOverview {
  /** False until an SMS or email provider is connected: queued messages wait in the outbox. */
  sendingEnabled: boolean;
  rules: JourneyRule[];
  messages: OutboxMessage[];
}

/**
 * Everything the apps need from the server. Two implementations share this contract:
 * SupabaseBackend (live) and DemoBackend (offline, in the browser), so the UI never knows which it is using.
 */
export interface Backend {
  readonly mode: 'live' | 'demo';
  readonly venueSlug: string;
  getMenu(): Promise<MenuDish[]>;
  getTables(): Promise<DiningTable[]>;
  logScan(qrSlug: string): Promise<void>;
  sendCode(contact: Contact): Promise<void>;
  verifyCode(contact: Contact, token: string): Promise<void>;
  isSignedIn(): Promise<boolean>;
  /** Calls back when a sign-in completes elsewhere, e.g. the guest tapped the emailed link in another tab. */
  onSignedIn(cb: () => void): () => void;
  signOut(): Promise<void>;
  join(input: JoinInput): Promise<JoinResult>;
  getMembership(): Promise<Membership | null>;
  revealCode(rewardId: string): Promise<string>;
  setConsent(channel: 'sms' | 'email', granted: boolean): Promise<void>;
  deleteMembership(): Promise<void>;
  getStaffVenues(): Promise<StaffVenue[]>;
  checkReward(venueId: string, code: string): Promise<RewardCheck>;
  redeemReward(venueId: string, code: string): Promise<RedeemResult>;
  getJourneys(venueId: string): Promise<JourneyOverview>;
  setJourneyActive(ruleId: string, active: boolean): Promise<void>;
  runJourneysNow(venueId: string): Promise<{ queued: number; suppressed: number }>;
}
