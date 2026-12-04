// Guard for `bun run deploy`. Vite's production build reads .env.local and then
// .env.production.local (which wins). Check the result is complete and safe. Never prints keys.
import { existsSync } from "node:fs";
import { loadEnvLocal } from "./env";

const PROD = ".env.production.local";
const dev = loadEnvLocal(".env.local");
const prod = existsSync(PROD) ? loadEnvLocal(PROD) : {};
const env = { ...dev, ...prod };

const missing = ["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"].filter(
  (k) => !env[k] || env[k]!.includes("<") || env[k]!.endsWith("..."),
);
if (missing.length) {
  console.error(`\n✗ Missing ${missing.join(", ")} in .env.local or ${PROD}.\n`);
  process.exit(1);
}
const leaked = Object.keys(env).filter((k) => k.startsWith("VITE_") && /SECRET|SERVICE/i.test(k));
if (leaked.length) {
  console.error(
    `\n✗ ${leaked.join(", ")} looks like a secret key. VITE_ values ship to the browser.\n`,
  );
  process.exit(1);
}
if (!existsSync(PROD)) {
  console.warn(
    `! No ${PROD}: deploying with all sign-in methods shown and pledging on.\n  Copy .env.production.example to ${PROD} to choose.`,
  );
}
const host = new URL(env["VITE_SUPABASE_URL"]!).host;
const shared = !prod["VITE_SUPABASE_URL"] || prod["VITE_SUPABASE_URL"] === dev["VITE_SUPABASE_URL"];
console.log(
  `✓ Deploying against Supabase ${host}${shared ? " (same project as development)" : ""}`,
);
console.log(
  `  Sign-in: ${env["VITE_AUTH_METHODS"] ?? "password,email,google,github"} · Pledging: ${env["VITE_PLEDGING_ENABLED"] === "false" ? "off" : "on"}`,
);
