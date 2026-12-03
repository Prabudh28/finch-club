import { DemoBackend, memoryStore } from './demo';
import { SupabaseBackend } from './supabase';
import type { Backend } from './types';

export * from './types';
export { DemoBackend, DEMO_OTP, DEMO_VENUE_ID, memoryStore, type KeyValueStore } from './demo';
export { SupabaseBackend } from './supabase';

/** Live when Supabase settings are present at build time, otherwise the offline demo. */
export function createBackend(env: {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  VITE_VENUE_SLUG?: string;
}): Backend {
  if (env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY) {
    return new SupabaseBackend(
      env.VITE_SUPABASE_URL,
      env.VITE_SUPABASE_ANON_KEY,
      env.VITE_VENUE_SLUG ?? 'gilded-finch',
    );
  }
  return new DemoBackend(typeof localStorage === 'undefined' ? memoryStore() : localStorage);
}
