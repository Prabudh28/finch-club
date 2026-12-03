/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_VENUE_SLUG?: string;
  readonly VITE_PHONE_SIGNIN?: string;
}

interface ImportMetaEnv {
  readonly VITE_GUEST_URL?: string;
}

// Shape-detection API (Chrome, Edge, Android); feature-detected before use.
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
declare const BarcodeDetector:
  { new (opts: { formats: string[] }): BarcodeDetectorLike } | undefined;
