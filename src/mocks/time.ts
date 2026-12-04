const DAY = 86_400_000;
/** Seed timestamp — mock dates are relative to when the app loads. */
export const SEED_NOW = Date.now();
export const daysFromNow = (d: number, hours = 0) =>
  new Date(SEED_NOW + d * DAY + hours * 3_600_000).toISOString();
