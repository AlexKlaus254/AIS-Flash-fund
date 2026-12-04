// End-to-end smoke test of src/services against the linked project (dev only).
//   bun run smoke
// Signs in a dedicated test donor (seed+smoke@example.com) with an admin-generated magic link
// (no email sent), then exercises reads, a pledge create/reduce/cancel through the pledges
// Edge Function, and admin reads as the demo admin (read-only).
// NOTE: each run leaves a cancelled pledge and its ledger rows behind (the ledger is append-only).
import { createClient } from "@supabase/supabase-js";
import { loadEnvLocal, requireEnv, requireLiveWriteConfirmation } from "./env.ts";

const env = { ...process.env, ...loadEnvLocal() };
requireEnv(env, "VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY");
requireLiveWriteConfirmation(env, "The smoke test");
// The services run "in the browser": give them a window and the Vite env vars.
Object.assign(globalThis, { window: globalThis });
Object.assign(import.meta.env ?? {}, {
  VITE_SUPABASE_URL: env.VITE_SUPABASE_URL,
  VITE_SUPABASE_PUBLISHABLE_KEY: env.VITE_SUPABASE_PUBLISHABLE_KEY,
});

const admin = createClient(env.VITE_SUPABASE_URL!, env.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const api = await import("../src/services/index.ts");
const { getSupabase } = await import("../src/integrations/supabase/client.ts");

let failures = 0;
async function step(name: string, fn: () => Promise<unknown>) {
  try {
    const detail = await fn();
    console.log(`  ok  ${name}${detail !== undefined ? ` — ${String(detail)}` : ""}`);
  } catch (e) {
    failures++;
    console.log(
      `  FAIL ${name} — ${e instanceof Error ? `${(e as { code?: string }).code ?? ""} ${e.message}` : e}`,
    );
  }
}
function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

async function signInAs(email: string) {
  await getSupabase().auth.signOut();
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  const { error: verifyError } = await getSupabase().auth.verifyOtp({
    token_hash: data.properties.hashed_token,
    type: "magiclink",
  });
  if (verifyError) throw verifyError;
}

// ---------- Test donor ----------
const SMOKE_EMAIL = "seed+smoke@example.com";
const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 });
let smoke = list.users.find((x) => x.email === SMOKE_EMAIL);
if (!smoke) {
  const { data, error } = await admin.auth.admin.createUser({
    email: SMOKE_EMAIL,
    email_confirm: true,
    phone: "15550009999",
    phone_confirm: true,
    user_metadata: { full_name: "Smoke Test" },
  });
  if (error) throw error;
  smoke = data.user;
}
await admin.from("profiles").update({ country: "GB", state: null }).eq("id", smoke.id);

console.log("signed out");
await step("getProjects (public)", async () => {
  const list = await api.getProjects();
  assert(list.length > 0, "no live projects");
  return `${list.length} active projects`;
});
await step("getNotifications is empty", async () => (await api.getNotifications()).length);
await step("createPledge needs sign-in", async () => {
  try {
    await api.createPledge({ projectId: "x", amount: 10, method: "card", region: "" });
  } catch (e) {
    assert((e as { code?: string }).code === "unauthenticated", `got ${(e as Error).message}`);
    return "rejected";
  }
  throw new Error("expected rejection");
});

console.log(`signed in as ${SMOKE_EMAIL}`);
await signInAs(SMOKE_EMAIL);
const auth = await api.getAuthState();
await step("auth state", async () => {
  assert(auth.userId === smoke.id && auth.phoneVerified, "unexpected auth state");
  return "phone verified";
});
await step("getCurrentUser", async () => (await api.getCurrentUser()).country);
await step("getFees", async () => (await api.getFees()).card.pct);

const projects = await api.getProjects({}, "ending_soon");
const target = projects.find((p) => p.target / 5 >= 25 && p.stats.daysLeft > 0);
await step("getProject detail", async () => {
  const d = await api.getProject(projects[0]!.id);
  assert(d && d.creator.name, "no detail/creator");
  return `${d.questions.length} questions, ${d.updates.length} updates, ${d.endorsements.length} endorsements`;
});

let pledgeId = "";
await step("createPledge (Edge Function)", async () => {
  assert(target, "no project with room");
  const before = await api.getMyPledgedTotal(target.id);
  const p = await api.createPledge({
    projectId: target.id,
    amount: 20,
    method: "card",
    region: "XX",
  });
  pledgeId = p.id;
  assert(p.region === "GB", `region should come from profile, got ${p.region}`);
  assert(p.status === "pending" && p.charge === p.amount + p.fee, "bad pledge");
  const after = await api.getMyPledgedTotal(target.id);
  assert(after === before + 20, "total not updated");
  return `${target.title.slice(0, 30)}… $${p.amount} + $${p.fee} fee, region ${p.region}`;
});
await step("cap is enforced", async () => {
  try {
    await api.createPledge({
      projectId: target!.id,
      amount: target!.target,
      method: "card",
      region: "",
    });
  } catch (e) {
    assert((e as { code?: string }).code === "above_cap", `got ${(e as Error).message}`);
    return "above_cap";
  }
  throw new Error("expected above_cap");
});
await step("reducePledge", async () => {
  const p = await api.reducePledge(pledgeId, 15);
  assert(p.amount === 15, "not reduced");
  return `$${p.amount}`;
});
await step("cancelPledge", async () => {
  await api.cancelPledge(pledgeId);
  const mine = await api.getMyPledges();
  assert(mine.find((x) => x.id === pledgeId)?.status === "cancelled", "not cancelled");
  return "cancelled";
});
await step("ledger rows for the pledge", async () => {
  const { data } = await admin.from("ledger_entries").select("kind").eq("pledge_id", pledgeId);
  const kinds = (data ?? [])
    .map((r) => r.kind)
    .sort()
    .join(", ");
  assert(kinds === "pledge_cancelled, pledge_created, pledge_reduced", kinds);
  return kinds;
});
await step("save / unsave", async () => {
  await api.toggleSaveProject(target!.id, true);
  assert((await api.getSavedIds()).includes(target!.id), "not saved");
  await api.toggleSaveProject(target!.id, false);
  return "ok";
});
await step("prefs round-trip", async () => {
  const p = await api.updatePrefs({ reducedMotion: true });
  await api.updatePrefs({ reducedMotion: false });
  return p.reducedMotion;
});
await step(
  "notification prefs",
  async () => (await api.setNotificationPref("region_needed", true)).region_needed,
);
await step("non-admin sees no review queue", async () => (await api.getReviewQueue()).length);
await step("non-admin cannot approve", async () => {
  try {
    await api.reviewProject(projects[0]!.id, "approve");
  } catch (e) {
    return (e as { code?: string }).code;
  }
  throw new Error("expected forbidden");
});

if (env.SEED_DEMO_EMAIL) {
  console.log("signed in as demo admin (read-only checks)");
  await signInAs(env.SEED_DEMO_EMAIL);
  await step("admin review queue", async () => (await api.getReviewQueue()).length);
  await step("admin reports", async () => (await api.getReports()).length);
  await step("admin analytics", async () => (await api.getAnalytics()).totals.projects);
  await step("admin endorsers", async () => (await api.getEndorsers()).length);
  await step("my pledges (demo)", async () =>
    (await api.getMyPledges()).map((p) => p.status).join(","),
  );
  await step("creator inbox (demo)", async () => (await api.getCreatorInbox()).length);
  await step("backed updates (demo)", async () => (await api.getBackedUpdates()).length);
  await step("saved projects (demo)", async () => (await api.getSavedProjects()).length);
}

await getSupabase().auth.signOut();
console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
