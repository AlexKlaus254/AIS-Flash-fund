import type { FeeConfig } from "../types.ts";

/**
 * Processing fee rates by payment method.
 * Illustrative values — replace with the real processor rates when the backend is connected.
 * Apple Pay / Google Pay are processed as cards.
 */
export const DEFAULT_FEES: FeeConfig = {
  card: { pct: 0.029, fixed: 0.3 },
  apple_pay: { pct: 0.029, fixed: 0.3 },
  google_pay: { pct: 0.029, fixed: 0.3 },
  mpesa: { pct: 0.015, fixed: 0 },
  /** Platform fee charged to the creator at release */
  platformPct: 0.03,
};
