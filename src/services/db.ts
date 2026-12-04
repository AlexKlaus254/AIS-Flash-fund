/**
 * Shared helpers for the Supabase-backed service layer. Only src/services imports this.
 * Sample data lives in src/mocks and is loaded into the database by `bun run db:seed`.
 */
import { getSupabase, isSupabaseConfigured, type Db } from "@/integrations/supabase/client";
import { t } from "@/lib/strings";

export class ServiceError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Error with a user-facing message from strings.ts when the code is known. */
export function serviceError(code: string, detail?: string): ServiceError {
  const known = (t.errors as Record<string, string>)[code];
  return new ServiceError(code, known ?? detail ?? t.errors.server_error);
}

export const sb = (): Db => getSupabase();

/** Signed-in user id, or null (always null during server rendering). */
export async function currentUserId(): Promise<string | null> {
  if (typeof window === "undefined" || !isSupabaseConfigured()) return null;
  const { data } = await sb().auth.getSession();
  return data.session?.user.id ?? null;
}

export async function requireUserId(): Promise<string> {
  const id = await currentUserId();
  if (!id) throw serviceError("unauthenticated");
  return id;
}

interface DbError {
  code?: string;
  message: string;
}

export function fromDbError(e: DbError): ServiceError {
  switch (e.code) {
    case "PGRST116":
      return serviceError("not_found");
    case "42501":
      return serviceError("forbidden");
    case "23502":
    case "23514":
    case "22P02":
      return serviceError("invalid", e.message);
    case "P0001":
      // Trigger errors raise a code word first, e.g. "above_cap" or "invalid_status_transition: …"
      return serviceError(e.message.split(/[\s:]/)[0] || "invalid", e.message);
    default:
      console.error("database error", e);
      return serviceError("server_error", e.message);
  }
}

/** Throw a ServiceError if a Supabase query failed. */
export function check(error: DbError | null): void {
  if (error) throw fromDbError(error);
}

/** Data from a `.single()` query, or a ServiceError. */
export function unwrap<T>(res: { data: T | null; error: DbError | null }): NonNullable<T> {
  check(res.error);
  if (res.data === null || res.data === undefined) throw serviceError("not_found");
  return res.data as NonNullable<T>;
}

/** Call an Edge Function and unwrap its `{ error: { code, message } }` responses. */
export async function invokeFunction<T>(name: string, body: unknown): Promise<T> {
  await requireUserId();
  const { data, error } = await sb().functions.invoke<T>(name, { body: body as object });
  if (!error) return data as T;
  let code = "server_error";
  let message: string | undefined = error.message;
  const context = (error as { context?: Response }).context;
  if (context && typeof context.json === "function") {
    try {
      const payload = (await context.json()) as { error?: { code?: string; message?: string } };
      code = payload.error?.code ?? code;
      message = payload.error?.message ?? message;
    } catch {
      /* non-JSON error body */
    }
  }
  throw serviceError(code, message);
}

/** Kept for API compatibility. Data now lives in Supabase; reload it with `bun run db:seed`. */
export function resetDb() {}
