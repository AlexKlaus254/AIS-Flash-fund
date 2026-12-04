// Seeds the linked Supabase project with the sample data in src/mocks (20 projects, pledges,
// Q&A, updates, endorsements, pools, compute, reports, notifications).
//   bun run db:seed
// - Creates auth accounts for mock creators and donors (fixed ids, @example.com emails).
//   The demo user "Amani" (an admin) uses SEED_DEMO_EMAIL if set.
// - Inserts everything else in one transaction with app.seeding = 'on', which lets historical
//   dates/statuses through. Amount and cap checks still apply.
// - Safe to re-run: existing rows are skipped. Never deletes anything.
// Dates are relative to when the seed runs.
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { createSeed, CURRENT_USER_ID } from "../src/mocks/index.ts";
import { COVERS } from "../src/lib/covers.ts";
import type { CauseArea } from "../src/types.ts";
import { loadEnvLocal, requireEnv, requireLiveWriteConfirmation } from "./env.ts";

const env = { ...process.env, ...loadEnvLocal() };
requireEnv(env, "VITE_SUPABASE_URL", "SUPABASE_SECRET_KEY", "SUPABASE_PROJECT_REF");
requireLiveWriteConfirmation(env, "The seed script");

const admin = createClient(env.VITE_SUPABASE_URL!, env.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// ---------- Deterministic ids (UUID v5) ----------
const NAMESPACE = Buffer.from("6f1c5a8e3b7d4c2a9e415d8b2f0a7c13", "hex");
function uuid5(name: string): string {
  const h = createHash("sha1").update(NAMESPACE).update(name).digest();
  h[6] = (h[6]! & 0x0f) | 0x50;
  h[8] = (h[8]! & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}
const idFor = (kind: string, mockId: string) => uuid5(`${kind}:${mockId}`);

// ---------- SQL literals ----------
const s = (v: string | null | undefined) => (v == null ? "null" : `'${v.replace(/'/g, "''")}'`);
const n = (v: number | null | undefined) => (v == null ? "null" : String(v));
const b = (v: boolean | undefined) => (v ? "true" : "false");
const j = (v: unknown) => `${s(JSON.stringify(v ?? null))}::jsonb`;
const ts = (iso: string | null | undefined) => (iso ? `${s(iso)}::timestamptz` : "null");
const u = (id: string | null | undefined) => (id ? `${s(id)}::uuid` : "null");
const arr = (values: string[], type: string) =>
  values.length ? `array[${values.map(s).join(", ")}]::${type}[]` : `'{}'::${type}[]`;
const slug = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[^\w\s]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");

const db = createSeed();
const DAY = 86_400_000;

// ---------- Accounts ----------
interface Account {
  key: string;
  email: string;
  name: string;
}
const accounts = new Map<string, Account>(); // mock user id or "donor:<name>" → account

for (const user of db.users) {
  const email =
    user.id === CURRENT_USER_ID && env.SEED_DEMO_EMAIL
      ? env.SEED_DEMO_EMAIL
      : `seed+${user.handle}@example.com`;
  accounts.set(user.id, { key: user.id, email, name: user.name });
}
const userIds = new Set(db.users.map((x) => x.id));
const donorNames = new Set<string>();
for (const p of db.pledges) if (!userIds.has(p.donorId)) donorNames.add(p.donorName);
for (const q of db.questions)
  if (!db.users.some((x) => x.name === q.askerName)) donorNames.add(q.askerName);
for (const name of donorNames)
  accounts.set(`donor:${name}`, {
    key: `donor:${name}`,
    email: `seed+${slug(name)}@example.com`,
    name,
  });

async function existingUsersByEmail(): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    for (const x of data.users) if (x.email) out.set(x.email.toLowerCase(), x.id);
    if (data.users.length < 1000) return out;
  }
}

const authIds = new Map<string, string>(); // account key → auth user id
const existing = await existingUsersByEmail();
let created = 0;
for (const acc of accounts.values()) {
  const found = existing.get(acc.email.toLowerCase());
  if (found) {
    authIds.set(acc.key, found);
    continue;
  }
  const id = idFor("user", acc.key);
  const { error } = await admin.auth.admin.createUser({
    id,
    email: acc.email,
    email_confirm: true,
    user_metadata: { full_name: acc.name },
  });
  if (error) throw new Error(`Creating ${acc.key} failed: ${error.message}`);
  authIds.set(acc.key, id);
  created++;
}
console.log(`accounts: ${created} created, ${accounts.size - created} already existed`);

const userId = (mockUserId: string) => authIds.get(mockUserId)!;
const donorId = (mockDonorId: string, name: string) =>
  userIds.has(mockDonorId) ? userId(mockDonorId) : authIds.get(`donor:${name}`)!;
const personByName = (name: string) => {
  const user = db.users.find((x) => x.name === name);
  return user ? userId(user.id) : authIds.get(`donor:${name}`)!;
};
const me = userId(CURRENT_USER_ID);

// ---------- SQL ----------
const sql: string[] = ["begin;", "set local app.seeding = 'on';"];

for (const user of db.users) {
  sql.push(
    `update public.profiles set name = ${s(user.name)}, handle = ${s(user.handle)}, bio = ${s(user.bio)},
       country = ${s(user.country)}, state = ${s(user.country === "US" ? (user.state ?? null) : null)},
       links = ${j(user.links)}, badges = ${arr(user.badges, "public.badge_kind")},
       reputation = ${n(user.reputation)}, is_admin = ${b(user.isAdmin)}, joined_at = ${ts(user.joinedAt)}
     where id = ${u(userId(user.id))};`,
  );
}
for (const name of donorNames) {
  // Sample donors get a plausible country from their first pledge region.
  const region = db.pledges.find((p) => p.donorName === name && !userIds.has(p.donorId))?.region;
  const [country, state] = (region ?? "GB").split("-");
  sql.push(
    `update public.profiles set name = ${s(name)}, country = ${s(country!)}, state = ${s(country === "US" ? (state ?? null) : null)}
     where id = ${u(authIds.get(`donor:${name}`))} and country is null;`,
  );
}

for (const pool of db.matchingPools) {
  sql.push(
    `insert into public.matching_pools (id, name, sponsor, cause_areas, ratio, cap_per_pledge, total, remaining, active)
     values (${u(idFor("pool", pool.id))}, ${s(pool.name)}, ${s(pool.sponsor)}, ${arr(pool.causeAreas, "public.cause_area")},
             ${n(pool.ratio)}, ${n(pool.capPerPledge)}, ${n(pool.total)}, ${n(pool.remaining)}, ${b(pool.active)})
     on conflict (id) do nothing;`,
  );
}

const coverKey = (cover: string, cause: CauseArea) => {
  const preset = (Object.keys(COVERS) as CauseArea[]).find((c) => COVERS[c] === cover);
  return `preset:${preset ?? cause}`;
};

for (const p of db.projects) {
  const days = Math.round((+new Date(p.deadline) - +new Date(p.createdAt)) / DAY);
  const approved = p.status === "live" || p.status === "frozen";
  const approvedAt = approved ? new Date(+new Date(p.deadline) - days * DAY).toISOString() : null;
  sql.push(
    `insert into public.projects (id, creator_id, title, pitch, description, cause_area, type, cover_image, target,
       duration_days, budget_items, milestones, goals, progress_so_far, partial_plan, status, created_at, approved_at, matching_pool_id, is_demo)
     values (${u(idFor("project", p.id))}, ${u(userId(p.creatorId))}, ${s(p.title)}, ${s(p.pitch)}, ${s(p.description)},
       ${s(p.causeArea)}, ${s(p.type)}, ${s(coverKey(p.coverImage, p.causeArea))}, ${n(p.target)}, ${n(days)},
       ${j(p.budgetItems)}, ${j(p.milestones)}, ${s(p.goals)}, ${s(p.progressSoFar)}, ${s(p.partialPlan)},
       ${s(p.status)}, ${ts(p.createdAt)}, ${ts(approvedAt)}, ${u(p.matchingPoolId ? idFor("pool", p.matchingPoolId) : null)}, true)
     on conflict (id) do nothing;`,
  );
}

const poolOf = new Map(db.projects.map((p) => [p.id, p.matchingPoolId]));
for (const pl of db.pledges) {
  const id = idFor("pledge", pl.id);
  const pool = pl.matchedAmount ? poolOf.get(pl.projectId) : undefined;
  // "where not exists" (not "on conflict"): the cap trigger would count the duplicate on re-runs.
  sql.push(
    `insert into public.pledges (id, project_id, donor_id, amount, fee, charge, method, region, status, matched_amount, matching_pool_id, created_at)
     select ${u(id)}, ${u(idFor("project", pl.projectId))}, ${u(donorId(pl.donorId, pl.donorName))}, ${n(pl.amount)}, ${n(pl.fee)},
       ${n(pl.charge)}, ${s(pl.method)}::public.payment_method, ${s(pl.region)}, ${s(pl.status)}::public.pledge_status,
       ${n(pl.matchedAmount ?? 0)}, ${u(pool ? idFor("pool", pool) : null)}, ${ts(pl.createdAt)}
     where not exists (select 1 from public.pledges where id = ${u(id)});`,
  );
}

for (const q of db.questions) {
  sql.push(
    `insert into public.questions (id, project_id, asker_id, text, answer, created_at, answered_at)
     values (${u(idFor("question", q.id))}, ${u(idFor("project", q.projectId))}, ${u(personByName(q.askerName))}, ${s(q.text)},
       ${s(q.answer ?? null)}, ${ts(q.createdAt)}, ${ts(q.answeredAt ?? null)})
     on conflict (id) do nothing;`,
  );
}

const creatorOf = new Map(db.projects.map((p) => [p.id, p.creatorId]));
for (const up of db.updates) {
  sql.push(
    `insert into public.updates (id, project_id, author_id, title, body, created_at)
     values (${u(idFor("update", up.id))}, ${u(idFor("project", up.projectId))}, ${u(userId(creatorOf.get(up.projectId)!))},
       ${s(up.title)}, ${s(up.body)}, ${ts(up.createdAt)})
     on conflict (id) do nothing;`,
  );
}

for (const e of db.endorsers) {
  sql.push(
    `insert into public.endorsers (id, name, title, verified) values (${u(idFor("endorser", e.id))}, ${s(e.name)}, ${s(e.title)}, ${b(e.verified)})
     on conflict (id) do nothing;`,
  );
}
for (const e of db.endorsements) {
  const endorser = db.endorsers.find((x) => x.name === e.endorserName);
  if (!endorser) throw new Error(`No endorser named ${e.endorserName}`);
  sql.push(
    `insert into public.endorsements (id, project_id, endorser_id, quote, created_at)
     values (${u(idFor("endorsement", e.id))}, ${u(idFor("project", e.projectId))}, ${u(idFor("endorser", endorser.id))}, ${s(e.quote)}, ${ts(e.createdAt)})
     on conflict (id) do nothing;`,
  );
}

for (const c of db.computePartners) {
  sql.push(
    `insert into public.compute_partners (id, name, gpu_types, hours_available, active)
     values (${u(idFor("partner", c.id))}, ${s(c.name)}, ${arr(c.gpuTypes, "public.gpu_type")}, ${n(c.hoursAvailable)}, ${b(c.active)})
     on conflict (id) do nothing;`,
  );
}
for (const r of db.computeRequests) {
  sql.push(
    `insert into public.compute_requests (id, requester_id, title, gpu_type, gpu_hours, duration_days, purpose, status, partner_id, created_at)
     values (${u(idFor("compute", r.id))}, ${u(userId(r.requesterId))}, ${s(r.title)}, ${s(r.gpuType)}, ${n(r.gpuHours)},
       ${n(r.durationDays)}, ${s(r.purpose)}, ${s(r.status)}, ${u(r.partnerId ? idFor("partner", r.partnerId) : null)}, ${ts(r.createdAt)})
     on conflict (id) do nothing;`,
  );
}

for (const r of db.reports) {
  sql.push(
    `insert into public.reports (id, project_id, reason, details, status, created_at)
     values (${u(idFor("report", r.id))}, ${u(idFor("project", r.projectId))}, ${s(r.reason)}, ${s(r.details)}, ${s(r.status)}, ${ts(r.createdAt)})
     on conflict (id) do nothing;`,
  );
}

for (const x of db.notifications) {
  sql.push(
    `insert into public.notifications (id, user_id, type, title, body, project_id, read, created_at)
     values (${u(idFor("notification", x.id))}, ${u(me)}, ${s(x.type)}, ${s(x.title)}, ${s(x.body)},
       ${u(x.projectId ? idFor("project", x.projectId) : null)}, ${b(x.read)}, ${ts(x.createdAt)})
     on conflict (id) do nothing;`,
  );
}

db.savedProjectIds.forEach((pid, i) => {
  sql.push(
    `insert into public.saved_projects (user_id, project_id, created_at)
     values (${u(me)}, ${u(idFor("project", pid))}, now() - interval '${i} minutes')
     on conflict do nothing;`,
  );
});

sql.push("commit;");
sql.push(
  `select (select count(*) from public.projects) as projects, (select count(*) from public.pledges) as pledges,
          (select count(*) from public.questions) as questions, (select count(*) from public.ledger_entries) as ledger_rows;`,
);

// ---------- Run ----------
mkdirSync("supabase/.temp", { recursive: true });
const file = "supabase/.temp/seed.sql";
writeFileSync(file, sql.join("\n"));
const run = spawnSync("bunx", ["supabase", "db", "query", "--linked", "-f", file], {
  env,
  encoding: "utf8",
  shell: process.platform === "win32",
});
if (run.status !== 0 || /"_tag":\s*"Error"|"error"/.test(run.stdout)) {
  console.error(run.stdout || run.stderr);
  process.exit(1);
}
const counts = run.stdout.match(/"(projects|pledges|questions|ledger_rows)":\s*\d+/g);
console.log(`seeded. ${counts?.join(", ") ?? ""}`);
console.log(`Sign in as the demo admin (Amani) with: ${accounts.get(CURRENT_USER_ID)!.email}`);
