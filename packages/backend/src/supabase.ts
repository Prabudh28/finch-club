import { ALLERGENS, normaliseCode, type Allergen, type Presence } from '@club/core';
import type { MenuDish } from '@club/demo-data';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  Backend,
  Contact,
  JoinInput,
  JourneyOverview,
  JoinResult,
  Membership,
  RedeemResult,
  RewardCheck,
  StaffVenue,
} from './types';

const consentWording = (venue: string, channel: 'sms' | 'email') =>
  channel === 'sms'
    ? `Text me offers and news from ${venue}. Reply STOP to opt out at any time.`
    : `Email me offers and news from ${venue}. Unsubscribe at any time.`;

function must<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

export class SupabaseBackend implements Backend {
  readonly mode = 'live' as const;
  private db: SupabaseClient;
  private venueIdCache: Promise<string> | null = null;

  constructor(
    url: string,
    anonKey: string,
    readonly venueSlug: string,
  ) {
    this.db = createClient(url, anonKey, {
      auth: { persistSession: true, storageKey: `finch-${venueSlug}` },
    });
  }

  // Looked up once, but a failed lookup is not cached, so the next call retries.
  private get venueId(): Promise<string> {
    this.venueIdCache ??= Promise.resolve(
      this.db.from('venues').select('id').eq('slug', this.venueSlug).single(),
    )
      .then((r) => (must(r) as { id: string }).id)
      .catch((e: unknown) => {
        this.venueIdCache = null;
        throw e;
      });
    return this.venueIdCache;
  }

  async getMenu(): Promise<MenuDish[]> {
    const venueId = await this.venueId;
    const rows = must(
      await this.db
        .from('menu_items')
        .select(
          'id, name, description, price_pence, section, tags, dietary, sort, is_available, allergens_approved_at, menus!inner(name, sort, active), allergen_declarations(allergen, presence, note)',
        )
        .eq('venue_id', venueId)
        .eq('is_available', true)
        .eq('menus.active', true)
        .order('sort'),
    ) as unknown as Array<{
      id: string;
      name: string;
      description: string;
      price_pence: number;
      section: string;
      tags: string[];
      dietary: string[];
      allergens_approved_at: string | null;
      menus: { name: string };
      allergen_declarations: { allergen: Allergen; presence: Presence; note: string | null }[];
    }>;
    return rows.map((r) => ({
      id: r.id,
      dishName: r.name,
      menu: r.menus.name,
      section: r.section,
      description: r.description,
      pricePence: r.price_pence,
      tags: r.tags,
      dietary: r.dietary,
      approvedAt: r.allergens_approved_at,
      rows: r.allergen_declarations.sort(
        (a, b) => ALLERGENS.indexOf(a.allergen) - ALLERGENS.indexOf(b.allergen),
      ),
    }));
  }

  async getTables() {
    const venueId = await this.venueId;
    const rows = must(
      await this.db
        .from('dining_tables')
        .select('label, area, qr_slug')
        .eq('venue_id', venueId)
        .eq('active', true),
    );
    return (rows as { label: string; area: string; qr_slug: string }[])
      .map((t) => ({ label: t.label, area: t.area, qrSlug: t.qr_slug }))
      .sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true }));
  }

  async logScan(qrSlug: string) {
    await this.db.rpc('log_scan', { p_qr_slug: qrSlug });
  }

  async sendCode(contact: Contact) {
    const { error } = await this.db.auth.signInWithOtp({
      ...contact,
      // The free Supabase email sends a sign-in link (a 6-digit code needs custom SMTP), so the link
      // must bring the guest back to this exact page, table slug included.
      options: { shouldCreateUser: true, emailRedirectTo: globalThis.location?.href.split('#')[0] },
    });
    if (error) throw new Error(error.message);
  }

  async verifyCode(contact: Contact, token: string) {
    const { error } =
      'email' in contact
        ? await this.db.auth.verifyOtp({ email: contact.email, token, type: 'email' })
        : await this.db.auth.verifyOtp({ phone: contact.phone, token, type: 'sms' });
    if (error) throw new Error(error.message);
  }

  async isSignedIn() {
    return !!(await this.db.auth.getSession()).data.session;
  }

  onSignedIn(cb: () => void) {
    const { data } = this.db.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') cb();
    });
    return () => data.subscription.unsubscribe();
  }

  async signOut() {
    await this.db.auth.signOut();
  }

  async join(input: JoinInput): Promise<JoinResult> {
    const r = must(
      await this.db.rpc('join_club', {
        p_venue_slug: this.venueSlug,
        p_first_name: input.firstName,
        p_sms_opt_in: input.smsOptIn,
        p_email_opt_in: input.emailOptIn,
        p_birthday_month: input.birthday?.month ?? null,
        p_birthday_day: input.birthday?.day ?? null,
      }),
    ) as Record<string, string>;
    if (r.status === 'already_member') return { status: 'already_member' };
    return {
      status: 'joined',
      rewardId: r.reward_id!,
      code: r.code!,
      activeFrom: r.active_from!,
      expiresAt: r.expires_at!,
    };
  }

  async getMembership(): Promise<Membership | null> {
    const user = (await this.db.auth.getUser()).data.user;
    if (!user) return null;
    const venueId = await this.venueId;
    const g = must(
      await this.db
        .from('guests')
        .select('id, first_name, points')
        .eq('venue_id', venueId)
        .eq('auth_user_id', user.id)
        .maybeSingle(),
    ) as { id: string; first_name: string; points: number } | null;
    if (!g) return null;
    const [rewards, consents] = await Promise.all([
      this.db
        .from('rewards')
        .select(
          'id, code_hint, active_from, expires_at, redeemed_at, offers(name, guest_facing_text)',
        )
        .eq('guest_id', g.id)
        .order('issued_at', { ascending: false }),
      this.db.from('guest_current_consent').select('channel, status').eq('guest_id', g.id),
    ]);
    const c = (must(consents) as { channel: string; status: string }[]) ?? [];
    return {
      firstName: g.first_name,
      points: g.points,
      smsOptIn: c.some((x) => x.channel === 'sms' && x.status === 'granted'),
      emailOptIn: c.some((x) => x.channel === 'email' && x.status === 'granted'),
      rewards: (
        must(rewards) as unknown as Array<{
          id: string;
          code_hint: string;
          active_from: string;
          expires_at: string;
          redeemed_at: string | null;
          offers: { name: string; guest_facing_text: string };
        }>
      ).map((r) => ({
        id: r.id,
        offerName: r.offers.name,
        guestText: r.offers.guest_facing_text,
        codeHint: r.code_hint,
        activeFrom: r.active_from,
        expiresAt: r.expires_at,
        redeemedAt: r.redeemed_at,
      })),
    };
  }

  async revealCode(rewardId: string) {
    return must(await this.db.rpc('reveal_reward_code', { p_reward: rewardId })) as string;
  }

  async setConsent(channel: 'sms' | 'email', granted: boolean) {
    const venue = must(
      await this.db.from('venues').select('name').eq('slug', this.venueSlug).single(),
    ) as { name: string };
    must(
      await this.db.rpc('set_consent', {
        p_channel: channel,
        p_granted: granted,
        p_wording: consentWording(venue.name, channel),
        p_source: 'member_settings',
      }),
    );
  }

  async deleteMembership() {
    must(await this.db.rpc('delete_my_membership', { p_venue_slug: this.venueSlug }));
    await this.signOut();
  }

  async getStaffVenues(): Promise<StaffVenue[]> {
    const user = (await this.db.auth.getUser()).data.user;
    if (!user) return [];
    const rows = must(
      await this.db
        .from('staff')
        .select('venue_id, role, venues(name)')
        .eq('user_id', user.id)
        .eq('active', true),
    ) as unknown as Array<{ venue_id: string; role: StaffVenue['role']; venues: { name: string } }>;
    return rows.map((r) => ({ venueId: r.venue_id, venueName: r.venues.name, role: r.role }));
  }

  async checkReward(venueId: string, code: string): Promise<RewardCheck> {
    const r = must(
      await this.db.rpc('check_reward', { p_venue: venueId, p_code: normaliseCode(code) }),
    ) as {
      ok: boolean;
      reason: RewardCheck['reason'];
      guest_first_name?: string;
      offer?: string;
      guest_text?: string;
      age_check_required?: boolean;
      expires_at?: string;
      redeemed_at?: string | null;
    };
    return {
      ok: r.ok,
      reason: r.reason ?? null,
      guestFirstName: r.guest_first_name,
      offer: r.offer,
      guestText: r.guest_text,
      ageCheckRequired: r.age_check_required,
      expiresAt: r.expires_at,
      redeemedAt: r.redeemed_at,
    };
  }

  async redeemReward(venueId: string, code: string): Promise<RedeemResult> {
    const r = must(
      await this.db.rpc('redeem_reward', { p_venue: venueId, p_code: normaliseCode(code) }),
    ) as {
      ok: boolean;
      reason?: RedeemResult['reason'];
      offer?: string;
      points_added?: number;
      age_check_required?: boolean;
    };
    return {
      ok: r.ok,
      reason: r.reason ?? null,
      offer: r.offer,
      pointsAdded: r.points_added,
      ageCheckRequired: r.age_check_required,
    };
  }

  async getJourneys(venueId: string): Promise<JourneyOverview> {
    const o = must(await this.db.rpc('journey_overview', { p_venue: venueId })) as {
      sending_enabled: boolean;
      rules: Array<{
        id: string;
        name: string;
        trigger: string;
        timing: Record<string, unknown>;
        channel: 'sms' | 'email' | null;
        priority: number;
        active: boolean;
        queued_7d: number;
        suppressed_7d: number;
      }>;
      messages: Array<{
        id: string;
        guest: string;
        rule: string | null;
        channel: 'sms' | 'email';
        status: JourneyOverview['messages'][number]['status'];
        reason: string | null;
        body: string;
        scheduled_for: string;
        created_at: string;
      }>;
    };
    return {
      sendingEnabled: o.sending_enabled,
      rules: o.rules.map((r) => ({
        id: r.id,
        name: r.name,
        trigger: r.trigger,
        timing: r.timing,
        channel: r.channel,
        priority: r.priority,
        active: r.active,
        queued7d: r.queued_7d,
        suppressed7d: r.suppressed_7d,
      })),
      messages: o.messages.map((m) => ({
        id: m.id,
        guest: m.guest,
        rule: m.rule,
        channel: m.channel,
        status: m.status,
        reason: m.reason,
        body: m.body,
        scheduledFor: m.scheduled_for,
        createdAt: m.created_at,
      })),
    };
  }

  async setJourneyActive(ruleId: string, active: boolean) {
    must(await this.db.from('journey_rules').update({ active }).eq('id', ruleId));
  }

  async runJourneysNow(venueId: string) {
    return must(await this.db.rpc('run_journeys_now', { p_venue: venueId })) as {
      queued: number;
      suppressed: number;
    };
  }
}
