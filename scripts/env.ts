// Reads KEY=value lines from .env.local literally: no $-expansion, no quotes processing beyond
// stripping one pair of surrounding quotes. Never log the returned values.
import { existsSync, readFileSync } from "node:fs";

export function loadEnvLocal(path = ".env.local"): Record<string, string> {
  if (!existsSync(path)) return {};
  const out: Record<string, string> = {};
  for (const raw of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(raw);
    if (!m) continue;
    let v = m[2]!;
    if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1);
    out[m[1]!] = v;
  }
  return out;
}

export function requireEnv(env: Record<string, string | undefined>, ...keys: string[]) {
  const missing = keys.filter((k) => !env[k]);
  if (missing.length) throw new Error(`Missing in .env.local: ${missing.join(", ")}`);
}

/**
 * The dev Supabase project is also the live site's database. Scripts that write test data
 * (seed, smoke) must be confirmed explicitly so they never run by accident.
 */
export function requireLiveWriteConfirmation(
  env: Record<string, string | undefined>,
  script: string,
) {
  if (env["CONFIRM_LIVE_WRITES"] === "yes") return;
  console.error(
    `\n✗ ${script} writes test data, and this Supabase project is your LIVE database.\n` +
      `  If you really mean it, run again with CONFIRM_LIVE_WRITES=yes set.\n`,
  );
  process.exit(1);
}
