// Runs the Supabase CLI with .env.local loaded literally (keeps DB passwords with $ intact).
// Usage: bun scripts/sb.ts <supabase args...>
import { spawnSync } from "node:child_process";
import { loadEnvLocal } from "./env";

const result = spawnSync("bunx", ["supabase", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, ...loadEnvLocal() },
  shell: process.platform === "win32",
});
process.exit(result.status ?? 1);
