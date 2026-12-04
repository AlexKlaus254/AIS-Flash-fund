// Pledge create / reduce / cancel. The only write path for pledges.
// Decisions come from src/lib/pledge-plan.ts (built on src/lib/rules.ts); the database
// triggers re-check limits, phone verification and the state machine as a backstop.
// No payments here: pledges are recorded only (phase 1).
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import {
  canCancel,
  feeConfigFromRows,
  planCreatePledge,
  planReducePledge,
  type FeeRow,
} from "../../../src/lib/pledge-plan.ts";
import type { PaymentMethod, Pledge } from "../../../src/types.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message = code,
  ) {
    super(message);
  }
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

function serviceKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  const keys = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (keys) {
    const parsed = JSON.parse(keys) as Record<string, string>;
    const k = parsed["default"] ?? Object.values(parsed)[0];
    if (k) return k;
  }
  throw new Error("No service key available to the function");
}

const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
});

// Trigger messages that are safe to pass through as error codes.
const DB_CODES = new Set([
  "below_min",
  "above_cap",
  "invalid",
  "phone_not_verified",
  "project_frozen",
  "project_not_live",
  "project_closed",
  "match_unavailable",
  "amount_locked",
  "not_found",
  "demo_project",
]);

function dbError(e: { message?: string } | null): HttpError {
  const code = e?.message?.split(/[\s:]/)[0] ?? "";
  if (DB_CODES.has(code)) return new HttpError(code === "not_found" ? 404 : 409, code);
  if (code.startsWith("invalid_status_transition")) return new HttpError(409, "locked");
  console.error("pledges db error", e?.message);
  return new HttpError(500, "server_error", "Something went wrong");
}

async function authUser(req: Request): Promise<User> {
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new HttpError(401, "unauthenticated");
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "unauthenticated");
  return data.user;
}

type PledgeRow = {
  id: string;
  project_id: string;
  donor_id: string;
  amount: number;
  fee: number;
  charge: number;
  method: PaymentMethod;
  region: string;
  status: Pledge["status"];
  created_at: string;
  matched_amount: number;
  matching_pool_id: string | null;
  donor: { name: string } | null;
};

const PLEDGE_COLUMNS =
  "id, project_id, donor_id, amount, fee, charge, method, region, status, created_at, matched_amount, matching_pool_id, donor:profiles!pledges_donor_id_fkey(name)";

function toPledge(r: PledgeRow): Pledge {
  return {
    id: r.id,
    projectId: r.project_id,
    donorId: r.donor_id,
    donorName: r.donor?.name ?? "",
    amount: Number(r.amount),
    fee: Number(r.fee),
    charge: Number(r.charge),
    method: r.method,
    region: r.region,
    status: r.status,
    createdAt: r.created_at,
    matchedAmount: Number(r.matched_amount) || undefined,
  };
}

async function loadFees(db: SupabaseClient, country: string | null) {
  const { data, error } = await db.from("fee_config").select("key, country, pct, fixed");
  if (error) throw dbError(error);
  return feeConfigFromRows((data ?? []) as FeeRow[], country);
}

async function loadPool(db: SupabaseClient, id: string | null) {
  if (!id) return undefined;
  const { data, error } = await db
    .from("matching_pools")
    .select("id, ratio, cap_per_pledge, remaining, active")
    .eq("id", id)
    .maybeSingle();
  if (error) throw dbError(error);
  return data
    ? {
        id: data.id as string,
        ratio: Number(data.ratio),
        capPerPledge: Number(data.cap_per_pledge),
        remaining: Number(data.remaining),
        active: Boolean(data.active),
      }
    : undefined;
}

async function createPledge(user: User, body: Record<string, unknown>): Promise<Pledge> {
  const projectId = String(body["projectId"] ?? "");
  const [{ data: profile }, { data: project }] = await Promise.all([
    admin.from("profiles").select("country, state").eq("id", user.id).maybeSingle(),
    admin
      .from("projects")
      .select("id, status, target, deadline, matching_pool_id, is_demo")
      .eq("id", projectId)
      .maybeSingle(),
  ]);
  if (!project) throw new HttpError(404, "not_found");
  if (!user.phone_confirmed_at) throw new HttpError(403, "phone_not_verified");

  const fees = await loadFees(admin, profile?.country ?? null);
  for (let attempt = 0; attempt < 2; attempt++) {
    const [{ data: pledges, error }, pool] = await Promise.all([
      admin
        .from("pledges")
        .select("amount, donor_id, region, status, matched_amount")
        .eq("project_id", projectId),
      loadPool(admin, project.matching_pool_id),
    ]);
    if (error) throw dbError(error);
    const plan = planCreatePledge({
      amount: Number(body["amount"]),
      method: body["method"] as PaymentMethod,
      donor: { id: user.id, country: profile?.country ?? null, state: profile?.state ?? null },
      project: {
        status: project.status,
        target: Number(project.target),
        deadline: project.deadline,
        isDemo: Boolean(project.is_demo),
      },
      projectPledges: (pledges ?? []).map((p) => ({
        amount: Number(p.amount),
        donorId: p.donor_id,
        region: p.region,
        status: p.status,
        matchedAmount: Number(p.matched_amount),
      })),
      fees,
      pool,
      now: new Date(),
    });
    if (!plan.ok)
      throw new HttpError(
        plan.code === "closed" || plan.code === "demo_project" ? 409 : 400,
        plan.code,
      );

    const v = plan.value;
    const { data, error: insertError } = await admin
      .from("pledges")
      .insert({
        project_id: projectId,
        donor_id: user.id,
        amount: v.amount,
        fee: v.fee,
        charge: v.charge,
        method: v.method,
        region: v.region,
        matched_amount: v.matchedAmount,
        matching_pool_id: v.matchingPoolId,
      })
      .select(PLEDGE_COLUMNS)
      .single();
    if (!insertError) return toPledge(data as unknown as PledgeRow);
    // Another donor took the last of the pool: re-plan once with the fresh balance.
    if (attempt === 0 && insertError.message?.startsWith("match_unavailable")) continue;
    throw dbError(insertError);
  }
  throw new HttpError(409, "match_unavailable");
}

async function ownPledge(user: User, pledgeId: string): Promise<PledgeRow> {
  const { data, error } = await admin
    .from("pledges")
    .select(PLEDGE_COLUMNS)
    .eq("id", pledgeId)
    .maybeSingle();
  if (error) throw dbError(error);
  const row = data as unknown as PledgeRow | null;
  if (!row || row.donor_id !== user.id) throw new HttpError(404, "not_found");
  return row;
}

async function reducePledge(user: User, body: Record<string, unknown>): Promise<Pledge> {
  const pledge = await ownPledge(user, String(body["pledgeId"] ?? ""));
  const [{ data: project }, { data: profile }, { data: mine }] = await Promise.all([
    admin.from("projects").select("target").eq("id", pledge.project_id).single(),
    admin.from("profiles").select("country").eq("id", user.id).maybeSingle(),
    admin
      .from("pledges")
      .select("id, amount, status")
      .eq("project_id", pledge.project_id)
      .eq("donor_id", user.id)
      .not("status", "in", "(cancelled,refunded)"),
  ]);
  const pool = await loadPool(admin, pledge.matching_pool_id);
  const plan = planReducePledge({
    pledge: {
      amount: Number(pledge.amount),
      method: pledge.method,
      status: pledge.status,
      matchedAmount: Number(pledge.matched_amount),
    },
    newAmount: Number(body["amount"]),
    target: Number(project?.target),
    otherPledgedByDonor: (mine ?? [])
      .filter((p) => p.id !== pledge.id)
      .reduce((s, p) => s + Number(p.amount), 0),
    fees: await loadFees(admin, profile?.country ?? null),
    pool,
  });
  if (!plan.ok) throw new HttpError(plan.code === "locked" ? 409 : 400, plan.code);
  const { data, error } = await admin
    .from("pledges")
    .update({
      amount: plan.value.amount,
      fee: plan.value.fee,
      charge: plan.value.charge,
      matched_amount: plan.value.matchedAmount,
    })
    .eq("id", pledge.id)
    .eq("status", "pending")
    .select(PLEDGE_COLUMNS)
    .single();
  if (error) throw dbError(error);
  return toPledge(data as unknown as PledgeRow);
}

async function cancelPledge(user: User, body: Record<string, unknown>): Promise<Pledge> {
  const pledge = await ownPledge(user, String(body["pledgeId"] ?? ""));
  if (!canCancel(pledge.status)) throw new HttpError(409, "locked");
  const { data, error } = await admin
    .from("pledges")
    .update({ status: "cancelled" })
    .eq("id", pledge.id)
    .in("status", ["pending", "needs_action"])
    .select(PLEDGE_COLUMNS)
    .single();
  if (error) throw dbError(error);
  return toPledge(data as unknown as PledgeRow);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: { code: "method_not_allowed" } });
  try {
    const user = await authUser(req);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    switch (body["action"]) {
      case "create":
        return json(200, { pledge: await createPledge(user, body) });
      case "reduce":
        return json(200, { pledge: await reducePledge(user, body) });
      case "cancel":
        return json(200, { pledge: await cancelPledge(user, body) });
      default:
        throw new HttpError(400, "invalid", "Unknown action");
    }
  } catch (e) {
    if (e instanceof HttpError)
      return json(e.status, { error: { code: e.code, message: e.message } });
    console.error("pledges unhandled", e instanceof Error ? e.message : e);
    return json(500, { error: { code: "server_error", message: "Something went wrong" } });
  }
});
