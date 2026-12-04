/**
 * Authentication: email + password, email magic link, Google, GitHub (Supabase Auth), plus phone verification
 * required before pledging. The database enforces the phone check too (pledges trigger).
 */
import { getSupabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { ServiceError, serviceError } from "./db";

export type OAuthProvider = "google" | "github";

export interface AuthState {
  userId: string | null;
  email: string | null;
  /** E.164 without "+" as stored by Supabase, e.g. "254712345678" */
  phone: string | null;
  phoneVerified: boolean;
}

const SIGNED_OUT: AuthState = { userId: null, email: null, phone: null, phoneVerified: false };

/** Only same-site paths are allowed as post-login destinations. */
export function safeNext(next: unknown): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

function callbackUrl(next?: string) {
  const url = new URL("/auth/callback", window.location.origin);
  url.searchParams.set("next", safeNext(next));
  return url.toString();
}

/** Supabase auth error codes → friendly messages from strings.ts where we have one. */
function fail(e: { message?: string; code?: string } | null, fallback = "auth_error"): never {
  throw serviceError(e?.code ?? fallback, e?.message ?? fallback);
}

export const MIN_PASSWORD_LENGTH = 8;

/**
 * Create an account with email + password. Returns "signed_in" when the session starts right
 * away (email confirmation off in Supabase), or "confirm_email" when Supabase sent a link first.
 */
export async function signUpWithPassword(
  email: string,
  password: string,
  next?: string,
): Promise<"signed_in" | "confirm_email"> {
  if (password.length < MIN_PASSWORD_LENGTH) throw serviceError("weak_password");
  const { data, error } = await getSupabase().auth.signUp({
    email: email.trim(),
    password,
    options: { emailRedirectTo: callbackUrl(next) },
  });
  if (error) fail(error);
  // With confirmation on, an already-registered email returns a user with no identities.
  if (data.user && data.user.identities?.length === 0) throw serviceError("user_already_exists");
  return data.session ? "signed_in" : "confirm_email";
}

export async function signInWithPassword(email: string, password: string): Promise<void> {
  const { error } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password });
  if (error) fail(error);
}

export async function getAuthState(): Promise<AuthState> {
  if (typeof window === "undefined" || !isSupabaseConfigured()) return SIGNED_OUT;
  const { data } = await getSupabase().auth.getSession();
  const user = data.session?.user;
  if (!user) return SIGNED_OUT;
  return {
    userId: user.id,
    email: user.email ?? null,
    phone: user.phone || null,
    phoneVerified: Boolean(user.phone && user.phone_confirmed_at),
  };
}

/** Subscribe to sign-in / sign-out / token refresh. Returns an unsubscribe function. */
export function onAuthChange(callback: () => void): () => void {
  if (typeof window === "undefined" || !isSupabaseConfigured()) return () => {};
  const { data } = getSupabase().auth.onAuthStateChange((event) => {
    if (event !== "TOKEN_REFRESHED") callback();
  });
  return () => data.subscription.unsubscribe();
}

export async function signInWithEmail(email: string, next?: string): Promise<void> {
  const { error } = await getSupabase().auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: callbackUrl(next), shouldCreateUser: true },
  });
  if (error) fail(error);
}

/** Redirects the browser to the provider. */
export async function signInWithProvider(provider: OAuthProvider, next?: string): Promise<void> {
  const { error } = await getSupabase().auth.signInWithOAuth({
    provider,
    options: { redirectTo: callbackUrl(next) },
  });
  if (error) fail(error);
}

/**
 * Finishes a magic-link or OAuth redirect. The client exchanges the PKCE `?code=` itself
 * on load; this waits for that and reports provider errors from the URL.
 */
export async function completeAuthRedirect(): Promise<{ next: string }> {
  const url = new URL(window.location.href);
  const next = safeNext(url.searchParams.get("next"));
  const providerError =
    url.searchParams.get("error_description") ??
    new URLSearchParams(url.hash.slice(1)).get("error_description");
  if (providerError) throw new ServiceError("auth_error", providerError);

  const supabase = getSupabase();
  let { data } = await supabase.auth.getSession();
  const code = url.searchParams.get("code");
  if (!data.session && code) {
    const exchanged = await supabase.auth.exchangeCodeForSession(code);
    if (exchanged.error) fail(exchanged.error);
    data = { session: exchanged.data.session };
  }
  if (!data.session) throw new ServiceError("auth_error", "Sign-in link is invalid or expired");
  return { next };
}

export async function signOut(): Promise<void> {
  const { error } = await getSupabase().auth.signOut();
  if (error) fail(error);
}

/** Normalise user input to E.164 ("+2547…"). Returns null if it can't be a phone number. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, "");
  const e164 = digits.startsWith("+") ? digits : `+${digits}`;
  return /^\+[1-9]\d{7,14}$/.test(e164) ? e164 : null;
}

/** Sends an SMS code to attach this phone number to the signed-in account. */
export async function startPhoneVerification(phone: string): Promise<void> {
  const e164 = normalizePhone(phone);
  if (!e164) throw new ServiceError("invalid_phone", "Enter your number with country code");
  const { error } = await getSupabase().auth.updateUser({ phone: e164 });
  if (error) fail(error);
}

export async function confirmPhoneVerification(phone: string, code: string): Promise<AuthState> {
  const e164 = normalizePhone(phone);
  if (!e164) throw new ServiceError("invalid_phone", "Enter your number with country code");
  const { error } = await getSupabase().auth.verifyOtp({
    phone: e164,
    token: code.trim(),
    type: "phone_change",
  });
  if (error) fail(error);
  return getAuthState();
}

// ---------- Linking extra sign-in accounts (proves the user owns them) ----------

/** Providers the signed-in user has actually signed in with, e.g. ["email", "github"]. */
export async function getLinkedProviders(): Promise<string[]> {
  if (typeof window === "undefined" || !isSupabaseConfigured()) return [];
  const { data, error } = await getSupabase().auth.getUserIdentities();
  if (error) fail(error);
  return (data?.identities ?? []).map((i) => i.provider);
}

/** Redirects to the provider; the account is linked when the user returns to /auth/callback. */
export async function linkProvider(provider: OAuthProvider, next = "/profile"): Promise<void> {
  const { error } = await getSupabase().auth.linkIdentity({
    provider,
    options: { redirectTo: callbackUrl(next) },
  });
  if (error) fail(error);
}

/** Disconnects a provider. Refuses if it's the only way the user can sign in. */
export async function unlinkProvider(provider: OAuthProvider): Promise<void> {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.getUserIdentities();
  if (error) fail(error);
  const identities = data?.identities ?? [];
  const identity = identities.find((i) => i.provider === provider);
  if (!identity) return;
  if (identities.length < 2) throw serviceError("last_identity");
  const res = await supabase.auth.unlinkIdentity(identity);
  if (res.error) fail(res.error);
  // Refresh the session so the new identity list is reflected everywhere.
  await supabase.auth.refreshSession();
}
