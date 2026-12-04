/**
 * Launch switches.
 * Payments are not live yet: pledges are commitments only and nobody is charged.
 * Flip PAYMENTS_LIVE only when the Stripe/Paystack phases ship and have been reviewed.
 */
export const PAYMENTS_LIVE = false;

/** Set VITE_PLEDGING_ENABLED=false at build time to pause new pledges (e.g. if SMS isn't ready). */
export const PLEDGING_ENABLED = import.meta.env.VITE_PLEDGING_ENABLED !== "false";

/** Public contact address shown in Help, Terms and Privacy. Hidden when unset. */
export const CONTACT_EMAIL = (import.meta.env.VITE_CONTACT_EMAIL ?? "").trim();

/**
 * Sign-in methods to show: password, email (magic link), google, github.
 * Supabase's built-in email sender only reaches your own team, so leave "email" out in
 * production until custom SMTP is set up, and turn off "Confirm email" if you use "password".
 */
const AUTH_METHODS_RAW = import.meta.env.VITE_AUTH_METHODS ?? "password,email,google,github";
export const AUTH_METHODS = new Set(
  AUTH_METHODS_RAW.split(",")
    .map((m) => m.trim().toLowerCase())
    .filter(Boolean),
);
