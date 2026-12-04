// Test helper: loads every Supabase migration into an in-memory Postgres (PGlite) with small stand-ins
// for Supabase-only pieces (auth, storage, cron, roles). Used to test database rules.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The repo's migrations folder. Uses fileURLToPath, not URL.pathname, so it also works on
 * Windows (pathname would give "/C:/Users/...", which isn't a real folder there).
 */
export const MIGRATIONS_DIR = fileURLToPath(
  new URL("../../../supabase/migrations", import.meta.url),
);

/** Time allowed to load every migration; generous for slower laptops. */
export const LOAD_TIMEOUT = 180_000;

export async function loadDb(
  migrationsDir: string = MIGRATIONS_DIR,
  { upTo }: { upTo?: string } = {},
): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create role postgres_owner;
    create schema auth; create schema storage; create schema cron;
    grant usage on schema auth, storage to anon, authenticated, service_role;
    create table auth.users (id uuid primary key, email text, phone text, phone_confirmed_at timestamptz,
      raw_user_meta_data jsonb not null default '{}');
    create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid not null,
      provider text not null, identity_data jsonb not null default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant execute on function auth.uid() to anon, authenticated, service_role;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner_id text);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
    create function cron.schedule(name text, sched text, cmd text) returns bigint language sql as $$ select 1::bigint $$;
  `);
  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const f of files) {
    if (upTo && f > upTo) break;
    let sql = readFileSync(join(migrationsDir, f), "utf8");
    sql = sql.replace(/create extension if not exists pg_cron[^;]*;/g, "");
    try {
      await db.exec(sql);
    } catch (e) {
      throw new Error(`${f}: ${(e as Error).message}`);
    }
  }
  return db;
}

/** Run SQL as a signed-in user (RLS applies), or as the database owner when uid is null. */
export async function as(
  db: PGlite,
  uid: string | null,
  sql: string,
  params?: unknown[],
): Promise<{ ok: true; rows: Record<string, unknown>[] } | { ok: false; err: string }> {
  await db.exec(`reset role; select set_config('test.uid', '${uid ?? ""}', false);`);
  if (uid) await db.exec(`set role authenticated`);
  try {
    return { ok: true, rows: (await db.query<Record<string, unknown>>(sql, params)).rows };
  } catch (e) {
    return { ok: false, err: (e as Error).message };
  } finally {
    await db.exec(`reset role`);
  }
}
